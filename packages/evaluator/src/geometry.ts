import fs from 'node:fs';
import path from 'node:path';
import type { Browser } from 'playwright';
import type {
  GeometryViolation,
  L3Result,
  RuntimeErrorEntry,
  ViewportGeometryResult,
  ViewportSpec,
} from './types.js';

export interface GeometryAuditOutput {
  l3: L3Result;
  runtimeErrors: RuntimeErrorEntry[];
}

interface RawGeometryAuditResult {
  scrollWidth: number;
  innerWidth: number;
  violations: GeometryViolation[];
}

const GEOMETRY_PENALTIES: Record<
  GeometryViolation['type'],
  { per: number; cap: number }
> = {
  'horizontal-overflow': { per: 40, cap: 40 },
  'offscreen-element': { per: 20, cap: 40 },
  'occluded-element': { per: 25, cap: 50 },
  'text-overlap': { per: 20, cap: 40 },
  'clipped-text': { per: 15, cap: 30 },
  'small-touch-target': { per: 10, cap: 25 },
};

export function scoreGeometryViolations(
  violations: GeometryViolation[],
): number {
  const deducted: Partial<Record<GeometryViolation['type'], number>> = {};
  for (const v of violations) {
    const rule = GEOMETRY_PENALTIES[v.type];
    if (!rule) continue;
    deducted[v.type] = Math.min(rule.cap, (deducted[v.type] ?? 0) + rule.per);
  }
  const totalPenalty = Object.values(deducted).reduce((a, b) => a + b, 0);
  return Math.max(0, 100 - totalPenalty);
}

