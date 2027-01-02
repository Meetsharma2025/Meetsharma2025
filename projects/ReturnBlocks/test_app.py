import sqlite3
import tempfile
import unittest
import app


class ReturnTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        app.DB = folder.name + "/test.db"
        self.record("sale", 3)

    def record(self, action, units):
        return app.run(dict(tip=app.run({})["tip"], action=action, code="A", units=units))

    def test_partial(self):
        self.record("request", 2)
        self.record("accept", 1)
        self.record("reject", 1)
        self.assertEqual(self.record("request", 2)["orders"]["A"], dict(sold=3, pending=2, returned=1))

    def test_limits(self):
        self.record("request", 3)
        for action in ["sale", "request"]:
            with self.assertRaises(ValueError):
                self.record(action, 1)
        self.record("accept", 3)
        with self.assertRaises(ValueError):
            self.record("request", 1)

    def test_stale(self):
        with self.assertRaises(ValueError):
            app.run(dict(action="request", code="A", units=1, tip=app.GENESIS))

    def test_tampering(self):
        with sqlite3.connect(app.DB) as db:
            db.execute("UPDATE blocks SET hash='changed'")
        db.close()
        with self.assertRaises(ValueError):
            app.run({})
