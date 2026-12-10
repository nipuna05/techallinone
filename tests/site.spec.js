import { test, expect } from '@playwright/test';

const cards = p => p.locator('#grid .card');
test.beforeEach(async ({ page }) => { page.on('pageerror', e => { throw e; }); await page.goto('/'); await expect(cards(page).first()).toBeVisible(); });

const MORE = ['trends', 'roadmap', 'certs', 'compare', 'training', 'watch'];
async function openTab(page, t) { if (MORE.includes(t)) await page.click('#moreBtn'); await page.click('.tab[data-t="' + t + '"]'); }

test('home shows news cards, filters and stats', async ({ page }) => {
  await expect(page).toHaveTitle(/Tech All-in-One/);
  expect(await cards(page).count()).toBeGreaterThan(10);
  await expect(page.locator('#roles .chip')).toHaveCount(8);
  await expect(page.locator('#stats')).toContainText('live sources');
});

test('language filter defaults to English and can show others', async ({ page }) => {
  await expect(page.locator('#flang')).toHaveValue('en');
  const en = await cards(page).count(); await page.locator('#flang').selectOption('all'); await page.waitForTimeout(200);
  const all = await cards(page).count(); expect(all).toBeGreaterThanOrEqual(en);
  await expect(page.locator('#flang option')).not.toHaveCount(1);
  await page.reload(); await expect(page.locator('#flang')).toHaveValue('all');
});

test('Reset all clears search, filters and language', async ({ page }) => {
  await page.fill('#q', 'docker'); await page.locator('#roles .chip').first().click(); await page.locator('#flang').selectOption('all');
  await page.click('#resetAll');
  await expect(page.locator('#q')).toHaveValue(''); await expect(page.locator('#flang')).toHaveValue('en'); await expect(page.locator('#roles .chip.on')).toHaveCount(0); await expect(page).not.toHaveURL(/q=|r=|l=/);
});

test('saved default filters are applied on the next visit', async ({ page }) => {
  await page.locator('#roles .chip', { hasText: 'QA' }).click(); await page.click('#saveDef');
  await page.goto('about:blank'); await page.goto('/'); await expect(page.locator('#roles .chip.on')).toContainText('QA'); await expect(page).toHaveURL(/r=qa/);
  await page.click('#resetAll'); await page.click('#saveDef'); await page.goto('about:blank'); await page.goto('/'); await expect(page.locator('#roles .chip.on')).toHaveCount(0);
});

test('only-new filter uses the last visit time', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('lastVisit', String(Date.now() - 6 * 3600e3))); await page.reload(); await expect(cards(page).first()).toBeVisible();
  const all = await cards(page).count(); await page.check('#onlyNew'); await expect(page).toHaveURL(/n=1/);
  const fresh = await cards(page).count(); expect(fresh).toBeLessThanOrEqual(all); await expect(page.locator('#newCount')).toContainText('(');
});

test('search box is not autofilled and filters results', async ({ page }) => {
  await expect(page.locator('#q')).toHaveAttribute('autocomplete', 'off');
  const before = await cards(page).count();
  await page.fill('#q', 'zzzzqqqq-no-match'); await expect(page.locator('.empty')).toBeVisible(); await expect(page.locator('#more')).toBeHidden();
  await page.fill('#q', ''); await expect(cards(page).first()).toBeVisible(); expect(await cards(page).count()).toBe(before);
});

test('an autofilled email typed into the search box is wiped and results stay', async ({ page }) => {
  const before = await cards(page).count();
  await page.evaluate(() => { const q = document.getElementById('q'); q.value = 'admin@shopease.test'; q.dispatchEvent(new Event('input', { bubbles: true })); });
  await expect(page.locator('#q')).toHaveValue(''); await expect(cards(page).first()).toBeVisible(); expect(await cards(page).count()).toBe(before);
  await expect(page.locator('#key')).toHaveAttribute('autocomplete', 'new-password');
});

test('an autofilled email in the URL is ignored', async ({ page }) => {
  await page.goto('/#q=admin%40shopease.test'); await expect(cards(page).first()).toBeVisible(); await expect(page.locator('#q')).toHaveValue('');
});

test('role filter keeps only that role', async ({ page }) => {
  const before = await cards(page).count();
  await page.locator('#roles .chip', { hasText: 'QA' }).click();
  const n = await cards(page).count(); expect(n).toBeGreaterThan(0); expect(n).toBeLessThanOrEqual(before);
  for (const t of await cards(page).locator('.tag.r').allTextContents().then(a => a.slice(0, 1))) expect(t).toBeTruthy();
  await expect(page.locator('#grid .card:not(:has(.tag.r:has-text("QA")))')).toHaveCount(0);
  await expect(page).toHaveURL(/r=qa/);
});

