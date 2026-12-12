"""Exercise the projects without a paid model or a network connection."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from pathlib import Path
import tempfile
import unittest
from unittest.mock import Mock, patch

import coding
import support


class ProjectTests(unittest.TestCase):
    def test_baseline_and_two_paraphrases(self):
        with closing(support.connect()) as db:
            report = support.evaluate(db)
            self.assertEqual(report["recall_at_3"], "4/6")
            self.assertEqual(report["reference_or_abstention"], "6/8")
            self.assertEqual([c["question"] for c in report["cases"] if not c["passed"]],
                             ["钱几天能回到卡里？", "开票时公司名字填在哪儿？"])
            self.assertEqual(support.consult(db, "退款到账")["ref"], "R1@2")

    def test_private_text_filtered_before_embedding_and_citation(self):
        model = Mock(name="stub")
        model.name = "demo"
        model.embed.side_effect = lambda texts: [[1, 0] for _ in texts]
        with closing(support.connect()) as db:
            for bad in ({"action": "answer", "ref": "S1@1", "quote": "松树"},
                        {"action": "answer", "ref": "R1@2", "quote": "七个工作日"},
                        {"action": "approve"}):
                model.propose.return_value = bad, None
                with self.assertRaises(ValueError):
                    support.consult(db, "复核队列", model=model)
            self.assertNotIn("松树", str(model.embed.call_args))
            self.assertNotIn("S1@1", str(model.propose.call_args))
            self.assertEqual(support.consult(db, "复核队列", staff=True)["ref"], "S1@1")

    def test_approval_survives_restart_and_parallel_retries(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "app.sqlite3"
            with closing(support.connect(path)) as db:
                support.draft(db, "id-1", "延保")
                with self.assertRaises(PermissionError):
                    support.review(db, "id-1", True, False)
                with self.assertRaises(ValueError):
                    support.draft(db, "id-1", "换货")

            def approve(_):
                with closing(support.connect(path)) as db:
                    return support.review(db, "id-1", True, True)

            with ThreadPoolExecutor(max_workers=4) as workers:
                receipts = list(workers.map(approve, range(8)))
            self.assertEqual({r["ticket"] for r in receipts}, {1})
            with closing(support.connect(path)) as db:
                self.assertEqual(db.execute("SELECT count(*) FROM tickets").fetchone()[0], 1)
                with self.assertRaises(ValueError):
                    support.review(db, "id-1", False, True)

    def test_coding_retries_only_reviewed_candidates_in_copy(self):
        source = coding.FIXTURE / "hours.py"
        before = source.read_bytes()
        model = Mock()
        model.chat.side_effect = [({"choice": "open"}, {}), ({"choice": "close"}, {})]
        result = coding.repair(model)
        self.assertEqual([case["minute"] for case in result["before"]], [1080])
        self.assertEqual([case["minute"] for case in result["attempts"][0]["failed"]], [540, 1080])
        self.assertTrue(result["ready_for_review"])
        self.assertEqual(result["after"], [])
        self.assertEqual(source.read_bytes(), before)
        model.chat.side_effect = [({"choice": "other"}, {})]
        with self.assertRaises(ValueError):
            coding.repair(model)


class ServiceTests(unittest.IsolatedAsyncioTestCase):
    async def test_http_review_and_conflicts(self):
        import httpx
        from api import create_app
        with tempfile.TemporaryDirectory() as tmp, patch.dict(
                "os.environ", {"LBB_STAFF_KEY": "sample", "LBB_LIVE": "0"}):
            app = create_app(Path(tmp) / "service.sqlite3")
            transport = httpx.ASGITransport(app=app)
            async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
                async def ask(text):
                    return await client.post("/consult", json={"request_id": "r1", "question": text})
                self.assertEqual((await ask("   ")).status_code, 422)
                self.assertEqual((await ask("如何申请延长保修？")).json()["draft"]["status"], "pending")
                self.assertEqual((await ask("另一项咨询")).status_code, 409)
                path = "/drafts/r1/review"
                self.assertEqual((await client.post(path, json={"approve": True})).status_code, 403)
                client.headers["Authorization"] = "Bearer sample"
                self.assertEqual((await client.post(path, json={"approve": "false"})).status_code, 422)
                self.assertIsNone((await client.post(path, json={"approve": False})).json()["ticket"])
                self.assertEqual((await client.post(path, json={"approve": True})).status_code, 409)

    async def test_model_contract_and_malformed_response(self):
        import httpx
        from api import create_app
        cfg = {"LBB_LIVE": "1", "LBB_MODEL_URL": "http://demo.invalid/v1",
               "LBB_CHAT_MODEL": "test", "LBB_EMBED_MODEL": "vectors"}
        with tempfile.TemporaryDirectory() as tmp, patch.dict("os.environ", cfg), patch("httpx.post") as post:
            app = create_app(Path(tmp) / "service.sqlite3")
            transport = httpx.ASGITransport(app=app)
            vectors = {"data": [{"index": i, "embedding": [1, i]} for i in reversed(range(4))]}
            chat = {"choices": [{"message": {"content":
                '{"action":"answer","ref":"R1@2","quote":"三个工作日"}'}}], "usage": {"total_tokens": 15}}
            post.side_effect = [Mock(**{"json.return_value": data}) for data in (vectors, chat, vectors, {})]
            async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
                item = {"request_id": "r2", "question": "退款到账"}
                out = (await client.post("/consult", json=item)).json()
                self.assertEqual(out["answer"], "三个工作日")
                self.assertEqual(out["trace"]["usage"]["chat"]["total_tokens"], 15)
                self.assertEqual((await client.post("/consult", json=item)).status_code, 502)
                self.assertTrue(post.call_args_list[0].args[0].endswith("/embeddings"))
                self.assertTrue(post.call_args_list[1].args[0].endswith("/chat/completions"))
