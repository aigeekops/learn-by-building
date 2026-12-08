"""Serve one or more lab projects in development, staging, or a portable service."""

import argparse
from collections import Counter, OrderedDict
from contextlib import closing
from hashlib import sha256
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from math import ceil
from pathlib import Path
import re
from socketserver import TCPServer
import sqlite3
from threading import Lock
from time import monotonic, sleep
from urllib.parse import parse_qs, urlsplit
from uuid import uuid4

from studio_model import BINDING, ModelError, infer, native_config


ROOT = Path(__file__).resolve().parent
PROJECTS = ("rag", "agent", "extract")
DEV_PORT, STAGE_PORT = 8865, 8866
DRILLS = {"rag":"stale_index","agent":"vendor_timeout","extract":"malformed_model"}
FAULTS = {"stale_index","bad_citation","bad_tool","lost_receipt","vendor_flaky","vendor_timeout",
          "model_timeout","model_bad_json","malformed_model","missing_item","fabricated_order"}
INTENT = re.compile(r"[a-zA-Z0-9_-]{1,80}")
MAX_BODY = 20000


class LabError(Exception):
    def __init__(self, status, code):
        self.status, self.code = status, code
        super().__init__(code)


def encode(data):
    return json.dumps(data, ensure_ascii=False, separators=(",", ":"))


def connect(path):
    path.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(path, timeout=5)
    db.row_factory = sqlite3.Row
    return db


def files_for(root, project):
    if project == "extract":
        catalog = {}
    else:
        key = "docs" if project == "rag" else "stock"
        catalog = {key:json.loads((root/"data/studio-catalog.json").read_bytes())[key]}
    return (root/f"studio_{project}.py").read_bytes(), encode(catalog).encode("utf-8")


def digest(source, catalog):
    return sha256(source + b"\0" + catalog).hexdigest()


class Releases:
    def __init__(self, root):
        self.path = root/".studio"/"releases.sqlite"
        with closing(connect(self.path)) as db, db:
            db.executescript("""
                CREATE TABLE IF NOT EXISTS builds (
                    id TEXT PRIMARY KEY, source BLOB, catalog BLOB
                );
                CREATE TABLE IF NOT EXISTS pointers (
                    project TEXT PRIMARY KEY, active TEXT, previous TEXT
                );
                CREATE TABLE IF NOT EXISTS receipts (
                    project TEXT, rev TEXT, binding TEXT, suite TEXT, result TEXT,
                    PRIMARY KEY (project, rev, binding, suite)
                );
            """)

    def receipt(self, project, revision, binding, suite, report=None):
        with closing(connect(self.path)) as db, db:
            where = (project,revision,binding,suite)
            if report is not None:
                db.execute("INSERT OR REPLACE INTO receipts VALUES (?,?,?,?,?)", (*where,encode(report)))
                return report
            row = db.execute("SELECT result FROM receipts WHERE project=? AND rev=? AND binding=? AND suite=?",where).fetchone()
            return json.loads(row["result"]) if row else None

    def get(self, project, read_build=False):
        with closing(connect(self.path)) as db:
            row = db.execute("SELECT active, previous FROM pointers WHERE project=?",(project,)).fetchone()
            active = json.loads(row["active"]) if row and row["active"] else None
            previous = json.loads(row["previous"]) if row and row["previous"] else None
            data = None
            if active and read_build:
                build = db.execute("SELECT source,catalog FROM builds WHERE id=?",(active["revision"],)).fetchone()
                if not build or digest(build["source"],build["catalog"]) != active["revision"]:
                    raise LabError(500,"snapshot_invalid")
                data = (build["source"],build["catalog"])
        return active, previous, data

    def transition(self, project, action, content=None, binding="fixture", suite=""):
        with closing(connect(self.path)) as db, db:
            db.execute("BEGIN IMMEDIATE")
            row = db.execute("SELECT active,previous FROM pointers WHERE project=?",(project,)).fetchone()
            active = json.loads(row["active"]) if row and row["active"] else None
            previous = json.loads(row["previous"]) if row and row["previous"] else None
            if action == "deploy":
                if active and active["fault"]:
                    raise LabError(409,"rollback_drill_first")
                rev = digest(*content)
                receipt = db.execute("SELECT result FROM receipts WHERE project=? AND rev=? AND binding=? AND suite=?",
                                     (project,rev,binding,suite)).fetchone()
                if not receipt or json.loads(receipt["result"])["passed"] is not True:
                    raise LabError(409,"holdout_required")
                tag = rev[:12] + "-" + binding[:8]
                if active and active["tag"] == tag:
                    return active, previous
                db.execute("INSERT OR IGNORE INTO builds VALUES (?,?,?)",(rev,*content))
                active, previous = {"tag":tag,"revision":rev,"binding":binding,"fault":None}, active
            elif action == "incident":
                if not active or active["fault"]:
                    raise LabError(409,"healthy_release_required")
                active, previous = {**active,"tag":active["tag"]+"-drill","fault":DRILLS[project]}, active
            elif action == "rollback":
                if not previous:
                    raise LabError(409,"previous_release_required")
                active, previous = previous, None if active["fault"] else active
            db.execute("INSERT OR REPLACE INTO pointers VALUES (?,?,?)",(project,encode(active),encode(previous)))
            return active, previous