test('technology chips filter and can be cleared', async ({ page }) => {
  const chip = page.locator('#techs .chip').first(); await chip.click(); await expect(page.locator('#techs .chip.on')).toHaveCount(1);
  await page.locator('#techs .chip.on').click(); await expect(page.locator('#techs .chip.on')).toHaveCount(0);
});

for (const [tab, sel] of [['video', '#grid .card'], ['job', '#grid .card'], ['training', '#grid .card'], ['digest', '#panel .card'], ['trends', '#panel .rel-row'], ['roadmap', '#panel .step']]) {
  test(`tab "${tab}" renders content`, async ({ page }) => {
    await openTab(page, tab); await expect(page.locator(sel).first()).toBeVisible();
    await expect(page.locator('.empty', { hasText: 'Could not load' })).toHaveCount(0);
  });
}

test('certifications tab filters by role and level and remembers progress', async ({ page }) => {
  await openTab(page, 'certs'); await expect(page.locator('#panel .card').first()).toBeVisible();
  const all = await page.locator('#panel .card .row select').count(); expect(all).toBeGreaterThan(20);
  await page.locator('#panel .chip', { hasText: 'QA / Testing' }).click(); const qa = await page.locator('#panel .card .row select').count(); expect(qa).toBeLessThan(all); expect(qa).toBeGreaterThan(0);
  await page.locator('#panel .chip', { hasText: 'Entry' }).click(); await expect(page.locator('#panel .card h3').first()).toContainText('ISTQB');
  await page.locator('#panel .card .row select').first().selectOption('studying'); await page.reload(); await openTab(page, 'certs');
  await page.locator('#panel .chip', { hasText: 'QA / Testing' }).click(); await page.locator('#panel .chip', { hasText: 'Entry' }).click();
  await expect(page.locator('#panel .card .row select').first()).toHaveValue('studying'); await expect(page.locator('#panel > p.mute').last()).toContainText('1 studying');
  const links = await page.locator('#panel .card a.chip').evaluateAll(a => a.map(x => x.href)); for (const h of links) expect(h).toMatch(/^https:/);
});

test('compare tab shows a side-by-side table with live rows', async ({ page }) => {
  await openTab(page, 'compare'); await expect(page.locator('table.cmp')).toBeVisible();
  await expect(page.locator('table.cmp tr').first().locator('th')).toHaveCount(4); await expect(page.locator('table.cmp')).toContainText('Playwright'); await expect(page.locator('table.cmp')).toContainText('Selenium');
  await expect(page.locator('table.cmp tr.live').first().locator('a')).toHaveCount(3);
  await page.locator('#panel .chip', { hasText: 'Infrastructure as Code' }).click(); await expect(page.locator('table.cmp')).toContainText('Bicep');
  await page.locator('table.cmp tr.live').last().locator('.chip').first().click(); await expect(page.locator('#grid .card').first()).toBeVisible(); await expect(page).toHaveURL(/k=/);
});

test('sources status page lists feeds and a summary', async ({ page }) => {
  await page.goto('/'); await expect(cards(page).first()).toBeVisible(); await page.click('footer a[href="#t=sources"]');
  await expect(page.locator('#panel .rel-row').first()).toBeVisible(); expect(await page.locator('#panel .rel-row').count()).toBeGreaterThan(50);
  await expect(page.locator('#panel .stats')).toContainText('healthy');
  await page.locator('#panel .chip', { hasText: 'Videos' }).click(); const v = await page.locator('#panel .rel-row').count(); expect(v).toBeLessThan(40); expect(v).toBeGreaterThan(5);
});

test('weekly digest shows sections and a Markdown export', async ({ page }) => {
  await openTab(page, 'digest'); await page.locator('#panel .chip', { hasText: 'This week' }).click();
  await expect(page.locator('#panel .card').first()).toBeVisible(); await expect(page).toHaveURL(/w=1/);
  await page.locator('#panel .chip', { hasText: 'QA / Testing' }).click(); await expect(page.locator('#panel')).toContainText('Top news of the week');
  await page.locator('#panel details summary').click(); const md = await page.locator('#mdOut').inputValue();
  expect(md).toContain('# Tech weekly: QA / Testing'); expect(md).toContain('## Top news'); expect(md).toMatch(/- \[.+\]\(https:\/\/.+\)/);
  await page.goto('about:blank'); await page.goto('/#t=digest&w=1&v=se'); await expect(page.locator('#panel')).toContainText('The week in tech');
});

