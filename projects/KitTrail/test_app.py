import unittest
from unittest.mock import patch
import app


class Loans(unittest.TestCase):
    def setUp(self):
        with patch('app.sqlite3.connect', return_value=app.sqlite3.connect(':memory:')):
            self.db = app.connect()
        self.addCleanup(self.db.close)
        self.loan = dict(item='cam', holder='M', action='Loan')
        app.handle(self.db, self.loan)

    def test_return(self):
        with self.assertRaises(ValueError):
            app.handle(self.db, self.loan)
        app.handle(self.db, dict(self.loan, action='Return'))
        self.assertIn('0 on loan', app.handle(self.db, {}))

    def test_tamper(self):
        self.db.execute("UPDATE blocks SET payload='changed'")
        self.db.commit()
        with self.assertRaisesRegex(ValueError, 'Invalid proof'):
            app.handle(self.db, {})
