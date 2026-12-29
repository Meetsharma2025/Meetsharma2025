# KeyFinder

Explore functional dependencies, trace attribute closure and distinguish candidate keys from nonminimal superkeys.

Run `node server.mjs` with Node.js 24 and open http://127.0.0.1:8811. Run `node --test test.mjs` for HTTP, closure and explanation tests. No npm install required.

## Try it

Use ABCD with A → B, B → A and BC → D. Starting with AC, add B using A → B. Now BC → D adds D. Neither A nor C alone reaches the whole schema. AC and BC are candidate keys. Try ABC to see a nonminimal superkey, then A to see which attributes are missing.

## Implementation

POST JSON to /api with schema, dependencies, start and optional question. Use up to ten single-letter attributes and nonempty dependency sides. Separate dependencies with commas, semicolons or newlines. The solver repeatedly applies dependencies until the closure stops changing. It enumerates subsets in mask order, skipping supersets of known keys. The search is exponential, so the input limit matters. Recent examples persist in .keyfinder.sqlite in the home folder.

The solver selects applicable reference rules and ranks them by question keywords. For generated explanations start Ollama and run in PowerShell:

```powershell
ollama pull llama3.2:3b
$env:KEY_MODEL="llama3.2:3b"
node server.mjs
```

Enter a question such as “Why is AC minimal?” The local model receives the question, dependencies, computed facts and selected rules. The app falls back to reference text without a model or if citations are missing or unknown. Check the explanation against the deterministic trace. Tests use a simulated model.
