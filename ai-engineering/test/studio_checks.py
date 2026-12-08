"""Exercise the project lifecycle with real HTTP, model authentication and SQLite."""

from contextlib import contextmanager, redirect_stdout
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import io
import json
import os
from pathlib import Path
import shutil
import sys
from tempfile import TemporaryDirectory
from threading import Thread
import unittest
from unittest.mock import patch
from zipfile import ZipFile
from base64 import b64decode

SOURCE = Path(__file__).resolve().parents[1]/"web"/"practicum"
sys.path.insert(0,str(SOURCE))
from studio_model import fixture_call, native_config
from studio_server import PROJECTS, LabError, Releases, files_for, make_server
from studio_tools import body, exchange, export_sources, grade, read_suite, smoke
from lbb_fsdl import run as run_fsdl


@contextmanager
def running(server):
    thread = Thread(target=server.serve_forever,daemon=True,kwargs={"poll_interval":.02})
    thread.start()
    try:
        yield server.server_port
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=2)


class ProtocolModel(BaseHTTPRequestHandler):
    def log_message(self,*args):
        pass

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin","*")
        self.send_header("Access-Control-Allow-Headers","authorization, content-type")
        self.send_header("Access-Control-Allow-Methods","POST")
        self.end_headers()

    def do_POST(self):
        self.server.calls += 1
        if self.path != "/v1/chat/completions" or self.headers.get("Authorization") != "Bearer fixture-gateway-key":
            self.send_response(401)
            self.send_header("Access-Control-Allow-Origin","*")
            self.end_headers()
            return
        request = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        payload = json.loads(request["messages"][-1]["content"]) if request["messages"][-1]["content"].startswith("{") else {}
        task = next((key for match,key in (("passages","rag"),("allowed","agent"),("text","extract")) if match in payload),"probe")
        value = fixture_call(task,payload)
        response = {"choices":[{"finish_reason":"stop","message":{"content":json.dumps(value)}}],
                    "usage":{"prompt_tokens":21,"completion_tokens":13}}
        raw=json.dumps(response).encode()
        self.send_response(200)
        self.send_header("Content-Type","application/json")
        self.send_header("Access-Control-Allow-Origin","*")
        self.send_header("Content-Length",str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)


class Studio(unittest.TestCase):
    def test_fsdl_approval_needs_more_than_validation_accuracy(self):
        with TemporaryDirectory() as folder:
            root = Path(folder)
            early = run_fsdl(root/"early", 1)
            trained = run_fsdl(root/"trained", 100)
            self.assertEqual(early["dataset_sha256"], trained["dataset_sha256"])
            self.assertEqual(early["gate"]["validation_accuracy"], trained["gate"]["validation_accuracy"])
            self.assertFalse(early["gate"]["allowed"])
            self.assertFalse(early["actual_local_http"])
            self.assertFalse((root/"early"/"candidate").exists())
            self.assertTrue(trained["passed"] and trained["actual_local_http"])
            checks = {entry["case"]:entry for entry in trained["http_checks"]}
            self.assertEqual(checks["candidate_test"]["correct"], 16)
            self.assertTrue(checks["bad_model_hash"]["rejected"])
            self.assertTrue(checks["rollback"]["same_response_as_baseline"])

    def test_all_projects_gate_publish_drill_and_restore(self):
        with TemporaryDirectory() as folder, redirect_stdout(io.StringIO()):
            root = Path(folder)/"course"
            shutil.copytree(SOURCE,root,ignore=shutil.ignore_patterns(".studio","__pycache__","*.sqlite"))
            releases = Releases(root)
            with running(make_server("127.0.0.1",0,root)) as dev, running(make_server("127.0.0.1",0,root,"stage")) as stage:
                for project in PROJECTS:
                    with self.subTest(project=project):
                        _, suite = read_suite(root,project)
                        with self.assertRaisesRegex(LabError,"holdout_required"):
                            releases.transition(project,"deploy",files_for(root,project),"fixture",suite)
                        self.assertFalse(grade(root,project,"public","fixture",dev)["passed"])
                        shutil.copyfile(root/f"studio_solution_{project}.py",root/f"studio_{project}.py")
                        self.assertTrue(grade(root,project,"public","fixture",dev)["passed"])
                        held = grade(root,project,"holdout","fixture",dev)
                        self.assertEqual(len(held["rows"]),8)
                        self.assertTrue(held["passed"],[row for row in held["rows"] if not row["passed"]])
                        with self.assertRaisesRegex(LabError,"holdout_required"):
                            releases.transition(project,"deploy",files_for(root,project),"a"*32,suite)
                        active,_ = releases.transition(project,"deploy",files_for(root,project),"fixture",suite)
                        raw = root/f"studio_{project}.py"
                        raw.write_text("def run(data,ctx):\n    return {'outcome':'broken'}\n")
                        with self.assertRaisesRegex(LabError,"holdout_required"):
                            releases.transition(project,"deploy",files_for(root,project),"fixture",suite)
                        initial = smoke(root,project,stage,"fixture")
                        self.assertTrue(initial["smoke"]["passed"])
                        self.assertEqual(body(initial)["release"],active["tag"])
                        broken,_ = releases.transition(project,"incident")
                        failed = smoke(root,project,stage,"fixture")
                        self.assertFalse(failed["smoke"]["passed"])
                        trace = body(exchange(stage,f"/{project}/trace?request_id="+body(failed)["request_id"]))
                        self.assertEqual(trace["fault"],broken["fault"])
                        releases.transition(project,"rollback")
                        self.assertTrue(smoke(root,project,stage,"fixture")["smoke"]["passed"])
                        self.assertEqual(body(exchange(stage,f"/{project}/metrics"))["requests"],3)
                        export = export_sources(root,project)
                        with ZipFile(io.BytesIO(b64decode(export["base64"]))) as zip:
                            self.assertIn(f"studio_{project}.py",zip.namelist())
                            self.assertIn(project.encode(),zip.read("Dockerfile"))
                            self.assertFalse(any(b"fixture-gateway-key" in zip.read(name) for name in zip.namelist()))

    def test_native_model_through_chat_completions(self):
        model = ThreadingHTTPServer(("127.0.0.1",0),ProtocolModel)
        model.calls = 0
        with TemporaryDirectory() as folder, redirect_stdout(io.StringIO()), running(model) as port:
            root = Path(folder)/"course"
            shutil.copytree(SOURCE,root,ignore=shutil.ignore_patterns(".studio","__pycache__","*.sqlite"))
            with patch.dict(os.environ,{"AI_LAB_BASE_URL":f"http://127.0.0.1:{port}/v1",
                                        "AI_LAB_MODEL":"protocol-test","AI_LAB_API_KEY":"fixture-gateway-key"}):
                config = native_config()
            before = model.calls
            with running(make_server("127.0.0.1",0,root,mode="service",config=config)) as service:
                for project in PROJECTS:
                    shutil.copyfile(root/f"studio_solution_{project}.py",root/f"studio_{project}.py")
                    response = smoke(root,project,service,config["binding"])
                    self.assertTrue(response["smoke"]["passed"],response)
                    result = body(response)
                    trace = body(exchange(service,f"/{project}/trace?request_id="+result["request_id"]))
                    self.assertEqual(trace["binding"],config["binding"])
                    self.assertTrue(any(step.get("input_tokens")==21 for step in trace["steps"]))
                    self.assertNotIn(config["key"],json.dumps(trace))
            self.assertEqual(model.calls-before,5)


if __name__ == "__main__":
    unittest.main()
