# CertTrail

A local certificate registry for exploring the difference between a file match and an active record. Use fictional serials and sample files only.

Run `node server.mjs` with Node.js 24 and open http://127.0.0.1:8812. Run `node --test test.mjs` for HTTP, state transition and replay tests.

## Demonstration

1. Choose a small text file, keep the demo serial LAB-001 and issue a record.
2. Check the same file. The digest matches and the record is active.
3. Choose a modified copy under the same serial. The result is a file mismatch.
4. Revoke LAB-001 and check the original. It still matches, but the record is revoked. The serial cannot be reused.

## Design and limits

Web Crypto calculates the SHA-256 digest in the browser for files up to 20 MiB. POST /api accepts read, issue, check and revoke actions. Issue and check use a serial and a hexadecimal fingerprint. Revoke requires only a serial.

Each issuance or revocation creates one block containing the event, height, timestamp and previous digest. The server checks each link and replays the event sequence inside a SQLite transaction before accepting a change. The home directory file .certtrail.sqlite persists the ledger.

This single-node demonstration has no issuer authentication, distributed consensus or external checkpoint. Any local user can issue or revoke records. A database owner can replace or truncate history. The registry cannot establish official validity, expiry or ownership.
