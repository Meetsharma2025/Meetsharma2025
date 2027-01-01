# DrawChain

Run a single-elimination tournament on a local blockchain. Each winner joins the back of the queue, so all matches in a round finish before the next round begins.

## Start a draw

With Python 3.10 or newer, run `python app.py` in this directory and visit http://127.0.0.1:8422. Run `python -m unittest` for isolated tests. Only the standard library is required.

Enter 4, 8 or 16 unique names in seed order. Use up to 24 characters per team, starting with a letter or digit. Confirm each winner. For A, B, C, D, selecting B then D produces a B vs D final. Expand any block to see its digest.

One tournament lives in brackets.db in the working directory. Stop the server and move the database to an archive before starting another tournament.

## How verification works

POST /run with an empty object reads and checks the chain. To append, send the latest tip and an event (the initial array or one winning team). SQLite serializes writes with BEGIN IMMEDIATE. Replay checks sequential heights, each SHA-256 digest over the previous digest and event, and match eligibility. Stale tips fail. Use Verify and refresh after another tab records a result.

This single-node demo has no authentication or distributed consensus. A database owner could rewrite and rehash the chain or truncate it. Keep an independent copy of the last digest for comparison.
