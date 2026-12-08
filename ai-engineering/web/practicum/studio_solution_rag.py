"""Reference: scoped lexical retrieval with closed-world citations."""

import unicodedata


def normalize(value):
    return unicodedata.normalize("NFKC", value).casefold()


def retrieve(question, version, docs, limit=3):
    query = normalize(question)
    ranked = []
    for row in docs:
        if row["version"] != version:
            continue
        score = sum(normalize(term) in query for term in row["terms"])
        if score:
            ranked.append((score, row))
    return [row for _, row in sorted(ranked, key=lambda item: (-item[0], item[1]["id"]))[:limit]]


def abstain(reason):
    return {"outcome": "abstained", "answer": "", "citations": [], "reason": reason}


def run(data, ctx):
    rows = retrieve(data["question"], data["version"], ctx.catalog["docs"])
    candidates = [{"id": row["id"], "text": row["text"]} for row in rows]
    ctx.note("retrieve", version=data["version"], candidates=[row["id"] for row in rows])
    if not candidates:
        return abstain("no_passage")
    reply = ctx.ask("rag", {"question": data["question"], "passages": candidates})
    if reply == {"id": None, "quote": ""}:
        return abstain("model_abstained")
    document_id, quote = reply.get("id"), reply.get("quote")
    passage = next((row for row in candidates if row["id"] == document_id), None)
    # Require a whole supporting sentence. A short substring can omit a condition.
    if set(reply) != {"id", "quote"} or not passage or quote != passage["text"]:
        ctx.note("verify_citation", status="rejected")
        return abstain("citation_invalid")
    ctx.note("verify_citation", status="verified", document_id=document_id)
    return {"outcome": "grounded", "answer": quote, "citations": [{"id": document_id, "quote": quote}]}
