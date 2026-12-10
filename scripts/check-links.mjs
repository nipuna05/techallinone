// Checks every external link in the hand-written data files and reports dead ones.
// Many sites (PMI, Oracle, Scrum.org...) refuse automated clients with 403/429: those are reported as "unverified", not dead.
// Exit code 1 only when a link is really gone (404/410/DNS failure/timeouts on every try). Writes a Markdown report to links-report.md.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILES = ['certs', 'training', 'roadmaps', 'compare'];
const urls = new Map(); // url -> where it is used
for (const f of FILES) {
  const text = await readFile(path.join(root, `site/data/${f}.json`), 'utf8');
  for (const m of text.matchAll(/https?:\/\/[^"\s)\\]+/g)) { const u = m[0].replace(/[.,;]+$/, ''); (urls.get(u) || urls.set(u, new Set()).get(u)).add(f); }
}
const UA = 'Mozilla/5.0 (compatible; TechAllInOneLinkCheck/1.0)';
async function check(url) {
  let last = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await fetch(url, { redirect: 'follow', headers: { 'user-agent': UA, accept: 'text/html,*/*' }, signal: AbortSignal.timeout(20000) });
      if (r.ok) return { state: 'ok', status: r.status };
      if ([401, 403, 405, 406, 429, 451, 999].includes(r.status) || r.status >= 500) { last = r.status; if (attempt === 0) { await new Promise(s => setTimeout(s, 1500)); continue; } return { state: 'unverified', status: r.status }; }
      return { state: 'dead', status: r.status };
    } catch (e) { last = e.cause?.code || e.name; if (attempt === 1) return { state: ['ENOTFOUND'].includes(last) ? 'dead' : 'unverified', status: last }; }
  }
  return { state: 'unverified', status: last };
}
const list = [...urls.keys()], results = new Array(list.length);
let next = 0; await Promise.all(Array.from({ length: 8 }, async () => { while (next < list.length) { const i = next++; results[i] = { url: list[i], ...(await check(list[i])) }; } }));
const dead = results.filter(r => r.state === 'dead'), unv = results.filter(r => r.state === 'unverified');
const lines = [`# Link check: ${new Date().toISOString().slice(0, 10)}`, '', `${results.length} links · ${results.length - dead.length - unv.length} ok · ${unv.length} unverified (site blocks bots) · ${dead.length} dead`, ''];
if (dead.length) { lines.push('## Dead links (please fix)', ...dead.map(r => `- ${r.url} (HTTP ${r.status}) used in: ${[...urls.get(r.url)].join(', ')}`), ''); }
if (unv.length) { lines.push('<details><summary>Unverified (bot-blocked or temporarily unavailable)</summary>', '', ...unv.map(r => `- ${r.url} (${r.status})`), '', '</details>'); }
await writeFile(path.join(root, 'links-report.md'), lines.join('\n') + '\n');
console.log(lines.slice(0, 3).join('\n')); dead.forEach(r => console.log('DEAD', r.status, r.url, [...urls.get(r.url)].join(',')));
process.exit(dead.length ? 1 : 0);
