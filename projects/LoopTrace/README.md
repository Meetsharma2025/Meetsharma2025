# LoopTrace

Compare the cost of five Python loop patterns. The dashboard shows example code, an exact count of calls to visit, a doubled-input comparison and the five latest runs.

Run `node server.mjs` with Node.js 24 and open http://127.0.0.1:8711. Run `node --test test.mjs` for HTTP, counting and generation tests. No npm dependencies required.

## Why placement matters

At n = 8 the halving loop visits 8, 4, 2 and 1. Nest it inside an eight-step scan and it restarts eight times, giving 32 visits. Move it after the scan and the same two loops use 12 visits. Try n = 9 to see how a non-power of two behaves.

The server computes counts for predefined patterns without executing submitted code. It counts calls to visit, excluding loop checks and setup. The history lives in .looptrace.sqlite in the home folder.

## Retrieval and explanation

The pattern selects relevant rules. Question keywords rank those rules. To enable generated explanations, start Ollama and run in PowerShell:

```powershell
ollama pull llama3.2:3b
$env:LOOP_MODEL="llama3.2:3b"
node server.mjs
```

Enter a question such as “Why multiply the counts?” The local generator receives the question, example, calculated counts and retrieved rules. Missing or unknown citation keys trigger a fallback to rule text. Check generated statements against the independently calculated counts. Without a model the app displays the rules directly.

POST JSON to /api with pattern (scan, halve, square, mixed or sum), n (1 through 1000000) and optional question. Each call saves a run. Tests use a simulated generator.
