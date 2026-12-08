"""Runnable implementation for inspecting the complete service."""

from common import Answer
from math import floor
from project_app import InputError
import reference


def prepare_request(payload):
    question = payload.get("question")
    version = payload.get("version", "v2")
    if not isinstance(question,str) or not question.strip() or len(question.strip())>400:
        raise InputError("question 需要 1–400 个字符")
    if version not in ("v1","v2"):
        raise InputError("version 只能为 v1 或 v2")
    return question.strip(),version


def search(question,version,passages,k=3):
    return reference.retrieve(question,version,passages,k)


def validate_reply(question,version,hits,proposed):
    expected=reference.answer(question,version,hits)
    if not isinstance(proposed,dict) or set(proposed)!={"claim","source"}:
        return Answer()
    actual=Answer(proposed["claim"],proposed["source"])
    if expected.source and actual==expected:
        return expected
    return Answer()


def limit_attempt(deadline,now,calls):
    return min(250,max(0,floor((deadline-now)*1000))) if calls<2 else 0


def submit_draft(connect,key,payload):
    conn=connect()
    try:
        return reference.create_draft(conn,key,payload)
    finally:
        conn.close()
