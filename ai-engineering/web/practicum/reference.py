"""A dependency-free, version-aware extractive assistant for the teaching corpus."""

from collections import Counter
from math import log1p

from common import Answer, Draft, Hit, KeyConflict, parse_intent, tokenize, validate_draft


def retrieve(question, version, passages, k=3):
    query_terms = set(tokenize(question))
    if not query_terms or k <= 0:
        return []

    documents = []
    document_frequency = Counter()
    for passage in passages:
        if passage.version != version:
            continue
        tokens = tokenize(passage.title + " " + passage.text)
        frequencies = Counter(tokens)
        documents.append((passage, len(tokens), frequencies))
        document_frequency.update(frequencies.keys())
    if not documents:
        return []

    count = len(documents)
    mean_length = sum(length for _, length, _ in documents) / count
    if not mean_length:
        return []
    k1, b = 1.2, 0.75
    hits = []
    for passage, length, frequencies in documents:
        score = 0.0
        length_penalty = k1 * (1 - b + b * length / mean_length)
        for term in sorted(query_terms):
            tf = frequencies[term]
            if tf:
                df = document_frequency[term]
                idf = log1p((count - df + 0.5) / (df + 0.5))
                score += idf * tf * (k1 + 1) / (tf + length_penalty)
        if score > 0:
            hits.append(Hit(passage, score))
    hits.sort(key=lambda hit: (-hit.score, hit.passage.source))
    return hits[:k]


def answer(question, version, hits):
    intent = parse_intent(question)
    if intent is None:
        return Answer()
    support = []
    for hit in hits:
        p = hit.passage
        if (p.version == version and (p.scope, p.field) == intent
                and p.claim.strip() and p.claim in p.text):
            support.append(p)
    # Separate conflicting assertions for the same policy key require review.
    if len({p.claim for p in support}) != 1:
        return Answer()
    return Answer(support[0].claim, support[0].source)


def create_draft(conn, request_key, payload):
    serialized = validate_draft(request_key, payload)
    with conn:
        inserted = conn.execute(
            "INSERT INTO drafts(request_key, payload) VALUES (?, ?) "
            "ON CONFLICT(request_key) DO NOTHING",
            (request_key, serialized),
        )
        row_id, stored = conn.execute(
            "SELECT id, payload FROM drafts WHERE request_key = ?", (request_key,)
        ).fetchone()
        if stored != serialized:
            raise KeyConflict("同一请求键携带了不同内容")
        return Draft(row_id, inserted.rowcount == 1)
