#!/usr/bin/env node
/**
 * Visual QA harness: captures every route and key sheet state across
 * viewports, themes, and browsers using Playwright against a dev server
 * running with DEMO_FIXTURES=1.
 *
 * Usage:
 *   node scripts/screenshots.mjs                 # starts its own dev server on :3100
 *   QA_BASE_URL=http://localhost:3100 node scripts/screenshots.mjs   # reuse a running server
 *
 * Output: screenshots/<state>-<WxH>-<theme>-<browser>.png
 */
import { chromium, webkit } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

const BASE_URL = (process.env.QA_BASE_URL ?? 'http://localhost:3100').replace(/\/$/, '');
const OUT_DIR = path.resolve(process.cwd(), 'screenshots');
const ACTIVE_CHALLENGE_ID = '22222222-2222-4222-8222-000000000002';

const VIEWPORTS = [
  [320, 640],
  [390, 844],
  [430, 932],
  [844, 390],
  [768, 1024],
  [820, 1180],
  [1024, 768],
  [1180, 820],
  [1280, 800],
  [1366, 1024],
  [1536, 864],
];
const THEMES = ['light', 'dark'];
const BROWSERS = ['chromium', 'webkit'];

const FIXTURE_ENV = {
  DEMO_FIXTURES: '1',
  NEXT_PUBLIC_SUPABASE_URL: 'https://fixture.supabase.co',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'fixture-anon-key-0123456789abcdef',
  SUPABASE_SERVICE_ROLE_KEY: 'fixture-service-role-key-0123456789abcdef',
  SESSION_SECRET: 'fixture-session-secret-0123456789abcdef01234567',
  PIN_A: '111111',
  PIN_B: '222222',
};

