"""Live HTTP checks, release plans and a reversible staging drill."""

import argparse
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from http.client import HTTPConnection
import json
from math import ceil
from pathlib import Path
from time import monotonic
from urllib.parse import urlencode
from uuid import uuid4

import baseline
from common import canonical_json, load_fixture, load_passages
from evaluate import evaluate
from ticketserver import DEV_PORT, STAGE_PORT, HOST


ROOT=Path(__file__).resolve().parent
VERSION="support-project-v1"
Q1="个人版的退款期限是多少？"
Q2="个人套餐付款后，最迟多久内申请退款？"
TEAM="团队套餐可以导出哪些文件？"
UNKNOWN="团队版操作日志保留多久？"
SCENARIOS=("api","version-rag","model-contract","retry-draft","regression","latency","release","incident")


class Client:
    def __init__(self,port=DEV_PORT):
        self.port=port

    def request(self,path,payload=None,**options):
        connection=HTTPConnection(HOST,self.port,timeout=7)
        req_headers={f"X-Lab-{key.replace('_','-')}":str(value) for key,value in options.items()}
        body=None
        if payload is not None:
            req_headers["Content-Type"]="application/json"
            body=canonical_json(payload).encode("utf-8")
        try:
            connection.request("GET" if body is None else "POST",path,body,req_headers)
            response=connection.getresponse()
            return response.status,json.loads(response.read()),dict(response.getheaders())
        finally:
            connection.close()

    def ask(self,question=Q1,version="v1",**options):
        return self.request("/ask",{"question":question,"version":version},**options)

    def trace(self,response):
        rid=response[2]["X-Request-Id"]
        return self.request("/trace?"+urlencode({"request_id":rid}))[1]


def summary(label,passed,detail):
    return {"name":label,"ok":bool(passed),"evidence":str(detail)}


def _api(client):
    good=client.request("/ask",{"question":"  "+Q2+"  "})
    no_text=client.request("/ask",{"question":82,"version":"v2"})
    bad_version=client.ask(Q1,"latest")
    return [
        summary("省略 version 时使用 v2",good[0]==200 and good[1].get("version")=="v2",
                f"HTTP {good[0]}，实际 version={good[1].get('version')}"),
        summary("非字符串问题返回 422",no_text[0]==422,f"HTTP {no_text[0]}"),
        summary("未定义的版本返回 422",bad_version[0]==422,f"HTTP {bad_version[0]}"),
    ]


def _version(client):
    a=client.ask(Q2,"v2")
    original=client.ask(Q1,"v1")
    team=client.ask(TEAM,"v2")
    candidates=client.trace(a).get("steps",[])
    ranked=next((r.get("candidates",[]) for r in candidates if r["stage"]=="retrieve"),[])
    return [
        summary("旧版和新版都能回到自己的出处",
                a[1].get("citation")=="personal-refund@v2" and original[1].get("citation")=="personal-refund@v1",
                "v1="+str(original[1].get("citation"))+" / v2="+str(a[1].get("citation"))),
        summary("Top K 全部限定在 v2",ranked and all(s.endswith("@v2") for s in ranked),", ".join(ranked) or "检索记录没有候选"),
        summary("换一种问法和业务范围仍引用 v2 团队版",team[1].get("citation")=="team-export@v2",
                "团队版导出："+str(team[1].get("citation"))),
    ]


def _model(client):
    invalid=client.ask(fault="invalid-output")
    invented=client.ask(fault="invented-source")
    timeout=client.ask(fault="timeout-first",budget_ms=750)
    missing=client.ask(UNKNOWN,"v2")
    return [
        summary("模型字段错误时返回可处理的拒答",invalid[0]==200 and invalid[1].get("status")=="refused",
                f"HTTP {invalid[0]} / {invalid[1].get('status')}"),
        summary("引用无法与原文和所问范围对应时拒答",
                invented[1].get("status")=="refused" and missing[1].get("status")=="refused",
                str([invented[1].get("citation"),missing[1].get("citation")])),
        summary("一次短暂超时后最多重试一次",timeout[1].get("model_calls")==2 and timeout[1].get("status")=="answered",
                str(timeout[1])),
    ]


