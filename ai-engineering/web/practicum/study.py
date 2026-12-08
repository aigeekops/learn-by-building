"""Run lesson demonstrations, prepare a submission and verify observable evidence."""

import argparse
from contextlib import closing
from hashlib import sha256
import importlib
import json
from math import isclose, isfinite
from pathlib import Path
import sqlite3
import sys
from tempfile import TemporaryDirectory

from analysis_checks import CALCULATE
from common import Hit, KeyConflict, canonical_json, load_fixture, load_passages, open_ledger
from engineering_checks import CHECKS, Provider, check, draft_cases, paragraph
from evaluate import evaluate, summarize
import baseline
import reference
import solutions_engine as solution

ROOT = Path(__file__).resolve().parent
COURSE = json.loads((ROOT / "course.json").read_text(encoding="utf-8"))
SCENARIOS = json.loads((ROOT / "data/scenarios.json").read_text(encoding="utf-8"))
REVISION = "workbench-2026-12-08-course"


def demos(lesson):
    if lesson == "foundations-code":
        rows = [{"id":"A","title":"pip cache","text":"cache pip"},
                {"id":"B","title":"pip","text":"cache"},{"id":"C","title":"cache","text":"pip"}]
        return {"query":"ＰＩＰ pip CACHE","k":2,"ranked":solution.rank_titles("ＰＩＰ pip CACHE",rows,2),
                "reversed":solution.rank_titles("pip cache",rows[::-1],2)}
    if lesson == "foundations-data":
        with closing(sqlite3.connect(":memory:")) as conn:
            conn.execute("CREATE TABLE paragraphs (version TEXT, document TEXT, segment TEXT, revision INT, body TEXT, PRIMARY KEY(version,document,segment))")
            solution.import_revision(conn,[("v1","faq","p1",3,"latest"),("v2","faq","p1",1,"separate")])
            solution.import_revision(conn,[("v1","faq","p1",2,"stale")])
            try:
                solution.import_revision(conn,[("v1","faq","p2",1,"rollback"),("v1","","p1",1,"invalid")])
            except ValueError:
                pass
            return {"after_retry_and_rollback":conn.execute("SELECT * FROM paragraphs ORDER BY version,segment").fetchall()}
    if lesson == "model-api":
        send = Provider([(185,TimeoutError()),(10,{"category":"billing","score":0.9})])
        reply=solution.classify_with_budget(send.send,send.now,300)
        return {"sent_timeout_ms":send.attempts,"total_ms":send.elapsed-1000,"result":reply}
    if lesson == "search-index":
        docs = [paragraph("A","a"),paragraph("B","a a"),paragraph("C","b b b")]
        return [{"source":x.passage.source,"score":round(x.score,6)}
                for x in reference.retrieve("a","v3",docs)]
    if lesson == "grounded-answers":
        q="团队套餐可以导出哪些文件？"
        past=paragraph("export@v2","允许导出 CSV。","v2")
        fresh=paragraph("export@v3","允许导出 TSV。")
        result=reference.answer(q,"v3",[Hit(past,4),Hit(fresh,2)])
        return {"candidates":[past.source,fresh.source],"claim":result.claim,"source":result.source}
    if lesson == "retrieval-test":
        return solution.retrieval_metrics([{"gold":["A","B"],"ranked":["X","B","B","A"]}],3)
    if lesson == "tool-loop":
        params={"version":"v3","question":"可以用 TSV 导出吗？"}
        with TemporaryDirectory() as tmp:
            db=Path(tmp)/"demo.sqlite"
            with closing(open_ledger(db)) as conn:
                original=reference.create_draft(conn,"req-1",params)
            with closing(open_ledger(db)) as conn:
                replay=reference.create_draft(conn,"req-1",params)
                try:
                    reference.create_draft(conn,"req-1",dict(params,version="v4"))
                except KeyConflict as exc:
                    conflict=str(exc)
                return {"first_id":original.id,"replay_id":replay.id,"created":replay.created,
                        "conflict":conflict,"rows":conn.execute("SELECT COUNT(*) FROM drafts").fetchone()[0]}
    if lesson == "release-ci":
        report={"phase":"canary","digest":"same","expected_digest":"same","rollback_ok":True,
                "smoke_ok":True,"sample":300,"errors":3}
        return {"3/300_canary":solution.release_decision(report),
                "4/300_canary":solution.release_decision(dict(report,errors=4)),
                "4/300_live":solution.release_decision(dict(report,phase="live",errors=4))}
    case=SCENARIOS[lesson]["demo"]
    return {"input":case,"computed":CALCULATE[lesson](case)}


def template(lesson):
    return {"case":SCENARIOS[lesson]["work"]["case"],"answers":dict.fromkeys(COURSE[lesson]["fields"])}