// Written as a plain JS string so bundlers/tsx (keepNames: __name) never inject Node helpers into browser context
const GEOMETRY_AUDIT_SCRIPT = `(async () => {
  const violations = [];
  const innerWidth = window.innerWidth;
  const innerHeight = window.innerHeight;
  const scrollWidth = document.documentElement.scrollWidth;

  const describeEl = (el) => {
    const tag = el.tagName.toLowerCase();
    const id = el.id ? '#' + el.id : '';
    const text = (el.textContent || '').trim().slice(0, 32);
    return text ? tag + id + '("' + text + '")' : tag + id;
  };

  const isVisible = (el) => {
    const style = window.getComputedStyle(el);
    if (
      style.display === 'none' ||
      style.visibility === 'hidden' ||
      parseFloat(style.opacity) === 0
    ) {
      return false;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return false;
    if (rect.width <= 2 && rect.height <= 2 && style.overflow === 'hidden') {
      return false;
    }
    return true;
  };

  if (scrollWidth > innerWidth + 1) {
    violations.push({
      type: 'horizontal-overflow',
      message: 'Horizontal overflow detected: scrollWidth (' + scrollWidth + 'px) > innerWidth (' + innerWidth + 'px)',
      rect: {
        x: 0,
        y: 0,
        width: innerWidth,
        height: Math.min(document.documentElement.scrollHeight, innerHeight),
      },
    });
  }

  const interactiveSelector =
    'button, a[href], input:not([type="hidden"]), select, textarea, [role="button"]';
  const checkedOffscreen = new Set();
  const checkedOccluded = new Set();
  const checkedSmallTarget = new Set();

  const checkInteractiveAtCurrentScroll = () => {
    const els = Array.from(document.querySelectorAll(interactiveSelector));
    for (const el of els) {
      if (!isVisible(el)) continue;
      const rect = el.getBoundingClientRect();

      if (
        !checkedOffscreen.has(el) &&
        (rect.left < -1 || rect.right > innerWidth + 1)
      ) {
        checkedOffscreen.add(el);
        violations.push({
          type: 'offscreen-element',
          message:
            'Interactive element ' +
            describeEl(el) +
            ' overflows viewport horizontally (left=' +
            Math.round(rect.left) +
            ', right=' +
            Math.round(rect.right) +
            ', viewportWidth=' +
            innerWidth +
            ')',
          selector: describeEl(el),
          rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
        });
      }

      if (
        innerWidth <= 480 &&
        !checkedSmallTarget.has(el) &&
        !(el.tagName === 'INPUT' && (el.type === 'checkbox' || el.type === 'radio')) &&
        (rect.width < 24 || rect.height < 24)
      ) {
        checkedSmallTarget.add(el);
        violations.push({
          type: 'small-touch-target',
          message:
            'Mobile touch target ' +
            describeEl(el) +
            ' is smaller than 24x24px (' +
            Math.round(rect.width) +
            'x' +
            Math.round(rect.height) +
            'px)',
          selector: describeEl(el),
          rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
        });
      }

      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      if (cx < 0 || cx >= innerWidth || cy < 0 || cy >= innerHeight) {
        continue;
      }

      if (checkedOccluded.has(el)) continue;
      const hit = document.elementFromPoint(cx, cy);
      if (!hit) continue;

      const isSelfOrRelated =
        hit === el ||
        el.contains(hit) ||
        hit.contains(el) ||
        (el.id && hit.closest('label[for="' + CSS.escape(el.id) + '"]') !== null);

      if (!isSelfOrRelated) {
        checkedOccluded.add(el);
        violations.push({
          type: 'occluded-element',
          message:
            'Interactive element ' +
            describeEl(el) +
            ' is occluded at (' +
            Math.round(cx) +
            ', ' +
            Math.round(cy) +
            ') by ' +
            describeEl(hit),
          selector: describeEl(el),
          rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
        });
      }
    }
  };

  window.scrollTo(0, 0);
  checkInteractiveAtCurrentScroll();

  const maxScrollY = Math.max(
    0,
    document.documentElement.scrollHeight - innerHeight,
  );
  if (maxScrollY > 10) {
    window.scrollTo(0, maxScrollY);
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    checkInteractiveAtCurrentScroll();
  }

  window.scrollTo(0, 0);
  await new Promise((r) => requestAnimationFrame(() => r(null)));

  // Single-pass DOM walk for sibling text overlap & silently clipped text
  const textElements = [];
  const walker = document.createTreeWalker(
    document.body,
    NodeFilter.SHOW_ELEMENT,
  );
  let node = walker.nextNode();
  let clippedCount = 0;
  while (node) {
    const el = node;
    if (
      isVisible(el) &&
      el.children.length === 0 &&
      (el.textContent || '').trim().length > 0
    ) {
      const rect = el.getBoundingClientRect();
      if (rect.width >= 4 && rect.height >= 4) {
        textElements.push({ el, rect });
      }
      if (clippedCount < 10) {
        const style = window.getComputedStyle(el);
        const ovX = style.overflowX || style.overflow;
        if (
          (ovX === 'hidden' || ovX === 'clip') &&
          style.textOverflow !== 'ellipsis' &&
          el.clientWidth > 4 &&
          el.scrollWidth > el.clientWidth + 2
        ) {
          clippedCount++;
          violations.push({
            type: 'clipped-text',
            message:
              'Text clipped without ellipsis in ' +
              describeEl(el) +
              ' (scrollWidth=' +
              el.scrollWidth +
              'px > clientWidth=' +
              el.clientWidth +
              'px)',
            selector: describeEl(el),
            rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
          });
        }
      }
    }
    node = walker.nextNode();
  }

  const byParent = new Map();
  for (const item of textElements) {
    const parent = item.el.parentElement;
    if (!parent) continue;
    const list = byParent.get(parent) || [];
    list.push(item);
    byParent.set(parent, list);
  }

  let overlapCount = 0;
  for (const siblings of byParent.values()) {
    if (siblings.length < 2) continue;
    for (let i = 0; i < siblings.length && overlapCount < 10; i++) {
      for (let j = i + 1; j < siblings.length && overlapCount < 10; j++) {
        const a = siblings[i].rect;
        const b = siblings[j].rect;
        const ix = Math.max(
          0,
          Math.min(a.right, b.right) - Math.max(a.left, b.left),
        );
        const iy = Math.max(
          0,
          Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top),
        );
        if (ix > 6 && iy > 6) {
          const minArea = Math.min(a.width * a.height, b.width * b.height);
          if (minArea > 0 && (ix * iy) / minArea > 0.25) {
            overlapCount++;
            violations.push({
              type: 'text-overlap',
              message:
                'Text overlap between ' +
                describeEl(siblings[i].el) +
                ' and ' +
                describeEl(siblings[j].el),
              selector: describeEl(siblings[i].el),
              rect: { x: a.x, y: a.y, width: a.width, height: a.height },
            });
          }
        }
      }
    }
  }

  return { scrollWidth, innerWidth, violations };
})()`;

