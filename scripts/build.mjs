// Turns data/items.json into small per-tab files for the site + digest, trends, releases and RSS feeds.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cfg = JSON.parse(await readFile(path.join(root, 'scripts/sources.json'), 'utf8'));
const data = JSON.parse(await readFile(path.join(root, 'data/items.json'), 'utf8'));
const out = path.join(root, 'site/data'), rssDir = path.join(root, 'site/rss');
await mkdir(out, { recursive: true }); await mkdir(rssDir, { recursive: true });
const now = Date.now(), H = 36e5;
import { refineRoles } from './roles.mjs';
let refinedCount = 0, emptied = 0;
for (const i of data.items) { const r = refineRoles(i); if (r.length !== i.roles.length) { refinedCount++; if (!r.length) emptied++; } i.roles = r; }
console.log(`roles refined on ${refinedCount} items from broad feeds (${emptied} now have no role, still visible under All)`);

import { detectLang } from './lang.mjs';
const langOf = i => i.lang ||= detectLang(i.title + '. ' + (i.summary || ''));
const slim = i => { const o = { title: i.title, link: i.link, source: i.source, roles: i.roles, techs: i.techs, ts: i.ts };
  if (langOf(i) !== 'en') o.lang = i.lang;
  if (i.thumb && !i.rel) o.thumb = i.thumb; if (i.ai) o.ai = i.ai; if (!i.ai && i.summary) o.summary = i.summary.slice(0, 220);
  if (i.rel) o.rel = i.rel; if (i.cert) o.cert = true; return o; };
const byKind = k => data.items.filter(i => i.kind === k);
for (const k of ['news', 'video', 'job']) await writeFile(path.join(out, `${k}.json`), JSON.stringify(byKind(k).map(slim)));

// ---- digest: top 10 per role (and overall), source-diverse ----
const score = i => { const age = (now - i.ts) / H; return 12 - Math.min(age, 72) / 6 + (i.ai ? 1 : 0) + (i.techs.length ? 1 : 0) + (i.rel ? -3 : 0) + (i.cert ? 1 : 0); };
const pick = (list, n = 10) => { const per = {}, res = [];
  for (const i of [...list].sort((a, b) => score(b) - score(a))) { if ((per[i.source] = (per[i.source] || 0) + 1) > 2) continue; res.push(slim(i)); if (res.length >= n) break; } return res; };
const fresh = byKind('news').filter(i => i.ts > now - 72 * H && langOf(i) === 'en');
const digest = { generated: new Date(now).toISOString(), all: pick(fresh) };
for (const r of cfg.roles) digest[r.id] = pick(fresh.filter(i => i.roles.includes(r.id)));
await writeFile(path.join(out, 'digest.json'), JSON.stringify(digest));

// ---- weekly digest: best of the last 7 days per role ----
const D = 24 * H, scoreW = i => 10 - ((now - i.ts) / D) * 1.2 + (i.ai ? 1 : 0) + (i.techs.length ? 1 : 0) + (i.cert ? 1 : 0);
const pickW = (list, n, cap = 2) => { const per = {}, res = []; for (const i of [...list].sort((a, b) => scoreW(b) - scoreW(a))) { if ((per[i.source] = (per[i.source] || 0) + 1) > cap) continue; res.push(slim(i)); if (res.length >= n) break; } return res; };
const newestW = (list, n) => { const per = {}, res = []; for (const i of [...list].sort((a, b) => b.ts - a.ts)) { if ((per[i.source] = (per[i.source] || 0) + 1) > 2) continue; res.push(slim(i)); if (res.length >= n) break; } return res; };
const weekNews = byKind('news').filter(i => i.ts > now - 7 * D && langOf(i) === 'en' && !i.rel), weekVid = byKind('video').filter(i => i.ts > now - 14 * D), weekJobs = byKind('job').filter(i => i.ts > now - 14 * D && langOf(i) === 'en');
const relList = Object.entries(data.releases || {}).map(([name, v]) => ({ name, ...v })).filter(r => r.ts > now - 14 * D).sort((a, b) => b.ts - a.ts);
const weekly = { generated: new Date(now).toISOString(), weekStart: new Date(now - 7 * D).toISOString().slice(0, 10) };
for (const key of ['all', ...cfg.roles.map(r => r.id)]) { const has = i => key === 'all' || i.roles.includes(key);
  weekly[key] = { news: pickW(weekNews.filter(has), 12), videos: newestW(weekVid.filter(has), 5), jobs: newestW(weekJobs.filter(has), 5), releases: relList.filter(r => key === 'all' || (r.roles || []).includes(key)).slice(0, 6) }; }
await writeFile(path.join(out, 'weekly.json'), JSON.stringify(weekly));

// ---- trends: mentions in the last 3 days vs the previous 7 ----
const cnt = {};
for (const i of byKind('news')) { if (i.rel || langOf(i) !== 'en') continue; const d = (now - i.ts) / (24 * H); if (d > 10) continue;
  for (const t of i.techs) (cnt[t] ||= { a: 0, b: 0 })[d <= 3 ? 'a' : 'b']++; }
