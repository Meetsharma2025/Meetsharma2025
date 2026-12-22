# PageLens

Find the passage behind the answer.

From this directory run `python app.py` with Python 3.10+ and SQLite, then open http://127.0.0.1:8101. Local single-user use only. Run `python -m unittest` for tests.

Save a source titled Networks with the text “RIP uses hop count.” Ask “What does RIP use?” to see the matching excerpt.

SQLite FTS5 ranks overlapping 800-character passages by BM25. Search works offline. For retrieval-augmented generation, start Ollama, run `ollama pull llama3.2:1b` and set `$env:NOTES_MODEL="llama3.2:1b"` in PowerShell before launching. The server sends the question and up to three passages to the local model. Check numbered references against the displayed sources. Keyword matches can miss synonyms and generated citations can be wrong.

Notes persist in notes.db. Saving a matching title replaces all its passages in one transaction.
