# ThresholdLab

Evaluate binary classifier scores at a chosen cutoff and compare 21 thresholds from 0 to 1. The app computes the confusion matrix, precision, recall and F1 directly from supplied predictions. It does not train a classifier.

Run `node server.mjs` with Node.js 24 and open http://127.0.0.1:8911. Run `node --test test.mjs` for HTTP, metric and retrieval tests. No npm install required.

## Try the sample

At 0.50, three true positives, one false positive and one false negative give 75% precision and 75% recall. Click the 0.40 bar. The fourth positive is recovered, but another negative is flagged. Recall reaches 100% while precision falls to 66.7%. The highest grid F1 is 80%. Ties favor the higher threshold. Choose cutoffs on validation data and evaluate them separately on held-out data.

## API and explanations

POST JSON to /api with csv (headerless label,score lines up to 12,000 characters), threshold (number from 0 to 1) and optional question. Scores equal to the threshold count as positive. Undefined ratios return null. The home directory database .thresholdlab.sqlite stores only cutoff, row count and F1 per evaluation.

The retriever ranks metric definitions by question terms and undefined metrics. It displays three references by default. For generated explanations, start Ollama and run in PowerShell:

```powershell
ollama pull llama3.2:3b
$env:METRIC_MODEL="llama3.2:3b"
node server.mjs
```

Ask “Why did recall change?” The local model receives the question, aggregate results and selected rules. Unknown or absent citation keys trigger fallback to the definitions. Check generated claims against the independent calculations. Tests simulate model responses.
