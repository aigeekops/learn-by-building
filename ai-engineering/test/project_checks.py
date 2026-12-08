"""End-to-end checks through real HTTP sockets and SQLite files."""

from contextlib import contextmanager, redirect_stdout
import io
import json
from pathlib import Path
import shutil
import sys
from tempfile import TemporaryDirectory
from threading import Thread
import unittest

SOURCE=Path(__file__).resolve().parents[1]/"web"/"practicum"
sys.path.insert(0,str(SOURCE))

from project_tools import Client, Q2, Release, benchmark, deploy, load_check, verify
from ticketserver import make_server


@contextmanager
def server(root,mode,policies=None):
    app=make_server(0,mode,root/(mode+".sqlite"),root=root,policies=policies)
    thread=Thread(target=app.serve_forever,daemon=True,kwargs={"poll_interval":.02})
    thread.start()
    try:
        yield Client(app.server_port)
    finally:
        app.shutdown()
        app.server_close()
        thread.join(timeout=2)


class Project(unittest.TestCase):
    def test_local_project_from_first_request_to_stage_and_rollback(self):
        with TemporaryDirectory() as tmp, redirect_stdout(io.StringIO()):
            root=Path(tmp)
            for name in ("project_app.py","project_complete.py","project_policy.json"):
                shutil.copy(SOURCE/name,root/name)
            release=Release(root)
            self.assertEqual(release.initialize()["tag"],"stable")
            with server(root,"dev") as dev, server(root,"stage") as stage:
                self.assertEqual(dev.request("/health")[0],200)
                built=dev.request("/health")[1]["build"]
                bad=dev.ask(Q2,"v2")
                self.assertEqual(bad[1]["citation"],"personal-refund@v1")
                self.assertEqual(dev.trace(bad)["build"],built)
                cases=("api","version-rag","model-contract","retry-draft","regression","latency","release","incident")
                initial={}
                for case in cases:
                    receipt=verify(dev,stage,case,root)
                    initial[case]=any(not check["ok"] for check in receipt["checks"])
                self.assertTrue(all(initial.values()),initial)
                self.assertFalse(deploy(dev,release)["published"])
                self.assertEqual(stage.request("/health")[1]["build"],"stable")
                shutil.copyfile(SOURCE/"project_complete.py",root/"project_app.py")
                (root/"project_policy.json").write_text(json.dumps({
                    "minimum_grounded_pct":80,"minimum_refusal_pct":100,"max_regressions":0}),encoding="utf-8")
                self.assertNotEqual(dev.request("/health")[1]["build"],built)
                for case in cases[:6]:
                    receipt=verify(dev,stage,case,root)
                    self.assertTrue(all(check["ok"] for check in receipt["checks"]),(case,receipt))
                held=benchmark(dev)
                self.assertEqual((held["grounded"],held["refusal"],held["invalid"],held["regressions"]),([6,6],[3,3],[1,1],[]))
                workload=load_check(dev)
                self.assertEqual(workload["requests"],12)
                self.assertEqual(workload["server_errors"],0)
                self.assertLessEqual(workload["p50_ms"],workload["p95_ms"])
                candidate=deploy(dev,release)
                self.assertTrue(candidate["published"],candidate)
                self.assertEqual(stage.request("/health")[1]["sha256"],candidate["sha256"])
                self.assertTrue(all(row["ok"] for row in verify(dev,stage,"release",root)["checks"]))
                release.inject()
                self.assertEqual(stage.ask(Q2,"v2")[1]["citation"],"personal-refund@v1")
                release.rollback()
                self.assertEqual(stage.ask(Q2,"v2")[1]["citation"],"personal-refund@v2")
                self.assertTrue(all(row["ok"] for row in verify(dev,stage,"incident",root)["checks"]))
            with server(root,"dev",SOURCE/"data/custom-kb.json") as custom:
                self.assertEqual(custom.request("/health")[1]["policies"],1)
                self.assertEqual(custom.ask(Q2,"v2")[1]["citation"],"own-refund-policy-v2")


if __name__=="__main__":
    unittest.main()