def scoring(lesson, artifact):
    if lesson in CHECKS:
        engine=importlib.import_module("starter" if artifact.name=="starter.py" else "learner")
        return CHECKS[lesson](engine)
    task=SCENARIOS[lesson]["work"]
    expected=CALCULATE[lesson](task)
    submitted=json.loads(artifact.read_text(encoding="utf-8"))
    if not isinstance(submitted,dict) or submitted.get("case")!=task["case"] or not isinstance(submitted.get("answers"),dict):
        return [check("题号与本课独立样本一致，answers 是 JSON 对象", False)]
    answers=submitted["answers"]
    rows=[check("交付文件的题号和字段完整",set(answers)==set(expected))]
    for key, description in COURSE[lesson]["fields"].items():
        sample, actual=expected[key],answers.get(key)
        if isinstance(sample,(int,float)):
            # Two decimal places are sufficient for the published case rates.
            matched=type(actual) in (int,float) and isfinite(actual) and isclose(actual,sample,abs_tol=.00501,rel_tol=0)
        else:
            matched=actual==sample
        hints=COURSE[lesson]["hints"]
        followup=hints[-1] if key in {"gate","artifact","winner","outcome"} else hints[0]
        hint="当前值 "+json.dumps(actual,ensure_ascii=False)[:130]+"。"+followup
        rows.append(check(description,matched,hint))
    return rows


def grade(lesson):
    path=ROOT/COURSE[lesson]["file"]
    response={"lesson":lesson,"artifact":COURSE[lesson]["file"],"revision":REVISION,"status":"failed","checks":[],"digest":None}
    if not path.is_file():
        response.update(status="missing",checks=[check("需要先创建并填写 "+COURSE[lesson]["file"],False)])
        return response
    try:
        data=path.read_bytes()
        response["digest"]=sha256(data).hexdigest()
        response["checks"]=scoring(lesson,path)
        if response["checks"] and all(row["ok"] for row in response["checks"]):
            response["status"]="passed"
    except (OSError, ValueError, TypeError, KeyError, AttributeError, SyntaxError, sqlite3.Error, RuntimeError, StopIteration) as exc:
        response["checks"]=[check(type(exc).__name__+" · "+str(exc)[:350],False)]
    return response


def pretty(content):
    print(json.dumps(content, ensure_ascii=False, indent=2))


def project_report():
    """Replay both implementations on identical examples and inspect a real write retry."""
    engine=importlib.import_module("starter")
    policies=load_passages()
    holdout=load_fixture("holdout")
    baseline_rows=evaluate(baseline,policies,holdout,3)
    current_rows=evaluate(engine,policies,holdout,3)
    raw=summarize(current_rows)
    gates=[
        check("六道可答题至少五道有据答对", raw["grounded"][0]>=5),
        check("四道资料不足题全部正确拒答", raw["refusal"][0]==4),
    ]
    gates.extend(draft_cases(engine))
    report=dict(revision=REVISION, split="holdout",k=3,
                starter_sha256=sha256((ROOT/"starter.py").read_bytes()).hexdigest(),
                baseline=summarize(baseline_rows),candidate=raw, checks=gates,
                cases=[{"id":now[0]["id"],"before":old[4],"after":now[4],
                        "retrieved":[h.passage.source for h in now[1]],"citation":now[2].source}
                       for old,now in zip(baseline_rows,current_rows)])
    return report


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action",choices=("demo","brief","init","check","list","project"))
    parser.add_argument("lesson",choices=COURSE,nargs="?")
    parser.add_argument("--json",action="store_true",help="Emit a structured local verification receipt")
    args=parser.parse_args()
    if args.action=="list":
        for key, lesson in COURSE.items():
            print(key, lesson["title"], lesson["file"], sep="  ")
        return 0
    if args.action=="project":
        report=project_report();pretty(report)
        return 0 if all(row["ok"] for row in report["checks"]) else 1
    if args.lesson is None:
        parser.error("请提供课名，可先用 python3 study.py list 查看")
    lesson=COURSE[args.lesson]
    if args.action=="demo":
        print("示范 · "+lesson["title"])
        pretty(demos(args.lesson))
    elif args.action=="brief":
        print(lesson["task"])
        for step in lesson["contract"]:
            print(" - "+step)
        if args.lesson in SCENARIOS:
            print("\n独立样本\n")
            pretty(SCENARIOS[args.lesson]["work"])
            print("\n交付项\n")
            pretty(lesson["fields"])
        print("\n交付文件 "+lesson["file"])
    elif args.action=="init":
        if args.lesson not in SCENARIOS:
            print("请编辑现有文件 "+lesson["file"])
            return 0
        path=ROOT/lesson["file"]
        path.parent.mkdir(exist_ok=True)
        try:
            with path.open("x",encoding="utf-8") as file:
                json.dump(template(args.lesson),file,ensure_ascii=False,indent=2)
                file.write("\n")
            print("已创建 "+lesson["file"])
        except FileExistsError:
            print("已保留现有 "+lesson["file"])
    else:
        report=grade(args.lesson)
        if args.json:
            print("AIEW_RECEIPT "+canonical_json(report))
        else:
            for row in report["checks"]:
                print(("OK    " if row["ok"] else "RETRY ")+row["rule"])
                if row.get("detail"):
                    print("      "+row["detail"])
            print("通过" if report["status"]=="passed" else "需要修订", report["artifact"])
        return 0 if report["status"]=="passed" else 1
    return 0


if __name__=="__main__":
    sys.exit(main())
