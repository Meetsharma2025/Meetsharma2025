# RunbookDesk

A local incident reference desk. Search for **504** to find the example checkout incident, then save a resolved incident and search by its symptom. Use synthetic data and remove credentials from incident text.

## Start

From this folder with Node.js 24, run `node server.mjs` and open http://127.0.0.1:8211. Run `node --test test.mjs` for the test suite. No npm packages are needed. The SQLite database lives in your home folder as .runbookdesk.sqlite.

## Generate a checklist

By default the app displays prior fixes. For generation, start Ollama locally, pull a model with `ollama pull llama3.2:3b`, then launch from PowerShell:

```powershell
$env:RUNBOOK_MODEL = "llama3.2:3b"
node server.mjs
```

The server tokenizes the symptom, uses prefix matching and ranks SQLite FTS5 hits with BM25. Symptoms carry six times the weight of remedy text. Only the top three records and the symptom go to the local generator. A failed request, missing citation or unknown numeric reference falls back to retrieved resolutions. A valid reference cannot guarantee factual support. Review every step against the source cards.

POST JSON to /api with action list, save (service, symptom, remedy) or diagnose (symptom). Intended for one local user. Tests use a simulated model.
