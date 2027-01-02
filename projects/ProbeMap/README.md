# ProbeMap

A linear probing visualizer with retrieval-augmented explanations. Try 10, 17, 24 and 31 in seven slots. Each key starts at slot 3. The last key checks slots 3, 4, 5 and 6 before it finds an opening.

Run `python app.py` with Python 3.10+ from this folder and open http://127.0.0.1:8431. Run `python -m unittest` for tests. No pip dependencies.

## Explore the trace

Drag the slider to replay insertions. The explanation stays on the last operation. Try 1, 3, 3, 5 in two slots to see wraparound, a duplicate and a full table.

POST /run accepts keys as a space or comma separated string, size from 2 to 23 and an optional question. The server snapshots every step. It retrieves guide entries from the observed events and ranks additional entries by question word overlap. Without a model, the response combines computed facts with guide text.

For generated answers, start Ollama locally and set PROBE_MODEL to an installed model tag before running the server. For example in PowerShell use `$env:PROBE_MODEL="llama3.2:3b"`. The server sends the last two steps, retrieved entries and question to the local generation endpoint. Check the response against the trace. The model test uses a simulated reply.
