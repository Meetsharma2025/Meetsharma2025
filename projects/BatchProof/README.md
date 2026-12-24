# BatchProof

Issue an individual receipt for an ID in a batch. The ledger stores a Merkle root and block metadata instead of the submitted list.

Run `node server.mjs` with Node.js 24 and open http://127.0.0.1:8312. Run `node --test test.mjs` for HTTP and proof tests.

## Try it

1. Seal the sample tickets. Load the receipt for TICKET-103, copy the JSON somewhere safe and verify it.
2. Edit the ticket ID inside the receipt and verify again. The proof should fail.
3. Reload the page and paste the original JSON. Verification works across restarts. Save receipts before reloading or sealing another batch because the server cannot reconstruct them from a root.

## Design

POST /api accepts list, seal (entries array of 1–64 unique strings) and verify (receipt object). The browser trims IDs. The server hashes ordered leaves and combines adjacent hashes, duplicating an odd final node at each level. A receipt carries its ID, position, block height and sibling hashes. A 64-entry batch needs six siblings per proof.

Each block digest commits to its height, previous digest, root and size. SQLite serializes writes and the server rechecks every link. Proof reconstruction is logarithmic in batch size. The additional ledger scan is linear in block count.

This single-node demonstration has no consensus or issuer authentication. Anyone controlling .batchproof.db in the home directory can replace history. A receipt proves inclusion against the current ledger only. Sibling hashes can expose predictable IDs to guessing. Use sample data.
