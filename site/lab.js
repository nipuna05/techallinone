(async () => {
  const $ = id => document.getElementById(id);
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set: (k, v) => localStorage.setItem(k, JSON.stringify(v)) };
  const meta = await fetch('data/meta.json').then(r => r.json());
  const LANGS = {
    'JavaScript': { run: 'js', ex: ['debounce function', 'fetch JSON with retry', 'group array by key'] },
    'Python': { run: 'py', ex: ['read a CSV and sum a column', 'decorator that times a function', 'dict comprehension example'] },
    'TypeScript': { ex: ['generic type-safe API result type', 'a type guard function'] },
    'C# (.NET)': { ex: ['xUnit test for a service method', 'HttpClient call with Polly retry'] },
    'Java': { ex: ['stream to group a list', 'JUnit 5 parameterized test'] },
    'Playwright (JS)': { ex: ['login test using locators', 'intercept and mock an API call', 'wait for a network response'] },
    'SQL': { ex: ['top 5 customers by total orders', 'find duplicate emails'] },
    'Bash': { ex: ['loop over files and rename', 'curl API with jq'] },
    'Dockerfile / YAML': { ex: ['multi-stage Node Dockerfile', 'GitHub Actions job to run tests'] },
    'HTML / CSS': { ex: ['responsive 3-column CSS grid', 'accessible modal dialog'] },
    'Regex': { ex: ['validate an email', 'extract dates from text'] },
  };
  const LESSONS = {
    'JavaScript': { code: `// Array methods: map / filter / reduce\nconst nums = [1, 2, 3, 4, 5, 6];\nconst evens = nums.filter(n => n % 2 === 0);\nconst squares = evens.map(n => n * n);\nconst total = squares.reduce((a, b) => a + b, 0);\nconsole.log({ evens, squares, total });\n// TRY: change the filter to keep odd numbers.`, note: 'Lesson: chain filter → map → reduce to transform data without loops.' },
    'Python': { code: `# Grouping with dicts and comprehensions\nwords = ["apple", "banana", "cherry", "avocado"]\nby_letter = {}\nfor w in words:\n    by_letter.setdefault(w[0], []).append(w)\nprint(by_letter)\nprint([w.upper() for w in words if len(w) > 5])\n# TRY: group by word length instead.`, note: 'Lesson: setdefault builds grouped dicts; comprehensions filter + transform in one line.' },
  };

  // ---------- AI helper ----------
  // Providers: both are free-tier options that work with a personal account (no company API needed).
  const PROVIDERS = {
    github: { label: 'GitHub Models', model: 'openai/gpt-4.1-mini', ph: 'github_pat_… (fine-grained token with Models: read)',
      help: 'Create a fine-grained token at github.com/settings/personal-access-tokens with the "Models: read" permission. It is kept only in this browser and sent only to models.github.ai.' },
    gemini: { label: 'Google Gemini', model: 'gemini-2.5-flash', ph: 'AIza… (free key from aistudio.google.com)',
      help: 'Get a free key at aistudio.google.com/apikey with a personal Google account. It is kept only in this browser and sent only to Google.' },
  };
  const getKey = () => $('key').value.trim();
  function applyProvider() { const p = PROVIDERS[$('prov').value]; $('key').placeholder = p.ph; $('keyhelp').textContent = p.help;
    $('key').value = localStorage.getItem('key:' + $('prov').value) || ''; $('model').value = localStorage.getItem('model:' + $('prov').value) || p.model; }
  async function askAI(system, user, maxTokens = 1200) {
    const key = getKey(), prov = $('prov').value, model = $('model').value.trim() || PROVIDERS[prov].model;
    if (!key) { $('keybox').open = true; throw new Error('Add your API key in the Build tab first (free GitHub or Gemini key, see the 🔑 box).'); }
    localStorage.setItem('key:' + prov, key); localStorage.setItem('model:' + prov, model); localStorage.setItem('prov', prov);
    let r;
    try {
      r = prov === 'gemini'
        ? await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
            body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: user }] }], generationConfig: { maxOutputTokens: maxTokens } }) })
        : await fetch('https://models.github.ai/inference/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/vnd.github+json', authorization: 'Bearer ' + key, 'x-github-api-version': '2022-11-28' },
            body: JSON.stringify({ model, max_tokens: maxTokens, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }) });
    } catch (e) { throw new Error(`Network/CORS error calling ${PROVIDERS[prov].label}. ` + (prov === 'github' ? 'If this persists, switch the provider to Google Gemini in the 🔑 box.' : 'Check your connection and key.')); }
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error?.message || j.message || 'HTTP ' + r.status);
    return prov === 'gemini' ? (j.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('') : (j.choices?.[0]?.message?.content || '');
  }

  // ---------- sub tabs ----------
  const SUBS = { build: 'sBuild', ex: 'sEx', quiz: 'sQuiz', snip: 'sSnip' };
  function sub(s) { Object.entries(SUBS).forEach(([k, id]) => $(id).hidden = k !== s); document.querySelectorAll('.sub').forEach(b => b.classList.toggle('on', b.dataset.s === s)); if (s === 'snip') renderSnips(); }
  $('subtabs').onclick = e => { const b = e.target.closest('.sub'); if (b) sub(b.dataset.s); };

  // ---------- Build & Learn ----------
  const sel = $('lang'); Object.keys(LANGS).forEach(l => sel.append(new Option(l, l)));
  $('prov').value = localStorage.getItem('prov') || 'github'; applyProvider();
  $('prov').onchange = () => { localStorage.setItem('prov', $('prov').value); applyProvider(); };
  $('key').onchange = e => localStorage.setItem('key:' + $('prov').value, e.target.value.trim()); $('model').onchange = e => localStorage.setItem('model:' + $('prov').value, e.target.value.trim());
  function refresh() {
    const L = LANGS[sel.value], ex = $('ex'); ex.replaceChildren();
    L.ex.forEach(t => { const c = el('button', 'chip', t); c.onclick = () => { $('ask').value = t; }; ex.append(c); });
    $('run').hidden = !L.run;
    $('runnote').textContent = L.run ? (L.run === 'py' ? 'Runs in your browser via Pyodide (first run downloads ~10 MB).' : 'Runs in a sandboxed iframe in your browser.') : 'This language cannot run in the browser here: copy it into your IDE or an online runner.';
    $('ctitle').textContent = sel.value + ' code';
    const les = LESSONS[sel.value]; if (les && !$('code').dataset.touched) { $('code').value = les.code; $('explain').textContent = les.note; }
  }
  sel.onchange = () => { $('code').dataset.touched = ''; refresh(); };
  $('code').oninput = () => { $('code').dataset.touched = '1'; }; refresh();

  async function generate() {
    const ask = $('ask').value.trim(), lang = sel.value, learn = $('mode').value === 'learn';
    if (!ask) return $('gstat').textContent = 'Describe what you need first.';
    const system = learn
      ? `You are a concise coding tutor. Teach ONE concept in ${lang}. Reply with: 2-4 short sentences of explanation, then exactly one small runnable code example in a single fenced block containing a "TRY:" comment with a tiny exercise. No extra boilerplate.`
      : `You are a senior engineer. Return ONLY the specific part requested in ${lang}: the minimal snippet, NOT a whole program, project or boilerplate unless essential. Output exactly one fenced code block, then at most 3 short bullet points explaining it. Never include secrets.`;
    $('gen').disabled = true; $('gstat').textContent = 'Thinking…';
    try {
      const text = await askAI(system, ask), m = text.match(/```[\w#+.-]*\n([\s\S]*?)```/);
      $('code').value = m ? m[1].trimEnd() : text; $('code').dataset.touched = '1';
      $('explain').textContent = text.replace(/```[\s\S]*?```/g, '').trim(); $('gstat').textContent = 'Done'; $('out').textContent = 'Output appears here…';
    } catch (e) { $('gstat').textContent = 'Error: ' + e.message; }
    $('gen').disabled = false;
  }
  $('gen').onclick = generate;
  $('copy').onclick = () => navigator.clipboard.writeText($('code').value).then(() => { $('copy').textContent = 'Copied ✓'; setTimeout(() => $('copy').textContent = 'Copy', 1200); });
  $('save').onclick = () => { const name = prompt('Name this snippet:', $('ask').value.slice(0, 40) || sel.value + ' snippet'); if (!name) return;
    const s = store.get('snips', []); s.unshift({ name: name.slice(0, 80), lang: sel.value, code: $('code').value, ts: Date.now() }); store.set('snips', s.slice(0, 100)); $('save').textContent = 'Saved ✓'; setTimeout(() => $('save').textContent = '💾 Save', 1200); };

  // ---------- runners (sandboxed) ----------
  const stable = `const stable=v=>JSON.stringify(v,(k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(q=>[q,x[q]])):x);const eq=(a,b)=>stable(a)===stable(b);`;
  function runJS(code, tests) {
    return new Promise(resolve => {
      const logs = [], results = [], f = document.createElement('iframe'); f.sandbox = 'allow-scripts'; f.hidden = true;
      let finished = false; const done = () => { if (finished) return; finished = true; removeEventListener('message', onMsg); f.remove(); resolve({ logs, results }); };
      const onMsg = e => { if (e.source !== f.contentWindow) return; const d = e.data || {}; if (d.end) done(); else if (d.m != null) logs.push(d.m); else if (d.res) results.push(...d.res); };
      addEventListener('message', onMsg);
      const J = s => JSON.stringify(s).replace(/</g, '\\u003c');
      f.srcdoc = `<script>${stable}const P=m=>parent.postMessage({m:String(m)},'*');const fmt=a=>a.map(x=>typeof x==='object'?JSON.stringify(x,null,1):String(x)).join(' ');
console.log=(...a)=>P(fmt(a));console.error=(...a)=>P('ERROR: '+fmt(a));console.warn=console.log;
const CODE=${J(code)},TESTS=${J(tests || '')};
(async()=>{try{if(TESTS){(0,eval)(CODE);const R=[];globalThis.check=(n,ok)=>R.push([n,!!ok]);
for(const piece of TESTS.split(/;\\s*(?=check\\()/)){try{(0,eval)(piece)}catch(e){R.push(['error: '+e.message,false])}}parent.postMessage({res:R},'*')}
else{await new (Object.getPrototypeOf(async function(){}).constructor)(CODE)()}}catch(e){P('ERROR: '+e.message)}parent.postMessage({end:1},'*')})();<\/script>`;
      document.body.append(f); setTimeout(done, 15000);
    });
  }
  let py;
  async function getPy(note) {
    if (py) return py; note && note('Loading Python runtime…');
    await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js'; s.onload = ok; s.onerror = () => no(new Error('Could not load Pyodide (offline?)')); document.head.append(s); });
    return py = await loadPyodide();
  }
  async function runPY(code, tests, note) {
    const logs = [], results = []; const p = await getPy(note);
    p.setStdout({ batched: s => logs.push(s) }); p.setStderr({ batched: s => logs.push('ERROR: ' + s) });
    try {
      await p.runPythonAsync(code);
      if (tests) {
        p.runPython(`results = []\ndef eq(a, b): return a == b\ndef check(n, ok): results.append((n, bool(ok)))`);
        for (const piece of tests.split(/;\s*(?=check\()/)) { p.globals.set('piece', piece);
          p.runPython(`try:\n    exec(piece)\nexcept Exception as e:\n    results.append(('error: ' + str(e), False))`); }
        results.push(...p.globals.get('results').toJs());
      }
    } catch (e) { logs.push('ERROR: ' + (e.message || e)); }
    return { logs, results };
  }
  $('run').onclick = async () => {
    const out = $('out'), kind = LANGS[sel.value].run; out.textContent = '';
    const r = kind === 'js' ? await runJS($('code').value) : await runPY($('code').value, null, s => out.textContent = s + '\n');
    out.textContent = r.logs.join('\n') || '(no output: use console.log / print)';
  };

  // ---------- Exercises ----------
  const EX = await fetch('data/exercises.json').then(r => r.json());
  const done = () => store.get('exdone', {});
  function fillPick() { const l = $('exLang').value, d = done(); $('exPick').replaceChildren();
    EX.filter(x => x.lang === l).forEach(x => $('exPick').append(new Option((d[x.id] ? '✅ ' : '') + x.title + ' · ' + x.level, x.id))); loadEx(); }
  const cur = () => EX.find(x => x.id === $('exPick').value);
  function loadEx() { const x = cur(); if (!x) return; $('exPrompt').textContent = x.prompt; $('exCode').value = store.get('exsave:' + x.id, x.starter); $('exRes').replaceChildren(); $('exHintOut').textContent = '';
    const n = Object.keys(done()).length; $('exScore').textContent = `${n} of ${EX.length} exercises solved`; }
  $('exLang').onchange = fillPick; $('exPick').onchange = loadEx;
  $('exCode').oninput = () => { const x = cur(); if (x) store.set('exsave:' + x.id, $('exCode').value); };
  $('exReset').onclick = () => { const x = cur(); localStorage.removeItem('exsave:' + x.id); loadEx(); };
  $('exRun').onclick = async () => {
    const x = cur(), ul = $('exRes'); ul.replaceChildren(el('li', 'mute', 'Running…'));
    const r = x.lang === 'JavaScript' ? await runJS($('exCode').value, x.tests) : await runPY($('exCode').value, x.tests, s => ul.replaceChildren(el('li', 'mute', s)));
    ul.replaceChildren(); r.logs.filter(l => /^ERROR/.test(l)).forEach(l => ul.append(el('li', 'bad', l)));
    r.results.forEach(([n, ok]) => ul.append(el('li', ok ? 'good' : 'bad', (ok ? '✅ ' : '❌ ') + n)));
    if (!r.results.length && !ul.children.length) ul.append(el('li', 'bad', '❌ No tests ran. Check for syntax errors.'));
    if (r.results.length && r.results.every(a => a[1])) { const d = done(); d[x.id] = 1; store.set('exdone', d); ul.append(el('li', 'good', '🎉 All tests pass!')); const keep = $('exPick').value, nodes = [...ul.children]; fillPick(); $('exPick').value = keep; $('exRes').replaceChildren(...nodes); }
  };
  $('exHint').onclick = async () => { const x = cur(), out = $('exHintOut'); out.textContent = 'Thinking…';
    try { out.textContent = await askAI('You are a coding tutor. Give a short hint (max 3 sentences) that nudges the learner without writing the full solution or any complete code.', `Exercise: ${x.prompt}\nLanguage: ${x.lang}\nLearner code so far:\n${$('exCode').value}`, 300); } catch (e) { out.textContent = e.message; } };
  fillPick();

  // ---------- Quiz ----------
  let QUIZ = await fetch('data/quiz.json').then(r => r.json()), round = [], qi = 0, score = 0;
  $('qzRole').append(new Option('All roles', 'all')); meta.roles.forEach(r => $('qzRole').append(new Option(r.icon + ' ' + r.name, r.id)));
  const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  function startQuiz() { const r = $('qzRole').value, p = QUIZ.filter(q => r === 'all' || q.role === r); round = shuffle(p).slice(0, 5); qi = 0; score = 0; $('qzStat').textContent = p.length ? '' : 'No questions for this role yet. Use the AI button.'; showQ(); }
  function showQ() {
    const b = $('qzBody'); b.replaceChildren(); if (!round.length) return;
    if (qi >= round.length) { b.append(el('h2', '', `Score: ${score} / ${round.length}`), el('p', 'mute', score === round.length ? '🏆 Perfect!' : 'Try another round to improve.')); return; }
    const q = round[qi]; b.append(el('p', 'mute', `Question ${qi + 1} of ${round.length}`), el('h3', 'qq', q.q));
    const fb = el('p', 'explain'); const opts = el('div', 'qopts');
    q.o.forEach((t, i) => { const c = el('button', 'btn qo', t); c.onclick = () => { opts.querySelectorAll('button').forEach((x, k) => { x.disabled = true; if (k === q.a) x.classList.add('good'); }); if (i === q.a) score++; else c.classList.add('bad');
      fb.textContent = (i === q.a ? '✅ Correct. ' : '❌ Not quite. ') + (q.why || ''); const n = el('button', 'btn pri', qi + 1 < round.length ? 'Next →' : 'See score'); n.onclick = () => { qi++; showQ(); }; b.append(n); }; opts.append(c); });
    b.append(opts, fb);
  }
  $('qzStart').onclick = startQuiz;
  $('qzAI').onclick = async () => { const r = $('qzRole').value, name = r === 'all' ? 'software engineering' : meta.roles.find(x => x.id === r).name; $('qzStat').textContent = 'Asking AI…';
    try { const t = await askAI('You write multiple-choice quiz questions for IT learners. Return ONLY a JSON array of 5 objects: {"q":string,"o":[4 strings],"a":index 0-3 of the correct option,"why":one sentence}. Accurate, no trick questions.', `Role: ${name}. Make questions about practical, current knowledge.`, 1500);
      const arr = JSON.parse(t.slice(t.indexOf('['), t.lastIndexOf(']') + 1)).filter(q => q && typeof q.q === 'string' && Array.isArray(q.o) && q.o.length === 4 && Number.isInteger(q.a) && q.a >= 0 && q.a < 4);
      QUIZ = [...QUIZ, ...arr.map(q => ({ q: q.q.slice(0, 300), o: q.o.map(x => String(x).slice(0, 150)), a: q.a, why: String(q.why || '').slice(0, 300), role: r === 'all' ? 'se' : r }))]; $('qzStat').textContent = `Added ${arr.length} questions. Start a round.`;
    } catch (e) { $('qzStat').textContent = 'Error: ' + e.message; } };

  // ---------- Snippets ----------
  function renderSnips() {
    const box = $('snipList'); box.replaceChildren(); const s = store.get('snips', []);
    if (!s.length) return box.append(el('p', 'mute', 'Nothing saved yet. Use 💾 Save in the Build tab.'));
    s.forEach((x, i) => { const r = el('div', 'snip'), h = el('div', 'row'); h.append(el('b', '', x.name), el('span', 'tag', x.lang), el('span', 'mute', new Date(x.ts).toLocaleDateString()), el('span', 'grow'));
      const lo = el('button', 'btn', 'Open'); lo.onclick = () => { sel.value = x.lang; refresh(); $('code').value = x.code; $('code').dataset.touched = '1'; sub('build'); };
      const de = el('button', 'btn', 'Delete'); de.onclick = () => { s.splice(i, 1); store.set('snips', s); renderSnips(); }; h.append(lo, de);
      const pre = el('pre', 'out', x.code.slice(0, 400)); r.append(h, pre); box.append(r); });
  }

  // ---------- public: open Build with a learning prompt ----------
  window.Lab = { openWith(prompt, role) {
    const p = prompt.toLowerCase(); const lang = /playwright/.test(p) ? 'Playwright (JS)' : /sql/.test(p) ? 'SQL' : /bash/.test(p) ? 'Bash' : /dockerfile|github actions|yaml/.test(p) ? 'Dockerfile / YAML'
      : /pandas|python/.test(p) ? 'Python' : /css|html|accessible/.test(p) ? 'HTML / CSS' : 'JavaScript';
    sub('build'); sel.value = lang; $('code').dataset.touched = ''; refresh(); $('mode').value = 'learn'; $('ask').value = prompt; $('ask').focus(); } };
})();
