"""A small HTTP service for building and operating a versioned support assistant."""

import argparse
from collections import OrderedDict
from contextlib import closing
from hashlib import sha256
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import math
from pathlib import Path
from socketserver import TCPServer
from threading import Lock
from time import monotonic, sleep
from types import SimpleNamespace
from urllib.parse import parse_qs, urlparse
from uuid import uuid4

from common import KeyConflict, Passage, canonical_json, load_passages, open_ledger, parse_intent
import project_app


ROOT=Path(__file__).resolve().parent
HOST="127.0.0.1"
DEV_PORT=8765
STAGE_PORT=8766
FIXTURES={"clean","invalid-output","invented-source","timeout-first","model-slow","retrieval-slow","lost-receipt"}


class TraceLog:
    def __init__(self):
        self.recent=OrderedDict()
        self.lock=Lock()

    def record(self,trace):
        with self.lock:
            self.recent[trace["request_id"]]=trace
            if len(self.recent)>160:
                self.recent.popitem(last=False)
        print(canonical_json(trace),flush=True)

    def get(self,key):
        with self.lock:
            return self.recent.get(key)

    def metrics(self):
        with self.lock:
            traces=list(self.recent.values())
        durations=sorted(item["duration_ms"] for item in traces)
        p95=durations[math.ceil(.95*len(durations))-1] if durations else None
        return {"requests":len(traces),"p95_ms":p95,
                "server_errors":sum(item["http"]>=500 for item in traces),
                "degraded":sum(item["outcome"]=="degraded" for item in traces)}


class Components:
    """Reload changed dev code; resolve staged code by its version pointer."""

    def __init__(self, root, mode):
        self.root=Path(root)
        self.mode=mode
        self.cached=None
        self.lock=Lock()

    def source(self):
        if self.mode=="complete":
            return "reference", (self.root/"project_complete.py").read_bytes()
        if self.mode=="stage":
            journal=self.root/"release"
            active=json.loads((journal/"active.json").read_text(encoding="utf-8"))
            tag=active["tag"]
            if not tag or any(c not in "abcdefghijklmnopqrstuvwxyz0123456789-" for c in tag):
                raise ValueError("非法构件标识")
            source=(journal/(tag+".py")).read_bytes()
            if sha256(source).hexdigest()!=active["sha256"]:
                raise ValueError("构件校验失败")
            return tag,source
        return None,(self.root/"project_app.py").read_bytes()

    def get(self):
        tag,source=self.source()
        digest=sha256(source).hexdigest()
        build=tag or "dev-"+digest[:10]
        with self.lock:
            if self.cached is None or self.cached[:2]!=(build,digest):
                exports={"__name__":"ticket_project_component"}
                exec(compile(source,build+".py","exec"),exports)
                self.cached=(build,digest,SimpleNamespace(**exports))
            return self.cached


def fixture_model(question,hits,fault,attempt,delay,allowance):
    """A no-credentials transport seam for reproducible model replies."""
    if fault=="timeout-first" and attempt==1:
        raise TimeoutError("测试上游超时")
    if fault=="model-slow":
        sleep(min(delay,allowance)/1000)
        if delay>=allowance:
            raise TimeoutError("测试上游耗尽本次时间")
    if fault=="invalid-output":
        return {"claim":12345,"why":"结构错误"}
    if fault=="invented-source":
        return {"claim":"允许保留 999 天。","source":"unknown@v2"}
    key=parse_intent(question)
    matches=[h.passage for h in hits if (h.passage.scope,h.passage.field)==key]
    if matches:
        record=matches[0]
        return {"claim":record.claim,"source":record.source}
    return {"claim":None,"source":None}


