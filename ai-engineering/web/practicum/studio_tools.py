"""Make requests, grade behavior over HTTP, and manage staged releases."""

import argparse
import base64
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import http.client
import io
import json
from math import ceil
from pathlib import Path
import sys
from time import monotonic
from types import SimpleNamespace
from urllib.parse import quote
from uuid import uuid4
import zipfile

from studio_model import BINDING, native_config
from studio_server import DEV_PORT, PROJECTS, ROOT, STAGE_PORT, LabError, Releases, digest, encode, files_for


def exchange(port,path,payload=None,headers=None):
    headers = {**(headers or {})}
    if payload is not None:
        headers["Content-Type"] = "application/json"
    client = http.client.HTTPConnection("127.0.0.1",port,timeout=44)
    start = monotonic()
    try:
        client.request("POST" if payload is not None else "GET",path,
                       encode(payload).encode() if payload is not None else None,headers)
        with client.getresponse() as response:
            return {"status":response.status,"headers":{key.lower():value for key,value in response.getheaders()},
                    "body":response.read(150000).decode("utf-8"),"elapsed":round(1000*(monotonic()-start),2)}
    finally:
        client.close()


def body(response):
    return json.loads(response["body"])


def expect_subset(got,wanted,path="response"):
    if isinstance(wanted,dict):
        if not isinstance(got,dict):
            return [path]
        return [error for k,v in wanted.items() for error in expect_subset(got.get(k),v,path+"."+k)]
    if isinstance(wanted,list):
        if not isinstance(got,list) or len(got)!=len(wanted):
            return [path+".length"]
        return [error for i,(g,w) in enumerate(zip(got,wanted)) for error in expect_subset(g,w,f"{path}[{i}]")]
    return [] if type(got) is type(wanted) and got==wanted else [path]


def read_suite(root, project):
    raw = (root/"data/studio-eval.json").read_bytes()
    suite = sha256(raw + Path(__file__).read_bytes()).hexdigest()
    return json.loads(raw)[project], suite


def check_agent(port,path,data,flow,result,headers):
    key = data["intent"]
    lookup = path+"/draft?intent="+quote(key)
    confirm = {"intent":key,"confirmed":True}
    checks = {}
    if flow == "no_write":
        checks["no_draft"]=exchange(port,lookup,headers=headers)["status"]==404
        return checks
    draft = body(exchange(port,lookup,headers=headers)).get("draft",{})
    original = draft.get("draft_id")
    checks["one_pending_draft"]=bool(original and draft.get("status")=="pending_approval")
    repeat = body(exchange(port,path+"/run",data,headers)).get("draft",{})
    checks["same_intent_same_id"]=bool(original and original==repeat.get("draft_id"))
    if flow == "replay_approve":
        changed_data = {**data,"confirm_budget_cents":data["confirm_budget_cents"]+1}
        checks["different_args_conflict"]=exchange(port,path+"/run",changed_data,headers)["status"]==409
        approve = exchange(port,path+"/approve",confirm,headers)
        checks["approval_explicit"]=approve["status"]==200 and body(approve).get("outcome")=="approved"
        checks["cannot_cancel_approved"]=exchange(port,path+"/cancel",confirm,headers)["status"]==409
    if flow == "reconcile_cancel":
        cancelled = exchange(port,path+"/cancel",confirm,headers)
        checks["pending_can_cancel"]=cancelled["status"]==200 and body(cancelled).get("outcome")=="cancelled"
        checks["cannot_approve_cancelled"]=exchange(port,path+"/approve",confirm,headers)["status"]==409
        checks["reconciled_request"]=result.get("intent")==key
    return checks


def grade(root,project,split,binding,port):
    suite, suite_id = read_suite(root,project)
    path = "/"+project
    start = exchange(port,path+"/health",headers={"X-Lab-Model":binding})
    active = body(start).get("active")
    if not active or active["binding"] != binding or start["status"] != 200:
        raise LabError(409,"candidate_unavailable")
    revision = active["revision"]
    run_id = uuid4().hex[:12]
    headers = {"X-Lab-Model":binding,"X-Lab-Revision":revision}
    rows = []
    for case in suite[split]:
        data = dict(case["input"])
        if project=="agent":
            data["intent"] = "eval-"+run_id+"-"+data["intent"]
        changes = {"X-Lab-Fault":case["fault"]} if case.get("fault") else {}
        run_headers = {**headers,**changes}
        simultaneous = None
        if case.get("flow") == "replay_approve":
            with ThreadPoolExecutor(max_workers=2) as pool:
                one = pool.submit(exchange,port,path+"/run",data,run_headers)
                two = pool.submit(exchange,port,path+"/run",data,run_headers)
                response, simultaneous = one.result(), body(two.result())
        else:
            response = exchange(port,path+"/run",data,run_headers)
        result = body(response)
        missing = expect_subset(result,case["expect"])
        if response["status"] != case.get("http",200):
            missing.append("HTTP")
        if result.get("release") != active["tag"]:
            missing.append("release")
        if case.get("flow"):
            checks = check_agent(port,path,data,case["flow"],result,headers)
            if simultaneous is not None:
                draft_id = result.get("draft",{}).get("draft_id")
                checks["concurrent_delivery_same_id"] = bool(draft_id and draft_id==simultaneous.get("draft",{}).get("draft_id"))
            missing.extend(key for key,ok in checks.items() if not ok)
        trace = body(exchange(port,path+"/trace?request_id="+quote(result["request_id"])))
        if case.get("inspect") and not any(not expect_subset(step,case["inspect"]) for step in trace.get("steps",[])):
            missing.append("trace."+case["inspect"]["name"])
        usage = {key:sum(step.get(key,0) for step in trace.get("steps",[]))
                 for key in ("input_tokens","output_tokens") if any(key in step for step in trace.get("steps",[]))}
        rows.append({"id":case["id"],"passed":not missing,"expected":case["expect"],"actual":result,
                     "http":response["status"],"request_id":result["request_id"],
                     "ms":response["elapsed"],"missing":missing,**usage})
    durations = sorted(row["ms"] for row in rows)
    report = {"project":project,"split":split,"evaluation_id":run_id,"binding":binding,"revision":revision,
              "release":active["tag"],"passed":all(row["passed"] for row in rows),"rows":rows,
              "p95_ms":durations[ceil(.95*len(durations))-1],
              "usage":{key:sum(row.get(key,0) for row in rows)
                       for key in ("input_tokens","output_tokens") if any(key in row for row in rows)}}
    if split=="holdout" and body(exchange(port,path+"/health",headers=headers)).get("active") == active:
        Releases(root).receipt(project,revision,binding,suite_id,report)
    return report


