# CacheScope

Why can an extra frame make FIFO perform worse? Run the default sequence with three frames, then four. Faults rise from 9 to 10. Select a tile to inspect the queue after that access. The leftmost page leaves first on a full-cache miss.

## Run locally

From this folder with Python 3.10 or newer, run `python app.py` and visit http://127.0.0.1:8421. Run `python -m unittest` for the tests. No pip packages required.

## Explore

- Enter up to 80 page IDs (0–999) separated by spaces or commas. Choose 1–8 frames and press Compare.
- Try 0 1 0 2 with two frames. At access four, FIFO evicts 0 and LRU evicts 1.
- Ask about the anomaly and expand Retrieved notes to inspect the evidence.

## Retrieval and generation

POST /run computes both traces from scratch. The selected policy and hit or fault determine two reference notes. Word overlap retrieves an additional relevant note when available. The trace fact and excerpts work offline.

For generated answers, start Ollama with a downloaded model and set CACHE_MODEL to its installed tag before launching the server. For example in PowerShell, run `$env:CACHE_MODEL="llama3.2:3b"` then `python app.py`. The local generation endpoint receives only the selected step, fact, question, policy and retrieved passages. Check the response against the trace. The small glossary covers only the concepts shown here. The model test uses a simulated response.
