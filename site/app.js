(async () => {
  const $ = id => document.getElementById(id);
  const [data, training] = await Promise.all([
    fetch('data/items.json').then(r => r.json()), fetch('data/training.json').then(r => r.json())]);
  const roleName = Object.fromEntries(data.roles.map(r => [r.id, r]));
  const S = { tab: 'news', roles: new Set(), techs: new Set(), q: '', range: 7, sort: 'new', limit: 60 };
  let saved = new Set(JSON.parse(localStorage.getItem('saved') || '[]'));

  // state <-> URL hash
  const readHash = () => {
    const p = new URLSearchParams(location.hash.slice(1));
    S.tab = p.get('t') || 'news'; S.q = (p.get('q') || '').replace(/^\S+@\S+$/, ''); S.range = +(p.get('d') || 7);
    S.roles = new Set((p.get('r') || '').split(',').filter(Boolean));
    S.techs = new Set((p.get('k') || '').split(',').filter(Boolean));
    $('q').value = S.q; $('range').value = S.range;
  };
  const writeHash = () => {
    const p = new URLSearchParams();
    if (S.tab !== 'news') p.set('t', S.tab); if (S.q) p.set('q', S.q); if (S.range !== 7) p.set('d', S.range);
    if (S.roles.size) p.set('r', [...S.roles]); if (S.techs.size) p.set('k', [...S.techs]);
    history.replaceState(null, '', '#' + p);
  };

  const pool = () => S.tab === 'training' ? training
    : data.items.filter(i => S.tab === 'saved' ? saved.has(i.id) : i.kind === (S.tab === 'video' ? 'video' : 'news'));
  const matches = (i, ignore) => {
    if (ignore !== 'r' && S.roles.size && !i.roles.some(r => S.roles.has(r))) return false;
    if (ignore !== 'k' && S.techs.size && !(i.techs || []).some(t => S.techs.has(t))) return false;
    if (S.q) { const h = (i.title + ' ' + (i.summary || i.desc || '') + ' ' + (i.source || '') + ' ' + (i.techs || []).join(' ')).toLowerCase();
      if (!S.q.toLowerCase().split(/\s+/).every(w => h.includes(w))) return false; }
    if (S.tab !== 'training' && S.tab !== 'saved' && i.ts < Date.now() - S.range * 864e5) return false;
    return true;
  };
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const ago = ts => { const m = (Date.now() - ts) / 6e4; return m < 60 ? Math.max(1, m | 0) + 'm ago' : m < 1440 ? (m / 60 | 0) + 'h ago' : (m / 1440 | 0) + 'd ago'; };

  function chips() {
    const base = pool();
    const rc = {}, tc = {};
    base.filter(i => matches(i, 'r')).forEach(i => i.roles.forEach(r => rc[r] = (rc[r] || 0) + 1));
    base.filter(i => matches(i, 'k')).forEach(i => (i.techs || []).forEach(t => tc[t] = (tc[t] || 0) + 1));
    const R = $('roles'); R.replaceChildren();
    for (const r of data.roles) {
      const c = el('button', 'chip' + (S.roles.has(r.id) ? ' on' : ''), r.icon + ' ' + r.name);
      c.append(el('small', '', rc[r.id] || 0)); c.onclick = () => { S.roles.has(r.id) ? S.roles.delete(r.id) : S.roles.add(r.id); render(); }; R.append(c);
    }
    const T = $('techs'); T.replaceChildren();
    Object.entries(tc).sort((a, b) => b[1] - a[1]).forEach(([t, n]) => {
      const c = el('button', 'chip' + (S.techs.has(t) ? ' on' : ''), t); c.append(el('small', '', n));
      c.onclick = () => { S.techs.has(t) ? S.techs.delete(t) : S.techs.add(t); render(); }; T.append(c);
    });
    S.techs.forEach(t => { if (!(t in tc)) { const c = el('button', 'chip on', t); c.onclick = () => { S.techs.delete(t); render(); }; T.prepend(c); } });
  }

  function card(i) {
    const a = el('a', 'card'); a.href = i.link || i.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
    if (i.thumb) { const im = el('img'); im.loading = 'lazy'; im.alt = ''; im.src = i.thumb; im.referrerPolicy = 'no-referrer'; a.append(im); }
    const b = el('div', 'body'); const m = el('div', 'meta');
    if (i.ts) { if (Date.now() - i.ts < 864e5) m.append(el('span', 'new', 'NEW')); m.append(el('span', '', i.source + ' · ' + ago(i.ts))); }
    else m.append(el('span', '', i.type));
    if (i.id) { const s = el('button', 'save' + (saved.has(i.id) ? ' on' : ''), saved.has(i.id) ? '★' : '☆'); s.title = 'Save';
      s.onclick = e => { e.preventDefault(); e.stopPropagation(); saved.has(i.id) ? saved.delete(i.id) : saved.add(i.id);
        localStorage.setItem('saved', JSON.stringify([...saved])); s.classList.toggle('on'); s.textContent = saved.has(i.id) ? '★' : '☆'; };
      m.append(s); }
    b.append(m, el('h3', '', i.title));
    const d = (i.ai && i.ai.s) || i.summary || i.desc; if (d) { const p = el('p', '', d); if (i.ai) p.title = 'AI summary'; b.append(p); }
    const t = el('div', 'tags'); i.roles.forEach(r => t.append(el('span', 'tag r', roleName[r].icon + ' ' + roleName[r].name)));
    if (i.ai && i.ai.level) t.append(el('span', 'tag', '✨ ' + i.ai.level));
    (i.techs || []).slice(0, 4).forEach(x => t.append(el('span', 'tag', x))); b.append(t); a.append(b); return a;
  }

  function render() {
    document.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t.dataset.t === S.tab));
    const lab = S.tab === 'lab'; $('lab').hidden = !lab; $('feed').hidden = lab; writeHash(); if (lab) return; chips();
    let list = pool().filter(i => matches(i));
    if (S.sort === 'source' && S.tab !== 'training') list = [...list].sort((a, b) => a.source.localeCompare(b.source) || b.ts - a.ts);
    const day = data.items.filter(i => i.kind === 'news' && i.ts > Date.now() - 864e5).length;
    $('stats').replaceChildren(); $('stats').append(
      Object.assign(el('span'), { innerHTML: '' }), el('span', '', ''));
    $('stats').innerHTML = `<span><b>${list.length}</b> shown</span><span><b>${day}</b> news in last 24h</span><span><b>${data.sources.filter(s => s.ok).length}</b> live sources</span>`;
    const g = $('grid'); g.replaceChildren();
    list.slice(0, S.limit).forEach(i => g.append(card(i)));
    if (!list.length) g.append(el('div', 'empty', S.tab === 'saved' ? 'Nothing saved yet. Tap ☆ on any card.' : 'No results. Try a wider time range or fewer filters.'));
    $('more').hidden = list.length <= S.limit;
  }

  $('tabs').onclick = e => { const t = e.target.closest('.tab'); if (t) { S.tab = t.dataset.t; S.limit = 60; render(); } };
  $('q').oninput = e => { S.q = e.target.value.trim(); S.limit = 60; render(); };
  $('range').onchange = e => { S.range = +e.target.value; render(); };
  $('sort').onchange = e => { S.sort = e.target.value; render(); };
  $('more').onclick = () => { S.limit += 60; render(); };
  $('theme').onclick = () => { const d = document.documentElement; const cur = d.dataset.theme || (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light');
    d.dataset.theme = cur === 'dark' ? 'light' : 'dark'; localStorage.setItem('theme', d.dataset.theme); };
  if (localStorage.getItem('theme')) document.documentElement.dataset.theme = localStorage.getItem('theme');
  addEventListener('keydown', e => { if (e.key === '/' && document.activeElement !== $('q')) { e.preventDefault(); $('q').focus(); } });
  addEventListener('hashchange', () => { readHash(); render(); });
  $('upd').textContent = 'Updated ' + new Date(data.updated).toLocaleString();
  readHash(); render();
})();