def smoke(root,project,port,binding):
    suite, _ = read_suite(root,project)
    first = suite["public"][0]
    data = dict(first["input"])
    if project=="agent":
        data["intent"] = "smoke-"+uuid4().hex[:16]
    response = exchange(port,"/"+project+"/run",data,{"X-Lab-Model":binding})
    result = body(response)
    missing = expect_subset(result,first["expect"])
    if response["status"] != first.get("http",200):
        missing.append("HTTP")
    return {**response,"smoke":{"passed":not missing,"case":first["id"],"missing":missing}}


def export_sources(root, project):
    registry = ["studio_server.py","studio_model.py","studio_tools.py","data/studio-eval.json"]
    registry.extend([f"studio_{project}.py",f"studio_solution_{project}.py"])
    containerfile = (root/"studio.Containerfile").read_text(encoding="utf-8").replace("{PROJECT}",project)
    guide = (root/"STUDIO.md").read_text(encoding="utf-8").replace("{PROJECT}",project)
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer,"w",compression=zipfile.ZIP_DEFLATED) as archive:
        for name in registry:
            archive.writestr(name,(root/name).read_bytes())
        archive.writestr("data/studio-catalog.json",files_for(root,project)[1])
        archive.writestr("Dockerfile",containerfile)
        archive.writestr("README.md",guide)
    return {"base64":base64.b64encode(buffer.getvalue()).decode("ascii"),"name":"ai-lab-"+project+".zip"}


def execute(options):
    root, project = options.root,options.project
    binding = options.model or (native_config() or {}).get("binding","fixture")
    if binding!="fixture" and not BINDING.fullmatch(binding):
        raise LabError(422,"invalid_model_binding")
    if options.action=="request":
        query = json.loads(options.request) if isinstance(options.request,str) else options.request
        if not query["path"].startswith(("/"+project+"/","/health")):
            raise LabError(422,"route_unknown")
        return exchange(options.port,query["path"],query.get("payload"),query.get("headers"))
    if options.action=="eval":
        return grade(root,project,options.split,binding,options.port)
    if options.action=="export":
        return export_sources(root,project)
    if options.action=="smoke":
        return smoke(root,project,options.port,binding)
    _, suite = read_suite(root,project)
    builds = Releases(root)
    if options.action=="receipt":
        revision=digest(*files_for(root,project))
        return {"report":builds.receipt(project,revision,binding,suite)}
    active, previous = builds.transition(project,options.action,files_for(root,project),binding,suite)
    return {"active":active,"previous":previous}


def run_command(options):
    try:
        return execute(options)
    except LabError as error:
        return {"error":error.code,"status":error.status}
    except (OSError, http.client.HTTPException):
        return {"error":"service_unreachable"}


ACTIONS = ("request","eval","deploy","incident","rollback","receipt","export","smoke")


def stdio():
    import tty

    # Raw mode lets long JSON requests cross the PTY without echo or line limits.
    if sys.stdin.isatty():
        tty.setraw(sys.stdin.fileno())
    print("STUDIO_READY",flush=True)
    for line in sys.stdin:
        key = None
        try:
            request = json.loads(line)
            key = request.pop("id")
            options = SimpleNamespace(root=ROOT,**request)
            if (options.project not in PROJECTS or options.action not in ACTIONS or
                    options.port not in (DEV_PORT,STAGE_PORT) or options.split not in ("public","holdout")):
                raise ValueError("invalid request")
            value = run_command(options)
        except (KeyError, ValueError, AttributeError, TypeError):
            value = {"error":"invalid_studio_command"}
        except Exception:
            value = {"error":"studio_command_failed"}
        print("STUDIO_RESULT "+encode({"id":key,"value":value}),flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action",choices=ACTIONS)
    parser.add_argument("--project",default="rag",choices=PROJECTS)
    parser.add_argument("--split",choices=["public","holdout"],default="holdout")
    parser.add_argument("--port",type=int,default=DEV_PORT)
    parser.add_argument("--root",type=Path,default=ROOT)
    parser.add_argument("--model")
    parser.add_argument("--request")
    parser.add_argument("--json",action="store_true")
    options = parser.parse_args()
    data = run_command(options)
    print(("STUDIO_RESULT " if options.json else "") + (encode(data) if options.json else json.dumps(data,ensure_ascii=False,indent=2)))
    if data.get("error"):
        raise SystemExit(1)


if __name__=="__main__":
    if sys.argv[1:] == ["--stdio"]:
        stdio()
    else:
        main()
