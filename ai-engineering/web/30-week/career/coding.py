"""在临时副本中复现问题并验证候选补丁。原始练习文件始终只读。"""
import argparse
import difflib
import json
from pathlib import Path
import subprocess
import sys
import tempfile

FIXTURE = Path(__file__).resolve().parent / "fixture"
EXPECTED = [False, True, True, False, False]
MINUTES = [539, 540, 1079, 1080, 1081]


def run_checks(folder):
    # 只执行随课提供的练习副本及固定候选。临时目录不提供系统级隔离。
    code = "import json; print(json.dumps([is_open(m) for m in " + repr(MINUTES) + "]))"
    script = (folder / "hours.py").read_text(encoding="utf-8") + "\n" + code
    proc = subprocess.run([sys.executable, "-IS", "-"], input=script, cwd=folder,
                          capture_output=True, text=True, check=True, timeout=5)
    actual = json.loads(proc.stdout)
    return [{"minute": t, "expected": y, "actual": a}
            for t, y, a in zip(MINUTES, EXPECTED, actual) if a is not y]


def verify(choice="close"):
    original = (FIXTURE / "hours.py").read_text(encoding="utf-8")
    # 候选由练习预先定义。模型或用户只能选择候选名称。
    changes = {"close": ("minute <= 1080", "minute < 1080"),
               "open": ("540 <= minute", "540 < minute")}
    old, new = changes[choice]
    if original.count(old) != 1:
        raise ValueError("请核对练习文件版本")
    candidate = original.replace(old, new)
    diff = "".join(difflib.unified_diff(original.splitlines(True), candidate.splitlines(True),
                                        fromfile="a/hours.py", tofile="b/hours.py"))
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "hours.py"
        path.write_text(original, encoding="utf-8")
        before = run_checks(path.parent)
        path.write_text(candidate, encoding="utf-8")
        after = run_checks(path.parent)
    return {"issue": (FIXTURE / "ISSUE.md").read_text(encoding="utf-8").strip(),
            "before": before, "diff": diff, "after": after,
            "tests": len(MINUTES), "ready_for_review": bool(before) and not after}


def repair(model):
    prompt = ('只根据需求、代码和失败记录，在两个预审候选中选择一个。'
              'open 表示去掉早上的等号，close 表示去掉晚上的等号。'
              '只返回 JSON 对象，字段 choice 的值为 open 或 close。')
    evidence = {"issue": (FIXTURE / "ISSUE.md").read_text(encoding="utf-8"),
                "code": (FIXTURE / "hours.py").read_text(encoding="utf-8"), "attempts": []}
    for _ in range(2):
        proposal, usage = model.chat(prompt, evidence)
        if not isinstance(proposal, dict) or proposal.get("choice") not in ("open", "close"):
            raise ValueError("只接受已审查的候选名称")
        result = verify(proposal["choice"])
        evidence["attempts"].append({"choice": proposal["choice"], "failed": result["after"],
                                     "usage": usage})
        if result["ready_for_review"]:
            break
    return {**result, "attempts": evidence["attempts"]}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    options = parser.add_mutually_exclusive_group()
    options.add_argument("--choice", choices=("open", "close"), default="close")
    options.add_argument("--live", action="store_true", help="让配置的模型在两个候选中选择")
    args = parser.parse_args()
    if args.live:
        from model import Model
        result = repair(Model())
        print("模型选择记录", result["attempts"])
    else:
        result = verify(args.choice)
    print(result["issue"])
    print("修改前失败", result["before"])
    print(result["diff"])
    print("修改后失败", result["after"])
    print("可以送审" if result["ready_for_review"] else "仍有失败，退回修订")
