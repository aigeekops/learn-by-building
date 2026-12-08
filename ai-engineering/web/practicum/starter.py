"""Implement these three functions. Each fallback exposes a real baseline failure."""

import baseline


def retrieve(question, version, passages, k=3):
    """Return up to k positive BM25 hits, confined to version; break ties by source."""
    # TODO 1: Filter the corpus first. Count document frequencies, term frequencies,
    # document lengths and the mean length. Then rank using the formula in README.
    return baseline.retrieve(question, version, passages, k)


def answer(question, version, hits):
    """Return one directly supported claim and citation, or an empty Answer."""
    # TODO 2: Use common.parse_intent. Independently verify version, scope, field,
    # and that the complete claim occurs verbatim in the cited passage's text.
    return baseline.answer(question, version, hits)


def create_draft(conn, request_key, payload):
    """Return Draft(id, created). Replays must reuse the id; changed data must fail."""
    # TODO 3: Validate and serialize payload with common.validate_draft, then let
    # SQLite's unique key arbitrate competing writers inside a transaction.
    return baseline.create_draft(conn, request_key, payload)
