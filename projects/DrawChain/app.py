from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import hashlib
import json
import re
import sqlite3

DB = "brackets.db"


def digest(previous, event):
    payload = json.dumps([previous, event], separators=(",", ":"), sort_keys=True)
    return hashlib.sha256(payload.encode()).hexdigest()


def replay(rows):
    tip, matches, rounds = "0" * 64, [], []
    for height, raw, block in rows:
        event = json.loads(raw)
        if height != len(rounds) + 1 or digest(tip, event) != block:
            raise ValueError
        if height == 1:
            if not isinstance(event, list) or len(event) not in (4, 8, 16) or any(
                    not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9 ._-]{0,23}", name) for name in event):
                raise ValueError
            if len(set(name.lower() for name in event)) != len(event):
                raise ValueError
            matches = event.copy()
            label = "Seeded " + str(len(matches)) + " teams"
        else:
            if len(matches) < 2 or event not in matches[:2]:
                raise ValueError
            label = f"{matches[0]} vs {matches[1]} → {event}"
            matches = matches[2:] + [event]
        rounds.append(dict(label=label, hash=block))
        tip = block
    return dict(tip=tip, history=rounds, queue=matches)


def run(data):
    db = sqlite3.connect(DB)
    try:
        with db:
            db.execute("CREATE TABLE IF NOT EXISTS blocks(id INTEGER PRIMARY KEY, event TEXT, hash TEXT)")
            db.execute("BEGIN IMMEDIATE")
            rows = db.execute("SELECT * FROM blocks ORDER BY id").fetchall()
            state = replay(rows)
            if "event" not in data:
                return state
            if data["tip"] != state["tip"]:
                raise ValueError
            event = data["event"]
            row = (len(rows) + 1, json.dumps(event), digest(state["tip"], event))
            result = replay(rows + [row])
            db.execute("INSERT INTO blocks VALUES(?,?,?)", row)
            return result
    finally:
        db.close()




class Handler(BaseHTTPRequestHandler):
    def send_data(self, status, content, mime):
        self.send_response(status)
        self.send_header("Content-Type", mime + "; charset=utf-8")
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        self.wfile.write(content)

    def do_GET(self):
        if self.path != "/":
            return self.send_error(404)
        self.send_data(200, Path(__file__).with_name("index.html").read_bytes(), "text/html")

    def do_POST(self):
        try:
            size = int(self.headers["Content-Length"])
            if self.path != "/run" or not 0 < size <= 8192 or self.headers.get_content_type() != "application/json":
                raise ValueError
            data = json.loads(self.rfile.read(size))
            if not isinstance(data, dict):
                raise ValueError
            result = run(data)
        except (ValueError, KeyError, TypeError, AttributeError, OverflowError):
            return self.send_data(400, b'{"error":"Invalid request or state"}', "application/json")
        self.send_data(200, json.dumps(result).encode(), "application/json")


if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", 8422), Handler).serve_forever()
