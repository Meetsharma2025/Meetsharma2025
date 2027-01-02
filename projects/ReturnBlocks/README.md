# ReturnBlocks

Explore partial returns on a single-node blockchain. An order code represents one product line. Returning one of two items leaves the second eligible.

Run `python app.py` from this folder with Python 3.10+ and open http://127.0.0.1:8432. Run `python -m unittest` to exercise the ledger with temporary databases.

## Walkthrough

1. Record a sale of two units under BOX-42.
2. Click BOX-42 to prepare a request for one unit. Append the block.
3. Click BOX-42 again and accept the pending unit. One unit remains eligible.
4. Try requesting two more units. The server rejects the event. Rejecting a pending request instead restores its units to eligibility.

## Storage and verification

POST /run with an empty object replays returns.sqlite in the working directory. A write includes the current tip, code, action and units. Each block commits to its height, previous SHA-256 digest and event. A SQLite write transaction prevents competing updates from consuming the same units. A stale tab must refresh before writing.

The demo has no authentication, distributed consensus or payment processing. Anyone controlling the database could truncate or rebuild the chain. Save the latest digest separately to compare later. Use fictional codes only and keep the database out of source control.
