(() => {
  const $ = id => document.getElementById(id);
  // runnable: executed in-browser. others: view/copy only (cannot run safely in a static page)
  const LANGS = {
    'JavaScript': { run: 'js',  ex: ['debounce function', 'fetch JSON with retry', 'group array by key'] },
    'Python':     { run: 'py',  ex: ['read a CSV and sum a column', 'decorator that times a function', 'dict comprehension example'] },
    'TypeScript': { ex: ['generic type-safe API result type', 'zod-like validator function'] },
    'C# (.NET)':  { ex: ['xUnit test for a service method', 'HttpClient call with Polly retry'] },
    'Java':       { ex: ['stream to group a list', 'JUnit 5 parameterized test'] },
    'Playwright (JS)': { ex: ['login test using locators', 'intercept and mock an API call', 'wait for a network response'] },
    'SQL':        { ex: ['top 5 customers by total orders', 'find duplicate emails'] },
    'Bash':       { ex: ['loop over files and rename', 'curl API with jq'] },
    'Dockerfile / YAML': { ex: ['multi-stage Node Dockerfile', 'GitHub Actions job to run tests'] },
    'Regex':      { ex: ['validate an email', 'extract dates from text'] },
  };
  const LESSONS = { // offline starter lessons so "Learn & Try" works without a key
    'JavaScript': { code: `// Array methods: map / filter / reduce\nconst nums = [1, 2, 3, 4, 5, 6];\nconst evens = nums.filter(n => n % 2 === 0);\nconst squares = evens.map(n => n * n);\nconst total = squares.reduce((a, b) => a + b, 0);\nconsole.log({ evens, squares, total });\n// TRY: change the filter to keep odd numbers.`, note: 'Lesson: chain filter → map → reduce to transform data without loops.' },
    'Python': { code: `# List comprehensions & dicts\nwords = ["apple", "banana", "cherry", "avocado"]\nby_letter = {}\nfor w in words:\n    by_letter.setdefault(w[0], []).append(w)\nprint(by_letter)\nprint([w.upper() for w in words if len(w) > 5])\n# TRY: group by word length instead.`, note: 'Lesson: setdefault builds grouped dicts; comprehensions filter + transform in one line.' },
  };
  const sel = $('lang'); Object.keys(LANGS).forEach(l => sel.append(new Option(l, l)));
  $('key').value = localStorage.getItem('akey') || ''; $('model').value = localStorage.getItem('amodel') || 'claude-haiku-5-5';
  $('key').onchange = e => localStorage.setItem('akey', e.target.value.trim());
  $('model').onchange = e => localStorage.setItem('amodel', e.target.value);

  function refresh() {
    const L = LANGS[sel.value]; const ex = $('ex'); ex.replaceChildren();
    L.ex.forEach(t => { const c = document.createElement('button'); c.className = 'chip'; c.textContent = t; c.onclick = () => { $('ask').value = t; }; ex.append(c); });
    $('run').hidden = !L.run;
    $('runnote').textContent = L.run ? (L.run === 'py' ? 'Runs in your browser via Pyodide (first run downloads ~10 MB).' : 'Runs in a sandboxed iframe in your browser.')
      : 'This language cannot run in the browser here: copy it into your IDE or an online runner.';
    $('ctitle').textContent = sel.value + ' code';
    const les = LESSONS[sel.value]; if (les && !$('code').dataset.touched) { $('code').value = les.code; $('explain').textContent = les.note; }
  }
  sel.onchange = () => { $('code').dataset.touched = ''; refresh(); };
  $('code').oninput = () => { $('code').dataset.touched = '1'; };
  refresh();

  async function generate() {
    const key = $('key').value.trim(), ask = $('ask').value.trim(), lang = sel.value, learn = $('mode').value === 'learn';
    if (!ask) return $('gstat').textContent = 'Describe what you need first.';
    if (!key) { $('keybox').open = true; return $('gstat').textContent = 'Add your API key below to use AI.'; }
    localStorage.setItem('akey', key);
    const system = learn
      ? `You are a concise coding tutor. Teach ONE concept in ${lang}. Reply with: 2-4 short sentences of explanation, then exactly one small runnable code example in a single fenced block containing a "TRY:" comment with a tiny exercise. No extra boilerplate.`
      : `You are a senior engineer. Return ONLY the specific part requested in ${lang}: the minimal snippet, NOT a whole program, project or boilerplate unless essential. Output exactly one fenced code block, then at most 3 short bullet points explaining it. Never include secrets.`;
    $('gen').disabled = true; $('gstat').textContent = 'Thinking…';
    try {
      const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: {
        'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
        body: JSON.stringify({ model: $('model').value, max_tokens: 1200, system, messages: [{ role: 'user', content: ask }] }) });
      const j = await r.json(); if (!r.ok) throw new Error(j.error?.message || 'HTTP ' + r.status);
      const text = j.content.map(b => b.text || '').join('');
      const m = text.match(/```[\w#+.-]*\n([\s\S]*?)```/);
      $('code').value = m ? m[1].trimEnd() : text; $('code').dataset.touched = '1';
      $('explain').textContent = text.replace(/```[\s\S]*?```/g, '').trim();
      $('gstat').textContent = 'Done'; $('out').textContent = 'Output appears here…';
    } catch (e) { $('gstat').textContent = 'Error: ' + e.message; }
    $('gen').disabled = false;
  }
  $('gen').onclick = generate;
  $('copy').onclick = () => navigator.clipboard.writeText($('code').value).then(() => { $('copy').textContent = 'Copied ✓'; setTimeout(() => $('copy').textContent = 'Copy', 1200); });

  let py;
  async function run() {
    const out = $('out'), code = $('code').value, kind = LANGS[sel.value].run; out.textContent = '';
    const add = s => { out.textContent += s + '\n'; };
    if (kind === 'js') {
      const f = document.createElement('iframe'); f.sandbox = 'allow-scripts'; f.hidden = true;
      const done = () => { removeEventListener('message', onMsg); f.remove(); };
      const onMsg = e => { if (e.source !== f.contentWindow) return; if (e.data?.end) done(); else add(e.data.m); };
      addEventListener('message', onMsg);
      const safe = code.replace(/<\/script/gi, '<\\/script');
      f.srcdoc = `<script>const P=m=>parent.postMessage({m},'*');const fmt=a=>a.map(x=>typeof x==='object'?JSON.stringify(x,null,1):String(x)).join(' ');
console.log=(...a)=>P(fmt(a));console.error=(...a)=>P('ERROR: '+fmt(a));console.warn=console.log;
(async()=>{try{await (async()=>{${safe}\n})()}catch(e){P('ERROR: '+e.message)}parent.postMessage({end:1},'*')})();<\/script>`;
      document.body.append(f); setTimeout(done, 15000);
    } else if (kind === 'py') {
      try {
        if (!py) { add('Loading Python runtime…'); await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
          py = await loadPyodide(); out.textContent = ''; }
        py.setStdout({ batched: add }); py.setStderr({ batched: s => add('ERROR: ' + s) });
        await py.runPythonAsync(code);
      } catch (e) { add('ERROR: ' + (e.message || e)); }
    }
    if (!out.textContent) out.textContent = '(no output: use console.log / print)';
  }
  $('run').onclick = run;
})();