test('watchlist collects matches and persists terms', async ({ page }) => {
  await openTab(page, 'watch'); await expect(page.locator('#panel .empty')).toContainText('empty');
  await page.fill('#watchIn', 'Playwright'); await page.keyboard.press('Enter'); await expect(page.locator('#panel .chip.on')).toContainText('playwright');
  await expect(page.locator('#panel .card').first()).toBeVisible(); await expect(page.locator('#panel .card').first()).toContainText(/playwright/i);
  await page.reload(); await openTab(page, 'watch'); await expect(page.locator('#panel .chip.on')).toHaveCount(1);
  await page.locator('#panel .chip.on').click(); await expect(page.locator('#panel .empty')).toContainText('empty');
  await page.fill('#watchIn', 'someone@example.com'); await page.keyboard.press('Enter'); await expect(page.locator('#panel .chip.on')).toHaveCount(0);
});

test('digest has 10 items and an RSS link that returns XML', async ({ page, request }) => {
  await openTab(page, 'digest'); await expect(page.locator('#panel .card').first()).toBeVisible();
  expect(await page.locator('#panel .card').count()).toBeLessThanOrEqual(10);
  const href = await page.locator('#panel a.lnk').getAttribute('href'); const r = await request.get('/' + href);
  expect(r.ok()).toBeTruthy(); expect(await r.text()).toContain('<rss');
});

test('saving a card shows it under Saved and survives reload', async ({ page }) => {
  const title = await cards(page).first().locator('h3').textContent();
  await cards(page).first().locator('.save').click();
  await page.reload(); await openTab(page, 'saved'); await expect(page.locator('#grid .card h3', { hasText: title })).toBeVisible();
});

test('roadmap progress persists', async ({ page }) => {
  await openTab(page, 'roadmap'); await page.locator('.step input[type=checkbox]').first().check();
  await expect(page.locator('#panel > p.mute').last()).toContainText('1 of');
  await page.reload(); await expect(page.locator('.step input[type=checkbox]').first()).toBeChecked();
});

test('roadmap "Practice with AI" opens the lab prefilled', async ({ page }) => {
  await openTab(page, 'roadmap'); await page.locator('.step .chip.pri').first().click();
  await expect(page.locator('#lab')).toBeVisible(); await expect(page.locator('#ask')).not.toHaveValue(''); await expect(page.locator('#mode')).toHaveValue('learn');
});

test('lab sub-panels are mutually exclusive', async ({ page }) => {
  await openTab(page, 'lab'); await expect(page.locator('#sBuild')).toBeVisible(); await expect(page.locator('#sEx')).toBeHidden();
  await page.click('.sub[data-s="ex"]'); await expect(page.locator('#sEx')).toBeVisible(); await expect(page.locator('#sBuild')).toBeHidden();
});

test('lab runs JavaScript in the sandbox', async ({ page }) => {
  await openTab(page, 'lab'); await page.locator('#lang').selectOption('JavaScript');
  await page.fill('#code', 'console.log("hi " + (1+2))'); await page.click('#run'); await expect(page.locator('#out')).toContainText('hi 3');
});

test('AI without a key asks for the key instead of failing', async ({ page }) => {
  await openTab(page, 'lab'); await page.fill('#ask', 'debounce'); await page.click('#gen');
  await expect(page.locator('#gstat')).toContainText('API key');
});

test('AI key box explains the free Gemini key', async ({ page }) => {
  await openTab(page, 'lab'); await page.locator('#keybox summary').click();
  await expect(page.locator('#key')).toHaveAttribute('placeholder', /AIza/); await expect(page.locator('#model')).toHaveValue(/gemini/); await expect(page.locator('#keyhelp')).toContainText('aistudio.google.com');
});

test('AI generate calls Gemini and fills the editor', async ({ page }) => {
  await page.route('https://generativelanguage.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
    body: JSON.stringify({ candidates: [{ content: { parts: [{ text: '```js\nconsole.log(42)\n```\n- prints 42' }] } }] }) }));
  await openTab(page, 'lab'); await page.locator('#keybox summary').click(); await page.fill('#key', 'AIza-test'); await page.fill('#ask', 'print 42'); await page.click('#gen');
  await expect(page.locator('#code')).toHaveValue('console.log(42)'); await expect(page.locator('#explain')).toContainText('prints 42');
});

test('AI errors are shown to the user', async ({ page }) => {
  await page.route('https://generativelanguage.googleapis.com/**', r => r.fulfill({ status: 404, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ error: { message: 'model not found' } }) }));
  await openTab(page, 'lab'); await page.locator('#keybox summary').click(); await page.fill('#key', 'AIza-test'); await page.fill('#ask', 'x'); await page.click('#gen');
  await expect(page.locator('#gstat')).toContainText('model not found');
});