def read_knowledge_base(path):
    content=json.loads(Path(path).read_text(encoding="utf-8"))
    fields={"source","version","scope","field","title","text","claim"}
    if not isinstance(content,list) or not content or len(content)>2000:
        raise ValueError("语料需提供 1–2000 个 JSON 段落")
    ids=set()
    result=[]
    for row in content:
        if not isinstance(row,dict) or set(row)!=fields or any(not isinstance(s,str) or not s.strip() for s in row.values()):
            raise ValueError("段落需要 source、version、scope、field、title、text、claim 七个文本字段")
        if row["source"] in ids or row["claim"] not in row["text"]:
            raise ValueError("段落 ID 必须唯一，claim 需要能在原文定位")
        ids.add(row["source"])
        result.append(Passage(**row))
    return result


class TicketService:
    def __init__(self,root,mode,db,policies=None):
        self.components=Components(root,mode)
        self.db=db
        self.passages=read_knowledge_base(policies) if policies else load_passages()
        self.log=TraceLog()
        with closing(open_ledger(db)):
            pass

    def answer(self,app,payload,fault,delay,budget,stamp):
        question,version=app.prepare_request(payload)
        if fault=="retrieval-slow":
            sleep(delay/1000)
        hits=app.search(question,version,self.passages)
        stamp("retrieve",{"candidates":[h.passage.source for h in hits]})
        deadline=monotonic()+budget/1000
        attempts=0
        while attempts<2:
            allowed=app.limit_attempt(deadline,monotonic(),attempts)
            if allowed<=0:
                break
            attempts+=1
            try:
                proposed=fixture_model(question,hits,fault,attempts,delay,allowed)
            except TimeoutError:
                stamp("model",{"attempt":attempts,"timeout_ms":allowed,"state":"timeout"})
                continue
            stamp("model",{"attempt":attempts,"timeout_ms":allowed,"state":"returned"})
            result=app.validate_reply(question,version,hits,proposed)
            stamp("evidence",{"source":result.source})
            return 200,{"status":"answered" if result.source else "refused","version":version,
                        "answer":result.claim,"citation":result.source,"model_calls":attempts}
        cited=[h.passage.source for h in hits if h.passage.version==version]
        return 200,{"status":"degraded","version":version,"answer":None,"citation":None,"documents":cited,
                    "model_calls":attempts}

    def draft(self,app,payload,fault):
        question,version=app.prepare_request(payload)
        key=payload.get("request_key")
        if not isinstance(key,str) or not key.strip() or len(key)>120:
            raise project_app.InputError("需要 1–120 个字符的 request_key")
        result=app.submit_draft(lambda:open_ledger(self.db),key,{"question":question,"version":version})
        if result.created and fault=="lost-receipt":
            return 503,{"status":"retry","message":"已写入后模拟回执中断"}
        return (201 if result.created else 200),{"status":"created" if result.created else "reused",
                                                "draft_id":result.id,"request_key":key}

    def lookup_draft(self,key):
        with closing(open_ledger(self.db)) as conn:
            rows=conn.execute("SELECT id FROM drafts WHERE request_key=?",(key,)).fetchall()
        return {"rows":len(rows),"ids":[row[0] for row in rows]}


def fault_options(headers):
    fault=headers.get("X-Lab-Fault","clean")
    try:
        delay=int(headers.get("X-Lab-Delay-Ms","320"))
        budget=int(headers.get("X-Lab-Budget-Ms","250"))
    except ValueError as exc:
        raise project_app.InputError("测试时间参数必须为整数") from exc
    if not 0<=delay<=800 or not 20<=budget<=2000 or fault not in FIXTURES:
        raise project_app.InputError("时限、延迟或故障名称超出实验范围")
    return fault,delay,budget


