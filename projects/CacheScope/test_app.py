import io
import json
import unittest
from unittest.mock import patch
import app


class CacheTest(unittest.TestCase):
    def test_anomaly(self):
        pages = [1,2,3,4,1,2,5,1,2,3,4,5]
        self.assertEqual([app.simulate(pages, n, "FIFO")["faults"] for n in (3,4)], [9,10])

    def test_recency(self):
        for policy, victim in [("FIFO", 0), ("LRU", 1)]:
            trace = app.simulate([0,1,0,2], 2, policy)
            self.assertEqual(trace["steps"][-1]["victim"], victim)

    @patch.dict("os.environ", CACHE_MODEL="demo")
    def test_context(self):
        with patch("urllib.request.urlopen", return_value=io.BytesIO(b'{"response":"Test"}')) as call:
            result = app.explain("anomaly", "LRU", dict(hit=False, victim=0, page=3), 4)
            self.assertEqual(result["answer"], "Test")
            prompt = json.loads(call.call_args.args[0].data)["prompt"]
            self.assertIn("Anomaly", prompt)
            self.assertIn("evicted 0", prompt)

    def test_bounds(self):
        with self.assertRaises(ValueError):
            app.run(dict(size=2, pages="1", number=2, policy="LRU"))