class Ledger:
    def __init__(self, root, mode):
        self.path = root/".studio"/f"drafts-{mode}.sqlite"
        with closing(connect(self.path)) as db, db:
            db.execute("""CREATE TABLE IF NOT EXISTS drafts (
                draft_id TEXT PRIMARY KEY, warehouse TEXT, intent TEXT, sku TEXT, quantity INTEGER,
                total_cents INTEGER, budget INTEGER, status TEXT, UNIQUE(warehouse,intent))""")

    def get(self, warehouse, intent):
        with closing(connect(self.path)) as db:
            row = db.execute("SELECT * FROM drafts WHERE warehouse=? AND intent=?",(warehouse,intent)).fetchone()
            return dict(row) if row else None

    def save(self, warehouse, intent, sku, budget, quote):
        with closing(connect(self.path)) as db, db:
            db.execute("""INSERT INTO drafts VALUES (?,?,?,?,?,?,?,'pending_approval')
                        ON CONFLICT (warehouse,intent) DO NOTHING""",
                       (uuid4().hex[:16],warehouse,intent,sku,quote["quantity"],quote["total_cents"],budget))
            row = dict(db.execute("SELECT * FROM drafts WHERE warehouse=? AND intent=?",(warehouse,intent)).fetchone())
            if row["sku"] != sku or row["budget"] != budget:
                raise LabError(409,"intent_conflict")
            return row

    def transition(self, warehouse, intent, next_state):
        with closing(connect(self.path)) as db, db:
            db.execute("UPDATE drafts SET status=? WHERE warehouse=? AND intent=? AND status='pending_approval'",
                       (next_state,warehouse,intent))
            result = db.execute("SELECT * FROM drafts WHERE warehouse=? AND intent=?",(warehouse,intent)).fetchone()
            if not result:
                raise LabError(404,"draft_not_found")
            if result["status"] != next_state:
                raise LabError(409,"draft_already_closed")
            return dict(result)


class RequestContext:
    warehouse = "east"

    def __init__(self, catalog, fault, binding, config, ledger):
        self.catalog, self.fault, self.binding, self.config = catalog, fault, binding, config
        self.ledger = ledger
        self.steps = []

    def note(self, name, **fields):
        self.steps.append({"name":name, **fields})

    def ask(self, task, payload):
        start = monotonic()
        try:
            result, usage = infer(self.binding,self.config,task,payload,self.fault)
        except ModelError as exc:
            self.note("model", task=task, status=exc.code, ms=elapsed(start))
            raise
        self.note("model", task=task, status="ok", ms=elapsed(start), **usage)
        return result

    def stock(self, sku):
        item = self.catalog["stock"].get(sku)
        self.note("lookup_stock", status="ok" if item else "miss", sku=sku)
        return {"on_hand":item["on_hand"],"target":item["target"]} if item else None

    def quote(self, sku, stock):
        item = self.catalog["stock"][sku]
        for attempt in (1,2):
            if self.fault == "vendor_timeout" or (self.fault == "vendor_flaky" and attempt == 1):
                self.note("quote_vendor", status="timeout", attempt=attempt)
                if attempt == 1:
                    sleep(.035)
                    continue
                raise LabError(503,"vendor_timeout")
            quantity = max(0,stock["target"]-stock["on_hand"])
            self.note("quote_vendor", status="ok", attempt=attempt)
            return {"quantity":quantity,"total_cents":quantity*item["unit_cents"],"vendor":item["vendor"]}

    def draft(self, intent, expected_sku, budget, mode):
        row = self.ledger.get(self.warehouse,intent)
        if row and (row["sku"] != expected_sku or row["budget"] != budget or mode != "draft"):
            raise LabError(409,"intent_conflict")
        return row

    def save_draft(self, intent, sku, budget, quote):
        row = self.ledger.save(self.warehouse,intent,sku,budget,quote)
        self.note("save_draft", status=row["status"], draft_id=row["draft_id"])
        return row


def elapsed(start):
    return round(1000 * (monotonic() - start), 2)


def intent_of(value):
    if not isinstance(value,str) or not INTENT.fullmatch(value):
        raise LabError(422,"intent_format")
    return value


