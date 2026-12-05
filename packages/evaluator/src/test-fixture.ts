import fs from 'node:fs';
import { test as base, expect } from '@playwright/test';

function recordError(source: 'pageerror' | 'console.error', message: string) {
  const errFile = process.env.BENCH_ERRORS_FILE;
  if (!errFile) return;
  try {
    const entry = JSON.stringify({
      source,
      message,
      phase: 'l2',
      timestamp: Date.now(),
    });
    fs.appendFileSync(errFile, `${entry}\n`, 'utf8');
  } catch {
    // Ignore file write errors during test teardown
  }
}

export const test = base.extend({
  page: async ({ page }, use) => {
    const onPageError = (error: Error) => {
      recordError('pageerror', error.stack || error.message || String(error));
    };
    const onConsole = (msg: { type: () => string; text: () => string }) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        // Ignore Chromium's built-in network status log caused by intentional HTTP 4xx/5xx fault injection in L2 tests
        if (/^Failed to load resource: the server responded with a status of (4\d\d|5\d\d)\b/.test(text)) {
          return;
        }
        recordError('console.error', text);
      }
    };

    page.on('pageerror', onPageError);
    page.on('console', onConsole);
    await use(page);
    page.off('pageerror', onPageError);
    page.off('console', onConsole);
  },
});

export { expect };
