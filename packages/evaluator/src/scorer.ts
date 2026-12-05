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
  type RuntimeErrorEntry,
  type TaskMeta,
} from './types.js';

export interface EvaluateOptions {
  taskDir: string;
  projectDir: string;
  candidateDir: string;
  model?: string;
  outputDir?: string;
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

  // L1 Static Gate: tsc --noEmit + vite build
  const staticGate = await runStaticGate(options.projectDir);
  if (!staticGate.passed) {
    const result: EvaluationResult = {
      taskId: meta.id,
      taskTitle: meta.title,
      model: options.model,
      candidateDir: options.candidateDir,
      timestamp: new Date().toISOString(),
      durationMs: Date.now() - startTime,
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

      const hasRuntimeErrors = allRuntimeErrors.length > 0;
      const runtimePenaltyMultiplier = hasRuntimeErrors
        ? meta.strictRuntimeErrors
          ? 0
          : 0.7
        : 1;

      const rawScore = Number(
        (
          l2Out.l2.score * weights.l2 +
          l3Out.l3.score * weights.l3 +
          l4Out.l4.score * weights.l4
        ).toFixed(2),
      );
      const finalScore = Number(
        (rawScore * runtimePenaltyMultiplier).toFixed(2),
      );

      const result: EvaluationResult = {
        taskId: meta.id,
        taskTitle: meta.title,
        model: options.model,
        candidateDir: options.candidateDir,
        timestamp: new Date().toISOString(),
        durationMs: Date.now() - startTime,
        l1Gate: 1,
        l1: {
          ...staticGate,
          runtimeErrors: allRuntimeErrors,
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
