import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { L2CaseResult, L2Result, RuntimeErrorEntry } from './types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const evaluatorRoot = path.resolve(__dirname, '..');

interface PlaywrightJsonSpec {
  title: string;
  ok: boolean;
  tests?: Array<{
    results?: Array<{
      status?: string;
      duration?: number;
      error?: { message?: string; stack?: string };
      errors?: Array<{ message?: string; stack?: string }>;
    }>;
  }>;
}

interface PlaywrightJsonSuite {
  title?: string;
  specs?: PlaywrightJsonSpec[];
  suites?: PlaywrightJsonSuite[];
}

interface PlaywrightJsonReport {
  suites?: PlaywrightJsonSuite[];
}

const ANSI_ESCAPE_RE = /\u001b\[[0-9;?]*[ -/]*[@-~]/g;

function stripAnsi(text: string): string {
  return text.replace(ANSI_ESCAPE_RE, '').trim();
}

function collectCases(
  suites: PlaywrightJsonSuite[] | undefined,
  prefix = '',
): L2CaseResult[] {
  if (!suites) return [];
  const results: L2CaseResult[] = [];
  for (const suite of suites) {
    const nextPrefix =
      suite.title && !suite.title.endsWith('.spec.ts')
        ? prefix
          ? `${prefix} > ${suite.title}`
          : suite.title
        : prefix;

    if (suite.specs) {
      for (const spec of suite.specs) {
        const title = nextPrefix ? `${nextPrefix} > ${spec.title}` : spec.title;
        const firstTest = spec.tests?.[0];
        const attempts = Array.isArray(firstTest?.results)
          ? firstTest.results
          : [];
        const lastResult = attempts[attempts.length - 1];
        const durationMs = lastResult?.duration ?? 0;
        const passed =
          Boolean(spec.ok) || lastResult?.status === 'passed';
        let errorMsg: string | undefined;
        if (!passed) {
          const err = lastResult?.error ?? lastResult?.errors?.[0];
          const rawErr = err?.message || err?.stack;
          if (rawErr) {
            errorMsg = stripAnsi(rawErr);
          } else if (lastResult?.status === 'timedOut') {
            errorMsg = `Test timed out after ${durationMs}ms`;
          } else if (lastResult?.status === 'interrupted') {
            errorMsg = 'Test execution was interrupted';
          } else {
            errorMsg = 'Assertion failed';
          }
        }
        results.push({
          title,
          passed,
          durationMs,
          error: errorMsg,
        });
      }
    }

    if (suite.suites) {
      results.push(...collectCases(suite.suites, nextPrefix));
    }
  }
  return results;
}

function resolvePlaywrightBin(): string {
  const localBin = path.join(evaluatorRoot, 'node_modules', '.bin', 'playwright');
  if (fs.existsSync(localBin)) return localBin;
  const rootBin = path.resolve(evaluatorRoot, '..', '..', 'node_modules', '.bin', 'playwright');
  if (fs.existsSync(rootBin)) return rootBin;
  return 'playwright';
}

export interface FunctionalEvalOutput {
  l2: L2Result;
  runtimeErrors: RuntimeErrorEntry[];
}

export async function runFunctionalTests(options: {
  taskDir: string;
  baseUrl: string;
  timeoutMs?: number;
}): Promise<FunctionalEvalOutput> {
  const { taskDir, baseUrl, timeoutMs = 30_000 } = options;
  const specPath = path.join(taskDir, 'eval.spec.ts');
  if (!fs.existsSync(specPath)) {
    throw new Error(`Missing eval.spec.ts in ${taskDir}`);
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fe-bench-l2-'));
  const reportFile = path.join(tmpDir, 'pw-report.json');
  const errorsFile = path.join(tmpDir, 'runtime-errors.jsonl');
  const configFile = path.join(tmpDir, 'playwright.config.mjs');

  const configSource = `
export default {
  testDir: ${JSON.stringify(taskDir)},
  testMatch: ['eval.spec.ts'],
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: ${timeoutMs},
  expect: { timeout: 5000 },
  reporter: [['json', { outputFile: ${JSON.stringify(reportFile)} }]],
  use: {
    baseURL: ${JSON.stringify(baseUrl)},
    headless: true,
    viewport: { width: 1440, height: 900 },
    actionTimeout: 10000,
  },
};
`;
  fs.writeFileSync(configFile, configSource, 'utf8');

  const playwrightBin = resolvePlaywrightBin();
  let combinedOutput = '';

  await new Promise<void>((resolve) => {
    const child = spawn(
      playwrightBin,
      ['test', '--config', configFile],
      {
        cwd: evaluatorRoot,
        env: {
          ...process.env,
          CI: 'true',
          FORCE_COLOR: '0',
          BENCH_BASE_URL: baseUrl,
          BENCH_ERRORS_FILE: errorsFile,
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );

    child.stdout.on('data', (d: Buffer) => {
      combinedOutput += d.toString();
    });
    child.stderr.on('data', (d: Buffer) => {
      combinedOutput += d.toString();
    });

    child.on('close', () => resolve());
    child.on('error', (err) => {
      combinedOutput += `\n${err.message}`;
      resolve();
    });
  });

  let cases: L2CaseResult[] = [];
  if (fs.existsSync(reportFile)) {
    try {
      const parsed = JSON.parse(
        fs.readFileSync(reportFile, 'utf8'),
      ) as PlaywrightJsonReport;
      cases = collectCases(parsed.suites);
    } catch {
      cases = [];
    }
  }

  if (cases.length === 0) {
    cases = [
      {
        title: 'Playwright test suite execution',
        passed: false,
        durationMs: 0,
        error: combinedOutput.slice(0, 2000) || 'No test cases were executed',
      },
    ];
  }

  const runtimeErrors: RuntimeErrorEntry[] = [];
  if (fs.existsSync(errorsFile)) {
    const lines = fs
      .readFileSync(errorsFile, 'utf8')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    for (const line of lines) {
      try {
        runtimeErrors.push(JSON.parse(line) as RuntimeErrorEntry);
      } catch {
        // skip malformed line
      }
    }
  }

  fs.rmSync(tmpDir, { recursive: true, force: true });

  const totalAssertions = cases.length;
  const passedAssertions = cases.filter((c) => c.passed).length;
  const score =
    totalAssertions > 0
      ? Number(((passedAssertions / totalAssertions) * 100).toFixed(2))
      : 0;

  return {
    l2: {
      score,
      passedAssertions,
      totalAssertions,
      cases,
    },
    runtimeErrors,
  };
}
