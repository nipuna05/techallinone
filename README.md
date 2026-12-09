# Tech All-in-One

Daily-updated IT/software news, releases, jobs, videos and training, filterable by **role** (QA, SE, UI/UX, DevOps, PM, BA, Data/AI, Security) and **technology**.

**Live:** https://nipuna05.github.io/techallinone/

## Features
News · Today's top 10 (+ RSS per role) · Trends & latest releases · Videos · Jobs · Role roadmaps with progress · Training · AI Lab (build a specific snippet, teach-me lessons, auto-checked exercises, quiz, saved snippets) · Saved items · installable PWA, dark mode, mobile layout.

## How it works
1. `scripts/fetch.mjs` reads `scripts/sources.json` (100+ feeds), tags roles/technologies, keeps 30 days into `data/items.json`.
2. `scripts/summarize.mjs` (optional) adds AI one-line summaries when a repo secret `GEMINI_API_KEY` (free Google Gemini key from a personal account) exists. Without it the step is skipped.
3. `scripts/build.mjs` writes small per-tab files into `site/data/`, the digest, trends and `site/rss/*.xml`.
4. Playwright tests (`tests/`) must pass, then the `site/` folder deploys to GitHub Pages.
Runs every 6 hours via `.github/workflows/daily.yml`.

## Local
```
npm install && npx playwright install chromium
npm run fetch && npm run build   # refresh data
npm run serve                    # http://localhost:4173
npm test                         # browser tests
```
Add a source: edit `scripts/sources.json` (set `release: true` + `tech` for GitHub release feeds, `kind: "job"` for jobs).
The AI Lab uses your own free Google Gemini key (personal account), stored only in your browser. No company API keys are used anywhere.
