import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const TABS = ['news', 'digest', 'trends', 'video', 'job', 'roadmap', 'certs', 'compare', 'training', 'lab', 'watch', 'saved', 'sources'];
for (const scheme of ['light', 'dark']) {
  for (const t of TABS) {
    test(`a11y: ${t} tab (${scheme}) has no serious or critical violations`, async ({ browser }) => {
      const ctx = await browser.newContext({ colorScheme: scheme, serviceWorkers: 'block' }); const page = await ctx.newPage();
      await page.goto('/#t=' + t); await page.waitForTimeout(900);
      const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
      const bad = res.violations.filter(v => ['serious', 'critical'].includes(v.impact));
      expect(bad.map(v => `${v.id} (${v.nodes.length}): ${v.help} e.g. ${v.nodes[0].target.join(' ')}`), 'violations').toEqual([]);
      await ctx.close();
    });
  }
}
