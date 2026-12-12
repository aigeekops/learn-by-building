"""The public examples double as reproducible acceptance checks."""
from contextlib import closing
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import Mock, patch

import httpx
import benchmark
import editorial as ed
import support
from api import create_app


class ResearchTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.path = Path(directory.name) / "demo.db"
        self.docs = support.read("editorial.json")
        self.topic = "栖木 2.0 新增了什么功能？"
        ed.create(self.path, "a", self.topic, self.docs, "offline")

    def run_agent(self, key="a", model=None, after=0):
        token = ed.claim(self.path, key, "live" if model else "offline")
        return ed.run(self.path, key, token, model, after=after)

    def test_snapshot_and_duplicate_request(self):
        self.assertEqual(ed.create(self.path, "a", self.topic, self.docs, "offline")["state"], "pending")
        with self.assertRaises(ed.Conflict):
            ed.create(self.path, "a", self.topic, self.docs[:-1], "offline")
        with self.assertRaises(ed.Conflict):
            ed.claim(self.path, "a", "live")
        self.assertEqual(ed.get(self.path, "a")["events"], [])

    def test_no_query_control_and_bm25(self):
        results = benchmark.comparisons()
        self.assertEqual([(r["size"], r["top3"], r["first"]) for r in results],
                         [(4, 6, 2), (10, 0, 0), (10, 4, 4)])
        self.assertEqual(results[-1]["rows"][-1]["refs"], ["T6@1"])
        for report in results:
            for row in report["rows"]:
                if not row.get("staff"):
                    self.assertNotIn("S1@1", row["refs"])

    def test_tool_boundary_and_budget(self):
        for i, proposal in enumerate([{"tool": "approve"}, {"tool": "read", "ref": "release@1"},
                                      {"tool": "search", "query": "栖木", "write": True},
                                      {"tool": "search", "query": "栖木"}]):
            model = Mock()
            model.chat.return_value = proposal, {"total_tokens": 12}
            key = str(i)
            ed.create(self.path, key, self.topic, self.docs, "live")
            events = list(self.run_agent(key, model))
            self.assertEqual(events[-1]["tool"], "blocked")
            self.assertEqual(model.chat.call_count, ed.BUDGET if i == 3 else 1)
            self.assertEqual(events[0]["tokens"], 12)

    def test_resume_after_interruption(self):
        with closing(self.run_agent()) as stream:
            self.assertEqual(next(stream)["seq"], 1)
            with self.assertRaises(ed.Conflict):
                ed.claim(self.path, "a", "offline")
        self.assertEqual([e["seq"] for e in self.run_agent(after=1)], [2, 3])
        self.assertEqual([e["seq"] for e in self.run_agent()], [1, 2, 3])
        self.assertEqual(list(self.run_agent(after=3)), [])

    def test_model_timeout_and_bad_quote(self):
        ed.create(self.path, "b", self.topic, self.docs, "live")
        model = Mock()
        model.chat.side_effect = [({"tool": "search", "query": self.topic}, None),
                                  httpx.ReadTimeout("timeout"),
                                  ({"tool": "read", "ref": "release@1"}, None),
                                  ({"tool": "draft", "ref": "release@1",
                                    "angle": self.topic, "quote": "虚构数据"}, None)]
        with self.assertRaises(httpx.ReadTimeout):
            list(self.run_agent("b", model))
        events = list(self.run_agent("b", model, 1))
        self.assertEqual([e["tool"] for e in events], ["read", "blocked"])
        with self.assertRaises(ed.Conflict):
            ed.review(self.path, "b", True)

    def test_evidence_support_still_requires_review(self):
        self.assertEqual(ed.sample("海外销量多少？")[-1]["tool"], "abstain")
        self.assertEqual(ed.sample("市场份额是多少？")[-1]["ref"], "rumour@1")
        self.assertEqual(ed.sample(self.topic)[-1]["ref"], "release@1")
        with self.assertRaises(ed.Conflict):
            ed.review(self.path, "a", True)
        list(self.run_agent())
        self.assertEqual(ed.review(self.path, "a", False), ed.review(self.path, "a", False))
        with self.assertRaises(ed.Conflict):
            ed.review(self.path, "a", True)
        self.assertEqual(len(ed.get(self.path, "a")["events"]), 4)


class DeskTests(unittest.IsolatedAsyncioTestCase):
    async def test_full_flow(self):
        with tempfile.TemporaryDirectory() as tmp, patch.dict(
                os.environ, {"LBB_STAFF_KEY": "demo", "LBB_LIVE": "0"}):
            transport = httpx.ASGITransport(app=create_app(Path(tmp) / "demo.db"))
            async with httpx.AsyncClient(transport=transport, base_url="http://local") as client:
                self.assertEqual((await client.get("/studio")).status_code, 200)
                sources = (await client.get("/samples")).json()["sources"]
                item = dict(request_id="id1", topic="栖木 2.0 新增了什么功能？", sources=sources)
                post = client.post
                self.assertEqual((await post("/research", json=item)).status_code, 200)
                self.assertEqual((await post("/research", json=dict(item, topic="其他"))).status_code, 409)
                self.assertEqual((await post("/research", json=dict(item, sources=sources*2))).status_code, 422)
                url = "/research/id1"
                self.assertEqual((await post(url+"/run?after=1")).status_code, 422)
                result = await post(url+"/run")
                self.assertTrue(result.headers["content-type"].startswith("text/event-stream"))
                events = [json.loads(line[6:]) for line in result.text.splitlines() if line.startswith("data: ")]
                self.assertEqual([e["tool"] for e in events], ["search", "read", "draft"])
                self.assertEqual((await client.get(url)).json()["events"], events)
                self.assertEqual((await post(url+"/run?after=2")).text.count("data: "), 1)
                self.assertEqual((await post(url+"/review", json={"approve": True})).status_code, 403)
                client.headers["Authorization"] = "Bearer demo"
                saved = await post(url+"/review", json={"approve": True})
                self.assertEqual(saved.json()["state"], "approved")
                self.assertEqual((await post(url+"/review", json={"approve": False})).status_code, 409)
                self.assertEqual((await client.get("/research/wrong")).status_code, 404)
