# ReleaseSeal

A single-issuer blockchain for checking whether downloaded builds match a registered release. Each block contains one file digest, a unique tag, its height, time and the previous block hash.

## Try it

Run `node server.mjs` from this folder with Node.js 24 and open http://127.0.0.1:8212. No dependencies to install. Run `node --test test.mjs` for tests.

1. Choose a small text file and enter a tag such as cart-v1.0.
2. Register the tag, then check the same file. It should match.
3. Edit one character and check again under the same tag. The ledger should report a mismatch.

The browser calculates SHA-256 locally for files up to 64 MiB. POST /api accepts list, check or publish as the action. The last two take a tag and lowercase hex digest. SQLite serializes writes. The server verifies the chain before each operation, signs new blocks with Ed25519 and hashes the serialized block plus its base64 signature to link the next record.

## Trust boundary

This local demo has no peer consensus or user authentication. The unencrypted signing key and blocks share .releaseseal.sqlite in the home directory. Anyone controlling that file can replace the issuer or rewrite history. A truncated tail requires a separately retained checkpoint to detect. Keep the database private and use test builds only. Matching digests say nothing about software safety.