export async function runGeometryAudit(options: {
  browser: Browser;
  baseUrl: string;
  viewports: ViewportSpec[];
  screenshotsDir?: string;
}): Promise<GeometryAuditOutput> {
  const { browser, baseUrl, viewports, screenshotsDir } = options;
  const runtimeErrors: RuntimeErrorEntry[] = [];
  const viewportResults: ViewportGeometryResult[] = [];

  for (const viewport of viewports) {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
    });
    const page = await context.newPage();

    page.on('pageerror', (err) => {
      runtimeErrors.push({
        source: 'pageerror',
        message: err.stack || err.message || String(err),
        phase: 'l3',
        timestamp: Date.now(),
      });
    });
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        runtimeErrors.push({
          source: 'console.error',
          message: msg.text(),
          phase: 'l3',
          timestamp: Date.now(),
        });
      }
    });

    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await page.waitForTimeout(250);

    const audit = (await page.evaluate(
      GEOMETRY_AUDIT_SCRIPT,
    )) as RawGeometryAuditResult;

    const score = scoreGeometryViolations(audit.violations);

    let screenshotPath: string | undefined;
    let screenshotBase64: string | undefined;

    if (audit.violations.length > 0) {
      await page.evaluate((violationsJson: string) => {
        const list = JSON.parse(violationsJson) as GeometryViolation[];
        for (const v of list) {
          if (!v.rect) continue;
          const box = document.createElement('div');
          box.setAttribute('data-bench-highlight', 'true');
          box.style.position = 'fixed';
          box.style.left = `${Math.max(0, v.rect.x)}px`;
          box.style.top = `${Math.max(0, v.rect.y)}px`;
          box.style.width = `${Math.max(8, v.rect.width)}px`;
          box.style.height = `${Math.max(8, v.rect.height)}px`;
          box.style.border = '3px solid #ef4444';
          box.style.background = 'rgba(239, 68, 68, 0.14)';
          box.style.zIndex = '2147483647';
          box.style.pointerEvents = 'none';
          box.style.boxSizing = 'border-box';
          document.body.appendChild(box);
        }
      }, JSON.stringify(audit.violations));

      const buffer = await page.screenshot({ fullPage: true });
      screenshotBase64 = buffer.toString('base64');

      if (screenshotsDir) {
        fs.mkdirSync(screenshotsDir, { recursive: true });
        screenshotPath = path.join(
          screenshotsDir,
          `geometry-${viewport.name}-${viewport.width}x${viewport.height}.png`,
        );
        fs.writeFileSync(screenshotPath, buffer);
      }
    }

    viewportResults.push({
      viewport,
      score,
      passed: audit.violations.length === 0,
      scrollWidth: audit.scrollWidth,
      innerWidth: audit.innerWidth,
      violations: audit.violations,
      screenshotPath,
      screenshotBase64,
    });

    await context.close();
  }

  const avgScore =
    viewportResults.length > 0
      ? Number(
          (
            viewportResults.reduce((acc, r) => acc + r.score, 0) /
            viewportResults.length
          ).toFixed(2),
        )
      : 100;

  return {
    l3: {
      score: avgScore,
      viewports: viewportResults,
    },
    runtimeErrors,
  };
}
