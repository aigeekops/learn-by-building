"""Starter implementations for the five additional engineering labs.

Each function exposes a narrowly scoped baseline. Use study.py to see which
contract it misses. The existing starter.py contains the three assistant labs.
"""

import re


def rank_titles(query, rows, k):
    """Return at most k matching row IDs. See the foundations-code lab."""
    words = set(re.findall(r"[a-z0-9]+", query.lower()))
    return [row["id"] for row in rows if words.intersection(row["title"].lower().split())][:k]


def import_revision(conn, rows):
    """Import (version, document, segment, revision, body) rows in one batch."""
    with conn:
        conn.executemany("INSERT OR REPLACE INTO paragraphs VALUES (?, ?, ?, ?, ?)", rows)


def classify_with_budget(send, now, budget_ms):
    """Return {'status': str, 'category': str or None, 'attempts': int}."""
    try:
        reply = send(budget_ms)
    except (TimeoutError, ConnectionError):
        return {"status": "timeout", "category": None, "attempts": 1}
    return {"status": "ok", "category": reply.get("category"), "attempts": 1}


def retrieval_metrics(rows, k):
    """Return n, hits, recall and mrr for a list of {'gold': [...], 'ranked': [...]}."""
    count = len(rows)
    hits = sum(bool(set(row["gold"]).intersection(row["ranked"][:k])) for row in rows)
    rate = hits / count if count else None
    return {"n": count, "hits": hits, "recall": rate, "mrr": rate}


def release_decision(report):
    """Return hold, promote, or rollback after reading the release report."""
    return "promote" if report["smoke_ok"] else "hold"
