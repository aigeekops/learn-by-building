"""Exercise the learner-facing CLI with empty, incorrect and correct submissions."""

import json
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest


SOURCE = Path(__file__).resolve().parents[1] / "web" / "practicum"
EXPECTED = {
    "role-map":dict(mix_pct=4.23,ci_pct=40.69,artifact="release"),
    "evaluate":dict(hit_pct=100,grounded_pct=75,refusal_pct=80,gate="release"),
    "portfolio":dict(improved=3,regressed="T20",delta_pp=25),
    "system-design":dict(rate_per_replica=7.5,replicas=6,generate_budget_ms=825),
    "take-home":dict(items="A+B+C+E+F",work_minutes=145,value=15),
    "offer-review":dict(mature=5,pending=2,screen_pct=60,offer_after_screen_pct=33.33),
    "day-30":dict(eligible=9,p95_ms=920,bad=3,spare=-1),
    "day-60":dict(adjusted_pp=4,high_risk_pp=-5,gate="hold"),
    "day-90":dict(switched="r12",verify_minutes=11,outcome="missed"),
    "next-role":dict(target="platform",coverage_pct=75,missing="ci"),
    "case-stories":dict(pilot_pp=15,control_pp=11,net_pp=4),
    "next-offer":dict(winner="tie",margin=0,crossover=3),
}


class Practicum(unittest.TestCase):
    def setUp(self):
        self.temporary = TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.workspace = Path(self.temporary.name) / "course"
        shutil.copytree(SOURCE,self.workspace,ignore=shutil.ignore_patterns("__pycache__","submission"))
        self.course = json.loads((self.workspace/"course.json").read_text(encoding="utf-8"))

    def command(self, *args):
        return subprocess.run([sys.executable,"-B","study.py",*args],cwd=self.workspace,
                              text=True,encoding="utf-8",capture_output=True,timeout=12)

    def receipt(self,id):
        run=self.command("check",id,"--json")
        self.assertTrue(run.stdout.startswith("AIEW_RECEIPT "), run.stderr or run.stdout)
        parsed=json.loads(run.stdout.removeprefix("AIEW_RECEIPT "))
        self.assertEqual(parsed["lesson"],id)
        self.assertEqual(run.returncode,0 if parsed["status"]=="passed" else 1)
        return parsed

    def test_every_lesson_demo_and_independent_task_are_runnable(self):
        self.assertEqual(len(self.course),20)
        for id in self.course:
            with self.subTest(id=id):
                for action in ("demo","brief"):
                    r=self.command(action,id)
                    self.assertEqual(r.returncode,0,r.stderr)
                    self.assertTrue(r.stdout.strip())
                self.assertNotEqual(self.command("demo",id).stdout,self.command("brief",id).stdout)

    def test_code_labs_fail_on_starter_and_accept_correct_artifacts(self):
        code=[id for id,lesson in self.course.items() if lesson["file"].endswith(".py")]
        self.assertEqual(len(code),8)
        for id in code:
            with self.subTest(id=id):
                initial=self.receipt(id)
                self.assertEqual(initial["status"],"failed")
                self.assertTrue(any(not row["ok"] for row in initial["checks"]))
        shutil.copyfile(self.workspace/"reference.py",self.workspace/"starter.py")
        shutil.copyfile(self.workspace/"solutions_engine.py",self.workspace/"learner.py")
        for id in code:
            with self.subTest(id=id):
                result=self.receipt(id)
                self.assertEqual(result["status"],"passed",result)
                self.assertTrue(result["digest"])
                self.assertGreaterEqual(len(result["checks"]),3)

    def test_independent_data_reports_require_correct_case_and_values(self):
        self.assertEqual(set(EXPECTED),{id for id,lesson in self.course.items() if lesson["fields"]})
        for id,data in EXPECTED.items():
            with self.subTest(id=id):
                self.assertEqual(self.receipt(id)["status"],"missing")
                self.assertEqual(self.command("init",id).returncode,0)
                file=self.workspace/self.course[id]["file"]
                template=json.loads(file.read_text(encoding="utf-8"))
                self.assertEqual(self.receipt(id)["status"],"failed")
                template["answers"]=data
                file.write_text(json.dumps(template),encoding="utf-8")
                self.assertEqual(self.command("init",id).returncode,0)
                passed=self.receipt(id)
                self.assertEqual(passed["status"],"passed",passed)
                file.write_text(json.dumps(dict(template,case="worked-example")),encoding="utf-8")
                self.assertEqual(self.receipt(id)["status"],"failed")

if __name__=="__main__":
    unittest.main()
