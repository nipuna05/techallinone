# Tech All-in-One

Daily-updated IT/software news, releases, videos and training, filterable by **role** (QA, SE, UI/UX, DevOps, PM, BA, Data/AI, Security) and **technology**.

- `scripts/sources.json` – feeds, roles and technology keywords (edit to add sources)
- `scripts/fetch.mjs` – dependency-free aggregator (Node 18+): `node scripts/fetch.mjs`
- `site/` – static site (GitHub Pages). Preview: `npx serve site`
- `.github/workflows/daily.yml` – refreshes data every 6h and deploys Pages

Enable once: repo **Settings → Pages → Source: GitHub Actions**.
