// Daily aggregator: reads sources.json, fetches RSS/Atom feeds, tags roles + technologies,
// merges into data/items.json (30-day rolling window). Zero dependencies, Node 18+.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cfg = JSON.parse(await readFile(path.join(root, 'scripts/sources.json'), 'utf8'));
const outFile = path.join(root, 'data/items.json');
const KEEP_DAYS = 30, MAX_ITEMS = 4000, PER_FEED = 25, TIMEOUT = 20000;

const techRx = Object.entries(cfg.techs).map(([name, rx]) => [name, new RegExp(rx, 'i')]);

const decode = s => s
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'")
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d)).replace(/&amp;/g, '&');
const strip = s => decode(s).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const tag = (block, name) => {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? m[1] : '';
};
const attr = (block, name, a) => {
  const m = block.match(new RegExp(`<${name}\\b[^>]*\\b${a}="([^"]*)"`, 'i'));
  return m ? decode(m[1]) : '';
};

function parseFeed(xml, limit = PER_FEED) {
  const blocks = xml.match(/<(item|entry)[\s>][\s\S]*?<\/\1>/gi) || [];
  return blocks.slice(0, limit).map(b => {
    let link = tag(b, 'link').trim();
    if (!link || link.includes('<')) {
      const m = b.match(/<link\b[^>]*\brel="alternate"[^>]*\bhref="([^"]+)"/i) || b.match(/<link\b[^>]*\bhref="([^"]+)"/i);
      link = m ? decode(m[1]) : (strip(tag(b, 'guid')) || '');
    } else link = decode(link).replace(/^<!\[CDATA\[|\]\]>$/g, '').trim();
    const date = strip(tag(b, 'pubDate') || tag(b, 'published') || tag(b, 'updated') || tag(b, 'dc:date'));
    const summary = strip(tag(b, 'description') || tag(b, 'summary') || tag(b, 'content') || tag(b, 'media:description') || tag(b, 'content:encoded')).slice(0, 320);
    const vid = strip(tag(b, 'yt:videoId'));
    const thumb = attr(b, 'media:thumbnail', 'url') || (vid ? `https://i.ytimg.com/vi/${vid}/hqdefault.jpg` : '');
    return { title: strip(tag(b, 'title')), link, date, summary, thumb };
  }).filter(i => i.title && /^https?:\/\//.test(i.link));
}

async function get(url, tries = 2) {
  try { return await get1(url); } catch (e) { if (tries > 1) { await new Promise(r => setTimeout(r, 1500)); return get(url, tries - 1); } throw e; }
}
async function get1(url) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), TIMEOUT);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { 'User-Agent': 'TechAllInOne-feed-reader/1.0', Accept: 'application/rss+xml, application/atom+xml, text/xml, */*' } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.text();
  } finally { clearTimeout(t); }
}

let existing = [], releases = {}, health = {};
try { const old = JSON.parse(await readFile(outFile, 'utf8')); existing = old.items || []; releases = old.releases || {}; health = old.health || {}; } catch {}

const now = Date.now(), status = [], fresh = [];
await Promise.all(cfg.feeds.map(async f => {
  try {
    const items = parseFeed(await get(f.url), f.limit || PER_FEED);
    if (!items.length) throw new Error('no items parsed');
    status.push({ name: f.name, ok: true, count: items.length });
    if (f.release) {
      // newest entry that looks like a real version (skip chore commits, branches, nightlies)
      const good = items.filter(i => /\d+\.\d+/.test(i.title) && !/^chore|^\[|branch|nightly/i.test(i.title));
      let top = null;
      for (const i of (good.length ? good : items)) {
        let ts = Date.parse(i.date); if (isNaN(ts)) ts = now;
        if (!top || ts > top.ts) top = { version: ((i.title.match(/v?\d+(\.\d+)+(-[\w.]+)?/) || [i.title])[0]).slice(0, 40), link: i.link, ts };
      }
      if (top) releases[f.name.replace(/ releases$/, '')] = { ...top, tech: f.tech || null, roles: f.roles };
    }
    for (const i of items) {
      let ts = Date.parse(i.date); if (isNaN(ts) || ts > now + 864e5) ts = now;
      const text = i.title + ' ' + i.summary;
      fresh.push({
        id: i.link, title: i.title, link: i.link, summary: i.summary, thumb: i.thumb || undefined,
        source: f.name, kind: f.kind, roles: f.roles,
        techs: f.release ? (f.tech ? [f.tech] : []) : [...new Set([...(f.tech ? [f.tech] : []), ...techRx.filter(([, rx]) => rx.test(text)).map(([n]) => n)])],
        ...(f.release ? { rel: f.name.replace(/ releases$/, '') } : {}), ...(f.cert ? { cert: true } : {}),
        ts,
      });
    }
  } catch (e) { status.push({ name: f.name, ok: false, error: String(e.message || e) }); }
}));

for (const s of status) { const h = (health[s.name] ||= { fails: 0, lastOk: null }); if (s.ok) { h.fails = 0; h.lastOk = now; } else h.fails++; }
const map = new Map();
for (const i of [...existing, ...fresh]) {
  if (i.ts < now - KEEP_DAYS * 864e5) continue;
  const prev = map.get(i.id);
  if (prev) { i.roles = [...new Set([...prev.roles, ...i.roles])]; i.firstSeen = prev.firstSeen; if (prev.ai) i.ai = prev.ai; }
  else i.firstSeen = now;
  map.set(i.id, i);
}
const items = [...map.values()].sort((a, b) => b.ts - a.ts).slice(0, MAX_ITEMS);

await mkdir(path.dirname(outFile), { recursive: true });
await writeFile(outFile, JSON.stringify({ updated: new Date(now).toISOString(), health, releases, roles: cfg.roles, techs: Object.keys(cfg.techs), sources: status, items }));
const bad = status.filter(s => !s.ok);
console.log(`items: ${items.length} (new this run: ${fresh.length}) | feeds ok: ${status.length - bad.length}/${status.length}`);
bad.forEach(s => console.log(`  FAILED ${s.name}: ${s.error}`));
