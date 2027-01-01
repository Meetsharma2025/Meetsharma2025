import unittest
import tempfile
import sqlite3
import app


class CupTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        app.DB = folder.name + "/cup.db"
        self.start = app.run(dict(event=list("ABCD"), tip="0"*64))

    def test_final(self):
        state = self.start
        for winner in "BDB":
            state = app.run(dict(event=winner, tip=state["tip"]))
        self.assertEqual(app.run({})["queue"], ["B"])
        with self.assertRaises(ValueError):
            app.run(dict(event="B", tip=state["tip"]))

    def test_stale_and_wrong_team(self):
        with self.assertRaises(ValueError):
            app.run(dict(event="C", tip=self.start["tip"]))
        app.run(dict(event="A", tip=self.start["tip"]))
        with self.assertRaises(ValueError):
            app.run(dict(event="C", tip=self.start["tip"]))
        self.assertEqual(len(app.run({})["history"]), 2)

    def test_modified_draw(self):
        db = sqlite3.connect(app.DB)
        with db:
            db.execute("UPDATE blocks SET event = replace(event,'A','Z')")
        db.close()
        with self.assertRaises(ValueError):
            app.run({})
