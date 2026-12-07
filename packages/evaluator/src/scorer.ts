import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { runA11yAudit } from './a11y.js';
import { runFunctionalTests } from './functional.js';
import { runStaticGate } from './gate.js';
import { runGeometryAudit } from './geometry.js';
import { startPreviewServer } from './server.js';
import {
  DEFAULT_VIEWPORTS,
  DEFAULT_WEIGHTS,
  type EvaluationResult,
  type GenerationMeta,
  type RuntimeErrorEntry,
  type TaskMeta,
} from './types.js';

export interface EvaluateOptions {
  taskDir: string;
  projectDir: string;
  candidateDir: string;
  model?: string;
  outputDir?: string;
  generationMeta?: GenerationMeta;
  softTsc?: boolean;
}

function deduplicateRuntimeErrors(
  events: RuntimeErrorEntry[],
): RuntimeErrorEntry[] {
  const seen = new Set<string>();
  const kept: RuntimeErrorEntry[] = [];
  for (const e of events) {
    const msg = typeof e.message === 'string' ? e.message.trim() : '';
    if (!msg) continue;
    if (
      e.phase === 'l2' &&
      e.source === 'console.error' &&
      /^Failed to load resource: the server responded with a status of (4\d\d|5\d\d)\b/.test(
        msg,
      )
    ) {
      continue;
    }
    const key = `${e.source}|${e.phase}|${msg}`;
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push({ ...e, message: msg });
  }
  return kept;
}

function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, value));
}

export function loadTaskMeta(taskDir: string): TaskMeta {
  const metaPath = path.join(taskDir, 'meta.json');
  if (!fs.existsSync(metaPath)) {
    const id = path.basename(taskDir);
    return {
      id,
      title: id,
    };
  }
  return JSON.parse(fs.readFileSync(metaPath, 'utf8')) as TaskMeta;
}

export async function evaluateTask(
  options: EvaluateOptions,
): Promise<EvaluationResult> {
  const startTime = Date.now();
  const meta = loadTaskMeta(options.taskDir);
  const weights = meta.weights ?? DEFAULT_WEIGHTS;
  const viewports = meta.viewports ?? DEFAULT_VIEWPORTS;
  const screenshotsDir = options.outputDir
    ? path.join(options.outputDir, 'screenshots', meta.id)
    : undefined;

  // L1 Static Gate: by default vite build is the hard gate and tsc failure applies a -15% penalty
  // Pass softTsc: false (--strict-tsc) to make tsc --noEmit a hard 0-score gate
  const useSoftTsc = options.softTsc ?? true;
  const staticGate = await runStaticGate(
    options.projectDir,
    60_000,
    useSoftTsc,
  );
  if (!staticGate.passed) {
    const result: EvaluationResult = {
      taskId: meta.id,
      taskTitle: meta.title,
      model: options.model,
      candidateDir: options.candidateDir,
      timestamp: new Date().toISOString(),
      durationMs: Date.now() - startTime,
      generationMeta: options.generationMeta,
      l1Gate: 0,
      l1: {
        ...staticGate,
        runtimeErrors: [],
        runtimePenaltyMultiplier: 0,
      },
      l2: { score: 0, passedAssertions: 0, totalAssertions: 0, cases: [] },
      l3: { score: 0, viewports: [] },
      l4: {
        score: 0,
        criticalCount: 0,
        seriousCount: 0,
        moderateCount: 0,
        minorCount: 0,
        violations: [],
      },
      weights,
      rawScore: 0,
      finalScore: 0,
    };

    if (options.outputDir) {
      fs.mkdirSync(options.outputDir, { recursive: true });
      fs.writeFileSync(
        path.join(options.outputDir, 'result.json'),
        JSON.stringify(result, null, 2),
        'utf8',
      );
    }
    return result;
  }

  // Start preview server for L2, L3, L4
  const server = await startPreviewServer(options.projectDir);
  const allRuntimeErrors: RuntimeErrorEntry[] = [];

  try {
    // L2 Functional Assertions
    const l2Out = await runFunctionalTests({
      taskDir: options.taskDir,
      baseUrl: server.url,
      timeoutMs: meta.timeoutMs ?? 30_000,
    });
    allRuntimeErrors.push(...l2Out.runtimeErrors);

    // Launch browser once for L3 + L4
    const browser = await chromium.launch({ headless: true });
    try {
      // L3 Geometry Health
      const l3Out = await runGeometryAudit({
        browser,
        baseUrl: server.url,
        viewports,
        screenshotsDir,
      });
      allRuntimeErrors.push(...l3Out.runtimeErrors);

      // L4 Accessibility (WCAG 2.1 AA)
      const l4Out = await runA11yAudit({
        browser,
        baseUrl: server.url,
      });
      allRuntimeErrors.push(...l4Out.runtimeErrors);

      const dedupedRuntimeErrors = deduplicateRuntimeErrors(allRuntimeErrors);
      const hasRuntimeErrors = dedupedRuntimeErrors.length > 0;
      const runtimePenaltyMultiplier = hasRuntimeErrors
        ? meta.strictRuntimeErrors
          ? 0
          : 0.7
        : 1;

      const w2 = Number.isFinite(weights.l2) && weights.l2 > 0 ? weights.l2 : 0;
      const w3 = Number.isFinite(weights.l3) && weights.l3 > 0 ? weights.l3 : 0;
      const w4 = Number.isFinite(weights.l4) && weights.l4 > 0 ? weights.l4 : 0;
      const wSum = w2 + w3 + w4 || 1;

      const l2Clamped = clampScore(l2Out.l2.score);
      const l3Clamped = clampScore(l3Out.l3.score);
      const l4Clamped = clampScore(l4Out.l4.score);

      // Anti-empty-page multiplicative quality formula:
      // L2 gates total score so non-functional empty shells cannot farm free L3/L4 points.
      const qualityMultiplier =
        (w2 + w3 * (l3Clamped / 100) + w4 * (l4Clamped / 100)) / wSum;
      const rawScore = Number((l2Clamped * qualityMultiplier).toFixed(2));
      const tscMultiplier = !staticGate.tscPassed && useSoftTsc ? 0.85 : 1;
      const finalScore = Number(
        (rawScore * runtimePenaltyMultiplier * tscMultiplier).toFixed(2),
      );

      const result: EvaluationResult = {
        taskId: meta.id,
        taskTitle: meta.title,
        model: options.model,
        candidateDir: options.candidateDir,
        timestamp: new Date().toISOString(),
        durationMs: Date.now() - startTime,
        generationMeta: options.generationMeta,
        l1Gate: 1,
        l1: {
          ...staticGate,
          runtimeErrors: dedupedRuntimeErrors,
          runtimePenaltyMultiplier,
        },
        l2: l2Out.l2,
        l3: l3Out.l3,
        l4: l4Out.l4,
        weights,
        rawScore,
        finalScore,
      };

      if (options.outputDir) {
        fs.mkdirSync(options.outputDir, { recursive: true });
        fs.writeFileSync(
          path.join(options.outputDir, 'result.json'),
          JSON.stringify(result, null, 2),
          'utf8',
        );
      }

      return result;
    } finally {
      await browser.close();
    }
  } finally {
    await server.stop();
  }
}
