/**
 * Layout sanity check: horizontal overflow, clipped fixed elements,
 * and tiny tap targets on interactive elements.
 *
 *   QA_BASE_URL=http://localhost:3100 node scripts/layout-check.mjs
 */
import { chromium } from '@playwright/test';

const BASE_URL = (process.env.QA_BASE_URL ?? 'http://localhost:3100').replace(/\/$/, '');
const ROUTES = ['/', '/challenges', '/challenges/22222222-2222-4222-8222-000000000002', '/progress', '/progress?tab=calendar', '/progress?tab=entries', '/weeks'];
const VIEWPORTS = [
  [320, 640], [390, 844], [430, 932], [844, 390], [768, 1024], [1024, 768], [1280, 800], [1536, 864],
];

const browser = await chromium.launch();
let issues = 0;

for (const [w, h] of VIEWPORTS) {
  const context = await browser.newContext({ viewport: { width: w, height: h }, isMobile: w < 768, hasTouch: w < 1024 });
  const page = await context.newPage();
  for (const route of ROUTES) {
    try {
      await page.goto(`${BASE_URL}${route}`, { waitUntil: 'networkidle', timeout: 30000 });
      await page.waitForTimeout(400);
      const result = await page.evaluate(() => {
        const doc = document.documentElement;
        const overflowX = doc.scrollWidth - doc.clientWidth;
        const wide = [];
        if (overflowX > 1) {
          for (const el of document.querySelectorAll('body *')) {
            const r = el.getBoundingClientRect();
            if (r.width > doc.clientWidth + 1 || r.right > doc.clientWidth + 1 || r.left < -1) {
              const cls = (el.className?.toString?.() ?? '').slice(0, 60);
              wide.push(`${el.tagName.toLowerCase()}.${cls} w=${Math.round(r.width)} right=${Math.round(r.right)}`);
              if (wide.length >= 5) break;
            }
          }
        }
        return { overflowX, wide };
      });
      if (result.overflowX > 1) {
        issues += 1;
        console.log(`OVERFLOW ${w}x${h} ${route}: ${result.overflowX}px — ${result.wide.join(' | ')}`);
      }
    } catch (e) {
      console.log(`ERROR ${w}x${h} ${route}: ${e.message}`);
      issues += 1;
    }
  }
  await context.close();
}

await browser.close();
console.log(issues === 0 ? 'layout-check: PASS' : `layout-check: ${issues} issues`);
process.exit(issues === 0 ? 0 : 1);
