# NoticeDesk

Turn pasted campus notices into searchable checklists. Each item stays attached to the original notice and sentence. The bundled examples are fictional. Verify real requirements and deadlines with the issuing office.

Run `node server.mjs` with Node.js 24 and open http://127.0.0.1:9011. Run `node --test test.mjs` for HTTP, retrieval and citation tests. No npm dependencies are required.

## Walkthrough

Search for **bus pass**, check one item, search for **library**, then return to **bus pass**. Each notice has separate progress. Add a short notice with a descriptive title. Put one requirement per line for the cleanest checklist. The splitter also separates sentences, so informational text can appear as a task.

## Retrieval and generation

SQLite FTS5 ranks prefix matches with BM25 and gives title terms five times the weight of body terms. The top three notices supply the checklist. To add generated answers, start Ollama and run in PowerShell:

```powershell
ollama pull llama3.2:3b
$env:NOTICE_MODEL="llama3.2:3b"
node server.mjs
```

The generator receives the search question and matching texts. Missing or unknown numeric citations trigger fallback to the original items. Compare each claim with its numbered source. The tests use a simulated generator.

POST JSON to /api with action search (query), save (title and body) or mark (notice id, zero-based line and boolean checked). Notices and progress persist in .noticedesk.sqlite in your home directory. All tabs share one local store. Avoid private records and sensitive details.
