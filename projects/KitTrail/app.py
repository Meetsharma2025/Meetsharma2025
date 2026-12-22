"""A local proof-of-work chain for lab equipment loans."""
import hashlib
import json
import sqlite3
import time


def connect():
    db = sqlite3.connect('loans.db')
    db.execute('CREATE TABLE IF NOT EXISTS blocks (height INTEGER PRIMARY KEY, payload TEXT, digest TEXT)')
    return db


def digest(payload):
    return hashlib.sha256(payload.encode()).hexdigest()


def handle(db, data):
    with db:
        db.execute('BEGIN IMMEDIATE')
        previous = '0' * 64
        holders = {}
        history = []
        for index, (height, payload, proof) in enumerate(db.execute(
                'SELECT * FROM blocks ORDER BY height'), 1):
            if height != index or proof != digest(payload) or not proof.startswith('000'):
                raise ValueError(f'Invalid proof at block {index}')
            block = json.loads(payload)
            if block['previous'] != previous or block['height'] != index:
                raise ValueError(f'Broken link at block {index}')
            previous = proof
            item = block['item']
            holders[item] = block['holder']
            status = holders[item] or 'Returned'
            history.append(f"#{index} · {item} · {status} · {block['utc']} UTC\n{proof}")
        if 'item' in data:
            item = data['item'].strip().upper()
            name = data['holder'].strip()
            action = data['action']
            if not item or max(len(item), len(name)) > 64 or action not in ('Loan', 'Return'):
                raise ValueError('Check equipment ID and action. Fields allow 64 characters.')
            if action == 'Loan' and (holders.get(item) or not name):
                raise ValueError('Loan requires an available item and borrower.')
            if action == 'Return' and not holders.get(item):
                raise ValueError('No active loan for that item.')
            height = len(history) + 1
            block = dict(height=height, previous=previous, item=item,
                         holder=name if action == 'Loan' else '',
                         utc=time.strftime('%Y-%m-%d %H:%M:%S', time.gmtime()), nonce=0)
            while True:
                payload = json.dumps(block, sort_keys=True)
                proof = digest(payload)
                if proof.startswith('000'):
                    break
                block['nonce'] += 1
            db.execute('INSERT INTO blocks VALUES (?,?,?)', (height, payload, proof))
            return f'Block #{height} saved and linked.\n{proof}'
        active = [f'{item} → {who}' for item, who in holders.items() if who]
        return (f'{len(history)} blocks verified · {len(active)} on loan\n' +
                '\n'.join(active) + '\n\n' + '\n\n'.join(reversed(history)))


from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class Handler(BaseHTTPRequestHandler):
    def reply(self, status, body, mime='text/plain'):
        self.send_response(status)
        self.send_header('Content-Type', mime + '; charset=utf-8')
        self.end_headers()
        self.wfile.write(body.encode())

    def do_GET(self):
        self.reply(200, Path(__file__).with_name('index.html').read_text('utf8'), 'text/html')

    def do_POST(self):
        if self.path != '/api' or self.headers.get('Content-Type') != 'application/json':
            return self.reply(400, 'Expected JSON at /api')
        db = connect()
        try:
            size = int(self.headers.get('Content-Length', '0'))
            if not 0 < size <= 200000:
                raise ValueError('Request must be 1–200000 bytes.')
            data = json.loads(self.rfile.read(size))
            if not isinstance(data, dict) or not all(isinstance(v, str) for v in data.values()):
                raise ValueError('Expected text fields.')
            self.reply(200, handle(db, data))
        except (ValueError, KeyError) as error:
            self.reply(400, str(error))
        except sqlite3.Error:
            self.reply(503, 'Database unavailable.')
        finally:
            db.close()


if __name__ == '__main__':
    ThreadingHTTPServer(('127.0.0.1', 8102), Handler).serve_forever()
