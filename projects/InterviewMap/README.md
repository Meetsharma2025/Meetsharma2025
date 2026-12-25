# InterviewMap

Turn a comma-separated list of role requirements into project-specific interview practice. Each question sits beside the evidence used to produce it.

## Run locally

Use Node.js 24. Run `node server.mjs` and visit http://127.0.0.1:8411. Run `node --test test.mjs` for HTTP, matching and generator tests. No npm install required.

1. Start with the sample skills. Docker has no matching evidence.
2. Add a real project and describe the specific work you can demonstrate.
3. Uncheck example projects and rerun the match. Names starting with “Example ” are reserved for samples.

The server stores entries in .interviewmap.sqlite in your home directory. Saving the same name replaces the previous paragraph. Use only material you can share with your local model.

## Retrieval and generation

The retriever normalizes Node.js and React.js, tests for all significant terms of each requirement within one paragraph and ranks by distinct matching requirements. The top four paragraphs supply context. Missing requirements describe gaps in that selection. Keyword matching can miss synonyms and cannot measure proficiency or understand negation.

By default, templates generate practice questions. For model-generated questions, start Ollama and use PowerShell:

```powershell
ollama pull llama3.2:3b
$env:INTERVIEW_MODEL="llama3.2:3b"
node server.mjs
```

Only selected records and their matched terms go to the local generator. The app checks response shape and falls back to templates on failure. Review the questions against the evidence. The test suite uses a simulated generator.

POST JSON to /api with action save (name, evidence) or match (skills, examples). The service is intended for local use by one person.
