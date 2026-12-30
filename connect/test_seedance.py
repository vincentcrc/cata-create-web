"""Local fixtures only. Never use real keys or submit an external task."""

import json
import unittest
from unittest.mock import patch

import seedance as s
from store import Problem


class TestSeedance(unittest.TestCase):
    def setUp(self):
        s.USED.clear()
        s.JOBS.clear()
        auth = patch.dict(s.KEYS, {"fal": "dummy-f", "replicate": "dummy-r", "runway": "dummy-w"}, clear=True)
        auth.start()
        self.addCleanup(auth.stop)
        opener = patch.object(s, "build_opener")
        self.open = opener.start().return_value.open
        self.addCleanup(opener.stop)
        self.task = {
            "provider": "fal",
            "model": "bytedance/seedance-2.6/flash/text-to-video",
            "prompt": "A morning sky",
            "resolution": "1080p",
            "seconds": 5,
            "confirmed": True,
            "nonce": "564fe819-2d8f-4f97-98f9-a8412d949de3",
        }

    def responses(self, *items):
        self.open.return_value.__enter__.return_value.read.side_effect = [
            json.dumps(x).encode() for x in items
        ]

    def test_pair_without_generation(self):
        self.assertEqual(s.check({"provider": "fal"}), {"provider": "fal", "configured": True})
        with patch.dict(s.KEYS, {}, clear=True), self.assertRaises(Problem):
            s.check({"provider": "fal"})
        self.open.assert_not_called()

    def test_fal_queue_and_result(self):
        url = "https://example.org/output.mp4"
        self.responses(
            {"request_id": "one-job"},
            {"status": "IN_QUEUE"},
            {"status": "COMPLETED"},
            {"video": {"url": url}},
        )
        job = s.create(self.task)
        query = dict(job, provider="fal")
        self.assertEqual(s.result(query), {"status": "running"})
        self.assertEqual(s.result(query), {"status": "succeeded", "url": url})
        reqs = [call.args[0] for call in self.open.call_args_list]
        self.assertEqual(reqs[0].full_url, s.FAL + self.task["model"])
        self.assertEqual(
            json.loads(reqs[0].data),
            {
                "prompt": self.task["prompt"],
                "resolution": "1080p",
                "duration": "5",
                "aspect_ratio": "16:9",
                "generate_audio": False,
            },
        )
        base = s.FAL + "bytedance/seedance-2.6/requests/one-job"
        self.assertEqual([r.full_url for r in reqs[1:]], [base + "/status", base + "/status", base])
        self.assertTrue(all(r.get_header("Authorization") == "Key dummy-f" for r in reqs))
        with self.assertRaises(Problem):
            s.create(self.task)
        with self.assertRaises(Problem):
            s.result(dict(query, provider="replicate"))
        self.assertEqual(self.open.call_count, 4)

    def test_replicate_official_model(self):
        url = "https://example.org/file.mp4"
        self.responses({"id": "abc123"}, {"status": "processing"}, {"status": "succeeded", "output": url})
        args = dict(self.task, provider="replicate", model="bytedance/seedance-2.0")
        job = s.create(args)
        query = dict(job, provider="replicate")
        self.assertEqual(s.result(query)["status"], "running")
        self.assertEqual(s.result(query)["url"], url)
        reqs = [call.args[0] for call in self.open.call_args_list]
        self.assertTrue(all(r.get_header("Authorization") == "Bearer dummy-r" for r in reqs))
        self.assertEqual(reqs[0].full_url, s.REPLICATE + "models/bytedance/seedance-2.0/predictions")
        self.assertEqual(reqs[-1].full_url, s.REPLICATE + "predictions/abc123")
        self.assertEqual(json.loads(reqs[0].data)["input"]["duration"], 5)

    def test_runway_text_and_query(self):
        url = "https://example.org/file.mp4"
        self.responses({"id": "id-one"}, {"status": "THROTTLED"}, {"status": "SUCCEEDED", "output": [url]})
        job = s.create(dict(self.task, provider="runway", model="seedance2_6"))
        query = dict(job, provider="runway")
        self.assertEqual(s.result(query)["status"], "running")
        self.assertEqual(s.result(query)["url"], url)
        reqs = [call.args[0] for call in self.open.call_args_list]
        self.assertTrue(all(r.get_header("Authorization") == "Bearer dummy-w" for r in reqs))
        self.assertTrue(all(r.get_header("X-runway-version") == "2024-11-06" for r in reqs))
        self.assertEqual(reqs[0].full_url, s.RUNWAY + "text_to_video")
        self.assertEqual(reqs[-1].full_url, s.RUNWAY + "tasks/id-one")
        self.assertEqual(
            json.loads(reqs[0].data),
            {
                "model": "seedance2_6",
                "promptText": self.task["prompt"],
                "ratio": "1920:1080",
                "audio": False,
                "duration": 5,
            },
        )

    def test_limits_and_no_fallback(self):
        for change in (
            {"confirmed": False},
            {"provider": "other"},
            {"seconds": 3},
            {"seconds": 4.5},
            {"prompt": ""},
            {"provider": "replicate", "model": "bytedance/seedance-2.6"},
            {"provider": "replicate", "model": "bytedance/seedance-2.5"},
            {"model": "bytedance/seedance-2.0/text-to-video", "seconds": 16},
            {"resolution": "4k"},
            {"endpoint": "https://example.org"},
            {"model": "bytedance/seedance-3.0"},
        ):
            with self.assertRaises(Problem):
                s.create(dict(self.task, **change))
        self.open.assert_not_called()
        self.open.side_effect = TimeoutError()
        with self.assertRaises(Problem):
            s.create(self.task)
        with self.assertRaises(Problem):
            s.create(self.task)
        self.open.assert_called_once()

    def test_unknown_job_and_failed_result(self):
        with self.assertRaises(Problem):
            s.result({"provider": "fal", "id": "missing"})
        self.open.assert_not_called()
        self.responses({"request_id": "ok"}, {"status": "FAILED"})
        s.create(self.task)
        with self.assertRaises(Problem):
            s.result({"provider": "fal", "id": "ok"})
        self.assertEqual(self.open.call_count, 2)


if __name__ == "__main__":
    unittest.main()