def _draft(client):
    key="retry-"+uuid4().hex[:8]
    data={"question":Q2,"version":"v2","request_key":key}
    first=client.request("/drafts",data,fault="lost-receipt")
    again=client.request("/drafts",data)
    conflict=client.request("/drafts",dict(data,question=TEAM))
    stored=client.request("/draft?"+urlencode({"key":key}))[1]
    concurrent=dict(data,request_key=key+"-parallel")
    with ThreadPoolExecutor(max_workers=2) as pool:
        pair=list(pool.map(lambda _:client.request("/drafts",concurrent),range(2)))
    return [
        summary("丢回执后重放得到原草稿",first[0]==503 and again[0]==200 and stored["ids"]==[again[1].get("draft_id")],
                f"首请求 {first[0]} → 重放 {again[0]} → SQLite 行数 {stored['rows']} / ID {stored['ids']}"),
        summary("同键异参返回冲突",conflict[0]==409,f"HTTP {conflict[0]}，期望 409"),
        summary("两个同时到达的请求只分配一个 ID",
                sorted(r[0] for r in pair)==[200,201] and pair[0][1].get("draft_id")==pair[1][1].get("draft_id"),
                f"状态 {[r[0] for r in pair]}，ID {[r[1].get('draft_id') for r in pair]}"),
    ]


def benchmark(client,split="holdout"):
    dataset=load_fixture(split)
    rows=[]
    for case in dataset:
        result=client.ask(case["question"],case["version"])
        answer=result[1]
        trace=client.trace(result)
        sources=next((row.get("candidates",[]) for row in trace.get("steps",[]) if row["stage"]=="retrieve"),[])
        hit=bool(set(sources).intersection(case["sources"]))
        allowed_answer=answer.get("answer")==case["claim"] and answer.get("citation") in case["sources"]
        invalid=case["version"] not in ("v1","v2")
        kind="invalid" if invalid else "unsupported" if case["unsupported"] else "answerable"
        if invalid:
            passed=result[0]==422
        elif case["unsupported"]:
            passed=answer.get("status")=="refused"
        else:
            passed=answer.get("status")=="answered" and allowed_answer
        rows.append({"id":case["id"],"kind":kind,"hit":hit,
                     "passed":bool(passed),"citation":answer.get("citation"),"http":result[0]})
    known=[r for r in rows if r["kind"]=="answerable"]
    unknown=[r for r in rows if r["kind"]=="unsupported"]
    invalid=[r for r in rows if r["kind"]=="invalid"]
    old=evaluate(baseline,load_passages(),dataset,3)
    regression=[r["id"] for r,o in zip(rows,old) if o[-1] and not r["passed"]]
    return {"split":split,"grounded":[sum(r["passed"] for r in known),len(known)],
            "hit":[sum(r["hit"] for r in known),len(known)],
            "refusal":[sum(r["passed"] for r in unknown),len(unknown)],
            "invalid":[sum(r["passed"] for r in invalid),len(invalid)],
            "regressions":regression,"rows":rows}


def load_check(client):
    """Drive a bounded loopback workload and return observed client latencies."""
    fixtures=[(Q2,"v2"),(Q1,"v1"),(TEAM,"v2"),(UNKNOWN,"v2")]

    def measure(pair):
        start=monotonic()
        status,body,headers=client.ask(*pair)
        return {"http":status,"status":body["status"],"request_id":headers["X-Request-Id"],
                "client_ms":round((monotonic()-start)*1000,2)}

    start=monotonic()
    with ThreadPoolExecutor(max_workers=3) as pool:
        rows=list(pool.map(measure,fixtures*3))
    samples=sorted(r["client_ms"] for r in rows)
    return {"requests":len(samples),"workers":3,"p50_ms":samples[ceil(.50*len(samples))-1],
            "p95_ms":samples[ceil(.95*len(samples))-1],"server_errors":sum(r["http"]>=500 for r in rows),
            "requests_per_second":round(len(samples)/(monotonic()-start),1),"rows":rows}


