// Browser setup shared by the recorder (live server) and the comparison (fixtures only).
/* global URL, document, window */
import { readFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { VIEWPORTS } from './scenarios.mjs';

export const ORIGIN = 'http://localhost:4173';
export const WEB_DIR = resolve(import.meta.dirname, '.web');
export const FIXTURES = resolve(import.meta.dirname, 'fixtures/engine.json');
export const SOCKET_URL = /\/api\/v1\/tenants\/[^/]+\/engine\/socket$/;

const TYPES = {
  '.css': 'text/css',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
};

export async function serveBundle(route) {
  const path = new URL(route.request().url()).pathname;
  const file = join(WEB_DIR, path === '/' ? 'index.html' : path);
  if (!file.startsWith(WEB_DIR + sep)) return route.fulfill({ status: 403, body: '' });
  try {
    const body = await readFile(file);
    return route.fulfill({
      status: 200,
      body,
      contentType: TYPES[extname(file)] ?? 'application/octet-stream',
    });
  } catch {
    return route.fulfill({ status: 404, body: '' });
  }
}

export const isApiPath = (path) => path.startsWith('/api/') || path.startsWith('/setup');

/** Sets preferences and the motion mode before the bundle runs. */
export async function prepare(page, testCase, fixtures) {
  await page.setViewportSize(testCase.size ?? VIEWPORTS[testCase.viewport]);
  await page.emulateMedia({ colorScheme: testCase.theme, reducedMotion: 'reduce' });
  await page.clock.setFixedTime(fixtures.recordedAt);
  await page.addInitScript(
    ({ locale, tenantId, storage }) => {
      window.__MIBBEACON_MOTION_MODE__ = 'visual-regression';
      window.localStorage.clear();
      window.sessionStorage.clear();
      window.localStorage.setItem(
        'mibbeacon:locale:v1',
        JSON.stringify({ mode: 'explicit', locale }),
      );
      for (const [key, value] of Object.entries(storage)) window.localStorage.setItem(key, value);
      if (tenantId) window.sessionStorage.setItem('mibbeacon:server-tenant', tenantId);
    },
    { locale: testCase.locale, tenantId: fixtures.tenantId, storage: testCase.storage ?? {} },
  );
}

/** Drives the app to the state that is captured. */
export async function arrange(page, testCase, idle, agentPort) {
  if (testCase.signedOut) {
    await page.goto(ORIGIN);
    await page.locator('input[type="password"]').first().waitFor();
  } else {
    await page.goto(`${ORIGIN}/#/${testCase.screen.route}`);
    await page.locator('.boot-screen').waitFor({ state: 'detached' });
    await idle();
    if (testCase.screen.admin) await openAdministration(page);
    if (testCase.screen.id === 'query') await runWalk(page, agentPort, idle);
    if (testCase.open === 'palette') await openPalette(page);
    if (testCase.open === 'packet-console')
      await page.locator('#packet-console [role="button"]').first().click();
    if (testCase.open === 'operation-sheet') await openOperationSheet(page, idle);
  }
  await idle();
  await page.evaluate(() => document.fonts.ready);
  await page.mouse.move(0, 0);
  await page.evaluate(() => document.activeElement?.blur?.());
}

// Compact layouts keep Administration inside the server menu.
async function openAdministration(page) {
  const open = page.getByTestId('open-administration').first();
  const menu = page.getByTestId('server-menu');
  await open.or(menu).first().waitFor();
  if (!(await open.isVisible())) await menu.click();
  await open.click();
}

async function openPalette(page) {
  await page.getByRole('button', { name: 'Open command palette' }).click();
  await page.getByRole('button', { name: 'Close', exact: true }).waitFor();
}

async function openOperationSheet(page, idle) {
  await page.getByText('iso', { exact: true }).first().click();
  await idle();
  await page.getByRole('button', { name: 'Open operation controls' }).click();
  await page.getByRole('button', { name: 'Close', exact: true }).waitFor();
}

/** Walks the system group of the throwaway agent so the capture shows real results. */
async function runWalk(page, agentPort, idle) {
  const host = page.getByPlaceholder('10.0.2.2');
  if (!(await host.isVisible())) await page.getByText(/^(Setup|الإعداد)$/).click();
  await host.fill('127.0.0.1');
  await page.locator('input[value="161"]').fill(String(agentPort));
  await page.getByText('Walk', { exact: true }).click();
  await page.getByPlaceholder('1.3.6.1.2.1.1.1.0').fill('1.3.6.1.2.1.1');
  await page.getByTestId('query-run').first().click();
  await idle();
  await page
    .getByText(/sysDescr/)
    .first()
    .waitFor();
}
