from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json
import os
import re
import urllib.request

GUIDE = {
    "Home": "The remainder key % size gives the starting slot for nonnegative keys.",
    "Collision": "A different key in the desired slot causes a collision. Linear probing advances one slot at a time.",
    "Wrap": "After the final slot, probing wraps to slot zero.",
    "Duplicate": "A set keeps one copy of each key. Finding the same key stops insertion.",
    "Full": "After visiting every slot without finding a match or vacancy, insertion fails.",
    "Load": "Load factor equals occupied slots divided by capacity. Long clusters can slow searches.",
}


def insert(table, key):
    size = len(table)
    start = key % size
    path = []
    for offset in range(size):
        index = (start + offset) % size
        path.append(index)
        if table[index] is None:
            table[index] = key
            return path, "Inserted"
        if table[index] == key:
            return path, "Duplicate"
    return path, "Full"


def retrieve(path, outcome, question):
    tags = ["Home"]
    if len(path) > 1:
        tags.append("Collision")
    if 0 in path[1:]:
        tags.append("Wrap")
    if outcome in GUIDE:
        tags.append(outcome)
    tokens = set(re.findall(r"[a-z]+", question.lower())) - set("a an in the is to of at".split())
    scores = {k: len(tokens.intersection(re.findall(r"[a-z]+", (k+" "+v).lower())))
              for k, v in GUIDE.items()}
    for tag in sorted(scores, key=scores.get, reverse=True)[:2]:
        if scores[tag] and tag not in tags:
            tags.append(tag)
    return {tag: GUIDE[tag] for tag in tags}


def run(data):
    size = int(data["size"])
    keys = data["keys"].replace(",", " ").split()
    question = data.get("question", "").strip()
    if not (2 <= size <= 23 and 1 <= len(keys) <= 50 and len(question) <= 250
            and all(re.fullmatch("[0-9]{1,6}", key) for key in keys)):
        raise ValueError
    table = [None] * size
    steps = []
    for key in map(int, keys):
        path, outcome = insert(table, key)
        steps.append(dict(key=key, path=path, outcome=outcome, table=table.copy()))
    step = steps[-1]
    sources = retrieve(path, outcome, question)
    summary = f"{key} % {size} = {path[0]}. {outcome} after {len(path)} slot checks."
    answer = summary + " " + " ".join(sources.values())
    mode = "Trace + guide"
    if question and (model := os.getenv("PROBE_MODEL")):
        prompt = ("Explain the last insertion using only this trace and guide. "
                  "If unsupported, say so. Cite guide headings. " +
                  json.dumps([steps[-2:], sources, question]))
        request = urllib.request.Request("http://127.0.0.1:11434/api/generate",
            json.dumps(dict(model=model, prompt=prompt, stream=False)).encode(),
            {"Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(request, timeout=25) as reply:
                text = json.load(reply)["response"].strip()
                if text:
                    answer, mode = text, "Local model"
        except (OSError, ValueError, KeyError, TypeError, AttributeError):
            mode = "Model unavailable · trace + guide"
    return dict(steps=steps, sources=sources, answer=answer, mode=mode)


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
    ThreadingHTTPServer(("127.0.0.1", 8431), Handler).serve_forever()
