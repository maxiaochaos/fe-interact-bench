#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { Command } from 'commander';
import type { EvaluationResult, ModelRunSummary } from '@fe-interact-bench/evaluator';
import { writeLeaderboardReport } from '@fe-interact-bench/reporter';
import {
  generateSolutionWithOpenAI,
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
  .option('--out <dir>', 'Optional results output directory (writes result.json)')
  .action(async (opts: { task: string; dir: string; model?: string; out?: string }) => {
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
  .option('--out <dir>', 'Directory to save results', './results')
  .action(
    async (opts: {
      model: string;
      baseUrl?: string;
      apiKey?: string;
      tasks?: string;
      concurrency: string;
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
      const outRoot = resolveUserPath(opts.out);
      const modelOutDir = path.join(outRoot, sanitizeName(opts.model));
      fs.mkdirSync(modelOutDir, { recursive: true });

      console.log(
        `Running ${targetTasks.length} task(s) for model "${opts.model}" (concurrency=${concurrency})...`,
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
            },
          });

          writeGeneratedFiles(generatedDir, gen.files);
          fs.writeFileSync(
            path.join(taskOutDir, 'raw-response.txt'),
            gen.rawResponse,
            'utf8',
          );

          console.log(`[${task.id}] Evaluating generated solution...`);
          const evalResult = await evaluateCandidate({
            taskQuery: task.id,
            candidateDir: generatedDir,
            model: opts.model,
            outputDir: taskOutDir,
            repoRoot,
          });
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
        model: opts.model,
        timestamp: new Date().toISOString(),
        baseUrl: opts.baseUrl,
        averageScore,
        tasks: taskResults,
      };

      const summaryPath = path.join(modelOutDir, 'summary.json');
      fs.writeFileSync(summaryPath, JSON.stringify(summary, null, 2), 'utf8');

      console.log(
        `\nDone! Model "${opts.model}" average score: ${averageScore.toFixed(2)} / 100`,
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

program.parseAsync(process.argv).catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
