# DataLineage

Register file versions and trace their ancestry in a single-node blockchain. The browser computes a SHA-256 fingerprint locally. File contents and names stay in the browser. Use sample data and keep private information out of version tags and processing notes.

Run `node server.mjs` with Node.js 24 and visit http://127.0.0.1:8912. Run `node --test test.mjs` for HTTP, branching, replay and tampering checks.

## Try a split

1. Register a small CSV as raw with no parent.
2. Register a subset as train with raw as its parent.
3. Register the remaining rows as test. Reselect raw as its parent.
4. Trace test. Its parent is raw even though the preceding ledger block is train.
5. Select the original file and find matching versions. Changing a single byte changes its fingerprint.

## Design

POST /api accepts read, register (tag, parent, operation, fingerprint), trace (tag) and check (fingerprint). Use an empty string for a root parent. Tags are unique and case-sensitive. Multiple tags may refer to identical bytes. A match lists them all and shows the most recent matching path. The browser limits files to 32 MiB.

Each block commits to height, preceding digest, dataset parent, tag, operation, file digest and timestamp. The server checks links and replays prior entries in a SQLite transaction before each operation. Requiring an existing parent prevents cycles. Data persists in .datalineage.sqlite in the home folder.

The ledger records declared relationships. It cannot prove the claimed transformation occurred. There is no peer consensus, authentication or external checkpoint. A database owner can replace or truncate history.
