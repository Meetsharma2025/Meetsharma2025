# KitTrail

Track equipment from checkout to return.

From this directory run `python app.py` with Python 3.10+ and SQLite, then open http://127.0.0.1:8102. Local single-user use only. Run `python -m unittest` for tests.

Loan CAM-04 to a borrower alias, then verify history. A second loan is rejected until you record a return. The alias field is ignored on return.

Each movement becomes a block in loans.db. A SQLite write lock serializes validation and mining. Each SHA-256 digest must start with three zero hex digits and commit to the preceding digest, height, timestamp, item, holder and nonce. Verification replays the chain from genesis.

This is a single-node teaching blockchain. There is no peer consensus or identity check. A database owner could rewrite and remine history or truncate the chain. Use sample aliases only.
