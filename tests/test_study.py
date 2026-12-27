"""Run with python -m unittest discover -s tests."""

import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace

from aiohttp import web

from app import server


class StudyTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.db = server.Store(Path(temp.name))
        self.addCleanup(self.db.db.close)

    def test_course(self):
        self.assertEqual(len(server.lessons), 31)
        self.assertEqual(len(server.question_ids), 70)
        self.assertEqual(len(server.stars), 145)
        self.assertEqual(len(server.exams), 36)
        for lesson in server.lessons:
            self.assertEqual(sum(row.startswith("?") for row in lesson["l"]), 1)
            for problem in lesson["q"]:
                self.assertEqual(len(problem), 5)
        for asset in server.ASSETS.values():
            self.assertTrue(asset.is_file())
        for pc in (False, True):
            html = server.page_source(pc)
            self.assertIn("sync.js", html)
            self.assertNotIn("standalone.js", html)

    def test_progress_and_incremental_fetch(self):
        self.db.update({"Q0_0": [2, 0], "*ex1": [True, 0]})
        first = self.db.version
        self.db.update({"nA0": ["笔记", 0]})
        self.assertEqual(self.db.data(first), {"nA0": ["笔记", first + 1]})
        self.db.update({"Q0_0": [0, 0], "*ex1": [False, 0]}, merge=True)
        self.assertEqual(self.db.data()["Q0_0"][0], 2)
        self.assertTrue(self.db.data()["*ex1"][0])

    def test_concurrent_note_edits(self):
        self.db.update({"nQ4_0": ["解法甲", 0]})
        conflicts, _ = self.db.update({"nQ4_0": ["解法乙", 0]})
        note = self.db.data()["nQ4_0"][0]
        self.assertEqual(conflicts, ["nQ4_0"])
        self.assertIn("解法甲", note)
        self.assertIn("解法乙", note)

    def test_invalid_batch_does_not_change_progress(self):
        for key, val in [
            ("A0", 4),
            ("nQ999_0", "text"),
            ("Q0_1", True),
            ("*A0", "yes"),
        ]:
            with self.assertRaises(web.HTTPBadRequest):
                self.db.update({"Q0_0": [1, 0], key: [val, 0]})
            self.assertEqual(self.db.data(), {})

    def test_pairing_key_reset(self):
        reader = server.Reader(
            SimpleNamespace(
                data=Path(self.enterContext(tempfile.TemporaryDirectory())),
                port=18763,
                test=True,
            )
        )
        self.addCleanup(reader.db.db.close)
        self.assertIsNone(reader.info()["active"])
        self.assertNotIn("url", reader.info())
        self.assertNotEqual(reader.db.token, reader.db.secret("link", True))
