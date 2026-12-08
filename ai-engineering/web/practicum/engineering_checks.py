"""Evidence-producing checks for the eight coding labs."""

from contextlib import closing
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from dataclasses import replace
from math import isclose, log1p
from pathlib import Path
import sqlite3
from tempfile import TemporaryDirectory

from common import Answer, Hit, KeyConflict, Passage, open_ledger

ENGINE_LESSONS = {
    "foundations-code", "foundations-data", "model-api", "search-index",
    "grounded-answers", "retrieval-test", "tool-loop", "release-ci",
}


def check(rule, truth, observed=""):
    row={"rule":rule,"ok":bool(truth)}
    if observed and not row["ok"]:
        row["detail"]=observed
    return row


def search_cases(engine):
    query = "ＴＩＣＫＥＴ ticket ＣＳＶ"
    rows = [
        {"id": "p9", "title": "ticket", "text": "csv csv"},
        {"id": "p8", "title": "csv", "text": "ticket"},
        {"id": "p6", "title": "csv ticket", "text": "csv"},
        {"id": "p7", "title": "storage", "text": "csv"},
    ]
    result=engine.rank_titles(query, rows, 3)
    flipped=engine.rank_titles("ticket csv", rows[::-1], 2)
    return [
        check("全角、重复词及标题与正文权重", result == ["p6", "p8", "p9"],
              "实际结果 "+repr(result)+"。按 2×标题命中＋正文命中逐行查分，再检查文档 ID 顺序。"),
        check("交换输入顺序仍得到相同并列排序", flipped == ["p6", "p8"],
              "倒序输入实际得到 "+repr(flipped)+"。检查 Top K 在排序前还是排序后。"),
        check("空查询、零命中或 K=0 返回空列表", all(
            engine.rank_titles(q, rows, k) == [] for q, k in [("", 3), ("quux", 1), ("csv", 0)]
        )),
    ]


def import_cases(engine):
    with closing(sqlite3.connect(":memory:")) as conn:
        conn.execute(
            "CREATE TABLE paragraphs(version TEXT NOT NULL, document TEXT NOT NULL, segment TEXT NOT NULL,"
            "revision INTEGER NOT NULL, body TEXT NOT NULL, PRIMARY KEY(version,document,segment))"
        )

        def snapshot():
            return conn.execute("SELECT * FROM paragraphs ORDER BY version,document,segment").fetchall()

        seed = [("v3", "refund", "p9", 4, "latest"), ("v2", "refund", "p9", 2, "earlier")]
        change = [("v3", "refund", "p9", 3, "stale"), ("v3", "refund", "p8", 1, "extra")]
        engine.import_revision(conn, seed)
        engine.import_revision(conn, change)
        first = snapshot()
        engine.import_revision(conn, change)
        after_repeat = snapshot()
        rejected = False
        try:
            engine.import_revision(conn, [("v4", "refund", "p9", 1, "must be rolled back"), ("v3", "", "p8", 1, "invalid")])
        except (ValueError, sqlite3.IntegrityError):
            rejected = True
        return [
            check("迟到的旧修订到达后保留较新内容和其他版本", all(row in first for row in seed)),
            check("同一批导入两次仍有三行且值相同", len(first) == 3 and first == after_repeat),
            check("末条坏记录令整批回滚", rejected and snapshot() == first),
        ]


class Provider:
    """A deterministic fake upstream and clock, with observable timeout arguments."""

    def __init__(self, events):
        self.events = iter(events)
        self.elapsed = 1000
        self.attempts = []

    def now(self):
        return self.elapsed

    def send(self, timeout):
        self.attempts.append(timeout)
        delay, reply = next(self.events)
        self.elapsed += delay
        if isinstance(reply, Exception):
            raise reply
        return reply


