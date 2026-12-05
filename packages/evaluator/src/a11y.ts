import AxeBuilder from '@axe-core/playwright';
import type { Browser } from 'playwright';
import type {
  A11yViolationSummary,
  L4Result,
  RuntimeErrorEntry,
} from './types.js';

export interface A11yAuditOutput {
  l4: L4Result;
  runtimeErrors: RuntimeErrorEntry[];
}

export async function runA11yAudit(options: {
  browser: Browser;
  baseUrl: string;
}): Promise<A11yAuditOutput> {
  const { browser, baseUrl } = options;
  const runtimeErrors: RuntimeErrorEntry[] = [];

  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  const page = await context.newPage();

  page.on('pageerror', (err) => {
    runtimeErrors.push({
      source: 'pageerror',
      message: err.stack || err.message || String(err),
      phase: 'l4',
      timestamp: Date.now(),
    });
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      runtimeErrors.push({
        source: 'console.error',
        message: msg.text(),
        phase: 'l4',
        timestamp: Date.now(),
      });
    }
  });

  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.waitForTimeout(200);

  const axeResults = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();

  await context.close();

  let criticalCount = 0;
  let seriousCount = 0;
  let moderateCount = 0;
  let minorCount = 0;

  const violations: A11yViolationSummary[] = axeResults.violations.map((v) => {
    const impact = v.impact || 'minor';
    if (impact === 'critical') criticalCount++;
    else if (impact === 'serious') seriousCount++;
    else if (impact === 'moderate') moderateCount++;
    else minorCount++;

    return {
      id: v.id,
      impact,
      description: v.description,
      help: v.help,
      helpUrl: v.helpUrl,
      nodes: v.nodes.length,
      targets: v.nodes
        .slice(0, 5)
        .map((n) => n.target.join(' '))
        .filter(Boolean),
    };
  });

  // Start at 100, deduct 25 per critical, 15 per serious, floor at 0
  const score = Math.max(0, 100 - criticalCount * 25 - seriousCount * 15);

  return {
    l4: {
      score,
      criticalCount,
      seriousCount,
      moderateCount,
      minorCount,
      violations,
    },
    runtimeErrors,
  };
}