def bounded_text(data, key, limit):
    value = data.get(key)
    if not isinstance(value,str) or not value.strip() or len(value) > limit:
        raise LabError(422,key+"_format")
    return value.strip()


def request_data(project, data):
    if not isinstance(data,dict):
        raise LabError(422,"object_required")
    if project == "rag":
        version = data.get("version")
        if version not in ("v1","v2"):
            raise LabError(422,"unknown_version")
        return {"version":version,"question":bounded_text(data,"question",600)}
    if project == "extract":
        return {"text":bounded_text(data,"text",2700)}
    sku, warehouse = bounded_text(data,"sku",24), bounded_text(data,"warehouse",32)
    mode, budget = data.get("mode"), data.get("confirm_budget_cents")
    if mode not in ("inspect","draft") or type(budget) is not int or not 0 <= budget <= 5000000:
        raise LabError(422,"mode_or_budget")
    return {"sku":sku,"warehouse":warehouse,"intent":intent_of(data.get("intent")),
            "mode":mode,"confirm_budget_cents":budget}


class Service:
    def __init__(self, root, mode, project, config):
        self.root, self.mode, self.only, self.config = root, mode, project, config
        self.releases = Releases(root) if mode == "stage" else None
        self.ledger = Ledger(root,mode)
        self.history = OrderedDict()
        self.cache = {}
        self.lock = Lock()

    def current(self, project, requested=None):
        if self.mode == "stage":
            active, previous, data = self.releases.get(project,read_build=True)
            if not active:
                raise LabError(503,"stage_empty")
            return active, previous, data
        data = files_for(self.root,project)
        rev = digest(*data)
        binding = requested if self.mode == "dev" and requested else (self.config or {}).get("binding","fixture")
        if binding != "fixture" and not BINDING.fullmatch(binding):
            raise LabError(422,"invalid_model_binding")
        return {"tag":rev[:12]+"-"+binding[:8],"revision":rev,"binding":binding,"fault":None}, None, data

    def component(self, project, rev, content):
        with self.lock:
            cached = self.cache.get(project)
            if cached and cached[0] == rev:
                return cached[1]
            namespace = {"__name__":"studio_component_"+project}
            exec(compile(content,"studio_"+project+".py","exec"),namespace)
            self.cache[project] = (rev,namespace["run"])
            return namespace["run"]

    def record(self, trace):
        with self.lock:
            self.history[trace["request_id"]] = trace
            if len(self.history) > 240:
                self.history.popitem(last=False)
        print(encode(trace), flush=True)

    def metrics(self, project):
        with self.lock:
            rows = [row for row in self.history.values() if row["project"] == project]
        durations = sorted(row["ms"] for row in rows)
        return {"requests":len(rows),"p95_ms":durations[ceil(.95*len(rows))-1] if rows else None,
                "http_5xx":sum(row["http"]>=500 for row in rows),
                "outcomes":dict(Counter(row["outcome"] for row in rows)),
                "releases":dict(Counter(row["release"] for row in rows))}


