"""Contract tests for the learner's implementation, including concurrent retries."""

import argparse
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from dataclasses import replace
import importlib
import math
from pathlib import Path
import sys
import tempfile
from threading import Barrier
import unittest

import starter as engine
from common import Answer, Hit, KeyConflict, Passage, load_fixture, load_passages, open_ledger, tokenize
from evaluate import evaluate, summarize


POLICIES = load_passages()
PERSONAL = next(p for p in POLICIES if p.source == "personal-refund@v2")
TEAM = next(p for p in POLICIES if p.source == "team-refund@v2")
QUESTION = "个人版的退款期限是多少？"
PAYLOAD = {"version": "v2", "question": "团队版日志保留多久？"}


def sample(source, text, version="v2"):
    return Passage(source, version, "personal", "refund", "", text, text)


class RetrievalTests(unittest.TestCase):
    def test_mixed_tokens_are_reproducible(self):
        self.assertEqual(tokenize("日志保留，ＣＳＶ 2！"), ["日志", "志保", "保留", "csv", "2"])

    def test_empty_or_unmatched_query(self):
        for question in ("", "!?", "xyzzzy"):
            with self.subTest(question=question):
                self.assertEqual(engine.retrieve(question, "v2", POLICIES, 3), [])
        self.assertEqual(engine.retrieve(QUESTION, "v2", POLICIES, 0), [])
        self.assertEqual(engine.retrieve(QUESTION, "v2", [], 3), [])

    def test_filter_version_before_top_one(self):
        docs = [sample("a-v1", "red red blue", "v1"), sample("b-v2", "red blue")]
        hits = engine.retrieve("red blue", "v2", docs, 1)
        self.assertEqual([h.passage.source for h in hits], ["b-v2"])
        self.assertEqual(engine.retrieve("red", "v9", docs, 1), [])

    def test_exact_bm25_score_and_term_frequency(self):
        docs = [sample("a", "red blue"), sample("b", "red red red red"), sample("c", "green blue blue")]
        hits = engine.retrieve("red", "v2", docs, 3)
        self.assertEqual([h.passage.source for h in hits], ["b", "a"])
        idf = math.log1p((3 - 2 + 0.5) / (2 + 0.5))
        expected = idf * 4 * 2.2 / (4 + 1.2 * (0.25 + 0.75 * 4 / 3))
        self.assertAlmostEqual(hits[0].score, expected, places=9)

    def test_ties_use_source_id_not_input_order(self):
        docs = [sample("z", "blue"), sample("a", "blue")]
        hits = engine.retrieve("blue", "v2", docs)
        self.assertEqual([h.passage.source for h in hits], ["a", "z"])


class EvidenceTests(unittest.TestCase):
    def test_single_supported_claim_and_citation(self):
        reply = engine.answer(QUESTION, "v2", [Hit(PERSONAL, 0.9)])
        self.assertEqual(reply, Answer(PERSONAL.claim, PERSONAL.source))

    def test_neighboring_scope_and_stale_version(self):
        old = replace(PERSONAL, version="v1", source="old")
        hits = [Hit(TEAM, 9.0), Hit(old, 2.0), Hit(PERSONAL, 0.5)]
        self.assertEqual(engine.answer(QUESTION, "v2", hits), Answer(PERSONAL.claim, PERSONAL.source))
        self.assertEqual(engine.answer(QUESTION, "v2", hits[:2]), Answer())

    def test_wrong_field_and_ambiguous_question(self):
        self.assertEqual(engine.answer("个人版导出格式有哪些？", "v2", [Hit(PERSONAL, 1.0)]), Answer())
        combined = "个人版和团队版的退款期限是多少？"
        self.assertEqual(engine.answer(combined, "v2", [Hit(PERSONAL, 1.0), Hit(TEAM, 1.0)]), Answer())

    def test_unquoted_claim_and_conflicting_claims(self):
        unquoted = replace(PERSONAL, claim="谁都可以永久退款")
        self.assertEqual(engine.answer(QUESTION, "v2", [Hit(unquoted, 1.0)]), Answer())
        conflict = replace(PERSONAL, source="conflict", text="仅限 9 个工作日。", claim="仅限 9 个工作日。")
        self.assertEqual(engine.answer(QUESTION, "v2", [Hit(PERSONAL, 1.0), Hit(conflict, 0.8)]), Answer())


class DraftTests(unittest.TestCase):
    def test_reopen_retry_and_changed_payload(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "tickets.sqlite"
            with closing(open_ledger(path)) as conn:
                first = engine.create_draft(conn, "retry-3", PAYLOAD)
            with closing(open_ledger(path)) as conn:
                replay = engine.create_draft(conn, "retry-3", dict(reversed(list(PAYLOAD.items()))))
                self.assertTrue(first.created)
                self.assertFalse(replay.created)
                self.assertEqual(first.id, replay.id)
                with self.assertRaises(KeyConflict):
                    engine.create_draft(conn, "retry-3", dict(PAYLOAD, version="v1"))
                self.assertEqual(conn.execute("SELECT COUNT(*) FROM drafts").fetchone()[0], 1)

    def test_distinct_keys_and_invalid_payload(self):
        with closing(open_ledger(":memory:")) as conn:
            first = engine.create_draft(conn, "one", PAYLOAD)
            second = engine.create_draft(conn, "two", PAYLOAD)
            self.assertNotEqual(first.id, second.id)
            with self.assertRaises(ValueError):
                engine.create_draft(conn, "  ", PAYLOAD)
            with self.assertRaises(ValueError):
                engine.create_draft(conn, "bad", {"question": "有回复吗"})

    def test_concurrent_retries_use_one_row(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "parallel.sqlite"
            with closing(open_ledger(path)):
                pass
            barrier = Barrier(2, timeout=8)

            def attempt(_):
                with closing(open_ledger(path)) as conn:
                    barrier.wait()
                    return engine.create_draft(conn, "same-job", PAYLOAD)

            with ThreadPoolExecutor(max_workers=2) as pool:
                drafts = list(pool.map(attempt, (1, 2)))
            self.assertEqual(drafts[0].id, drafts[1].id)
            self.assertEqual(sorted(d.created for d in drafts), [False, True])


class EvaluationTests(unittest.TestCase):
    def test_fixed_labels_and_separate_denominators(self):
        self.assertEqual(len(POLICIES), 12)
        cases = load_fixture("dev")

        class AlwaysAbstain:
            @staticmethod
            def retrieve(question, version, passages, k):
                return []

            @staticmethod
            def answer(question, version, hits):
                return Answer()

        metrics = summarize(evaluate(AlwaysAbstain, POLICIES, cases, 3))
        self.assertEqual(metrics, {"hit": (0, 6), "grounded": (0, 6), "refusal": (4, 4)})


if __name__ == "__main__":
    parser = argparse.ArgumentParser(add_help=False)
    parser.add_argument("--impl", choices=["baseline", "starter", "reference"], default="starter")
    options, remaining = parser.parse_known_args()
    engine = importlib.import_module(options.impl)
    unittest.main(argv=[sys.argv[0]] + remaining, verbosity=2)