def handler(service):
    class Handler(BaseHTTPRequestHandler):
        protocol_version="HTTP/1.1"

        def log_message(self,*args):
            pass

        def reply(self,code,data,request_id,build=None):
            body=canonical_json(data).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type","application/json; charset=utf-8")
            self.send_header("Content-Length",str(len(body)))
            self.send_header("X-Request-Id",request_id)
            if build:
                self.send_header("X-App-Build",build)
            self.end_headers()
            try:
                self.wfile.write(body)
            except (BrokenPipeError,ConnectionResetError):
                pass

        def do_GET(self):
            path=urlparse(self.path)
            request_id=uuid4().hex[:12]
            params=parse_qs(path.query)
            build=None
            if path.path=="/health":
                try:
                    build,digest,_=service.components.get()
                    code,data=200,{"status":"ok","build":build,"sha256":digest,"policies":len(service.passages)}
                except Exception as exc:
                    code,data=503,{"status":"unavailable","message":str(exc)[:400]}
            elif path.path=="/trace":
                trace=service.log.get(params.get("request_id",[""])[0])
                code,data=(200,trace) if trace else (404,{"status":"not_found"})
            elif path.path=="/metrics":
                code,data=200,service.log.metrics()
            elif path.path=="/draft":
                code,data=200,service.lookup_draft(params.get("key",[""])[0])
            else:
                code,data=404,{"status":"not_found"}
            self.reply(code,data,request_id,build)

        def payload(self):
            try:
                size=int(self.headers.get("Content-Length","0"))
                if not 0<size<=16000:
                    self.close_connection=True
                    raise ValueError("请求正文长度超出范围")
                parsed=json.loads(self.rfile.read(size))
                if not isinstance(parsed,dict):
                    raise ValueError("需要 JSON 对象")
                return parsed
            except (ValueError,UnicodeError) as exc:
                raise project_app.InputError(str(exc)) from exc

        def do_POST(self):
            path=urlparse(self.path).path
            request_id=uuid4().hex[:12]
            if path not in ("/ask","/drafts"):
                self.close_connection=True
                return self.reply(404,{"status":"not_found"},request_id)
            started=previous=monotonic()
            steps=[]
            build=None

            def stamp(name,details):
                nonlocal previous
                current=monotonic()
                steps.append({"stage":name,"ms":round((current-previous)*1000,2),**details})
                previous=current

            try:
                payload=self.payload()
                fault,delay,budget=fault_options(self.headers)
                build,_,app=service.components.get()
                stamp("ingress",{})
                if path=="/ask":
                    code,data=service.answer(app,payload,fault,delay,budget,stamp)
                else:
                    code,data=service.draft(app,payload,fault)
                    stamp("sqlite",{})
            except KeyConflict as exc:
                code,data=409,{"status":"conflict","message":str(exc)}
            except (project_app.InputError,ValueError) as exc:
                code,data=422,{"status":"invalid","message":str(exc)[:400]}
            except Exception as exc:
                code,data=500,{"status":"error","message":type(exc).__name__+" "+str(exc)[:200]}
            trace={"request_id":request_id,"method":"POST","path":path,"http":code,"build":build,
                   "outcome":data["status"],"duration_ms":round((monotonic()-started)*1000,2),"steps":steps}
            service.log.record(trace)
            self.reply(code,data,request_id,build)

    return Handler


class LoopbackServer(ThreadingHTTPServer):
    def server_bind(self):
        # The teaching kernel has loopback but no DNS service.
        TCPServer.server_bind(self)
        self.server_name, self.server_port=self.server_address[:2]


def make_server(port,mode,db,root=ROOT,policies=None):
    service=TicketService(root,mode,db,policies)
    server=LoopbackServer((HOST,port),handler(service))
    server.daemon_threads=True
    return server


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port",type=int,default=DEV_PORT)
    parser.add_argument("--mode",choices=["dev","complete","stage"],default="dev")
    parser.add_argument("--db",type=Path)
    parser.add_argument("--policies",type=Path,help="Use your own knowledge base for a native development run")
    opts=parser.parse_args()
    db=opts.db or ROOT/("support-"+opts.mode+".sqlite")
    with make_server(opts.port,opts.mode,db,policies=opts.policies) as server:
        print(f"READY {HOST}:{server.server_port} {opts.mode}",flush=True)
        server.serve_forever()


if __name__=="__main__":
    main()
