"""Disposable accounts and fake providers only. Never submits an online job."""

import threading
import unittest
from http.client import HTTPConnection
from http.server import ThreadingHTTPServer
from unittest.mock import patch

import bridge as b


class ConnectTest(unittest.TestCase):
    def setUp(self):
        b.QUOTES.clear()
        b.TASKS.clear()
        self.balance = {"free_trial": {"unlim_available": True, "unlim_remaining": None}}
        self.zero = {"cost": {"credits": 0, "credits_exact": 0}, "quote_ref": "not-transferable"}

        self.draft = {
            "mode": "video",
            "model": "animation_studio_video",
            "channel": "unlimited",
            "prompt": "A flight",
            "media": [],
        }
        self.route = {"server": "codex_apps", "prefix": "higgsfield."}
        self.route_override = patch.object(b.profiles, "higgsfield", return_value=self.route)
        self.route_override.start()
        self.addCleanup(self.route_override.stop)
        self.catalog = {
            v: {
                "id": v,
                "controls": [{"type": "number", "name": "duration", "min": 3, "max": 30}],
                "unlimited": True,
                "free": True,
                "roles": ["image"],
            }
            for v in ("animation_studio_video", "user_model", "auto")
        }
        self.index = patch.object(b.caps, "index", return_value=self.catalog)
        self.index.start()
        self.addCleanup(self.index.stop)
        b.caps.CACHE.clear()

    def test_single_use(self):
        with patch.object(b.connectors, "Higgsfield") as mcp:
            h = mcp.return_value.__enter__.return_value
            h.tool.side_effect = [self.balance, self.zero, self.balance, {"results": [{"id": "one-job"}]}]
            price = b.quote(self.draft)
            args = h.tool.call_args_list[1].kwargs["params"]
            self.assertTrue(args["use_unlim"])
            self.assertFalse(args["use_credits"])
            self.assertEqual(args["count"], 1)
            self.assertEqual(args["model"], "animation_studio_video")
            self.assertNotIn("not-transferable", str(price))
            body = dict(price, confirmed=True)
            self.assertEqual(b.submit(body), {"id": "one-job"})
            with self.assertRaises(b.Problem):
                b.submit(body)
            self.assertEqual(h.tool.call_args_list[-1].kwargs, {"params": {"ref": "not-transferable"}})
            self.assertEqual(h.tool.call_count, 4)

    def test_stop_on_price_or_trial_change(self):
        for values in [
            {"credits": 0, "credits_exact": 0.01},
            {"credits": 1, "credits_exact": 0},
            {"credits": False},
            {},
            {"credits": "0"},
            {"credits": float("nan")},
            {"credits": -1},
            {"credits": float("inf")},
        ]:
            with self.assertRaises(b.Problem):
                b.charge(dict(self.zero, cost=values), "credits", "sample")
        for ch in ("free", "unlimited"):
            with self.assertRaises(b.Problem):
                b.charge(dict(self.zero, cost={"credits": 0.1}), ch, "test")
        for extra in [
            {"adjustments": {"model": {"used": "another"}}},
            {"unlim_choice": {"id": 1}},
            {"input_check": {"missing_roles": ["audio"]}},
        ]:
            with self.assertRaises(b.Problem):
                b.charge(dict(self.zero, **extra), "credits", "chosen")
        with patch.object(b.connectors, "Higgsfield") as mcp:
            h = mcp.return_value.__enter__.return_value
            h.tool.side_effect = [
                self.balance,
                self.zero,
                {"free_trial": {"unlim_available": True, "unlim_remaining": 0}},
            ]
            price = b.quote(self.draft)
            with self.assertRaises(b.Problem):
                b.submit(dict(price, confirmed=True))
            self.assertNotIn("generate_video", [c.args[0] for c in h.tool.call_args_list])

    def test_all_routes_job_and_spend_binding(self):
        for mode in b.caps.MODES:
            with self.subTest(mode=mode), patch.object(b.connectors, "Higgsfield") as mcp:
                h = mcp.return_value.__enter__.return_value
                job = "job-" + mode
                h.tool.side_effect = [
                    {"cost": {"credits": 12.5}, "quote_ref": "quote-id"},
                    {"results": [{"id": job}]},
                ]
                receipt = b.quote(
                    dict(
                        self.draft,
                        channel="credits",
                        mode=mode,
                        model="user_model",
                        maxCredits=12.5,
                        settings={"duration": 5},
                    )
                )
                self.assertEqual(receipt["credits"], 12.5)
                self.assertTrue(receipt["locked"])
                self.assertEqual(h.tool.call_count, 1)
                first = h.tool.call_args
                self.assertEqual(first.args, ("estimate_" + mode + "_cost",))
                self.assertEqual(first.kwargs["params"]["duration"], 5)
                self.assertTrue(first.kwargs["params"]["use_credits"])
                self.assertFalse(first.kwargs["params"].get("use_unlim"))
                with self.assertRaises(b.Problem):
                    b.submit(receipt)
                self.assertEqual(b.submit(dict(receipt, confirmed=True)), {"id": job})
                self.assertEqual(h.tool.call_count, 2)
                self.assertEqual(h.tool.call_args.args, ("generate_" + mode,))
                self.assertEqual(h.tool.call_args.kwargs, {"params": {"ref": "quote-id"}})
                self.assertEqual(b.TASKS[("higgsfield", job)], (self.route, mode))

    def test_no_switch_no_unchecked_submit(self):
        with patch.object(b.connectors, "Higgsfield") as mcp:
            h = mcp.return_value.__enter__.return_value
            paid = dict(self.draft, channel="credits")
            h.tool.return_value = {"cost": {"credits_exact": 12.5}, "quote_ref": "internal"}
            for bad in (
                {"channel": ""},
                {"channel": "auto"},
                {"maxCredits": 12},
                {"maxCredits": False},
                {"settings": {"prompt": "hidden"}},
                {"settings": {"duration": 99}},
                {"settings": {"count": 4}},
                {"channel": "free"},
            ):
                with self.assertRaises(b.Problem):
                    b.quote({**paid, **bad})
            for field, change in [
                ("credits", 0),
                ("mode", "audio"),
                ("model", "user_model"),
                ("locked", False),
                ("channel", "free"),
                ("confirmed", False),
                ("ticket", "not-a-ticket"),
            ]:
                quote = b.quote(paid)
                with self.assertRaises(b.Problem):
                    b.submit({**quote, "confirmed": True, field: change})
            stale = b.quote(paid)
            with patch.object(b.time, "monotonic", return_value=10**20), self.assertRaises(b.Problem):
                b.submit(dict(stale, confirmed=True))
            self.assertTrue(all(a.args[0].startswith("estimate_") for a in h.tool.call_args_list))
            h.tool.return_value = self.zero
            receipt = b.quote(dict(self.draft, channel="free"))
            self.assertEqual(receipt["channel"], "free")
            self.assertTrue(h.tool.call_args.kwargs["params"]["use_free_gens"])
            self.assertFalse(h.tool.call_args.kwargs["params"]["use_credits"])

    def test_unlocked_mesh_is_repriced(self):
        mesh = dict(self.draft, mode="3d", channel="credits", model="auto")
        result = {"cost": {"credits": 19.75}, "adjustments": {"params.model": {"used": "mesh-1"}}}
        with patch.object(b.connectors, "Higgsfield") as mcp:
            h = mcp.return_value.__enter__.return_value
            h.tool.side_effect = [
                result,
                result,
                dict(result, cost={"credits": 20}),
                result,
                result,
                {"results": [{"id": "mesh-job"}]},
            ]
            with self.assertRaises(b.Problem):
                b.quote(dict(mesh, maxCredits=25))
            receipt = b.quote(mesh)
            self.assertFalse(receipt["locked"])
            with self.assertRaises(b.Problem):
                b.submit(dict(receipt, confirmed=True))
            self.assertTrue(all(a.args[0] == "estimate_3d_cost" for a in h.tool.call_args_list))
            receipt = b.quote(mesh)
            b.submit(dict(receipt, confirmed=True))
            self.assertEqual(h.tool.call_args.args, ("generate_3d",))
            self.assertEqual(h.tool.call_args.kwargs, h.tool.call_args_list[-2].kwargs)

    def test_media_types_and_native_catalog(self):
        for data, typ in [
            (b"\x89PNG\r\n\x1a\n", "image/png"),
            (b"ID3", "audio/mpeg"),
            (b"RIFFxxxxWAVE", "audio/wav"),
            (b"xxxxftypisom", "video/mp4"),
        ]:
            self.assertEqual(b.sniff(data), typ)
        self.assertIsNone(b.sniff(b"<html>"))
        with self.assertRaises(b.Problem):
            b.material(dict(self.draft, media=[{"role": "image", "data": "data:image/png;base64,YWJj"}]), 3)
        with patch.object(b.connectors, "Higgsfield") as mcp:
            h = mcp.return_value.__enter__.return_value
            h.call.side_effect = [
                {"data": [], "nextCursor": "cursor"},
                {
                    "data": [
                        {
                            "name": "codex_apps",
                            "tools": {
                                "higgsfield.analyze": {
                                    "title": "Analyze",
                                    "_meta": {"authorization": "PRIVATE"},
                                    "inputSchema": {"properties": {"context": {}, "text": {}}},
                                },
                                "higgsfield._internal": {},
                                "other.search": {},
                                "gmail.read": {},
                            },
                        }
                    ]
                },
            ]
            view = b.tools_list({"provider": "higgsfield"})
            self.assertNotIn("PRIVATE", str(view))
            self.assertEqual(
                view["tools"],
                [{"name": "analyze", "fields": ["text"], "title": "Analyze", "readOnly": False}],
            )
            h.tool.assert_not_called()
            self.assertNotIn("/call", b.ROUTES)
        schema = b.caps.entry(
            {
                "id": "x",
                "parameters": [
                    {"name": "seed", "type": "number", "max": 12},
                    {"name": "key_url", "type": "string"},
                    {"name": "use_credits", "type": "bool"},
                ],
                "medias": [{"roles": ["audio_references", "video"]}],
            },
            "video",
        )
        self.assertEqual(schema["roles"], ["video", "audio"])
        self.assertEqual([i["name"] for i in schema["controls"]], ["seed"])
        with self.assertRaises(b.Problem):
            b.caps.validate_settings({"seed": False}, schema)

    def test_scoped_tasks_and_paths(self):
        self.assertNotIn("/ark", b.ROUTES)
        with self.assertRaises(b.Problem):
            b.models({"provider": "linkark"})
        with self.assertRaises(b.Problem):
            b.status({"id": "not-from-this-session", "provider": "higgsfield"})
        with self.assertRaises(b.Problem):
            b.status({"id": "job", "provider": "linkark"})
        with patch.object(b.connectors, "Higgsfield") as mcp:
            b.remember("job", "higgsfield")
            h = mcp.return_value.__enter__.return_value
            h.tool.return_value = {"jobs": [{"job_id": "job", "status": "running"}]}
            self.assertEqual(b.status({"id": "job", "provider": "higgsfield"}), {"status": "running"})
            self.assertEqual(h.tool.call_args.args[0], "jobs_wait")
        with self.assertRaises(b.Problem):
            b.material({"prompt": "x", "images": ["file:/private.png"]}, 1)

    def test_no_cross_origin_access(self):
        http = ThreadingHTTPServer((b.HOST, 0), b.Handler)
        port = http.server_address[1]
        thread = threading.Thread(target=http.serve_forever, daemon=True)
        thread.start()

        def call(method="POST", origin=b.ORIGIN, auth=b.CODE, path="/models", host=None):
            conn = HTTPConnection(b.HOST, port, timeout=3)
            headers = {
                "Host": host or b.HOST + ":" + str(port),
                "Origin": origin,
                "Content-Type": "application/json",
                "Authorization": "Bearer " + auth,
            }
            conn.request(method, path, body=b"{}", headers=headers)
            reply = conn.getresponse()
            result = reply.status, reply.getheader("Access-Control-Allow-Origin")
            reply.read()
            conn.close()
            return result

        try:
            with (
                patch.object(b, "PORT", port),
                patch.dict(b.ROUTES, {"/models": lambda data: {"data": []}}),
            ):
                self.assertEqual(call(), (200, b.ORIGIN))
                self.assertEqual(call(method="OPTIONS"), (204, b.ORIGIN))
                self.assertEqual(call(auth=""), (401, b.ORIGIN))
                self.assertEqual(call(origin=b.ORIGIN + ".invalid"), (403, None))
                self.assertEqual(call(path="/other"), (403, None))
                self.assertEqual(call(host="example.test"), (403, None))
        finally:
            http.shutdown()
            http.server_close()
            thread.join()


if __name__ == "__main__":
    unittest.main()