async function waitForServer(url, timeoutMs = 120_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${url}/api/fitness-data`, { cache: 'no-store' });
      if (res.ok) return true;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}

async function ensureServer() {
  if (process.env.QA_BASE_URL) {
    if (!(await waitForServer(BASE_URL, 15_000))) {
      throw new Error(`QA_BASE_URL ${BASE_URL} is not reachable.`);
    }
    return null;
  }
  const port = new URL(BASE_URL).port || '3100';
  const proc = spawn('npx', ['next', 'dev', '-p', port], {
    cwd: process.cwd(),
    env: { ...process.env, ...FIXTURE_ENV },
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: true,
  });
  proc.stdout.on('data', (d) => process.env.QA_VERBOSE && process.stdout.write(d));
  proc.stderr.on('data', (d) => process.env.QA_VERBOSE && process.stderr.write(d));
  const ok = await waitForServer(BASE_URL);
  if (!ok) {
    proc.kill();
    throw new Error('Dev server did not become ready.');
  }
  return proc;
}

async function newPage(browser, width, height, theme) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 2,
    colorScheme: theme,
    isMobile: width < 768,
    hasTouch: width < 1024,
  });
  await context.addInitScript((t) => {
    try {
      window.localStorage.setItem('zxg-theme', t);
    } catch {}
  }, theme);
  return context;
}

async function shot(page, name) {
  await page.waitForTimeout(350); // let animations settle
  await page.screenshot({ path: path.join(OUT_DIR, `${name}.png`), fullPage: false });
}

async function login(context, personId = 'a') {
  const res = await context.request.post(`${BASE_URL}/api/auth/login`, {
    data: { personId, pin: personId === 'a' ? '111111' : '222222' },
  });
  if (!res.ok()) throw new Error(`fixture login failed: ${res.status()}`);
}

async function captureState(browserName, browser, state) {
  const { name, prepare } = state;
  for (const [w, h] of VIEWPORTS) {
    for (const theme of THEMES) {
      const context = await newPage(browser, w, h, theme);
      const page = await context.newPage();
      try {
        await prepare(page, context);
        await shot(page, `${name}-${w}x${h}-${theme}-${browserName}`);
      } catch (err) {
        console.error(`  FAIL ${name} ${w}x${h} ${theme} ${browserName}: ${err.message}`);
      }
      await context.close();
    }
  }
}

const PENDING_CHALLENGE_ID = '22222222-2222-4222-8222-000000000001';

const STATES = [
  {
    name: 'home',
    prepare: async (page) => {
      await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
    },
  },
  {
    name: 'home-loggedin',
    prepare: async (page, context) => {
      await login(context);
      await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
    },
  },
  {
    name: 'challenges',
    prepare: async (page) => {
      await page.goto(`${BASE_URL}/challenges`, { waitUntil: 'networkidle' });
    },
  },
  {
    name: 'challenge-detail',
    prepare: async (page, context) => {
      await login(context);
      await page.goto(`${BASE_URL}/challenges/${ACTIVE_CHALLENGE_ID}`, {
        waitUntil: 'networkidle',
      });
    },
  },
  {
    name: 'progress',
    prepare: async (page) => {
      await page.goto(`${BASE_URL}/progress`, { waitUntil: 'networkidle' });
    },
  },
  {
    name: 'weeks',
    prepare: async (page) => {
      await page.goto(`${BASE_URL}/weeks`, { waitUntil: 'networkidle' });
    },
  },
  {
    name: 'sheet-pin',
    prepare: async (page) => {
      await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
      await page.locator('main').getByRole('button', { name: 'Sign in' }).click();
      await page.waitForTimeout(500);
    },
  },
  {
    name: 'sheet-log-today',
    prepare: async (page, context) => {
      await login(context);
      await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
      await page.locator('main').getByRole('button', { name: /log today/i }).click();
      await page.waitForTimeout(600);
    },
  },
  {
    name: 'sheet-new-challenge',
    prepare: async (page, context) => {
      await login(context);
      await page.goto(`${BASE_URL}/challenges`, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: /^new/i }).first().click();
      await page.waitForTimeout(600);
    },
  },
  {
    name: 'challenge-pending-sent',
    prepare: async (page, context) => {
      // Player B sent the fixture pending challenge; B sees the delete affordance.
      await login(context, 'b');
      await page.goto(`${BASE_URL}/challenges`, { waitUntil: 'networkidle' });
      await page.getByRole('tab', { name: 'Inbox' }).click();
      await page.waitForTimeout(400);
    },
  },
  {
    name: 'challenge-delete-dialog',
    prepare: async (page, context) => {
      await login(context, 'b');
      await page.goto(`${BASE_URL}/challenges`, { waitUntil: 'networkidle' });
      await page.getByRole('tab', { name: 'Inbox' }).click();
      await page.waitForTimeout(300);
      await page.getByRole('button', { name: /delete challenge/i }).first().click();
      await page.waitForTimeout(500);
    },
  },
  {
    name: 'challenge-pending-incoming',
    prepare: async (page, context) => {
      // Player A is the recipient: accept/decline actions.
      await login(context, 'a');
      await page.goto(`${BASE_URL}/challenges/${PENDING_CHALLENGE_ID}`, {
        waitUntil: 'networkidle',
      });
    },
  },
  {
    name: 'sheet-settings',
    prepare: async (page, context) => {
      await login(context);
      await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
      await page.locator('main').getByRole('button', { name: /settings/i }).click();
      await page.waitForTimeout(600);
    },
  },
];

const STATE_FILTER = (process.env.SHOT_STATES ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const ACTIVE_STATES = STATE_FILTER.length ? STATES.filter((s) => STATE_FILTER.includes(s.name)) : STATES;

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  const server = await ensureServer();
  console.log(`Capturing to ${OUT_DIR} against ${BASE_URL}`);

  const total = ACTIVE_STATES.length * VIEWPORTS.length * THEMES.length * BROWSERS.length;
  let done = 0;

  try {
    for (const browserName of BROWSERS) {
      const browserType = browserName === 'chromium' ? chromium : webkit;
      const browser = await browserType.launch();
      for (const state of ACTIVE_STATES) {
        console.log(`[${browserName}] ${state.name}`);
        await captureState(browserName, browser, state);
        done += VIEWPORTS.length * THEMES.length;
        console.log(`  (${done}/${total} shots)`);
      }
      await browser.close();
    }
  } finally {
    if (server) server.kill();
  }
  console.log('Done.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
