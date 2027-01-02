from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import hashlib
import json
import re
import sqlite3
from contextlib import closing

DB = "returns.sqlite"
GENESIS = "0" * 64


def seal(height, previous, event):
    raw = json.dumps([height, previous, event], sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(raw.encode()).hexdigest()


def apply(orders, event):
    action, code, units = event["action"], event["code"], event["units"]
    if not re.fullmatch("[A-Z0-9-]{1,24}", code) or type(units) is not int or not 1 <= units <= 999:
        raise ValueError
    if action == "sale" and code not in orders:
        orders[code] = dict(sold=units, pending=0, returned=0)
        return
    order = orders[code]
    if action == "request" and units <= order["sold"] - order["pending"] - order["returned"]:
        order["pending"] += units
    elif action in ("accept", "reject") and units <= order["pending"]:
        order["pending"] -= units
        if action == "accept":
            order["returned"] += units
    else:
        raise ValueError


def run(data):
    with closing(sqlite3.connect(DB)) as db, db:
        db.execute("CREATE TABLE IF NOT EXISTS blocks(height INTEGER PRIMARY KEY, body TEXT, hash TEXT)")
        db.execute("BEGIN IMMEDIATE")
        orders, blocks, tip = {}, [], GENESIS
        for height, raw, digest in db.execute("SELECT * FROM blocks ORDER BY height"):
            event = json.loads(raw)
            if height != len(blocks)+1 or digest != seal(height, tip, event):
                raise ValueError
            apply(orders, event)
            blocks.append(dict(event=event, hash=digest))
            tip = digest
        if data:
            if data["tip"] != tip:
                raise ValueError
            event = {k: data[k] for k in ("code", "units", "action")}
            apply(orders, event)
            height = len(blocks)+1
            tip = seal(height, tip, event)
            db.execute("INSERT INTO blocks VALUES(?,?,?)", (height, json.dumps(event), tip))
            blocks.append(dict(event=event, hash=tip))
        return dict(orders=orders, blocks=blocks, tip=tip)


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
    ThreadingHTTPServer(("127.0.0.1", 8432), Handler).serve_forever()
