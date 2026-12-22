/**
 * axe-core accessibility scan via Playwright.
 * Runs against a server already serving the app (dev with DEMO_FIXTURES=1).
 *
 *   QA_BASE_URL=http://localhost:3100 node scripts/axe.mjs
 *
 * Exits non-zero if any serious/critical violations are found.
 */
import { chromium } from '@playwright/test';
import { AxeBuilder } from '@axe-core/playwright';

const BASE_URL = (process.env.QA_BASE_URL ?? 'http://localhost:3100').replace(/\/$/, '');

const ROUTES = [
  { name: 'home', path: '/' },
  { name: 'challenges', path: '/challenges' },
  { name: 'challenge-detail', path: '/challenges/22222222-2222-4222-8222-000000000002' },
  { name: 'challenge-pending-incoming', path: '/challenges/22222222-2222-4222-8222-000000000001' },
  { name: 'progress', path: '/progress' },
  { name: 'progress-calendar', path: '/progress?tab=calendar' },
  { name: 'progress-entries', path: '/progress?tab=entries' },
  { name: 'weeks', path: '/weeks' },
  { name: 'offline', path: '/offline' },
];

const VIEWPORT = { width: 390, height: 844 };

async function waitForApp(page) {
  await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(600);
}

const browser = await chromium.launch();
let failures = 0;
const report = [];

for (const theme of ['light', 'dark']) {
  for (const route of ROUTES) {
    const context = await browser.newContext({ viewport: VIEWPORT });
    const page = await context.newPage();
    await page.emulateMedia({ colorScheme: theme });
    await page.addInitScript((t) => {
      try { window.localStorage.setItem('zxg-theme', t); } catch {}
    }, theme);
    try {
      await page.goto(`${BASE_URL}${route.path}`, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await waitForApp(page);
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      const serious = results.violations.filter(
        (v) => v.impact === 'serious' || v.impact === 'critical'
      );
      const moderate = results.violations.filter((v) => v.impact === 'moderate');
      report.push({
        route: route.name,
        theme,
        serious: serious.length,
        moderate: moderate.length,
        violations: [...serious, ...moderate].map((v) => ({
          id: v.id,
          impact: v.impact,
          nodes: v.nodes.length,
          help: v.help,
        })),
      });
      if (serious.length > 0) failures += serious.length;
      console.log(
        `${theme}/${route.name}: serious+critical=${serious.length} moderate=${moderate.length}` +
          (serious.length ? `  <- ${serious.map((v) => v.id).join(', ')}` : '')
      );
    } catch (err) {
      failures += 1;
      report.push({ route: route.name, theme, error: String(err) });
      console.log(`${theme}/${route.name}: ERROR ${err.message ?? err}`);
    }
    await context.close();
  }
}

await browser.close();
console.log(failures === 0 ? '\naxe: PASS (no serious/critical violations)' : `\naxe: FAIL (${failures} serious/critical)`);
process.exit(failures === 0 ? 0 : 1);
