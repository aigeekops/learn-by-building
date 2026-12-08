"""Reproducible comparison: unversioned token overlap and unconditional top hit."""

from common import Answer, Draft, Hit, tokenize, validate_draft


def retrieve(question, version, passages, k=3):
    terms = set(tokenize(question))
    hits = []
    for passage in passages:
        document = set(tokenize(passage.title + " " + passage.text))
        overlap = len(terms & document)
        if overlap:
            hits.append(Hit(passage, float(overlap)))
    hits.sort(key=lambda hit: (-hit.score, hit.passage.source))
    return hits[:max(k, 0)]


def answer(question, version, hits):
    if not hits:
        return Answer()
    first = hits[0].passage
    return Answer(first.claim, first.source)


def create_draft(conn, request_key, payload):
    serialized = validate_draft(request_key, payload)
    with conn:
        cursor = conn.execute(
            "INSERT INTO drafts(request_key, payload) VALUES (?, ?)",
            (request_key, serialized),
        )
        return Draft(cursor.lastrowid, True)
