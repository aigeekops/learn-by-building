"""Shared public contract, fixture loading, tokenization, and SQLite schema."""

from dataclasses import dataclass
from hashlib import sha256
import json
from pathlib import Path
import re
import sqlite3
from typing import Optional
from unicodedata import normalize


DATA = Path(__file__).resolve().parent / "data"
FINGERPRINTS = {
    "dev": "002cbe23e36f99210829c5c82e3dd12e00b32afc29db8afc0cfd0ce47f7629c4",
    "holdout": "3a236118cf8e328a090e005df14ca5c4efe2deafc5c876cf4ef22031a541090c",
    "policies": "d5c09b702a08c0912d7bfb04c2a294287a2ee391e98c255f7763a940d2e49c88",
}

SCOPES = {
    "personal": ("个人版", "个人套餐", "个人订阅"),
    "team": ("团队版", "团队套餐", "团队订阅"),
    "support": ("技术工单", "技术支持工单"),
    "invoice": ("电子发票", "发票"),
}
FIELDS = {
    "refund": ("退款期限", "退款时限", "多久内申请退款", "几天内申请退款"),
    "export": ("导出格式", "可以导出哪些文件", "导出文件类型"),
    "retention": ("日志留存期", "日志保留期", "保留多久", "保留天数"),
    "response": ("首次响应", "第一次回复", "首响"),
    "delivery": ("开具时限", "开具用时", "多久开好"),
    "void": ("作废期限", "作废时限"),
}


@dataclass(frozen=True)
class Passage:
    source: str
    version: str
    scope: str
    field: str
    title: str
    text: str
    claim: str


@dataclass(frozen=True)
class Hit:
    passage: Passage
    score: float


@dataclass(frozen=True)
class Answer:
    claim: Optional[str] = None
    source: Optional[str] = None


@dataclass(frozen=True)
class Draft:
    id: int
    created: bool


class KeyConflict(ValueError):
    """The caller reused a request key for different data."""


def canonical_json(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False)


def load_fixture(name):
    expected = FINGERPRINTS[name]
    value = json.loads((DATA / (name + ".json")).read_text(encoding="utf-8"))
    actual = sha256(canonical_json(value).encode("utf-8")).hexdigest()
    if actual != expected:
        raise ValueError("发布样本指纹不一致，请恢复原包中的 data/" + name + ".json")
    return value


def load_passages():
    return [Passage(**fields) for fields in load_fixture("policies")]


def tokenize(text):
    """Use overlapping Chinese bigrams and whole alphanumeric words."""
    normalized = normalize("NFKC", text).casefold()
    tokens = []
    for run in re.findall(r"[a-z0-9]+|[\u3400-\u9fff]+", normalized):
        if len(run) == 1 or run.isascii():
            tokens.append(run)
        else:
            tokens.extend(run[i:i + 2] for i in range(len(run) - 1))
    return tokens


def parse_intent(question):
    """A deliberately small, closed-domain parser. Ambiguity remains unresolved."""
    def matches(vocabulary):
        return [key for key, aliases in vocabulary.items() if any(a in question for a in aliases)]

    scopes, fields = matches(SCOPES), matches(FIELDS)
    if len(scopes) == 1 and len(fields) == 1:
        return scopes[0], fields[0]
    return None


def open_ledger(path):
    conn = sqlite3.connect(path, timeout=10)
    conn.execute(
        "CREATE TABLE IF NOT EXISTS drafts ("
        "id INTEGER PRIMARY KEY, request_key TEXT NOT NULL UNIQUE, payload TEXT NOT NULL)"
    )
    return conn


def validate_draft(request_key, payload):
    if not isinstance(request_key, str) or not request_key.strip():
        raise ValueError("请求键需要非空字符串")
    if not isinstance(payload, dict) or any(
        not isinstance(payload.get(key), str) or not payload[key].strip()
        for key in ("question", "version")
    ):
        raise ValueError("草稿需要非空的 question 和 version")
    return canonical_json(payload)