test('exercise auto-check: wrong fails, right passes', async ({ page }) => {
  await openTab(page, 'lab'); await page.click('.sub[data-s="ex"]'); await page.locator('#exPick').selectOption('js-sum-evens');
  await page.click('#exRun'); await expect(page.locator('#exRes .bad').first()).toBeVisible();
  await page.fill('#exCode', 'function sumEvens(a){return a.filter(n=>n%2===0).reduce((x,y)=>x+y,0)}'); await page.click('#exRun');
  await expect(page.locator('#exRes')).toContainText('All tests pass'); await expect(page.locator('#exRes .bad')).toHaveCount(0);
});

test('quiz round gives feedback and a score', async ({ page }) => {
  await openTab(page, 'lab'); await page.click('.sub[data-s="quiz"]'); await page.click('#qzStart');
  for (let i = 0; i < 5; i++) { await page.locator('.qo').first().click(); await page.locator('#qzBody .btn.pri').click(); }
  await expect(page.locator('#qzBody')).toContainText('Score:');
});

test('snippets can be saved and reopened', async ({ page }) => {
  await openTab(page, 'lab'); await page.fill('#code', 'console.log("keep me")');
  page.once('dialog', d => d.accept('my snippet')); await page.click('#save');
  await page.click('.sub[data-s="snip"]'); await expect(page.locator('#snipList')).toContainText('my snippet');
  await page.locator('#snipList .btn', { hasText: 'Open' }).click(); await expect(page.locator('#code')).toHaveValue('console.log("keep me")');
});

test('PWA manifest and icons are valid', async ({ page, request }) => {
  const href = await page.locator('link[rel=manifest]').getAttribute('href'); const m = await (await request.get('/' + href)).json();
  expect(m.name).toBeTruthy(); for (const i of m.icons) expect((await request.get('/' + i.src)).ok()).toBeTruthy();
});

test('mobile layout has no horizontal scroll', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, serviceWorkers: 'block' }); const p = await ctx.newPage(); await p.goto('/');
  await expect(cards(p).first()).toBeVisible();
  for (const t of ['news', 'digest', 'trends', 'roadmap', 'certs', 'compare', 'watch', 'lab']) { await openTab(p, t); await p.waitForTimeout(150);
    expect(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `overflow on ${t}`).toBeTruthy(); }
  await ctx.close();
});

test('a banner appears when newer data is online', async ({ page }) => {
  await expect(page.locator('#newdata')).toBeHidden();
  await page.route('**/data/meta.json*', async route => { const resp = await route.fetch(); const j = await resp.json(); j.updated = new Date(Date.now() + 3600e3).toISOString(); await route.fulfill({ response: resp, json: j }); });
  await page.evaluate(() => window.App.checkUpdate()); await expect(page.locator('#newdata')).toBeVisible(); await expect(page.locator('#reloadBtn')).toBeVisible();
  await page.click('#dismissBtn'); await expect(page.locator('#newdata')).toBeHidden();
});

test('RSS feeds per role and per technology exist and are valid', async ({ page, request }) => {
  await openTab(page, 'trends'); await expect(page.locator('#panel a.chip[href^="rss/"]').first()).toBeVisible();
  const links = await page.locator('#panel a.chip[href^="rss/"]').evaluateAll(a => a.map(x => x.getAttribute('href'))); expect(links.length).toBeGreaterThan(10);
  expect(links.some(h => h.includes('tech-'))).toBeTruthy();
  for (const h of [links[0], links[Math.floor(links.length / 2)], links[links.length - 1]]) { const r = await request.get('/' + h); expect(r.ok()).toBeTruthy(); const x = await r.text(); expect(x).toContain('<rss'); expect(x).toContain('<item>'); }
});

test('share preview tags are present', async ({ page }) => {
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', /Tech All-in-One/); await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /icon-512\.png$/);
});

test('More menu groups the secondary tabs, opens, closes and highlights', async ({ page }) => {
  await expect(page.locator('#moreMenu')).toBeHidden();
  await page.click('#moreBtn'); await expect(page.locator('#moreMenu .tab')).toHaveCount(6);
  await page.keyboard.press('Escape'); await expect(page.locator('#moreMenu')).toBeHidden();
  await page.click('#moreBtn'); await page.click('.tab[data-t="compare"]');
  await expect(page.locator('#moreMenu')).toBeHidden(); await expect(page.locator('#moreBtn')).toHaveClass(/on/);
  await expect(page.locator('table.cmp')).toBeVisible();
});

test('buzz radar shows three columns on the Trends tab', async ({ page }) => {
  await openTab(page, 'trends');
  await expect(page.locator('#panel h2', { hasText: 'Buzz radar' })).toBeVisible();
  await expect(page.locator('#panel .rcol')).toHaveCount(3);
  await expect(page.locator('#panel .r-steady .chip').first()).toBeVisible();
});