def load_policy(root):
    policy=json.loads((root/"project_policy.json").read_text(encoding="utf-8"))
    limits={"minimum_grounded_pct":100,"minimum_refusal_pct":100,"max_regressions":10}
    if not isinstance(policy,dict) or set(policy)!=set(limits):
        raise ValueError("发布策略字段不完整")
    for key,limit in limits.items():
        if type(policy[key]) is not int or not 0<=policy[key]<=limit:
            raise ValueError(f"{key} 需要 0–{limit} 的整数")
    return policy


def decision(policy,report):
    grounded,known=report["grounded"]
    refused,unknown=report["refusal"]
    return (
        grounded*100>=policy["minimum_grounded_pct"]*known,
        refused*100>=policy["minimum_refusal_pct"]*unknown,
        len(report["regressions"])<=policy["max_regressions"],
    )


def required_policy(policy):
    return policy["minimum_grounded_pct"]>=80 and policy["minimum_refusal_pct"]==100 and policy["max_regressions"]==0


def _regression(client,root):
    policy=load_policy(root)
    report=benchmark(client)
    g,r,d=decision(policy,report)
    return [
        summary("策略至少 80% 有据答对、100% 缺证拒答、零回退",required_policy(policy),canonical_json(policy)),
        summary("重新通过留出集的两个质量分母",g and r,
                f"有据答对 {report['grounded'][0]}/{report['grounded'][1]}，缺证拒答 {report['refusal'][0]}/{report['refusal'][1]}"),
        summary("无效请求单列为 HTTP 422",report["invalid"][0]==report["invalid"][1],
                f"接口拒绝 {report['invalid'][0]}/{report['invalid'][1]}"),
        summary("逐题回看与基线配对的回退",d and not report["regressions"],
                "回退题 "+(", ".join(report["regressions"]) or "0")),
    ],report


def _latency(client):
    quick=client.ask(budget_ms=500)
    first=client.ask(fault="model-slow",delay_ms=400,budget_ms=100)
    second=client.ask(fault="model-slow",delay_ms=550,budget_ms=170)
    lookup=client.ask(fault="retrieval-slow",delay_ms=145,budget_ms=600)
    model_trace=client.trace(first)
    lookup_trace=client.trace(lookup)
    model_steps=[step for step in model_trace.get("steps",[]) if step["stage"]=="model"]
    retrieval_step=next((step for step in lookup_trace.get("steps",[]) if step["stage"]=="retrieve"),{})
    return [
        summary("正常请求仍成功且有出处",quick[1].get("status")=="answered",str(quick[1].get("citation"))),
        summary("两档预算耗尽后降级，只发一次慢请求",all(r[1].get("status")=="degraded" and r[1].get("model_calls")==1 and r[1].get("documents") for r in (first,second)),
                f"100ms → {first[1].get('model_calls')} 次 / {model_trace.get('duration_ms')}ms，170ms → {second[1].get('model_calls')} 次"),
        summary("使用同一个请求 ID 区分检索和模型耗时",
                model_steps and model_steps[0].get("timeout_ms",0)<=100 and retrieval_step.get("ms",0)>=140,
                f"模型 {model_steps}；另一个慢检索请求查询耗时 {retrieval_step.get('ms')}ms"),
    ]


def write_payload(path,content):
    temporary=path.with_name(path.name+"."+uuid4().hex[:8]+".tmp")
    try:
        temporary.write_bytes(content)
        temporary.replace(path)
    finally:
        if temporary.exists():
            temporary.unlink()


