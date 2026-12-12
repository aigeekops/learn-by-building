"""Run a repeatable offline evaluation on bundled or privately prepared task sets."""
import argparse
from contextlib import closing
import json
from math import ceil
from pathlib import Path
from statistics import median
from tempfile import TemporaryDirectory
from time import perf_counter

import editorial
import support


def evaluate(dataset, repeat=1):
    if not 1 <= repeat <= 100:
        raise ValueError("重复次数必须在 1–100 之间")
    if len(dataset["cases"]) < 1 or not dataset["sources"]:
        raise ValueError("需要问题和材料")
    if len({row["id"] for row in dataset["sources"]}) != len(dataset["sources"]):
        raise ValueError("重复材料编号")
    refs = {row["id"] + "@1" for row in dataset["sources"]}
    rows = []
    durations = []
    with TemporaryDirectory() as directory:
        path = Path(directory) / "runs.db"
        for i, case in enumerate(dataset["cases"]):
            if case["want"] is not None and case["want"] not in refs:
                raise ValueError("期望编号不在材料中")
            for j in range(repeat):
                key = f"r{i}-{j}"
                t = perf_counter()
                editorial.create(path, key, case["topic"], dataset["sources"], "offline")
                token = editorial.claim(path, key, "offline")
                with closing(editorial.run(path, key, token)) as iterator:
                    events = list(iterator)
                durations.append((perf_counter()-t)*1000)
                if j == 0:
                    last = events[-1]
                    expected = "draft" if case["want"] else "abstain"
                    passed = last["tool"] == expected and last.get("ref") == case["want"]
                    rows.append(dict(**case, actual=last.get("ref"), decision=last["tool"],
                                     tools=[e["tool"] for e in events], passed=passed))
    return {"mode": "offline", "passed": sum(r["passed"] for r in rows), "total": len(rows),
            "timing": dict(runs=len(durations), concurrency=1, p50_ms=round(median(durations), 2),
                           p95_ms=round(sorted(durations)[ceil(.95*len(durations))-1], 2)),
            "cases": rows}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset", type=Path)
    parser.add_argument("--repeat", type=int, default=1)
    args = parser.parse_args()
    dataset = (json.loads(args.dataset.read_text(encoding="utf-8")) if args.dataset
               else dict(sources=support.read("editorial.json"), cases=support.read("topics.json")))
    print(json.dumps(evaluate(dataset, args.repeat), ensure_ascii=False, indent=2))