def handler(service):
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def send_json(self, status, result, request_id):
            raw = encode(result).encode()
            self.send_response(status)
            self.send_header("Content-Type","application/json; charset=utf-8")
            self.send_header("Content-Length",str(len(raw)))
            self.send_header("Cache-Control","no-store")
            self.send_header("X-Request-Id",request_id)
            if result.get("release"):
                self.send_header("X-Lab-Release",result["release"])
            self.end_headers()
            try:
                self.wfile.write(raw)
            except (BrokenPipeError, ConnectionResetError):
                pass

        def body(self):
            try:
                size = int(self.headers.get("Content-Length","0"))
                if not 0 < size <= MAX_BODY:
                    raise LabError(413,"body_size")
                if self.headers.get_content_type() != "application/json":
                    raise LabError(415,"json_required")
                return json.loads(self.rfile.read(size))
            except (ValueError,UnicodeError):
                raise LabError(400,"invalid_json") from None

        def do_GET(self):
            self.dispatch()

        def do_POST(self):
            self.dispatch()

        def dispatch(self):
            request_id = uuid4().hex
            start = monotonic()
            project = None
            endpoint = None
            ctx = None
            active = None
            try:
                url = urlsplit(self.path)
                if self.command == "GET" and url.path == "/health":
                    self.send_json(200,{"status":"ready","environment":service.mode},request_id)
                    return
                parts = url.path.split("/")
                if len(parts) != 3 or parts[1] not in PROJECTS or (service.only and parts[1] != service.only):
                    raise LabError(404,"route_unknown")
                _, project, endpoint = parts
                query = parse_qs(url.query)
                binding = self.headers.get("X-Lab-Model")
                if self.command == "GET" and endpoint == "metrics":
                    self.send_json(200,service.metrics(project),request_id)
                    return
                if self.command == "GET" and endpoint == "trace":
                    with service.lock:
                        trace = service.history.get(query.get("request_id",[""])[0])
                    if not trace or trace["project"] != project:
                        raise LabError(404,"trace_not_found")
                    self.send_json(200,trace,request_id)
                    return
                active, previous, content = service.current(project,binding)
                if self.command == "GET" and endpoint == "health":
                    self.send_json(200,{"status":"ready","environment":service.mode,"active":active,"previous":previous},request_id)
                    return
                expected = self.headers.get("X-Lab-Revision")
                if expected and expected != active["revision"]:
                    raise LabError(409,"version_changed")
                if self.command == "POST" and endpoint == "run":
                    data = request_data(project,self.body())
                    fault = active["fault"]
                    if service.mode == "dev":
                        fault = self.headers.get("X-Lab-Fault") or None
                        if fault is not None and fault not in FAULTS:
                            raise LabError(422,"unknown_fault")
                    catalog = json.loads(content[1])
                    if project == "rag" and fault == "stale_index":
                        catalog["docs"] = [row for row in catalog["docs"] if row["version"] != "v2"]
                    ctx = RequestContext(catalog,fault,active["binding"],service.config,service.ledger)
                    method = service.component(project,active["revision"],content[0])
                    result = method(data,ctx)
                    if not isinstance(result,dict) or not isinstance(result.get("outcome"),str):
                        raise LabError(500,"learner_contract")
                    status = 202 if result["outcome"] == "pending_check" else 200
                elif project == "agent" and self.command == "GET" and endpoint == "draft":
                    key = intent_of(query.get("intent",[None])[0])
                    draft = service.ledger.get(RequestContext.warehouse,key)
                    if not draft:
                        raise LabError(404,"draft_not_found")
                    status, result = 200, {"outcome":draft["status"],"draft":draft}
                elif project == "agent" and self.command == "POST" and endpoint in ("approve","cancel"):
                    body = self.body()
                    if not isinstance(body,dict) or body.get("confirmed") is not True:
                        raise LabError(422,"confirmation_required")
                    key = intent_of(body.get("intent"))
                    target = "approved" if endpoint == "approve" else "cancelled"
                    draft = service.ledger.transition(RequestContext.warehouse,key,target)
                    status, result = 200, {"outcome":draft["status"],"draft":draft}
                else:
                    raise LabError(404,"route_unknown")
            except LabError as exc:
                status = exc.status
                kind = "degraded" if status == 503 else "error" if status >= 500 else "invalid"
                result = {"outcome":kind,"reason":exc.code}
            except ModelError as exc:
                status, result = 503, {"outcome":"degraded","reason":exc.code}
            except SyntaxError as exc:
                status, result = 500, {"outcome":"error","reason":"learner_syntax","line":exc.lineno}
            except Exception as exc:
                status, result = 500, {"outcome":"error","reason":"learner_runtime","type":type(exc).__name__}
            tag = active["tag"] if active else None
            if project and endpoint in {"run","draft","approve","cancel"}:
                trace = {"request_id":request_id,"project":project,"environment":service.mode,
                         "endpoint":endpoint,"release":tag,"binding":active["binding"] if active else None,
                         "fault":ctx.fault if ctx else None,"ms":elapsed(start),"http":status,
                         "outcome":result["outcome"],"reason":result.get("reason"),"steps":ctx.steps if ctx else []}
                service.record(trace)
            self.send_json(status,{**result,"request_id":request_id,"release":tag},request_id)

    return Handler


class LabHTTPServer(ThreadingHTTPServer):
    def server_bind(self):
        # Unkernel has loopback and no guest DNS resolver.
        TCPServer.server_bind(self)
        self.server_name, self.server_port = self.server_address[:2]


def make_server(host, port, root=ROOT, mode="dev", project=None, config=None):
    service = Service(root,mode,project,config)
    return LabHTTPServer((host,port),handler(service))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port",type=int,default=DEV_PORT)
    parser.add_argument("--bind",default="127.0.0.1",choices=["127.0.0.1","0.0.0.0"])
    parser.add_argument("--mode",choices=["dev","stage","service"],default="dev")
    parser.add_argument("--project",choices=PROJECTS)
    parser.add_argument("--root",type=Path,default=ROOT)
    args = parser.parse_args()
    with make_server(args.bind,args.port,args.root,args.mode,args.project,native_config()) as server:
        print(f"READY {args.bind}:{server.server_port} {args.mode}",flush=True)
        server.serve_forever()


if __name__ == "__main__":
    main()