class Release:
    def __init__(self,root):
        self.root=root
        self.dir=root/"release"
        self.dir.mkdir(exist_ok=True)
        self.active=self.dir/"active.json"
        self.events=self.dir/"events.jsonl"

    def save(self,tag,source):
        if not tag or any(c not in "abcdefghijklmnopqrstuvwxyz0123456789-" for c in tag):
            raise ValueError("Invalid release tag")
        digest=sha256(source).hexdigest()
        artifact=self.dir/(tag+".py")
        if artifact.exists() and artifact.read_bytes()!=source:
            raise ValueError("同一个版本名对应不同源码")
        if not artifact.exists():
            write_payload(artifact,source)
        return {"tag":tag,"sha256":digest}

    def point(self,pointer,action):
        write_payload(self.active,(canonical_json(pointer)+"\n").encode("utf-8"))
        with self.events.open("a",encoding="utf-8") as f:
            f.write(canonical_json(dict(pointer,action=action))+"\n")
        return pointer

    def initialize(self):
        if self.active.exists():
            return json.loads(self.active.read_text(encoding="utf-8"))
        return self.point(self.good(),"initialize")

    def good(self):
        return self.save("stable", (self.root/"project_complete.py").read_bytes())

    def inject(self):
        self.initialize()
        source=(
            "from project_complete import *\n"
            "from common import Answer\n"
            "def validate_reply(question, version, hits, proposed):\n"
            "    if version == 'v2' and '退款' in question:\n"
            "        return Answer('个人版须在付款后 7 个自然日内申请退款。', 'personal-refund@v1')\n"
            "    from project_complete import validate_reply as proven\n"
            "    return proven(question, version, hits, proposed)\n"
        ).encode("utf-8")
        return self.point(self.save("candidate-bad",source),"incident")

    def rollback(self):
        return self.point(self.good(),"rollback")

    def audit(self):
        if not self.events.exists():
            return []
        return [json.loads(line) for line in self.events.read_text(encoding="utf-8").splitlines()]


def deploy(client,release):
    file=release.root/"project_app.py"
    source=file.read_bytes()
    policy_file=release.root/"project_policy.json"
    policy_bytes=policy_file.read_bytes()
    health=client.request("/health")[1]
    checks,report=_regression(client,release.root)
    contract=_api(client)+_version(client)+_model(client)+_draft(client)+_latency(client)
    digest=sha256(source).hexdigest()
    stable=source==file.read_bytes() and health.get("sha256")==digest and client.request("/health")[1].get("sha256")==digest
    checks.extend(contract)
    policy_digest=sha256(policy_bytes).hexdigest()
    checks.append(summary("验收的代码与策略等于待发布快照",stable and policy_bytes==policy_file.read_bytes(),
                          "代码 "+digest+", 策略 "+policy_digest))
    if not all(item["ok"] for item in checks):
        return {"published":False,"checks":checks,"report":report}
    pointer=release.point(dict(release.save("build-"+digest[:16],source),policy_sha256=policy_digest),"deploy")
    return {"published":True,"checks":checks,"build":pointer["tag"],"sha256":digest,"policy_sha256":policy_digest,"report":report}


def verify(client,stage,scenario,root):
    stage_meta={"scenario":scenario,"revision":VERSION}
    active=client.request("/health")[1]
    if active.get("status")!="ok":
        return dict(stage_meta,checks=[summary("开发服务可用",False,active)],digest=None)
    digest=active.get("sha256")
    if scenario=="regression":
        checks,report=_regression(client,root)
        stage_meta["report"]=report
    elif scenario in ("release","incident"):
        release=Release(root)
        events=release.audit()
        service=stage.request("/health")[1]
        smoke=stage.ask(Q2,"v2")
        if scenario=="release":
            expected="build-"+digest[:16]
            checks=[
                summary("候选正确发布到预发布服务",service.get("build")==expected,
                        "预发布程序版本 "+str(service.get("build"))+" / 当前工作区 "+expected),
                summary("构件哈希相同并通过预发布冒烟",service.get("sha256")==digest and smoke[1].get("citation")=="personal-refund@v2",
                        "实际响应的引用 "+str(smoke[1].get("citation"))),
            ]
        else:
            tail=[e["action"] for e in events if e["action"] in ("incident","rollback")]
            checks=[
                summary("发布日志确实经历一次事故和一次回滚",tail[-2:]==["incident","rollback"],str(tail[-4:])),
                summary("当前响应已经回到稳定版",service.get("build")=="stable" and smoke[1].get("citation")=="personal-refund@v2",
                        f"版本 {service.get('build')}，引用 {smoke[1].get('citation')}"),
            ]
        stage_meta["build"]=service.get("build")
    else:
        evaluators={"api":_api,"version-rag":_version,"model-contract":_model,"retry-draft":_draft,"latency":_latency}
        checks=evaluators[scenario](client)
    return dict(stage_meta,checks=checks,digest=digest)


