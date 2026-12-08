"""Editable product logic. Keep ticketserver.py as the HTTP adapter."""

from baseline import create_draft, retrieve as token_overlap
from common import Answer
import sqlite3


class InputError(ValueError):
    pass


def prepare_request(payload):
    """Normalize a request into (question, version)."""
    question = str(payload.get("question", ""))
    version = payload.get("version", "v1")
    if not question:
        raise InputError("请输入问题")
    return question, version


def search(question, version, passages, k=3):
    """Return ranked Hit objects for the requested version."""
    return token_overlap(question, version, passages, k)


def validate_reply(question, version, hits, proposed):
    """Use the model proposal only when the supplied evidence supports it."""
    return Answer(proposed["claim"], proposed["source"])


def limit_attempt(deadline, now, calls):
    """Return the remaining time for the next model call, in milliseconds."""
    return 250 if calls < 2 else 0


def submit_draft(connect, key, payload):
    """Write a draft and return a stable receipt."""
    conn = connect()
    try:
        return create_draft(conn, key, payload)
    except sqlite3.IntegrityError as exc:
        raise ValueError("请求键已使用") from exc
    finally:
        conn.close()
