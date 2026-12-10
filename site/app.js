(async () => {
  const $ = id => document.getElementById(id);
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const safeUrl = u => /^https?:\/\//i.test(u) ? u : '#';
  const getJSON = u => fetch(u).then(r => { if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); });

  const meta = await getJSON('data/meta.json');
  const roleName = Object.fromEntries(meta.roles.map(r => [r.id, r]));
  const cache = {};
  const load = k => cache[k] ||= getJSON(`data/${k}.json`);
  const FEED_TABS = { news: 'news', video: 'video', job: 'job', training: 'training', saved: 'saved' };
  const VIEW_TABS = ['digest', 'trends', 'roadmap', 'certs', 'compare', 'sources', 'watch'];
  const S = { tab: 'news', roles: new Set(), techs: new Set(), q: '', range: 7, sort: 'new', limit: 60, vrole: 'all', lang: localStorage.getItem('flang') || 'en', onlyNew: false, dmode: 'day' };
  const lastVisit = +(localStorage.getItem('lastVisit') || 0);
  const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set: (k, v) => localStorage.setItem(k, JSON.stringify(v)) };
  let saved = new Set(store.get('saved', []));

  // ---------- URL hash state ----------
  const readHash = () => {
    const p = new URLSearchParams(location.hash.slice(1));
    S.tab = p.get('t') || 'news'; S.q = (p.get('q') || '').replace(/^\S+@\S+$/, ''); S.range = +(p.get('d') || 7);
    S.roles = new Set((p.get('r') || '').split(',').filter(Boolean)); S.techs = new Set((p.get('k') || '').split(',').filter(Boolean));
    S.vrole = p.get('v') || 'all'; S.onlyNew = p.get('n') === '1'; S.dmode = p.get('w') === '1' ? 'week' : 'day'; $('onlyNew').checked = S.onlyNew; S.lang = p.get('l') || localStorage.getItem('flang') || 'en'; $('q').value = S.q; $('range').value = S.range;
  };
  const writeHash = () => {
    const p = new URLSearchParams();
    if (S.tab !== 'news') p.set('t', S.tab); if (S.q) p.set('q', S.q); if (S.range !== 7) p.set('d', S.range);
    if (S.roles.size) p.set('r', [...S.roles]); if (S.techs.size) p.set('k', [...S.techs]); if (S.vrole !== 'all') p.set('v', S.vrole); if (S.lang !== 'en') p.set('l', S.lang); if (S.onlyNew) p.set('n', '1'); if (S.dmode === 'week' && S.tab === 'digest') p.set('w', '1');
    history.replaceState(null, '', '#' + p);
  };
  const go = (tab, o = {}) => { S.tab = tab; S.roles = new Set(o.roles || []); S.techs = new Set(o.techs || []); S.q = o.q || ''; $('q').value = S.q; S.limit = 60; render(); scrollTo(0, 0); };

  // ---------- helpers ----------
  const ago = ts => { const m = Math.max(1, (Date.now() - ts) / 6e4); return m < 60 ? (m | 0) + 'm ago' : m < 1440 ? (m / 60 | 0) + 'h ago' : (m / 1440 | 0) + 'd ago'; };
  const matches = (i, ignore) => {
    if (ignore !== 'r' && S.roles.size && !i.roles.some(r => S.roles.has(r))) return false;
    if (ignore !== 'k' && S.techs.size && !(i.techs || []).some(t => S.techs.has(t))) return false;
    if (S.q) { const h = (i.title + ' ' + ((i.ai && i.ai.s) || i.summary || i.desc || '') + ' ' + (i.source || '') + ' ' + (i.techs || []).join(' ')).toLowerCase();
      if (!S.q.toLowerCase().split(/\s+/).every(w => h.includes(w))) return false; }
    if (S.lang !== 'all' && S.tab !== 'saved' && S.tab !== 'training' && (i.lang || 'en') !== S.lang) return false;
    if (S.onlyNew && i.ts && S.tab !== 'saved' && i.ts <= lastVisit) return false;
    if (i.ts && S.tab !== 'saved' && i.ts < Date.now() - S.range * 864e5) return false;
    return true;
  };
  const pool = async () => {
    if (S.tab === 'training') return load('training');
    if (S.tab === 'saved') { const all = (await Promise.all(['news', 'video', 'job'].map(load))).flat(); return all.filter(i => saved.has(i.link)); }
    return load(S.tab);
  };

  function card(i, rank) {
    const a = el('a', 'card'); a.href = safeUrl(i.link || i.url); a.target = '_blank'; a.rel = 'noopener noreferrer';
    if (i.thumb) { const im = el('img'); im.loading = 'lazy'; im.alt = ''; im.src = safeUrl(i.thumb); im.referrerPolicy = 'no-referrer'; a.append(im); }
    const b = el('div', 'body'), m = el('div', 'meta');
    if (rank) m.append(el('span', 'rank', '#' + rank));
    if (i.ts) { if (Date.now() - i.ts < 864e5) m.append(el('span', 'new', 'NEW')); if (i.rel) m.append(el('span', 'new rel', 'RELEASE')); m.append(el('span', '', i.source + ' · ' + ago(i.ts))); }
    else m.append(el('span', '', i.type));
    if (i.lang) { const tr = el('button', 'save tr', '🌐'); tr.title = 'Translate this page to English (opens Google Translate)'; tr.setAttribute('aria-label', 'Translate');
      tr.onclick = e => { e.preventDefault(); e.stopPropagation(); window.open('https://translate.google.com/translate?sl=auto&tl=en&u=' + encodeURIComponent(i.link), '_blank', 'noopener'); }; m.append(tr); }
    if (i.link) { const on = saved.has(i.link), s = el('button', 'save' + (on ? ' on' : ''), on ? '★' : '☆'); s.title = 'Save'; s.setAttribute('aria-label', 'Save');
      s.onclick = e => { e.preventDefault(); e.stopPropagation(); saved.has(i.link) ? saved.delete(i.link) : saved.add(i.link); store.set('saved', [...saved]);
        s.classList.toggle('on'); s.textContent = saved.has(i.link) ? '★' : '☆'; }; m.append(s); }
    b.append(m, el('h3', '', i.title));
    const d = (i.ai && i.ai.s) || i.summary || i.desc; if (d) { const p = el('p', '', d); if (i.ai) p.title = 'AI summary'; b.append(p); }
    const t = el('div', 'tags'); (i.roles || []).forEach(r => roleName[r] && t.append(el('span', 'tag r', roleName[r].icon + ' ' + roleName[r].name)));
    if (i.ai && i.ai.level) t.append(el('span', 'tag', '✨ ' + i.ai.level)); if (i.cert) t.append(el('span', 'tag', '🏅 certification'));
    (i.techs || []).slice(0, 4).forEach(x => t.append(el('span', 'tag', x))); b.append(t); a.append(b); return a;
  }

  // ---------- feed view ----------
  const langName = c => { try { return new Intl.DisplayNames(['en'], { type: 'language' }).of(c) || c; } catch { return c; } };
  function langSelect() {
    const s = $('flang'); if (!s.dataset.ready) { s.dataset.ready = 1;
      s.append(new Option('All languages', 'all')); Object.entries(meta.langs || { en: 1 }).sort((a, b) => (a[0] === 'en' ? -1 : b[0] === 'en' ? 1 : b[1] - a[1])).forEach(([c, n]) => s.append(new Option(`${langName(c)} (${n})`, c)));
      s.onchange = () => { S.lang = s.value; localStorage.setItem('flang', S.lang); S.limit = 60; render(); }; }
    if (![...s.options].some(o => o.value === S.lang)) S.lang = 'en'; s.value = S.lang;
    $('langnote').textContent = S.lang === 'en' ? 'Showing English. Pick another language, or All, to see the rest. 🌐 on a card translates it.' : '';
  }
  async function renderFeed() {
    langSelect();
    const base = await pool(), rc = {}, tc = {};
    { const nn = lastVisit ? base.filter(i => i.ts && i.ts > lastVisit && (i.lang || 'en') === (S.lang === 'all' ? (i.lang || 'en') : S.lang)).length : 0; $('newCount').textContent = lastVisit ? '(' + nn + ')' : ''; $('onlyNew').disabled = !lastVisit; }
    base.filter(i => matches(i, 'r')).forEach(i => i.roles.forEach(r => rc[r] = (rc[r] || 0) + 1));
    base.filter(i => matches(i, 'k')).forEach(i => (i.techs || []).forEach(t => tc[t] = (tc[t] || 0) + 1));
    const R = $('roles'); R.replaceChildren();
    for (const r of meta.roles) { const c = el('button', 'chip' + (S.roles.has(r.id) ? ' on' : ''), r.icon + ' ' + r.name); c.append(el('small', '', rc[r.id] || 0));
      c.onclick = () => { S.roles.has(r.id) ? S.roles.delete(r.id) : S.roles.add(r.id); S.limit = 60; render(); }; R.append(c); }
    const T = $('techs'); T.replaceChildren();
    Object.entries(tc).sort((a, b) => b[1] - a[1]).forEach(([t, n]) => { const c = el('button', 'chip' + (S.techs.has(t) ? ' on' : ''), t); c.append(el('small', '', n));
      c.onclick = () => { S.techs.has(t) ? S.techs.delete(t) : S.techs.add(t); S.limit = 60; render(); }; T.append(c); });
    S.techs.forEach(t => { if (!(t in tc)) { const c = el('button', 'chip on', t); c.onclick = () => { S.techs.delete(t); render(); }; T.prepend(c); } });
    let list = base.filter(i => matches(i));
    if (S.sort === 'source' && S.tab !== 'training') list = [...list].sort((a, b) => a.source.localeCompare(b.source) || b.ts - a.ts);
    $('stats').replaceChildren(); [[list.length, 'shown'], [meta.last24, 'news in last 24h'], [meta.sources.filter(s => s.ok).length, 'live sources']].forEach(([n, l]) => { const s = el('span'); s.append(el('b', '', n), ' ' + l); $('stats').append(s); });
    const g = $('grid'); g.replaceChildren(); list.slice(0, S.limit).forEach(i => g.append(card(i)));
    if (!list.length) g.append(el('div', 'empty', S.tab === 'saved' ? 'Nothing saved yet. Tap ☆ on any card.' : 'No results. Try a wider time range or fewer filters.'));
    $('more').hidden = list.length <= S.limit;
  }

  // ---------- digest ----------
  async function renderWeekly(v) {
    const w = await load('weekly'), NL = String.fromCharCode(10), data_ = w[S.vrole] || w.all, rn = S.vrole === 'all' ? 'All roles' : roleName[S.vrole].name;
    const sec = (title, items, mk) => { if (!items.length) return null; const h = el('h2', 'vh', title); const g = el('div', 'grid'); items.forEach(mk); return [h, g]; };
    const blocks = [];
    const n = sec('📰 Top news', data_.news, i => {}); if (data_.news.length) { v.append(el('h2', 'vh', '📰 Top news of the week')); const g = el('div', 'grid'); data_.news.forEach((i, k) => g.append(card(i, k + 1))); v.append(g); }
    if (data_.releases.length) { v.append(el('h2', 'vh', '🏷 New releases')); const tb = el('div', 'rel-table'); data_.releases.forEach(r => { const a = el('a', 'rel-row'); a.href = safeUrl(r.link); a.target = '_blank'; a.rel = 'noopener noreferrer'; a.append(el('b', '', r.name), el('span', 'ver', r.version), el('span', 'mute', ago(r.ts))); tb.append(a); }); v.append(tb); }
    if (data_.videos.length) { v.append(el('h2', 'vh', '🎬 Worth watching')); const g = el('div', 'grid'); data_.videos.forEach(i => g.append(card(i))); v.append(g); }
    if (data_.jobs.length) { v.append(el('h2', 'vh', '💼 Fresh jobs')); const g = el('div', 'grid'); data_.jobs.forEach(i => g.append(card(i))); v.append(g); }
    const L = i => '- [' + i.title.replace(/[\[\]]/g, '') + '](' + i.link + ') (' + i.source + ')' + (((i.ai && i.ai.s) || '') ? ': ' + i.ai.s : '');
    const md = ['# Tech weekly: ' + rn + ' (week of ' + w.weekStart + ')', ''];
    if (data_.news.length) md.push('## Top news', ...data_.news.map(L), '');
    if (data_.releases.length) md.push('## New releases', ...data_.releases.map(r => '- [' + r.name + ' ' + r.version + '](' + r.link + ')'), '');
    if (data_.videos.length) md.push('## Worth watching', ...data_.videos.map(L), '');
    if (data_.jobs.length) md.push('## Fresh jobs', ...data_.jobs.map(L), '');
    md.push('Generated by Tech All-in-One: ' + location.origin + location.pathname);
    const text = md.join(NL);
    const tools = el('div', 'row'); const cb = el('button', 'btn pri', '📋 Copy as Markdown'); cb.onclick = () => { navigator.clipboard.writeText(text).then(() => { cb.textContent = 'Copied ✓'; setTimeout(() => cb.textContent = '📋 Copy as Markdown', 1500); }).catch(() => { cb.textContent = 'Copy blocked: use the box below'; }); };
    const lb = el('button', 'btn', '🔗 Copy link to this view'); lb.onclick = () => navigator.clipboard.writeText(location.href).then(() => { lb.textContent = 'Link copied ✓'; setTimeout(() => lb.textContent = '🔗 Copy link to this view', 1500); }).catch(() => {});
    tools.append(cb, lb); v.insertBefore(tools, v.children[3] || null);
    const det = el('details'); det.append(el('summary', '', 'Preview the Markdown'), Object.assign(el('textarea'), { value: text, readOnly: true, rows: 10 })); det.querySelector('textarea').id = 'mdOut'; v.append(det);
  }
  async function renderDigest() {
    const d = await load('digest'), v = $('panel'); v.replaceChildren();
    const mode = el('div', 'chips'); [['day', '📅 Today'], ['week', '📆 This week']].forEach(([k, t]) => { const c = el('button', 'chip' + (S.dmode === k ? ' on' : ''), t); c.onclick = () => { S.dmode = k; render(); }; mode.append(c); }); v.append(mode);
    v.append(el('h2', 'vh', S.dmode === 'week' ? '📆 The week in tech' : '📅 Today\'s top 10'), el('p', 'mute', S.dmode === 'week' ? 'Best items from the last 7 days, ready to share with your team.' : 'Picked automatically: freshest, most useful items, max 2 per source. Generated ' + ago(Date.parse(d.generated)) + '.'));
    const pills = el('div', 'chips'); [{ id: 'all', icon: '🌍', name: 'All roles' }, ...meta.roles].forEach(r => { const c = el('button', 'chip' + (S.vrole === r.id ? ' on' : ''), r.icon + ' ' + r.name);
      c.onclick = () => { S.vrole = r.id; render(); }; pills.append(c); }); v.append(pills);
    const rss = el('p', 'mute'); const a = el('a', 'lnk', '📡 RSS feed for this view'); a.href = `rss/${S.vrole}.xml`; a.target = '_blank'; rss.append(a, ' · paste it into any feed reader'); v.append(rss);
    if (S.dmode === 'week') { await renderWeekly(v); return; }
    const g = el('div', 'grid'); (d[S.vrole] || []).forEach((i, n) => g.append(card(i, n + 1))); if (!g.children.length) g.append(el('div', 'empty', 'Nothing fresh for this role yet.')); v.append(g);
  }

  // ---------- trends + releases ----------
  async function renderTrends() {
    const t = await load('trends'), v = $('panel'); v.replaceChildren();
    v.append(el('h2', 'vh', '📈 Rising technologies'), el('p', 'mute', 'Mentions in the last 3 days vs the 7 days before. Needs about 10 days of history to be accurate. Click a technology to see its news.'));
    const row = el('div', 'chips'); t.trending.forEach(x => { const c = el('button', 'chip', x.tech); c.append(el('small', '', `▲ ${x.ratio}× · ${x.now}`)); c.onclick = () => go('news', { techs: [x.tech] }); row.append(c); }); v.append(row);
    if (t.radar) {
      v.append(el('h2', 'vh', '🎯 Buzz radar'), el('p', 'mute', 'Share of all English news that mentions each technology: last 7 days against the 23 days before. Using share keeps new feeds from inflating everything. It measures attention in the feeds, not quality, so it is not advice on what to adopt. Early days: I added many feeds recently, so the older window had a different mix and the arrows will get more reliable over the next few weeks.'));
      const rad = el('div', 'radar');
      [['rising', '▲ Rising', 'More talk than usual'], ['steady', '● Steady', 'Constantly in the news'], ['cooling', '▼ Cooling', 'Less talk than usual']].forEach(([k, h, sub]) => {
        const col = el('section', 'rcol r-' + k); col.append(el('h3', '', h), el('small', 'mute', sub));
        const list = el('div', 'chips'); (t.radar[k] || []).forEach(x => { const c = el('button', 'chip', x.tech); c.append(el('small', '', x.share + '% (was ' + x.was + '%)')); c.title = x.week + ' mentions in 7 days: ' + x.share + '% of news, was ' + x.was + '% before'; c.onclick = () => go('news', { techs: [x.tech] }); list.append(c); });
        if (!list.children.length) list.append(el('span', 'mute', 'None right now')); col.append(list); rad.append(col); });
      v.append(rad);
    }
    v.append(el('h2', 'vh', '🔥 Most talked about (3 days)'));
    const hot = el('div', 'chips'); t.hot.forEach(x => { const c = el('button', 'chip', x.tech); c.append(el('small', '', x.now)); c.onclick = () => go('news', { techs: [x.tech] }); hot.append(c); }); v.append(hot);
    v.append(el('h2', 'vh', '📡 Subscribe by RSS'), el('p', 'mute', 'Paste any of these into a feed reader (Feedly, Inoreader, Outlook...). Each shows the best items of the last days.'));
    try { const ix = await load('rssindex'), box = el('div', 'chips');
      const all = el('a', 'chip pri', '🌍 Top today (all roles)'); all.href = 'rss/all.xml'; all.target = '_blank'; box.append(all);
      ix.roles.forEach(r => { const a = el('a', 'chip', r.icon + ' ' + r.name); a.href = 'rss/' + r.file; a.target = '_blank'; box.append(a); });
      ix.techs.forEach(x => { const a = el('a', 'chip', x.name); a.href = 'rss/' + x.file; a.target = '_blank'; box.append(a); }); v.append(box); } catch { /* optional */ }
    v.append(el('h2', 'vh', '🏷 Latest releases'));
    const tb = el('div', 'rel-table'); t.releases.forEach(r => { const a = el('a', 'rel-row'); a.href = safeUrl(r.link); a.target = '_blank'; a.rel = 'noopener noreferrer';
      a.append(el('b', '', r.name), el('span', 'ver', r.version), el('span', 'mute', ago(r.ts))); tb.append(a); }); v.append(tb);
  }

  // ---------- roadmaps ----------
  async function renderRoadmap() {
    const rm = await load('roadmaps'), v = $('panel'); v.replaceChildren();
    const role = meta.roles.some(r => r.id === S.vrole) ? S.vrole : 'qa', steps = rm[role];
    v.append(el('h2', 'vh', '🗺 Learning roadmap'));
    const pills = el('div', 'chips'); meta.roles.forEach(r => { const c = el('button', 'chip' + (role === r.id ? ' on' : ''), r.icon + ' ' + r.name); c.onclick = () => { S.vrole = r.id; render(); }; pills.append(c); }); v.append(pills);
    const key = i => `rm:${role}:${i}`, done = () => steps.filter((_, i) => store.get(key(i), false)).length;
    const bar = el('div', 'bar'), fill = el('i'); bar.append(fill); const lbl = el('p', 'mute'); const upd = () => { const n = done(); fill.style.width = (n / steps.length * 100) + '%'; lbl.textContent = `${n} of ${steps.length} steps done`; };
    v.append(bar, lbl);
    steps.forEach((s, i) => {
      const c = el('div', 'step'), h = el('label', 'stephead'), cb = el('input'); cb.type = 'checkbox'; cb.checked = store.get(key(i), false); cb.onchange = () => { store.set(key(i), cb.checked); upd(); };
      h.append(cb, el('span', 'n', i + 1), el('b', '', s.t)); c.append(h, el('p', 'mute', s.d));
      const act = el('div', 'row'); (s.res || []).forEach(([n, u]) => { const a = el('a', 'chip', '🔗 ' + n); a.href = safeUrl(u); a.target = '_blank'; a.rel = 'noopener noreferrer'; act.append(a); });
      const nb = el('button', 'chip', '📰 Related news'); nb.onclick = () => go('news', s.tech ? { techs: [s.tech] } : { roles: [role] }); act.append(nb);
      const vb = el('button', 'chip', '🎬 Videos'); vb.onclick = () => go('video', s.tech ? { techs: [s.tech] } : { roles: [role] }); act.append(vb);
      if (s.lab) { const lb = el('button', 'chip pri', '🛠 Practice with AI'); lb.onclick = () => { go('lab'); window.Lab && Lab.openWith(s.lab, role); }; act.append(lb); }
      c.append(act); v.append(c);
    }); upd();
  }

  // ---------- certifications ----------
  const LEVELS = ['Entry', 'Associate', 'Professional', 'Expert'];
  async function renderCerts() {
    const certs = await load('certs'), v = $('panel'); v.replaceChildren();
    const st = store.get('certs', {}), role = S.vrole, lvl = S.clevel || 'all';
    v.append(el('h2', 'vh', '🏅 Certifications and exam prep'), el('p', 'mute', 'Ordered from entry level upwards. Prices, prerequisites and exam codes change: always confirm on the official page. Mark your own progress; it is saved in this browser.'));
    const pills = el('div', 'chips'); [{ id: 'all', icon: '🌍', name: 'All roles' }, ...meta.roles].forEach(r => { const c = el('button', 'chip' + (role === r.id ? ' on' : ''), r.icon + ' ' + r.name); c.onclick = () => { S.vrole = r.id; render(); }; pills.append(c); }); v.append(pills);
    const lv = el('div', 'chips'); ['all', ...LEVELS].forEach(l => { const c = el('button', 'chip' + (lvl === l ? ' on' : ''), l === 'all' ? 'All levels' : l); c.onclick = () => { S.clevel = l; render(); }; lv.append(c); }); v.append(lv);
    const list = certs.filter(c => (role === 'all' || c.roles.includes(role)) && (lvl === 'all' || c.level === lvl)).sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level));
    const passed = list.filter(c => st[c.id] === 'passed').length, studying = list.filter(c => st[c.id] === 'studying').length;
    v.append(el('p', 'mute', list.length + ' certifications · ' + studying + ' studying · ' + passed + ' passed'));
    const g = el('div', 'grid');
    list.forEach(c => {
      const card = el('div', 'card'), b = el('div', 'body'), m = el('div', 'meta');
      m.append(el('span', 'new rel lvl-' + c.level.toLowerCase(), c.level.toUpperCase()), el('span', '', c.issuer)); b.append(m, el('h3', '', c.name));
      if (c.note) b.append(el('p', '', c.note));
      const tags = el('div', 'tags'); c.roles.forEach(r => roleName[r] && tags.append(el('span', 'tag r', roleName[r].icon + ' ' + roleName[r].name))); (c.techs || []).forEach(t => tags.append(el('span', 'tag', t))); b.append(tags);
      const act = el('div', 'row');
      const a1 = el('a', 'chip', '🔗 Official page'); a1.href = safeUrl(c.url); a1.target = '_blank'; a1.rel = 'noopener noreferrer'; act.append(a1);
      const a2 = el('a', 'chip', '📚 Study'); a2.href = safeUrl(c.study); a2.target = '_blank'; a2.rel = 'noopener noreferrer'; act.append(a2);
      const sel = el('select'); sel.setAttribute('aria-label', 'My progress for ' + c.name); [['', '⚪ Not started'], ['studying', '📖 Studying'], ['passed', '✅ Passed']].forEach(([val, t]) => sel.append(new Option(t, val)));
      sel.value = st[c.id] || ''; sel.onchange = () => { const s2 = store.get('certs', {}); if (sel.value) s2[c.id] = sel.value; else delete s2[c.id]; store.set('certs', s2); renderCerts(); }; act.append(sel);
      b.append(act); card.append(b); g.append(card);
    });
    if (!list.length) g.append(el('div', 'empty', 'No certifications for this filter.')); v.append(g);
    // latest certification news for the chosen role
    const news = (await load('news')).filter(i => (i.cert || /certif|exam voucher|exam prep/i.test(i.title)) && (i.lang || 'en') === 'en' && (role === 'all' || i.roles.includes(role))).slice(0, 6);
    if (news.length) { v.append(el('h2', 'vh', '📰 Latest certification news')); const ng = el('div', 'grid'); news.forEach(i => ng.append(card_(i))); v.append(ng); }
  }
  const card_ = i => card(i);

  // ---------- compare technologies ----------
  async function renderCompare() {
    const cmp = await load('compare'), v = $('panel'); v.replaceChildren();
    const g = cmp.groups.find(x => x.id === S.cgroup) || cmp.groups[0]; S.cgroup = g.id;
    v.append(el('h2', 'vh', '⚖ Compare technologies'), el('p', 'mute', 'Side-by-side summaries written for choosing, not for fan-fights. Last reviewed ' + cmp.reviewed + '. Live rows (version, news) update automatically. Always check the official site for current details.'));
    const pills = el('div', 'chips'); cmp.groups.forEach(x => { const c = el('button', 'chip' + (x.id === g.id ? ' on' : ''), x.title); c.onclick = () => { S.cgroup = x.id; render(); }; pills.append(c); }); v.append(pills);
    v.append(el('p', 'mute', g.blurb + ' Useful for: ' + g.roles.map(r => roleName[r] ? roleName[r].name : r).join(', ') + '.'));
    const [news, tr] = await Promise.all([load('news'), load('trends')]);
    const week = Date.now() - 7 * 864e5, count = t => t ? news.filter(i => (i.lang || 'en') === 'en' && i.ts > week && (i.techs || []).includes(t)).length : null;
    const wrap = el('div', 'cmpwrap'), tb = el('table', 'cmp'), head = el('tr'); head.append(el('th', 'rowh', ''));
    g.items.forEach(it => { const th = el('th'), a = el('a', 'lnk', it.name); a.href = safeUrl(it.site); a.target = '_blank'; a.rel = 'noopener noreferrer'; th.append(a); head.append(th); }); tb.append(head);
    const row = (label, fn, cls) => { const tr_ = el('tr', cls); tr_.append(el('th', 'rowh', label)); g.items.forEach(it => { const td = el('td'); const c = fn(it); if (c instanceof Node) td.append(c); else td.textContent = c ?? '—'; tr_.append(td); }); tb.append(tr_); };
    const list = arr => { const ul = el('ul'); (arr || []).forEach(x => ul.append(el('li', '', x))); return ul; };
    row('What it is', it => it.summary); row('Best for', it => it.best); row('Languages', it => it.lang); row('Learning curve (typical)', it => it.curve);
    row('Strengths', it => list(it.pros), 'good'); row('Trade-offs', it => list(it.cons), 'warn'); row('Choose it when', it => it.pick, 'pick');
    row('Latest version', it => { const r = tr.releases.find(x => x.name === it.rel); if (!r) return '—'; const a = el('a', 'lnk', r.version + ' · ' + ago(r.ts)); a.href = safeUrl(r.link); a.target = '_blank'; a.rel = 'noopener noreferrer'; return a; }, 'live');
    row('News in last 7 days', it => { const n = count(it.tech); if (n === null) return '—'; const b = el('button', 'chip', n + ' articles →'); b.onclick = () => go('news', { techs: [it.tech] }); return b; }, 'live');
    wrap.append(tb); v.append(wrap);
  }

  // ---------- sources status ----------
  async function renderSources() {
    const v = $('panel'); v.replaceChildren(); const now = Date.now(), QUIET = 14 * 864e5;
    const rows = meta.sources.map(s => ({ ...s, state: !s.ok ? (s.fails >= 3 ? 'down' : 'blip') : (!s.newest || now - s.newest > QUIET ? 'quiet' : 'ok') }));
    const n = k => rows.filter(r => r.state === k).length, order = { down: 0, blip: 1, quiet: 2, ok: 3 };
    v.append(el('h2', 'vh', '📡 Sources status'), el('p', 'mute', 'Every feed the site reads, as of the last update (' + ago(Date.parse(meta.updated)) + '). A single failure is usually a temporary block; items already collected stay on the site.'));
    const sum = el('div', 'stats'); [[n('ok'), '✅ healthy'], [n('quiet'), '🕒 quiet (nothing new in 14 days)'], [n('blip'), '⚠ failed last run'], [n('down'), '🛑 failing 3+ runs']].forEach(([c, l]) => { const s = el('span'); s.append(el('b', '', c), ' ' + l); sum.append(s); }); v.append(sum);
    const f = el('div', 'chips'); const kinds = ['all', 'news', 'video', 'job']; kinds.forEach(k => { const c = el('button', 'chip' + ((S.skind || 'all') === k ? ' on' : ''), k === 'all' ? 'All' : k === 'news' ? 'News' : k === 'video' ? 'Videos' : 'Jobs'); c.onclick = () => { S.skind = k; render(); }; f.append(c); }); v.append(f);
    const tb = el('div', 'rel-table src');
    rows.filter(r => (S.skind || 'all') === 'all' || r.kind === S.skind).sort((a, b) => order[a.state] - order[b.state] || a.name.localeCompare(b.name)).forEach(r => {
      const d = el('div', 'rel-row src-' + r.state); d.append(el('b', '', r.name));
      const info = r.state === 'ok' ? r.items + ' items' : r.state === 'quiet' ? (r.newest ? 'quiet · last item ' + ago(r.newest) : 'quiet · nothing in the last 30 days') : r.state === 'blip' ? 'failed once' + (r.error ? ': ' + r.error : '') : 'failing ' + r.fails + ' runs' + (r.error ? ': ' + r.error : '');
      d.append(el('span', 'mute', info), el('span', 'badge', { ok: '✅', quiet: '🕒', blip: '⚠', down: '🛑' }[r.state])); tb.append(d);
    }); v.append(tb);
  }

  // ---------- watchlist ----------
  const isAl = c => !!c && (c.toLowerCase() !== c.toUpperCase() || (c >= '0' && c <= '9'));
  const hasTerm = (h, t) => { let i = h.indexOf(t); while (i >= 0) { if (!isAl(h[i - 1]) && !isAl(h[i + t.length])) return true; i = h.indexOf(t, i + 1); } return false; };
  const hay = i => (i.title + ' ' + ((i.ai && i.ai.s) || i.summary || '') + ' ' + (i.techs || []).join(' ') + ' ' + (i.source || '')).toLowerCase();
  const watchTerms = () => store.get('watch', []);
  const watchMatches = async () => { const terms = watchTerms(); if (!terms.length) return []; const cutoff = Date.now() - 14 * 864e5;
    const all = (await Promise.all(['news', 'video', 'job'].map(load))).flat().filter(i => i.ts > cutoff && (i.lang || 'en') === 'en');
    return all.filter(i => { const h = hay(i); return terms.some(t => hasTerm(h, t)); }).sort((a, b) => b.ts - a.ts); };
  async function updateWatchBadge() { try { const m = await watchMatches(); const n = lastVisit ? m.filter(i => i.ts > lastVisit).length : 0; $('watchTab').textContent = '👁 Watchlist' + (n ? ' (' + n + ' new)' : ''); $('moreBtn').textContent = '⋯ More' + (n ? ' •' : ''); } catch { /* ignore */ } }
  async function renderWatch() {
    const v = $('panel'); v.replaceChildren(); const terms = watchTerms();
    v.append(el('h2', 'vh', '👁 My watchlist'), el('p', 'mute', 'Add words or technologies you care about. Everything in news, videos and jobs from the last 14 days that mentions any of them appears below. Stored only in this browser.'));
    const row = el('div', 'row'), inp = el('input'); inp.type = 'text'; inp.id = 'watchIn'; inp.placeholder = 'e.g. playwright, cve, kubernetes, power bi'; inp.autocomplete = 'off'; inp.setAttribute('data-1p-ignore', ''); inp.name = 'watch-term';
    const add = t => { t = t.trim().toLowerCase().slice(0, 40); if (!t || /@/.test(t)) return; const cur = watchTerms(); if (!cur.includes(t) && cur.length < 30) { cur.push(t); store.set('watch', cur); } render(); };
    const ab = el('button', 'btn pri', '＋ Add'); ab.onclick = () => add(inp.value); inp.onkeydown = e => { if (e.key === 'Enter') add(inp.value); }; row.append(inp, ab); v.append(row);
    const cur = el('div', 'chips'); terms.forEach(t => { const c = el('button', 'chip on', t + '  ✕'); c.title = 'Remove'; c.onclick = () => { store.set('watch', watchTerms().filter(x => x !== t)); render(); }; cur.append(c); });
    if (terms.length) v.append(cur);
    const sug = el('div', 'chips'); sug.append(el('span', 'mute', 'Quick add: ')); (meta.techs || []).filter(t => !terms.includes(t.toLowerCase())).slice(0, 14).forEach(t => { const c = el('button', 'chip', '+ ' + t); c.onclick = () => add(t); sug.append(c); }); v.append(sug);
    if (!terms.length) { v.append(el('div', 'empty', 'Your watchlist is empty. Add a term above to start.')); return; }
    const m = await watchMatches(), fresh = lastVisit ? m.filter(i => i.ts > lastVisit).length : 0;
    v.append(el('p', 'mute', m.length + ' matches in the last 14 days' + (lastVisit ? ' · ' + fresh + ' new since your last visit' : '')));
    const g = el('div', 'grid'); m.slice(0, 90).forEach(i => g.append(card(i))); if (!m.length) g.append(el('div', 'empty', 'No matches yet. Try broader terms.')); v.append(g);
  }

  // ---------- main render ----------
  const TITLES = { news: 'News', video: 'Videos', job: 'Jobs', training: 'Training' };
  async function render() {
    document.querySelectorAll('.tab[data-t]').forEach(t => t.classList.toggle('on', t.dataset.t === S.tab));
    { const inMore = !!document.querySelector('#moreMenu .tab[data-t="' + S.tab + '"]'); $('moreBtn').classList.toggle('on', inMore); setMore(false); }
    const isFeed = S.tab in FEED_TABS, isView = VIEW_TABS.includes(S.tab);
    $('lab').hidden = S.tab !== 'lab'; $('feed').hidden = !isFeed; $('panel').hidden = !isView;
    $('range').hidden = !['news', 'video', 'job'].includes(S.tab); $('sort').hidden = !['news', 'video', 'job'].includes(S.tab);
    document.title = (TITLES[S.tab] ? TITLES[S.tab] + ' · ' : '') + 'Tech All-in-One';
    writeHash();
    try { if (isFeed) await renderFeed(); else if (S.tab === 'digest') await renderDigest(); else if (S.tab === 'trends') await renderTrends(); else if (S.tab === 'roadmap') await renderRoadmap(); else if (S.tab === 'certs') await renderCerts(); else if (S.tab === 'compare') await renderCompare(); else if (S.tab === 'sources') await renderSources(); else if (S.tab === 'watch') await renderWatch(); }
    catch (e) { const t = isFeed ? $('grid') : $('panel'); t.replaceChildren(el('div', 'empty', 'Could not load data: ' + e.message)); }
  }

  function setMore(open) { $('moreMenu').hidden = !open; $('moreBtn').setAttribute('aria-expanded', open ? 'true' : 'false'); }
  $('tabs').onclick = e => { const t = e.target.closest('.tab'); if (!t) return; if (t.id === 'moreBtn') { setMore($('moreMenu').hidden); return; } S.tab = t.dataset.t; S.limit = 60; render(); };
  document.addEventListener('click', e => { if (!e.target.closest('.moretabs')) setMore(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('moreMenu').hidden) { setMore(false); $('moreBtn').focus(); } });
  const scrub = () => { const q = $('q'); if (/^\S+@\S+$/.test(q.value.trim())) { q.value = ''; if (S.q) { S.q = ''; render(); } } };
  $('q').oninput = e => { scrub(); S.q = e.target.value.trim(); S.limit = 60; render(); };
  [300, 1000, 2500].forEach(ms => setTimeout(scrub, ms)); $('q').addEventListener('change', scrub);
  $('range').onchange = e => { S.range = +e.target.value; render(); };
  $('sort').onchange = e => { S.sort = e.target.value; render(); };
  $('more').onclick = () => { S.limit += 60; render(); };
  new IntersectionObserver(es => { if (es[0].isIntersecting && !$('more').hidden) $('more').click(); }, { rootMargin: '400px' }).observe($('more'));
  $('theme').onclick = () => { const d = document.documentElement, cur = d.dataset.theme || (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light');
    d.dataset.theme = cur === 'dark' ? 'light' : 'dark'; localStorage.setItem('theme', d.dataset.theme); };
  if (localStorage.getItem('theme')) document.documentElement.dataset.theme = localStorage.getItem('theme');
  addEventListener('keydown', e => { if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); $('q').focus(); } });
  addEventListener('hashchange', () => { readHash(); render(); });
  $('upd').textContent = 'Updated ' + new Date(meta.updated).toLocaleString();
  $('onlyNew').onchange = e => { S.onlyNew = e.target.checked; S.limit = 60; render(); };
  $('resetAll').onclick = () => { S.q = ''; S.roles = new Set(); S.techs = new Set(); S.range = 7; S.lang = 'en'; S.onlyNew = false; S.limit = 60; S.sort = 'new';
    $('q').value = ''; $('range').value = 7; $('sort').value = 'new'; $('onlyNew').checked = false; localStorage.setItem('flang', 'en'); $('langnote').textContent = 'Everything reset.'; render(); };
  $('saveDef').onclick = () => { const empty = !S.roles.size && !S.techs.size && S.lang === 'en' && S.range === 7;
    if (empty) { localStorage.removeItem('defaults'); $('langnote').textContent = 'Default cleared: the site will open with everything.'; }
    else { store.set('defaults', { roles: [...S.roles], techs: [...S.techs], lang: S.lang, range: S.range }); $('langnote').textContent = 'Saved. The site will open with these filters next time.'; } };
  const markVisit = () => localStorage.setItem('lastVisit', String(Date.now()));
  addEventListener('pagehide', markVisit); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') markVisit(); });
  // ---- tell the reader when fresher data is online (open tabs never refresh on their own) ----
  const loadedAt = Date.parse(meta.updated);
  async function checkUpdate() { try { const r = await fetch('data/meta.json?_=' + Date.now(), { cache: 'no-store' }); if (!r.ok) return; const m = await r.json(); if (m.updated && Date.parse(m.updated) > loadedAt) $('newdata').hidden = false; } catch { /* offline */ } }
  setInterval(checkUpdate, 10 * 60 * 1000); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkUpdate(); });
  $('reloadBtn').onclick = () => location.reload(); $('dismissBtn').onclick = () => { $('newdata').hidden = true; };
  window.App = { go, checkUpdate };
  setTimeout(updateWatchBadge, 400);
  readHash();
  if (!location.hash.slice(1)) { const d = store.get('defaults', null); if (d) { S.roles = new Set(d.roles || []); S.techs = new Set(d.techs || []); S.lang = d.lang || S.lang; S.range = d.range || 7; $('range').value = S.range; } }
  render();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