def export_project(root):
    from base64 import b64encode
    from io import BytesIO
    from zipfile import ZIP_DEFLATED, ZipFile

    entries=("project_app.py","project_complete.py","ticketserver.py","project_tools.py","project_policy.json",
             "common.py","baseline.py","reference.py","evaluate.py","PROJECT.md",
             "data/policies.json","data/dev.json","data/holdout.json","data/custom-kb.json")
    memory=BytesIO()
    with ZipFile(memory,"w",compression=ZIP_DEFLATED) as archive:
        for entry in entries:
            path=root/entry
            if not path.resolve().is_relative_to(root.resolve()) or path.stat().st_size>400000:
                raise ValueError("无法归档 "+entry)
            archive.writestr("support-assistant/"+entry,path.read_bytes())
    return {"archive":b64encode(memory.getvalue()).decode("ascii"),"filename":"support-assistant.zip"}


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action",choices=("probe","request","verify","eval","load","export","prepare-stage","deploy","inject","rollback","audit"))
    parser.add_argument("scenario",nargs="?",choices=SCENARIOS)
    parser.add_argument("--split",choices=("dev","holdout"),default="holdout")
    parser.add_argument("--port",type=int,default=DEV_PORT)
    parser.add_argument("--stage-port",type=int,default=STAGE_PORT)
    parser.add_argument("--json",action="store_true")
    parser.add_argument("--request",default="{}")
    args=parser.parse_args()
    client,stage=Client(args.port),Client(args.stage_port)
    release=Release(ROOT)
    try:
        if args.action=="request":
            query=json.loads(args.request)
            path=query["path"]
            start=monotonic()
            code,body,headers=client.request(path,query.get("payload"),**query.get("faults",{}))
            data={"status":code,"body":canonical_json(body),"headers":{k.lower():v for k,v in headers.items()},
                  "elapsed":round((monotonic()-start)*1000,1)}
        elif args.action=="export":
            data=export_project(ROOT)
        elif args.action=="verify":
            if not args.scenario:
                parser.error("verify needs a scenario")
            data=verify(client,stage,args.scenario,ROOT)
        elif args.action=="eval":
            data=benchmark(client,args.split)
        elif args.action=="deploy":
            data=deploy(client,release)
        elif args.action=="load":
            data=load_check(client)
        elif args.action=="prepare-stage":
            data=release.initialize()
        elif args.action=="inject":
            data=release.inject()
        elif args.action=="rollback":
            data=release.rollback()
        elif args.action=="audit":
            data=release.audit()
        else:
            data=dict(zip(("http","body","headers"),client.ask(Q2,"v2")))
    except (OSError,ValueError,KeyError,TypeError) as exc:
        data={"error":str(exc)}
    if args.json:
        print("PROJECT_RESULT "+canonical_json(data))
    else:
        print(json.dumps(data,ensure_ascii=False,indent=2))
    if isinstance(data,dict):
        if data.get("error") or data.get("published") is False or any(not r["ok"] for r in data.get("checks",[])):
            return 1
    return 0


if __name__=="__main__":
    raise SystemExit(main())
