import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { arrange, FIXTURES, isApiPath, prepare, serveBundle, SOCKET_URL } from './harness.mjs';
import { CASES, VIEWPORTS } from './scenarios.mjs';

interface Entry {
  result: unknown;
  events: unknown[];
}
const fixtures = JSON.parse(readFileSync(FIXTURES, 'utf8')) as {
  recordedAt: number;
  tenantId: string;
  agentPort: number;
  http: Record<string, { status: number; body: string }>;
  rpc: Record<string, Entry>;
};

for (const testCase of CASES) {
  test(testCase.name, async ({ page }) => {
    const problems: string[] = [];
    let pending = 0;
    let lastActivity = Date.now();
    page.on('pageerror', (error) => problems.push(`page error: ${error.message}`));

    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (!isApiPath(url.pathname)) return serveBundle(route);
      lastActivity = Date.now();
      const method = route.request().method();
      if (testCase.signedOut)
        return route.fulfill(
          url.pathname === '/api/v1/setup'
            ? { json: { bootstrapRequired: false, bootstrap: false } }
            : { status: 401, json: { code: 'UNAUTHENTICATED' } },
        );
      const recorded = fixtures.http[`${method} ${url.pathname}${url.search}`];
      if (!recorded) {
        problems.push(`unrecorded request: ${method} ${url.pathname}`);
        return route.fulfill({ status: 404, body: '' });
      }
      return route.fulfill({
        status: recorded.status,
        body: recorded.body,
        contentType: 'application/json',
      });
    });

    await page.routeWebSocket(SOCKET_URL, (socket) => {
      socket.onMessage((raw) => {
        const call = JSON.parse(String(raw)) as { id: number; method: string; args: unknown[] };
        // Arguments that embed a generated identifier fall back to the same method.
        const entry =
          fixtures.rpc[`${call.method} ${JSON.stringify(call.args)}`] ??
          Object.entries(fixtures.rpc).find(([key]) => key.startsWith(`${call.method} `))?.[1];
        pending += 1;
        lastActivity = Date.now();
        setTimeout(() => {
          pending -= 1;
          lastActivity = Date.now();
          if (!entry?.result) {
            problems.push(`unrecorded engine call: ${call.method}`);
            return;
          }
          socket.send(JSON.stringify({ type: 'result', id: call.id, result: entry.result }));
          for (const event of entry.events) socket.send(JSON.stringify({ type: 'event', event }));
        }, 0);
      });
      socket.send(JSON.stringify({ type: 'ready' }));
    });

    const idle = () =>
      expect.poll(() => pending === 0 && Date.now() - lastActivity > 600).toBe(true);

    await prepare(page, { ...testCase, size: VIEWPORTS[testCase.viewport] }, fixtures);
    await arrange(page, testCase, idle, fixtures.agentPort);
    await expect(page).toHaveScreenshot(
      `${testCase.name}.png`,
      testCase.threshold ? { threshold: testCase.threshold } : {},
    );
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow, 'horizontal page overflow').toBeLessThanOrEqual(0);
    expect(problems).toEqual([]);
  });
}
