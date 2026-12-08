"""Runnable worked implementations for the extension labs."""

from math import isfinite
import re
from unicodedata import normalize


def rank_titles(query, rows, k):
    def terms(text):
        return set(re.findall(r"[a-z0-9]+", normalize("NFKC", text).casefold()))

    query_terms = terms(query)
    ranked = []
    for row in rows:
        score = (2 * len(query_terms & terms(row["title"]))
                 + len(query_terms & terms(row["text"])))
        if score:
            ranked.append((-score, row["id"]))
    ranked.sort()
    return [row_id for _, row_id in ranked[:max(k, 0)]]


def import_revision(conn, rows):
    with conn:
        for version, doc, segment, revision, body in rows:
            if not all(isinstance(key, str) and key.strip() for key in (version, doc, segment)):
                raise ValueError("A paragraph key must contain three nonempty strings")
            if type(revision) is not int or revision < 1 or not isinstance(body, str):
                raise ValueError("A paragraph needs a positive revision and a string body")
            conn.execute(
                "INSERT INTO paragraphs VALUES (?, ?, ?, ?, ?) "
                "ON CONFLICT(version, document, segment) DO UPDATE "
                "SET revision=excluded.revision, body=excluded.body "
                "WHERE excluded.revision > paragraphs.revision",
                (version, doc, segment, revision, body),
            )


def classify_with_budget(send, now, budget_ms):
    deadline = now() + budget_ms
    attempts = 0
    category = None
    status = "timeout"
    while attempts < 2:
        remaining = deadline - now()
        if remaining <= 0:
            status = "timeout"
            break
        attempts += 1
        try:
            reply = send(min(250, remaining))
        except TimeoutError:
            status = "timeout"
            continue
        except ConnectionError:
            status = "unavailable"
            continue
        if now() >= deadline:
            status = "timeout"
            break
        status = "invalid"
        if isinstance(reply, dict) and set(reply) == {"category", "score"}:
            value, score = reply["category"], reply["score"]
            if value in ("support", "billing", "clarify") and type(score) in (int, float) and 0 <= score <= 1 and isfinite(score):
                status, category = "ok", value
        break
    if status == "unavailable" and now() >= deadline:
        status = "timeout"
    return {"status": status, "category": category, "attempts": attempts}


def retrieval_metrics(rows, k):
    hits = count = 0
    recall_sum = mrr_sum = 0.0
    for row in rows:
        gold = set(row["gold"])
        if not gold:
            continue
        count += 1
        prefix = row["ranked"][:max(k, 0)]
        ranks = [i + 1 for i, item in enumerate(prefix) if item in gold]
        if ranks:
            hits += 1
            mrr_sum += 1 / ranks[0]
        recall_sum += len(set(prefix) & gold) / len(gold)
    return {"n": count, "hits": hits, "recall": recall_sum / count if count else None,
            "mrr": mrr_sum / count if count else None}


def release_decision(report):
    configured = report["digest"] == report["expected_digest"] and report["smoke_ok"]
    large_enough = report["sample"] >= 200
    excessive = large_enough and report["errors"] * 100 > report["sample"]
    if report["phase"] == "live" and (not configured or excessive):
        return "rollback"
    if report["phase"] == "canary" and configured and report["rollback_ok"] and large_enough and not excessive:
        return "promote"
    return "hold"
