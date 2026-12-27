# OutputLab

Explore unspent transaction outputs (UTXOs) on a local, single-node blockchain. Every transfer consumes an entire output and creates one or two new ones. The dashboard shows balances, individual outputs and block hashes.

With Node.js 24 run `node server.mjs`, then visit http://127.0.0.1:8612. Run `node --test test.mjs` for HTTP, double-spend, restart and tampering tests.

## Follow the change

Genesis gives Alice 100 practice units at output 0:0. Send 35 to Bob. The old output disappears and the ledger creates 1:0 for Bob (35) and 1:1 for Alice (65). Spend 1:1 in full to create a single new output. Open two tabs before a transfer to test a stale selection. The second submission of the same input fails. Replay the ledger to refresh the list.

## Verification

POST /api accepts JSON with action read or spend. A spend includes input (height:index), to (recipient alias) and amount (whole units). Each block contains one transaction. Its SHA-256 digest covers the previous digest, height, transaction and outputs. The server reconstructs expected outputs and checks every stored block before accepting a write. A SQLite transaction serializes changes and checks that the supply remains 100 units. The ledger is stored in .outputlab.sqlite in the home folder.

This teaching model omits signatures, peer consensus, fees and multiple inputs. Any local user can spend any available output. A database owner can replace or truncate history. Use fictional aliases and practice units only.
