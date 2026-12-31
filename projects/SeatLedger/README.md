# SeatLedger

A local event booking simulator with a hash-linked blockchain, fixed capacity and a first-in, first-out waitlist.

Run `node server.mjs` with Node.js 24 and visit http://127.0.0.1:9012. Run `node --test test.mjs` for API, queue ordering, rollback and replay tests.

## Try a cancellation

Open LAB-01 with two seats. Reserve for sam, jay, ria and kai in that order. Cancel sam. The same block records the cancellation and promotion of ria. Kai stays first in line. Expand a block to inspect its hash and the preceding digest.

## Implementation

POST JSON to /api with action create (room and capacity from 1 to 100), reserve or cancel (room and alias), or read. Event codes normalize to uppercase and aliases to lowercase. Duplicate reservations are rejected within an event.

The server uses a SQLite transaction to serialize writes. It reconstructs all event queues, verifies block heights and SHA-256 links, and checks that replay reproduces each recorded outcome. A rejected action rolls back. The database lives in .seatledger.sqlite in the home folder. Replay time grows with ledger length.

Use fictional aliases only. This single-node demonstration has no access control, distributed consensus or external checkpoint. Anyone with local access can cancel bookings. A database owner can replace or truncate the ledger.
