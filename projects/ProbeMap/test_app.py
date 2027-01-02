import io
import json
import unittest
from unittest.mock import patch
import app


class ProbeTest(unittest.TestCase):
    def test_cluster(self):
        result = app.run(dict(keys="10 17 24 31", size=7))
        self.assertEqual(result["steps"][-1]["path"], [3, 4, 5, 6])
        self.assertIn("Collision", result["sources"])

    def test_wrap_and_full(self):
        result = app.run(dict(keys="1 3 3 5", size=2))
        self.assertEqual(result["steps"][1]["path"], [1, 0])
        self.assertEqual([s["outcome"] for s in result["steps"][2:]], ["Duplicate", "Full"])

    @patch.dict("os.environ", PROBE_MODEL="demo")
    def test_prompt(self):
        with patch("urllib.request.urlopen", return_value=io.BytesIO(b'{"response":"ok"}')) as call:
            result = app.run(dict(keys="0 3", size=3, question="load factor"))
            self.assertEqual(result["answer"], "ok")
            self.assertIn("occupied slots", json.loads(call.call_args.args[0].data)["prompt"])

    def test_invalid(self):
        with self.assertRaises(ValueError):
            app.run(dict(keys="-2", size=7))