const rows = Object.entries(cnt).map(([tech, { a, b }]) => ({ tech, now: a, prev: b, ratio: +(((a / 3) + .5) / ((b / 7) + .5)).toFixed(2) }));
const trending = rows.filter(r => r.now >= 3).sort((x, y) => y.ratio - x.ratio).slice(0, 12);
const hot = [...rows].sort((x, y) => y.now - x.now).slice(0, 12);
const releases = Object.entries(data.releases || {}).map(([name, v]) => ({ name, ...v })).sort((x, y) => y.ts - x.ts);
// ---- buzz radar: a technology's SHARE of all English news, last 7 days vs the 23 days before.
// Share (not raw counts) because adding feeds raises every count; mentions only, not a quality rating ----
const rc = {}; let totA = 0, totB = 0;
for (const i of byKind('news')) { if (i.rel || langOf(i) !== 'en') continue; const d = (now - i.ts) / (24 * H); if (d > 30) continue;
  d <= 7 ? totA++ : totB++;
  for (const t of i.techs) (rc[t] ||= { a: 0, b: 0 })[d <= 7 ? 'a' : 'b']++; }
const rr = Object.entries(rc).map(([tech, { a, b: bb }]) => { const sa = a / (totA || 1), sb = bb / (totB || 1); return { tech, week: a, share: +(sa * 100).toFixed(1), was: +(sb * 100).toFixed(1), mom: +((sa + .005) / (sb + .005)).toFixed(2) }; });
const radar = {
  rising: rr.filter(r => r.week >= 8 && r.mom >= 1.4).sort((x, y) => y.mom - x.mom).slice(0, 10),
  steady: rr.filter(r => r.week >= 20 && r.mom >= .75 && r.mom < 1.4).sort((x, y) => y.week - x.week).slice(0, 10),
  cooling: rr.filter(r => r.was >= 2 && r.mom < .75).sort((x, y) => x.mom - y.mom).slice(0, 10),
  basis: { week: totA, before: totB },
};
await writeFile(path.join(out, 'trends.json'), JSON.stringify({ trending, hot, releases, radar }));

// ---- meta ----
const feedByName = Object.fromEntries(cfg.feeds.map(f => [f.name, f])), stat = {};
for (const i of data.items) { const s = (stat[i.source] ||= { items: 0, newest: 0 }); s.items++; s.newest = Math.max(s.newest, i.ts); }
const sourceRows = data.sources.map(({ name, ok, error }) => { const f = feedByName[name] || {}, st = stat[name] || { items: 0, newest: 0 }, h = (data.health || {})[name] || {};
  return { name, ok, ...(ok ? {} : { error: String(error || '').slice(0, 120) }), kind: f.kind || 'news', roles: f.roles || [], items: st.items, newest: st.newest || null, fails: h.fails || 0, lastOk: h.lastOk || null, ...(f.release ? { release: true } : {}) }; });
const counts = {}, langs = {}; data.items.forEach(i => { counts[i.kind] = (counts[i.kind] || 0) + 1; langs[langOf(i)] = (langs[langOf(i)] || 0) + 1; });
await writeFile(path.join(out, 'meta.json'), JSON.stringify({ updated: data.updated, roles: cfg.roles, techs: cfg.techs ? Object.keys(cfg.techs) : [], sources: sourceRows, counts, langs, last24: byKind('news').filter(i => i.ts > now - 24 * H).length }));

// ---- RSS: one feed per role + all ----
const esc = s => String(s ?? '').replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]));
const rss = (title, items) => `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>${esc(title)}</title><link>${cfg.base}</link><description>Daily top tech updates picked by Tech All-in-One</description><lastBuildDate>${new Date(now).toUTCString()}</lastBuildDate>\n` +
  items.map(i => `<item><title>${esc(i.title)}</title><link>${esc(i.link)}</link><guid isPermaLink="true">${esc(i.link)}</guid><pubDate>${new Date(i.ts).toUTCString()}</pubDate><source url="${esc(cfg.base)}">${esc(i.source)}</source><description>${esc((i.ai && i.ai.s) || i.summary || '')}</description></item>`).join('\n') + `\n</channel></rss>\n`;
await writeFile(path.join(rssDir, 'all.xml'), rss('Tech All-in-One · Top today', pick(fresh, 20)));
for (const r of cfg.roles) await writeFile(path.join(rssDir, `${r.id}.xml`), rss(`Tech All-in-One · ${r.name}`, pick(fresh.filter(i => i.roles.includes(r.id)), 20)));
const slug = t => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const rssIndex = { roles: cfg.roles.map(r => ({ name: r.name, icon: r.icon, file: r.id + '.xml' })), techs: [] };
for (const t of Object.keys(cfg.techs)) {
  const list = byKind('news').filter(i => i.techs.includes(t) && langOf(i) === 'en' && i.ts > now - 14 * D).sort((a, b) => b.ts - a.ts).slice(0, 25);
  if (list.length >= 3) { const file = 'tech-' + slug(t) + '.xml'; await writeFile(path.join(rssDir, file), rss('Tech All-in-One · ' + t, list)); rssIndex.techs.push({ name: t, file }); }
}
await writeFile(path.join(out, 'rssindex.json'), JSON.stringify(rssIndex));
console.log(`build: news ${counts.news || 0}, video ${counts.video || 0}, job ${counts.job || 0}; trending ${trending.length}; releases ${releases.length}`);
