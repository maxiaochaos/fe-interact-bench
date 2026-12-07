#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { Command } from 'commander';
import {
  DEFAULT_WEIGHTS,
  loadTaskMeta,
  type EvaluationResult,
  type ModelRunSummary,
} from '@fe-interact-bench/evaluator';
import {
  generateFailureTheaterSite,
  writeLeaderboardReport,
} from '@fe-interact-bench/reporter';
import {
  generateSolutionWithOpenAI,
  repairSolutionWithOpenAI,
  writeGeneratedFiles,
} from './adapters/openai.js';
import {
  evaluateCandidate,
  getRepoRoot,
  listAllTasks,
  resolveTaskDir,
} from './runner.js';

function resolveUserPath(p: string): string {
  if (path.isAbsolute(p)) return p;
  const baseCwd = process.env.INIT_CWD || process.cwd();
  return path.resolve(baseCwd, p);
}

function sanitizeName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]+/g, '_');
}

function printResultSummary(res: EvaluationResult) {
  console.log(`\n=== ${res.taskId} (${res.taskTitle}) ===`);
  console.log(`  Final Score : ${res.finalScore.toFixed(2)} / 100`);
  console.log(
    `  L1 Gate     : ${res.l1Gate === 1 ? 'PASS' : 'FAIL'} (tsc=${res.l1.tscPassed ? 'ok' : 'fail'}, build=${res.l1.buildPassed ? 'ok' : 'fail'}, runtimeErrors=${res.l1.runtimeErrors.length})`,
  );
  console.log(
    `  L2 Function : ${res.l2.score.toFixed(2)} (${res.l2.passedAssertions}/${res.l2.totalAssertions} passed, weight ${res.weights.l2})`,
  );
  console.log(
    `  L3 Geometry : ${res.l3.score.toFixed(2)} (${res.l3.viewports.map((v) => `${v.viewport.name}:${v.score}`).join(', ')}, weight ${res.weights.l3})`,
  );
  console.log(
    `  L4 A11y     : ${res.l4.score.toFixed(2)} (critical=${res.l4.criticalCount}, serious=${res.l4.seriousCount}, weight ${res.weights.l4})`,
  );
  if (res.l1Gate === 0) {
    if (res.l1.tscOutput) console.log(`  [tsc]\n${res.l1.tscOutput}`);
    if (res.l1.buildOutput) console.log(`  [build]\n${res.l1.buildOutput}`);
  }
  const failedCases = res.l2.cases.filter((c) => !c.passed);
  if (failedCases.length > 0) {
    console.log('  Failed L2 Cases:');
    for (const c of failedCases) {
      console.log(`    - ${c.title}`);
    }
  }
}

async function runWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function runWorker() {
    while (nextIndex < items.length) {
      const idx = nextIndex++;
      results[idx] = await worker(items[idx]);
    }
  }

  const workers = Array.from(
    { length: Math.max(1, Math.min(concurrency, items.length)) },
    () => runWorker(),
  );
  await Promise.all(workers);
  return results;
}

const program = new Command();

program
  .name('fe-interact-bench')
  .description(
    'Deterministic frontend engineering benchmark for real interactions, async race conditions, layout geometry, and accessibility',
  )
  .version('0.1.0');

program
  .command('eval')
  .description('Evaluate a local solution directory against a benchmark task')
  .requiredOption('--task <id>', 'Task ID or numeric prefix (e.g. 01)')
  .requiredOption('--dir <path>', 'Path to local solution directory')
  .option('--model <label>', 'Optional label for this candidate run')
  .option('--strict-tsc', 'Make tsc --noEmit a hard 0-score gate instead of a -15% penalty', false)
  .option('--out <dir>', 'Optional results output directory (writes result.json)')
  .action(async (opts: { task: string; dir: string; model?: string; strictTsc?: boolean; out?: string }) => {
    const repoRoot = getRepoRoot();
    const resolvedDir = resolveUserPath(opts.dir);
    const task = resolveTaskDir(opts.task, repoRoot);
    const label = opts.model || path.basename(resolvedDir);
    const outputDir = opts.out
      ? path.join(resolveUserPath(opts.out), sanitizeName(label), task.id)
      : undefined;

    const result = await evaluateCandidate({
      taskQuery: task.id,
      candidateDir: resolvedDir,
      model: label,
      outputDir,
      repoRoot,
      softTsc: !opts.strictTsc,
    });

    printResultSummary(result);
    if (outputDir) {
      console.log(`  Saved result: ${path.join(outputDir, 'result.json')}`);
    }
  });