def api_cases(engine):
    valid = {"category": "billing", "score": 0.85}
    retry = Provider([(171, TimeoutError()), (10, valid)])
    first = engine.classify_with_budget(retry.send, retry.now, 360)
    invalid = Provider([(10, {"category": "maybe", "score": "0.8"})])
    wrong = engine.classify_with_budget(invalid.send, invalid.now, 400)
    late = Provider([(310, valid)])
    expired = engine.classify_with_budget(late.send, late.now, 285)
    transient = Provider([(101, ConnectionError()), (101, ConnectionError())])
    failed = engine.classify_with_budget(transient.send, transient.now, 500)
    return [
        check("重试共享总时限，两次调用预算均在剩余时间内", retry.attempts == [250, 189] and first == {"status": "ok", "category": "billing", "attempts": 2}, "本次发送的预算为 "+repr(retry.attempts)+" ms，检查总时限和重试前的时钟。"),
        check("未知类别与错误类型为 invalid，且没有重试", len(invalid.attempts) == 1 and wrong == {"status": "invalid", "category": None, "attempts": 1}),
        check("截止后到达的有效响应仍超时，连续连接失败最多尝试两次", expired == {"status": "timeout", "category": None, "attempts": 1} and failed == {"status": "unavailable", "category": None, "attempts": 2}),
    ]


def paragraph(source, text, version="v3"):
    return Passage(source, version, "team", "export", "", text, text)


def retrieval_cases(engine):
    docs = [paragraph("a00", "cedar cedar cedar", "v2"),
            paragraph("b14", "cedar blue"), paragraph("c15", "cedar cedar"),
            paragraph("d43", "blue gold")]
    hits = engine.retrieve("cedar", "v3", docs, 3)
    ids = [hit.passage.source for hit in hits]
    expected = log1p((3 - 2 + 0.5) / (2 + 0.5)) * 2 * 2.2 / (2 + 1.2)
    ties = [paragraph("pB", "iris"), paragraph("pA", "iris")]
    return [
        check("候选全来自 v3，较多词频的片段优先", ids == ["c15", "b14"], "实得段落 "+repr(ids)+"。先排除 v2，再看两个 v3 段的词频。"),
        check("首名分数可用 v3 的文档频率和平均段长复算", bool(hits) and hits[0].passage.source == "c15" and isclose(hits[0].score, expected, rel_tol=1e-9)),
        check("同分按出处排序，未知版本和零分不输出", [h.passage.source for h in engine.retrieve("iris","v3",ties,1)] == ["pA"] and not engine.retrieve("cedar","v9",docs,2) and not engine.retrieve("lavender","v3",docs,2)),
    ]


def evidence_cases(engine):
    question = "团队套餐可以导出哪些文件？"
    current = paragraph("export@v3", "允许导出 TSV。")
    stale = paragraph("export@v2", "允许导出 CSV。", "v2")
    other = replace(current, source="personal@v3", scope="personal")
    current_hit = Hit(current, 0.2)
    distractors = [Hit(stale, 1), Hit(other, 0.9)]
    conflict = replace(current, source="substitute@v3", claim="只允许导出 XML。", text="只允许导出 XML。")
    fabricated = replace(current, source="fiction@v3", claim="允许导出 XLSX。")
    return [
        check("更高分的旧版本和其他套餐都被跳过", engine.answer(question,"v3",distractors+[current_hit]) == Answer(current.claim,current.source),
              "候选的分数顺序为过期团队版、当前个人版、当前团队版。逐条打印 version 与 scope。"),
        check("所问字段缺失、结论未出现在原文时拒答", engine.answer(question,"v3",distractors+[Hit(fabricated,1)]) == Answer()),
        check("同一范围的两个有效依据冲突时拒答", engine.answer(question,"v3",[current_hit,Hit(conflict,0.1)]) == Answer()),
    ]


