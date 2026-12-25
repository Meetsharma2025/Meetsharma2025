# BallotRoom

A local commit-and-reveal poll on a single-node blockchain. A voter commits a digest before anyone publishes a choice. After commitments close, a voter can reveal only the choice matching that digest.

## Try a two-voter poll

With Node.js 24, run `node server.mjs` and open http://127.0.0.1:8412. Run `node --test test.mjs` to exercise phase changes, duplicate votes, altered receipts and ledger verification.

1. Start a poll. Commit yes as alex and no as sam. Both choices stay out of the tally.
2. Save copies of both private receipts via the receipt buttons. End voting.
3. Select alex’s receipt, edit yes to no and try revealing. The server rejects the change. Reload the original receipt and reveal it.
4. Reveal sam’s receipt and close the poll. Expect one vote each. Closing early excludes any unrevealed ballots.

## Data flow

The browser generates 32 random bytes per vote. It hashes the JSON array of poll ID, alias, choice and hexadecimal salt with SHA-256. The commit request contains only the poll ID, alias and digest. The browser stores receipts in localStorage. Reveal sends the choice and salt. Losing the receipt prevents recovery.

POST /api accepts create, commit, advance, reveal and read. A SQLite write transaction replays the chain and validates the requested transition. Every new block commits to its height, prior digest and event. The database lives at .ballotroom.sqlite in your home directory. Old polls remain in history while the dashboard displays the latest one.

## Limits

Use fictional aliases and test votes only. Anyone using the browser profile can read saved receipts. Reveals become plaintext ledger entries. There is no identity verification, moderator access control, peer consensus or external checkpoint. A database owner could rewrite history. This is a teaching demo unsuitable for real elections.
