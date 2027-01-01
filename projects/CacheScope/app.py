from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json
import os
import re
import urllib.request

NOTES = {
    "FIFO": "First in, first out evicts the oldest arrival. A hit leaves the queue unchanged.",
    "LRU": "Least recently used evicts the page whose last access was earliest. A hit refreshes recency.",
    "Fault": "A missing page causes a fault even when a free frame exists. Only a full cache requires eviction.",
    "Hit": "A resident page is a hit. It needs no new frame.",
    "Anomaly": "FIFO can have more faults with more frames. Compare 3 and 4 frames on the default trace."
}


def simulate(pages, size, policy):
    queue, steps = [], []
    for page in pages:
        hit = page in queue
        victim = None
        if hit and policy == "LRU":
            queue.remove(page)
        if not hit and len(queue) == size:
            victim = queue.pop(0)
        if page not in queue:
            queue.append(page)
        steps.append(dict(page=page, hit=hit, victim=victim, frames=queue.copy()))
    return dict(steps=steps, faults=sum(not s["hit"] for s in steps))


def explain(question, policy, step, number):
    terms = set(re.findall(r"[a-z]+", question.lower())) - set("the is a of why what in".split())
    def score(key):
        words = re.findall(r"[a-z]+", (key + " " + NOTES[key]).lower())
        return len(terms.intersection(words))

    keys = [policy, "Hit" if step["hit"] else "Fault"]
    extra = max(NOTES, key=score)
    if score(extra) and extra not in keys:
        keys.append(extra)
    sources = {key: NOTES[key] for key in keys}
    result = "hit" if step["hit"] else "fault"
    action = f"evicted {step['victim']}" if step["victim"] is not None else "no eviction"
    fact = f"Access {number} · page {step['page']} · {result} · {action}"
    mode = "Trace and notes"
    answer = " ".join(sources.values())
    model = os.getenv("CACHE_MODEL")
    if model:
        prompt = ("Answer briefly using only these notes and the trace. Say when evidence is missing. "
                  + json.dumps([policy, fact, step, sources, question]))
        body = json.dumps(dict(model=model, prompt=prompt, stream=False)).encode()
        try:
            request = urllib.request.Request("http://127.0.0.1:11434/api/generate", body,
                                        {"Content-Type": "application/json"})
            with urllib.request.urlopen(request, timeout=20) as response:
                generated = json.load(response)["response"].strip()
                if generated:
                    answer, mode = generated, "Local model"
        except (OSError, ValueError, KeyError, TypeError, AttributeError):
            mode = "Model unavailable · showing notes"
    return dict(fact=fact, answer=answer, sources=sources, mode=mode)


def run(data):
    pages = data["pages"].replace(",", " ").split()
    size, number = int(data["size"]), int(data["number"])
    policy = data["policy"]
    if not (1 <= len(pages) <= 80 and all(re.fullmatch(r"[0-9]{1,3}", p) for p in pages)
            and 1 <= size <= 8 and 1 <= number <= len(pages) and policy in ("FIFO", "LRU")):
        raise ValueError
    traces = {p: simulate(list(map(int, pages)), size, p) for p in ("FIFO", "LRU")}
    step = traces[policy]["steps"][number - 1]
    return dict(traces=traces, **explain(data["question"][:300], policy, step, number))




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
    ThreadingHTTPServer(("127.0.0.1", 8421), Handler).serve_forever()