program
  .command('run')
  .description('Generate solutions via an OpenAI-compatible model and evaluate them')
  .requiredOption('--model <name>', 'Model identifier (e.g. gpt-5)')
  .option('--base-url <url>', 'OpenAI-compatible API base URL')
  .option('--api-key <key>', 'API key (defaults to OPENAI_API_KEY / BENCH_API_KEY)')
  .option('--tasks <ids>', 'Comma-separated task IDs/prefixes (e.g. 01,02). Defaults to all')
  .option('--concurrency <n>', 'Max parallel task evaluations', '2')
  .option('--repair-turns <n>', 'Max compiler-feedback repair turns if L1 fails', '0')
  .option('--strict-tsc', 'Make tsc --noEmit a hard 0-score gate instead of a -15% penalty', false)
  .option('--skill <path>', 'Optional SKILL.md / rules file appended to system prompt for A/B evals')
  .option('--label <name>', 'Optional custom model label in results/leaderboard')
  .option('--out <dir>', 'Directory to save results', './results')
  .action(
    async (opts: {
      model: string;
      baseUrl?: string;
      apiKey?: string;
      tasks?: string;
      concurrency: string;
      repairTurns: string;
      strictTsc?: boolean;
      skill?: string;
      label?: string;
      out: string;
    }) => {
      const repoRoot = getRepoRoot();
      const targetTasks = opts.tasks
        ? opts.tasks
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
            .map((q) => resolveTaskDir(q, repoRoot))
        : listAllTasks(repoRoot);

      if (targetTasks.length === 0) {
        throw new Error('No tasks found to run.');
      }

      const concurrency = Math.max(1, Number.parseInt(opts.concurrency, 10) || 2);
      const repairTurns = Math.max(0, Number.parseInt(opts.repairTurns, 10) || 0);
      const skillContent = opts.skill
        ? fs.readFileSync(resolveUserPath(opts.skill), 'utf8')
        : undefined;
      const modelLabel = opts.label || opts.model;
      const outRoot = resolveUserPath(opts.out);
      const modelOutDir = path.join(outRoot, sanitizeName(modelLabel));
      fs.mkdirSync(modelOutDir, { recursive: true });

      console.log(
        `Running ${targetTasks.length} task(s) for model "${modelLabel}" (apiModel=${opts.model}, concurrency=${concurrency}, repairTurns=${repairTurns})...`,
      );

      const taskResults = await runWithConcurrency(
        targetTasks,
        concurrency,
        async (task) => {
          console.log(`[${task.id}] Generating code with ${opts.model}...`);
          const taskOutDir = path.join(modelOutDir, task.id);
          const generatedDir = path.join(taskOutDir, 'generated');
          fs.mkdirSync(generatedDir, { recursive: true });

          const gen = await generateSolutionWithOpenAI({
            taskDir: task.dir,
            adapter: {
              model: opts.model,
              baseUrl: opts.baseUrl,
              apiKey: opts.apiKey,
              skillContent,
            },
          });

          fs.writeFileSync(
            path.join(taskOutDir, 'raw-response.txt'),
            gen.rawResponse,
            'utf8',
          );

          if (Object.keys(gen.files).length === 0) {
            const meta = loadTaskMeta(task.dir);
            const failedResult: EvaluationResult = {
              taskId: meta.id,
              taskTitle: meta.title,
              model: modelLabel,
              candidateDir: generatedDir,
              timestamp: new Date().toISOString(),
              durationMs: gen.meta.latencyMs,
              generationMeta: gen.meta,
              l1Gate: 0,
              l1: {
                passed: false,
                tscPassed: false,
                buildPassed: false,
                tscOutput: 'Model did not emit any parseable source files.',
                buildOutput: 'Skipped.',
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
              weights: meta.weights ?? DEFAULT_WEIGHTS,
              rawScore: 0,
              finalScore: 0,
            };
            fs.writeFileSync(
              path.join(taskOutDir, 'result.json'),
              JSON.stringify(failedResult, null, 2),
              'utf8',
            );
            printResultSummary(failedResult);
            return failedResult;
          }

          let currentFiles = gen.files;
          let totalLatencyMs = gen.meta.latencyMs;
          writeGeneratedFiles(generatedDir, currentFiles);

          console.log(
            `[${task.id}] Generated ${Object.keys(currentFiles).length} file(s) in ${(gen.meta.latencyMs / 1000).toFixed(1)}s. Evaluating...`,
          );
          let evalResult = await evaluateCandidate({
            taskQuery: task.id,
            candidateDir: generatedDir,
            model: modelLabel,
            outputDir: taskOutDir,
            repoRoot,
            generationMeta: { ...gen.meta, latencyMs: totalLatencyMs },
            softTsc: !opts.strictTsc,
          });

          for (let turn = 1; turn <= repairTurns && evalResult.l1Gate === 0; turn++) {
            const compilerErrors = [evalResult.l1.tscOutput, evalResult.l1.buildOutput]
              .filter(Boolean)
              .join('\n\n');
            console.log(
              `[${task.id}] L1 failed; running compiler-feedback repair turn ${turn}/${repairTurns}...`,
            );
            const repaired = await repairSolutionWithOpenAI({
              taskDir: task.dir,
              previousFiles: currentFiles,
              compilerErrors,
              adapter: {
                model: opts.model,
                baseUrl: opts.baseUrl,
                apiKey: opts.apiKey,
              },
            });
            currentFiles = repaired.files;
            totalLatencyMs += repaired.meta.latencyMs;
            fs.writeFileSync(
              path.join(taskOutDir, `raw-repair-${turn}.txt`),
              repaired.rawResponse,
              'utf8',
            );
            writeGeneratedFiles(generatedDir, currentFiles);
            evalResult = await evaluateCandidate({
              taskQuery: task.id,
              candidateDir: generatedDir,
              model: modelLabel,
              outputDir: taskOutDir,
              repoRoot,
              generationMeta: { ...repaired.meta, latencyMs: totalLatencyMs },
              softTsc: !opts.strictTsc,
            });
          }

          printResultSummary(evalResult);
          return evalResult;
        },
      );

      const averageScore = Number(
        (
          taskResults.reduce((acc, r) => acc + r.finalScore, 0) /
          taskResults.length
        ).toFixed(2),
      );

      const summary: ModelRunSummary = {
        model: modelLabel,
        timestamp: new Date().toISOString(),
        baseUrl: opts.baseUrl,
        averageScore,
        tasks: taskResults,
      };

      const summaryPath = path.join(modelOutDir, 'summary.json');
      fs.writeFileSync(summaryPath, JSON.stringify(summary, null, 2), 'utf8');

      console.log(
        `\nDone! Model "${modelLabel}" average score: ${averageScore.toFixed(2)} / 100`,
      );
      console.log(`Summary saved to: ${summaryPath}`);
    },
  );

program
  .command('report')
  .description('Generate a single-file static HTML leaderboard from results/')
  .option('--in <dir>', 'Results directory containing model JSON outputs', './results')
  .option('--out <file>', 'Output HTML file path', './dist/leaderboard.html')
  .action((opts: { in: string; out: string }) => {
    const resultsDir = resolveUserPath(opts.in);
    const outPath = resolveUserPath(opts.out);
    const { modelsCount } = writeLeaderboardReport({ resultsDir, outPath });
    console.log(
      `Generated leaderboard with ${modelsCount} model run(s): ${outPath}`,
    );
  });

program
  .command('theater')
  .description(
    'Build the interactive GitHub Pages Failure Theater site with live sandboxed demos and chaos controls',
  )
  .option('--in <dir>', 'Results directory containing model JSON outputs', './results')
  .option('--out <dir>', 'Output static site directory (e.g. ./docs)', './docs')
  .action((opts: { in: string; out: string }) => {
    const repoRoot = getRepoRoot();
    const resultsDir = resolveUserPath(opts.in);
    const outDir = resolveUserPath(opts.out);
    const { modelsCount, demosBuilt, outHtml } = generateFailureTheaterSite({
      repoRoot,
      resultsDir,
      outDir,
    });
    console.log(
      `Built Live Failure Theater (${modelsCount} models, ${demosBuilt} interactive demos): ${outHtml}`,
    );
  });

program.parseAsync(process.argv).catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
