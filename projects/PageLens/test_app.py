import unittest
from unittest.mock import patch
import app


class Search(unittest.TestCase):
    def setUp(self):
        with patch('app.sqlite3.connect', return_value=app.sqlite3.connect(':memory:')):
            self.db = app.connect()
        self.addCleanup(self.db.close)
        app.handle(self.db, dict(title='Routing', body='RIP uses hop count.'))

    @patch.dict('os.environ', NOTES_MODEL='')
    def test_replace(self):
        self.assertIn('[1] Routing', app.handle(self.db, dict(question='RIP')))
        app.handle(self.db, dict(title='Routing', body='OSPF'))
        self.assertIn('No matching', app.handle(self.db, dict(question='RIP')))

    @patch.dict('os.environ', NOTES_MODEL='test')
    @patch('app.urlopen')
    def test_generation(self, request):
        request.return_value.__enter__.return_value.read.return_value = b'{"response":"Hop count [1]"}'
        result = app.handle(self.db, dict(question='RIP'))
        self.assertIn('Hop count [1]', result)
        self.assertIn(b'RIP uses hop count', request.call_args.args[0].data)
        request.side_effect = OSError()
        self.assertIn('unavailable', app.handle(self.db, dict(question='RIP')))
