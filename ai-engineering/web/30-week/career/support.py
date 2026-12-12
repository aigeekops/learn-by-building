"""售后知识库与工单。默认离线，运行 python3 support.py 查看可复算的基线。"""
import argparse
import json
import math
from pathlib import Path
import re
import sqlite3
from collections import Counter

ROOT = Path(__file__).resolve().parent


def read(name):
    return json.loads((ROOT / name).read_text(encoding="utf-8"))


def connect(path=":memory:", documents=None):
    db = sqlite3.connect(path)
    db.row_factory = sqlite3.Row
    db.executescript("""
        CREATE TABLE IF NOT EXISTS docs (
            id TEXT PRIMARY KEY, version INTEGER, scope TEXT, title TEXT, text TEXT
        );
        CREATE TABLE IF NOT EXISTS drafts (
            request_id TEXT PRIMARY KEY, question TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'pending'
        );
        CREATE TABLE IF NOT EXISTS tickets (
            number INTEGER PRIMARY KEY, request_id TEXT UNIQUE NOT NULL
        );
    """)
    with db:
        db.executemany("""
            INSERT INTO docs VALUES (:id, :version, :scope, :title, :text)
            ON CONFLICT(id) DO UPDATE SET version=excluded.version, scope=excluded.scope,
                title=excluded.title, text=excluded.text WHERE excluded.version > docs.version
        """, read("handbook.json") if documents is None else documents)
    return db


def terms(text):
    return Counter(pair for word in re.findall(r"\w+", text.lower())
                   for pair in zip(word, word[1:]))


def cosine(a, b):
    if not a or len(a) != len(b):
        raise ValueError("向量维度不匹配")
    norm = math.hypot(*a) * math.hypot(*b)
    if not norm or not math.isfinite(norm):
        raise ValueError("向量长度无效")
    return sum(x*y for x, y in zip(a, b)) / norm


def retrieve(db, question, staff=False, embed=None, limit=3):
    """先限制候选范围。可选的向量检索按名次与 BM25 融合。"""
    rows = db.execute("""SELECT * FROM docs WHERE scope='public'
                         OR (scope='staff' AND ?) ORDER BY id""", (staff,))
    docs = [{"ref": f"{r['id']}@{r['version']}", "title": r["title"], "text": r["text"]}
            for r in rows]
    if not docs:
        return []
    texts = [d["title"] + " " + d["text"] for d in docs]
    bag = [terms(text) for text in texts]
    lengths = [sum(b.values()) for b in bag]
    avg = sum(lengths) / len(docs) or 1
    freq = Counter(term for b in bag for term in b)
    query = terms(question)
    for d, b, size in zip(docs, bag, lengths):
        d["bm25"] = sum(math.log((len(docs)+1) / (freq[t]+0.5)) * b[t] * 2.2 /
                        (b[t] + 1.2 * (0.25 + 0.75*size/avg)) for t in query if t in b)
    lexical = sorted((d for d in docs if d["bm25"] > 0), key=lambda d: -d["bm25"])
    if embed is None:
        return lexical[:limit]

    vectors = embed([question, *texts])
    if len(vectors) != len(docs)+1:
        raise ValueError("向量条数不匹配")
    for d, v in zip(docs, vectors[1:]):
        d["cosine"] = cosine(vectors[0], v)
        d["rrf"] = 0.0
    semantic = sorted(docs, key=lambda d: -d["cosine"])
    for ranking in (lexical, semantic):
        for rank, d in enumerate(ranking, 1):
            d["rrf"] += 1 / (60 + rank)
    return sorted(docs, key=lambda d: -d["rrf"])[:limit]


def consult(db, question, staff=False, model=None):
    hits = retrieve(db, question, staff, model.embed if model else None)
    trace = {"candidates": [h["ref"] for h in hits], "mode": "offline"}
    if model:
        proposal, usage = model.propose(question, hits)
        trace.update(mode="live", model=model.name, usage=usage)
    elif hits:
        proposal = {"action": "answer", "ref": hits[0]["ref"], "quote": hits[0]["text"]}
    else:
        proposal = {"action": "draft"}

    # 模型只能建议引用、追问或拟单。审批和写入由其他入口处理。
    if not isinstance(proposal, dict) or proposal.get("action") not in ("answer", "draft", "clarify"):
        raise ValueError("无法识别模型建议")
    action = proposal["action"]
    result = {"action": action, "trace": trace}
    if action == "answer":
        match = next((h for h in hits if h["ref"] == proposal.get("ref")), None)
        quote = proposal.get("quote")
        if not match or not isinstance(quote, str) or not quote.strip() or quote not in match["text"]:
            raise ValueError("引用无法回查")
        result.update(ref=match["ref"], answer=quote)
    else:
        result["answer"] = "请补充订单信息。" if action == "clarify" else "资料不足，建议转人工。"
    return result


def draft(db, request_id, question):
    with db:
        db.execute("INSERT INTO drafts(request_id,question) VALUES (?,?) ON CONFLICT DO NOTHING",
                   (request_id, question))
        row = db.execute("SELECT * FROM drafts WHERE request_id=?", (request_id,)).fetchone()
        if row["question"] != question:
            raise ValueError("同一请求编号对应不同内容")
        return dict(row)


def review(db, request_id, approve, staff):
    if not staff:
        raise PermissionError("仅客服可以审批")
    status = "approved" if approve else "rejected"
    with db:
        # 条件更新先取得写锁。状态与回执在同一事务提交，重复审批返回原编号。
        db.execute("UPDATE drafts SET status=? WHERE request_id=? AND status='pending'",
                   (status, request_id))
        row = db.execute("SELECT status FROM drafts WHERE request_id=?", (request_id,)).fetchone()
        if not row:
            raise KeyError(request_id)
        if row["status"] != status:
            raise ValueError("该申请已完成另一项决策")
        if approve:
            db.execute("INSERT INTO tickets(request_id) VALUES (?) ON CONFLICT DO NOTHING", (request_id,))
        receipt = db.execute("SELECT number FROM tickets WHERE request_id=?", (request_id,)).fetchone()
        return {"request_id": request_id, "status": status, "ticket": receipt[0] if receipt else None}


def evaluate(db, model=None):
    cases = read("cases.json")
    results = []
    for case in cases:
        out = consult(db, case["question"], case.get("staff", False), model)
        passed = (out.get("ref") == case["want"])
        results.append({**case, "passed": passed, **out})
    known = [r for r in results if r["want"]]
    recalled = sum(r["want"] in r["trace"]["candidates"] for r in known)
    return {"recall_at_3": f"{recalled}/{len(known)}",
            "reference_or_abstention": f"{sum(r['passed'] for r in results)}/{len(results)}",
            "cases": results}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--live", action="store_true", help="向配置的模型服务发送合成样例")
    args = parser.parse_args()
    backend = None
    if args.live:
        from model import Model
        backend = Model()
    conn = connect()
    report = evaluate(conn, backend)
    draft(conn, "case-01", "如何申请延长保修？")
    report["reviews"] = [review(conn, "case-01", True, True) for _ in range(2)]
    print(json.dumps(report, indent=2, ensure_ascii=False))
    conn.close()