def metric_cases(engine):
    sample = [
        {"gold": ["s1", "s2"], "ranked": ["n1", "s2", "s2", "s1"]},
        {"gold": ["s3"], "ranked": ["s3", "n2", "n3"]},
        {"gold": ["s4"], "ranked": ["n6", "n7", "n8", "s4"]},
        {"gold": [], "ranked": ["unrelated"]},
    ]
    measured = engine.retrieval_metrics(sample, 3)
    zero = engine.retrieval_metrics(sample[-1:], 3)
    return [
        check("资料不足题不进入可答题分母，空行返回 NA", measured["n"] == 3 and zero == {"n":0,"hits":0,"recall":None,"mrr":None},
              "实际报告的样本量 n="+str(measured["n"])+"，单独一条无金标题时 "+repr(zero)+"。"),
        check("重复出处不会增加 Recall@K", isclose(measured["recall"], 0.5) and measured["hits"] == 2),
        check("排序位置影响 MRR，Top 3 内无依据计 0", isclose(measured["mrr"], (1/2+1)/3) and engine.retrieval_metrics(sample,1)["hits"] == 1),
    ]


def draft_cases(engine):
    payload = {"version":"v3","question":"团队版能否导出 TSV？"}
    with TemporaryDirectory() as directory:
        db = Path(directory) / "support.sqlite3"
        with closing(open_ledger(db)) as conn:
            created = engine.create_draft(conn,"week6:Q19",payload)
        reused, conflicted = False, False
        with closing(open_ledger(db)) as conn:
            try:
                again = engine.create_draft(conn,"week6:Q19",dict(reversed(list(payload.items()))))
                reused = again.id == created.id and not again.created
            except sqlite3.IntegrityError:
                pass
            try:
                engine.create_draft(conn,"week6:Q19",dict(payload,version="v4"))
            except KeyConflict:
                conflicted = True
            except sqlite3.IntegrityError:
                pass
            row_count = conn.execute("SELECT COUNT(*) FROM drafts").fetchone()[0]
            unique = engine.create_draft(conn,"week6:Q20",payload)
        barrier=Barrier(2,timeout=7)

        def concurrent(_):
            with closing(open_ledger(db)) as conn:
                barrier.wait()
                try:
                    return engine.create_draft(conn,"week6:parallel",payload)
                except sqlite3.IntegrityError:
                    return None

        with ThreadPoolExecutor(max_workers=2) as pool:
            pair=list(pool.map(concurrent,(1,2)))
        same_draft = all(pair) and pair[0].id == pair[1].id and sum(r.created for r in pair)==1
        return [
            check("两个同时到达的请求得到同一份 SQLite 草稿", same_draft),
            check("服务重开后同键同载荷取回原回执", created.created and reused),
            check("同键异载荷报告冲突且只有一行数据", conflicted and row_count == 1),
            check("不同请求键可以独立生成第二个草稿", unique.created and unique.id != created.id),
        ]


def release_cases(engine):
    canary = dict(phase="canary",digest="a91",expected_digest="a91",smoke_ok=True,rollback_ok=True,sample=300,errors=3)
    return [
        check("摘要、烟测、回滚演练及满 200 个样本都要满足", engine.release_decision(canary) == "promote" and all(
            engine.release_decision(dict(canary,**fields)) == "hold"
            for fields in [{"digest":"bad"},{"sample":199},{"smoke_ok":False},{"rollback_ok":False}]
        )),
        check("错误率恰好 1% 可接收，超过 1% 暂停灰度", engine.release_decision(dict(canary,errors=4)) == "hold"),
        check("已上线版本越界或摘要不一致时回滚，数据不足先保留", all(
            engine.release_decision(dict(canary,phase="live",**overrides)) == expected
            for overrides, expected in [({"sample":400,"errors":5},"rollback"),({"digest":"b83"},"rollback"),
                                        ({"sample":33,"errors":2},"hold")]
        )),
    ]


CHECKS = {
    "foundations-code": search_cases, "foundations-data": import_cases, "model-api": api_cases,
    "search-index": retrieval_cases, "grounded-answers": evidence_cases, "retrieval-test": metric_cases,
    "tool-loop": draft_cases, "release-ci": release_cases,
}
