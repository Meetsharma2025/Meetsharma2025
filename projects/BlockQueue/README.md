# BlockQueue

A single-node blockchain simulator with a pending transaction queue. Choose a block capacity, preview the transactions selected by fee density and seal a block to see which transactions remain.

Run `node server.mjs` with Node.js 24 and open http://127.0.0.1:8712. Run `node --test test.mjs` for HTTP, rollback and ledger verification tests.

## A counterexample to greedy selection

Start with an empty queue, capacity 10 and one click on **Add four sample transactions**.

| Size | Fee | Fee per unit | First block |
|---|---|---|---|
| 6 | 18 | 3 | Selected |
| 5 | 14 | 2.8 | Waiting |
| 5 | 14 | 2.8 | Waiting |
| 2 | 2 | 1 | Selected |

The greedy strategy takes 20 fees and leaves two units of space unused. The two size-five transactions together would earn 28 fees. Seal the first block to see that combination in the next preview. Maximizing total fees under a size constraint is a 0/1 knapsack problem.

## Implementation

POST JSON to /api with action read, sample, add or seal and optional capacity (1–100). Add requires size (1–100) and fee (1–100000). All quantities are whole practice units. Equal densities use arrival order. The server recalculates selection at seal time and atomically moves selected transactions into a block.

Each SHA-256 digest covers height, previous digest, capacity and transactions. Replay checks the links, sizes and duplicate IDs. The SQLite file .blockqueue.sqlite lives in the home folder. There are no real payments, signatures or peer consensus. Anyone controlling the database could replace history.
