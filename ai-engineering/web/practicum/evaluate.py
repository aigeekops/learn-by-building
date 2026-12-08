"""Run the public development set, frozen holdout, or one ticket through the same API."""

import argparse
from contextlib import closing
import importlib
from pathlib import Path

from common import Answer, KeyConflict, load_fixture, load_passages, open_ledger


def evaluate(engine, passages, cases, k):
    rows = []
    for case in cases:
        question, version = case["question"], case["version"]
        # Only the evaluator sees the human annotations.
        hits = engine.retrieve(question, version, passages, k)
        reply = engine.answer(question, version, hits)
        valid_sources = {p.source for p in (hit.passage for hit in hits)
                         if p.version == version and p.claim == reply.claim and p.claim in p.text}
        has_source = any(hit.passage.source in case["sources"] for hit in hits)
        if case["unsupported"]:
            correct = reply == Answer()
        else:
            correct = (reply.claim == case["claim"] and reply.source in case["sources"]
                       and reply.source in valid_sources)
        rows.append((case, hits, reply, has_source, correct))
    return rows


def summarize(rows):
    answerable = [row for row in rows if not row[0]["unsupported"]]
    unsupported = [row for row in rows if row[0]["unsupported"]]
    return {
        "hit": (sum(row[3] for row in answerable), len(answerable)),
        "grounded": (sum(row[4] for row in answerable), len(answerable)),
        "refusal": (sum(row[4] for row in unsupported), len(unsupported)),
    }


def ratio(pair):
    n, d = pair
    return f"{n}/{d} ({n / d:.1%})" if d else "0/0 (无适用样本)"


def print_evidence(hits, reply):
    ranked = ", ".join(f"{h.passage.source} [{h.score:.3f}]" for h in hits)
    print("  检索", ranked or "∅")
    if reply.source is not None:
        print("  回答", reply.claim, "| 引用", reply.source)
    else:
        print("  回答", "资料不足，请补充证据。")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--impl", choices=["baseline", "starter", "reference"], default="starter")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--split", choices=["dev", "holdout"])
    mode.add_argument("--ask", metavar="QUESTION")
    parser.add_argument("--version", default="v2", help="政策版本，供 --ask 使用")
    parser.add_argument("--k", type=int, default=3, help="最多保留多少条候选资料")
    parser.add_argument("--draft-db", type=Path, help="资料不足时写入本机 SQLite 草稿表")
    parser.add_argument("--request-id", help="重试时仍使用同一个请求键")
    args = parser.parse_args()
    if args.k < 1:
        parser.error("--k 至少为 1")
    if args.draft_db is not None or args.request_id is not None:
        if args.ask is None or args.draft_db is None or not (args.request_id or "").strip():
            parser.error("创建草稿需要同时给出 --ask、--draft-db 和非空 --request-id")

    engine = importlib.import_module(args.impl)
    passages = load_passages()
    if args.ask is not None:
        if not args.ask.strip() or not args.version.strip():
            parser.error("问题和版本需要非空文本")
        hits = engine.retrieve(args.ask, args.version, passages, args.k)
        reply = engine.answer(args.ask, args.version, hits)
        print_evidence(hits, reply)
        if reply == Answer() and args.draft_db is not None:
            payload = {"version": args.version, "question": args.ask}
            with closing(open_ledger(args.draft_db)) as conn:
                try:
                    draft = engine.create_draft(conn, args.request_id, payload)
                except KeyConflict as exc:
                    parser.exit(2, f"请求冲突：{exc}\n")
                print("  工单草稿", f"#{draft.id}", "已创建" if draft.created else "重用已有草稿")
        return

    split = args.split or "dev"
    rows = evaluate(engine, passages, load_fixture(split), args.k)
    print(f"实现 {args.impl} | 数据 {split} | K={args.k}")
    for case, hits, reply, _, correct in rows:
        mark = "通过" if correct else "待修"
        print(f"{case['id']} [{mark}] {case['version']} {case['question']}")
        print_evidence(hits, reply)
        if not correct:
            print("  人工标注", case["claim"] or "应当拒答", "|", ", ".join(case["sources"]) or "∅")
    metrics = summarize(rows)
    print("Hit@" + str(args.k), ratio(metrics["hit"]))
    print("有据答对", ratio(metrics["grounded"]))
    print("正确拒答", ratio(metrics["refusal"]))


if __name__ == "__main__":
    main()
