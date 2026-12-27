# CartCoach

An interactive shopping cart with a retrieval-based tutor. Follow a product from its first insertion to its last removal and inspect the arithmetic after every click.

Run `node server.mjs` with Node.js 24 and open http://127.0.0.1:8611. Run `node --test test.mjs` for isolated tests. No npm install required.

## Try the duplicate case

1. In an empty cart, add the gel pen. A new row appears with quantity 1.
2. Add it again. SQLite finds the same primary key and increments quantity. The cart holds one distinct product and two units, worth ₹50.
3. Add a notebook. The total becomes ₹140. Refresh to check persistence.
4. Subtract both pens. The first click updates the quantity. The second deletes the row.
5. Ask “Why does the same product appear twice?” and inspect the retrieved lessons.

## How it works

POST JSON to /api with action read, add or minus (product id), or ask (question). The server owns prices and computes totals from saved quantities. Local data lives in .cartcoach.sqlite in the home folder. All tabs share one cart. This single-user exercise has no payment integration.

The tutor ranks six lessons by keyword overlap. Without a model it displays the matching passages. For retrieval-augmented generation, start Ollama and run in PowerShell:

```powershell
ollama pull llama3.2:3b
$env:CART_MODEL="llama3.2:3b"
node server.mjs
```

The question, current cart, total and up to three lessons go to the local generator. Missing or unknown citation keys trigger a fallback to passages. A valid citation does not guarantee a correct explanation. The automated generation test uses a stub.
