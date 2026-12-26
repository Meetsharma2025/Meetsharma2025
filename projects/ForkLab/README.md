# ForkLab

Explore blockchain reorganizations by choosing the parent and difficulty of each new block. The green edge marks the active path. Expand a block to inspect its nonce and digest.

## Run

With Node.js 24, run `node server.mjs` and open http://127.0.0.1:8512. Run `node --test test.mjs` to test the HTTP API, branch selection, rejection of invalid inputs and replay after a database edit.

## Reproduce a reorganization

Starting from an empty ledger, mine two consecutive 4-bit blocks. Their combined work is 32. Select Genesis again and mine one 8-bit block. Its work is 256, so the active path changes to 0 → 3. Blocks 1 and 2 remain available as a side branch. Extend block 2 with another 8-bit block to move the lead back to that branch.

## Design

POST JSON to /api with action read or mine. Mining takes parent (numeric ID), label and bits (4, 8 or 12). SHA-256 covers the parent digest, label, difficulty and nonce. A valid block has at least the requested number of leading zero bits. Work is the expected trial count, 2 raised to the number of required bits. The first tip to reach a given total wins ties.

The server replays all rows in .forklab.sqlite in the home folder before each operation. Each parent must already exist. A SQLite transaction prevents partially written blocks. Identical inputs reproduce the same nonce and are rejected as duplicates.

This local simulation allows manual difficulty selection for experiments. It has no peer consensus, real currency or external checkpoints. The database owner can replace the history.
