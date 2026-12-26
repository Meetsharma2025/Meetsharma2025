# PolicyClock

A local retrieval-augmented question answering app for versioned store policies. Ask about returns on June 30, 2026, then July 1. The sample window changes from 14 to 30 days. Searching for “14” in July should return no sources.

## Run

Use Node.js 24. Run `node server.mjs` from this folder and open http://127.0.0.1:8511. Run `node --test test.mjs` for isolated tests. No npm install required.

The default view quotes matching passages. For generated answers, start Ollama and run these PowerShell commands before opening the dashboard.

```powershell
ollama pull llama3.2:3b
$env:POLICY_MODEL="llama3.2:3b"
node server.mjs
```

## Retrieval order

1. SQLite excludes future rows, then ranks versions by date within each topic. Only the latest eligible version per topic survives.
2. A simple English token matcher weights topic matches three times as heavily as text matches. It selects up to three records.
3. The local model receives the question, date and those records. Missing or unknown numeric citations trigger a return to source text. Valid IDs alone cannot guarantee factual accuracy. Check each source card.

POST JSON to /api with action ask (question, date) or add (topic, body, date). Dates use YYYY-MM-DD. Use the same topic to supersede a rule. Same-day duplicates are rejected. Each version replaces its topic in full until another version applies.

Data persists in .policyclock.sqlite in your home folder. This is a single-user demo with fictional policies. The generation tests use a stub.
