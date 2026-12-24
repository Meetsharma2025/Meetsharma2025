# QueryBench

A local sales dashboard with retrieval-augmented report generation. Run `node server.mjs` with Node.js 24 and open http://127.0.0.1:8311. Run `node --test test.mjs` to test against temporary in-memory data.

## Reproduce a report

The four sample orders stay in the database. Try **Revenue by city**. Gurgaon leads with ₹1,400. Record a ₹1,000 order for Delhi and rerun the report. Delhi now leads with ₹1,700. Expand the grouping by adding more cities or switch to **Orders by month** or **Average order by channel**.

## How it works

The server retrieves matching metric and dimension definitions by keyword. It constructs SQL from fixed expressions, runs it against SQLite and displays the query and ranked results. Questions support a single metric and grouping across all rows. Filters, joins and unrestricted SQL are outside the supported grammar.

For a generated explanation, start Ollama and run the following in PowerShell.

```powershell
ollama pull llama3.2:3b
$env:REPORT_MODEL="llama3.2:3b"
node server.mjs
```

The local model receives the question, SQL and ten highest ranked groups at most. It never writes or executes SQL. The server checks numeric citation ranges, but an explanation can still misinterpret the data. Compare claims against the chart. Without a model, the dashboard reports the highest value directly from the query.

POST JSON to /api with a question string or an order object containing city, channel, month (YYYY-MM) and amount (positive whole rupees). Data lives in .querybench.db in the home directory. Local single-user demo only.
