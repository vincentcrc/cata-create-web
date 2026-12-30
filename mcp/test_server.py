"""Run with python3 -B -m unittest discover -s mcp. No credentials or network."""

import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import cata_create_web as server


def snapshot(revision=1, project_id="first", review=True, text="My script"):
    project = {
        "id": project_id,
        "name": "Fixture",
        "rev": revision,
        "script": text,
        "notes": "",
        "brief": "",
        "track": "",
        "gain": 1,
        "assets": [],
        "cards": [],
        "clips": [],
        "shots": [],
    }
    return {"review": review, "project": project}


class Pairing(unittest.TestCase):
    def setUp(self):
        self.s = server.Session()
        self.s.open_port = lambda: 4642
        self.code = self.s.tool("start_pairing", {})["code"].replace("-", "")[1:]
        self.token = self.s.exchange("/pair", self.code, {})["token"]
        self.edit = {
            "project_id": "first",
            "revision": 1,
            "documents": [{"field": "script", "mode": "append", "text": "New scene"}],
        }

    def test_single_use_and_scope(self):
        with self.assertRaises(server.Denied):
            self.s.exchange("/pair", self.code, {})
        with self.assertRaises(server.Denied):
            self.s.tool("get_project", {})
        self.s.exchange("/sync", self.token, snapshot(review=False))
        self.assertEqual(self.s.tool("get_project", {})["permission"], "read")
        self.assertEqual(
            self.s.tool("read_document", {"project_id": "first", "field": "script"})["text"], "My script"
        )
        with self.assertRaises(server.Denied):
            self.s.tool("list_assets", {"project_id": "second"})
        with self.assertRaises(server.Denied):
            self.s.tool("propose_edit", self.edit)
        for change in (
            snapshot(),
            snapshot(project_id="second", review=False),
            snapshot(review=False, text="inconsistent"),
        ):
            with self.assertRaises(server.Denied):
                self.s.exchange("/sync", self.token, change)
        self.s.tool("disconnect", {})
        with self.assertRaises(server.Denied):
            self.s.exchange("/sync", self.token, snapshot())
        self.assertIsNone(self.s.project)

    def test_changes_are_proposals_and_expire_on_conflict(self):
        self.s.exchange("/sync", self.token, snapshot())
        response = self.s.tool("propose_edit", self.edit)
        self.assertFalse(response["saved"])
        self.assertEqual(self.s.project["script"], "My script")
        with self.assertRaises(server.Denied):
            self.s.tool("propose_edit", self.edit)
        self.s.exchange("/sync", self.token, snapshot(2, text="Browser update"))
        self.assertEqual(
            self.s.tool("change_status", {"change_id": response["change_id"]})["status"], "conflict"
        )
        self.assertIsNone(self.s.pending)
        with self.assertRaises(server.Denied):
            self.s.tool("propose_edit", self.edit)

    def test_higgsfield_request_only_prepares_a_scoped_draft(self):
        self.s.exchange("/sync", self.token, {**snapshot(), "episode": "EP 02"})
        self.assertEqual(self.s.tool("get_project", {})["active_episode"], "EP 02")
        draft = {
            "project_id": "first",
            "revision": 1,
            "prompt": "A boat on the lake",
            "mode": "image",
            "model": "auto",
            "channel": "credits",
            "max_credits": 5,
        }
        for extra in [
            {"project_id": "other"},
            {"api_key": "invalid"},
            {"channel": "unlimited"},
            {"channel": "other"},
            {"prompt": " "},
            {"max_credits": False},
            {"shot_id": "not-shared"},
        ]:
            with self.assertRaises(server.Denied):
                self.s.tool("propose_higgsfield", {**draft, **extra})
        pending = self.s.tool("propose_higgsfield", draft)
        ident = pending["change_id"]
        self.assertEqual(self.s.pending["higgsfield"]["channel"], "credits")
        with self.assertRaises(server.Denied):
            self.s.exchange("/answer", self.token, {"id": ident, "revision": 2, "status": "saved"})
        self.s.exchange("/answer", self.token, {"id": ident, "revision": 1, "status": "prepared"})
        self.assertEqual(
            self.s.tool("change_status", {"change_id": ident}), {"status": "prepared", "revision": 1}
        )
        self.assertEqual(self.s.project, snapshot()["project"])

    def test_bad_project_fields_are_not_shared(self):
        doc = snapshot()
        doc["project"]["api_key"] = "should-be-ignored"
        with self.assertRaises(server.Denied):
            self.s.exchange("/sync", self.token, doc)
        doc = snapshot()
        doc["project"]["assets"] = [
            {"id": "p1", "name": "image", "kind": "image", "seconds": 0, "file": "private"}
        ]
        with self.assertRaises(server.Denied):
            self.s.exchange("/sync", self.token, doc)
        self.assertIsNone(self.s.project)

    def test_unavailable_assets_and_unknown_cards(self):
        self.s.exchange("/sync", self.token, snapshot())
        target = {"project_id": "first", "revision": 1}
        for operation, parameters in [
            ("propose_reference", {"type": "character", "name": "bird", "text": "", "asset": "missing"}),
            (
                "propose_cut",
                {"track": "", "gain": 1, "clips": [{"asset": "missing", "start": 0, "end": 4}]},
            ),
            (
                "propose_edit",
                {"shot_mode": "append", "shots": [{"seconds": 2, "action": "fly", "cards": ["missing"]}]},
            ),
        ]:
            with self.assertRaises(server.Denied):
                self.s.tool(operation, {**target, **parameters})
        self.assertIsNone(self.s.pending)

    def test_expired_session_erases_pending_data(self):
        self.s.exchange("/sync", self.token, snapshot())
        self.s.tool("propose_edit", self.edit)
        self.s.fresh = server.time.monotonic() - 1
        with self.assertRaises(server.Denied):
            self.s.tool("get_project", {})
        self.assertFalse(self.s.token)
        self.assertIsNone(self.s.project)
        self.assertIsNone(self.s.pending)


class Media(unittest.TestCase):
    def test_inbox_file_only(self):
        with tempfile.TemporaryDirectory() as base:
            folder = Path(base).resolve() / "inbox"
            folder.mkdir()
            outside = folder.parent / "outside.png"
            outside.write_bytes(b"\x89PNG\r\n\x1a\n" + b"x" * 64)
            try:
                (folder / "point.png").symlink_to(outside)
            except OSError:
                pass
            (folder / "plain.png").write_bytes(b"plain text")
            with patch.object(server, "INBOX", folder):
                for path in (
                    "../outside.png",
                    "point.png",
                    "plain.png",
                    ".hidden.png",
                    "other.txt",
                    str(outside),
                ):
                    with self.assertRaises(server.Denied):
                        server.inbox_media(path)


if __name__ == "__main__":
    unittest.main()
