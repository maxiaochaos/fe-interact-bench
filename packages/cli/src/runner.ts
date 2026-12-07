import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  evaluateTask,
  type EvaluationResult,
  type GenerationMeta,
} from '@fe-interact-bench/evaluator';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function getRepoRoot(): string {
  // packages/cli/src or packages/cli/dist -> ../../..
  let dir = path.resolve(__dirname, '..', '..', '..');
  if (fs.existsSync(path.join(dir, 'tasks')) && fs.existsSync(path.join(dir, 'templates'))) {
    return dir;
  }
  dir = process.cwd();
  while (dir !== path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, 'tasks')) && fs.existsSync(path.join(dir, 'templates'))) {
      return dir;
    }
    dir = path.dirname(dir);
  }
  throw new Error('Could not locate fe-interact-bench repository root (missing tasks/ and templates/)');
}

export function listAllTasks(repoRoot = getRepoRoot()): Array<{ id: string; dir: string }> {
  const tasksRoot = path.join(repoRoot, 'tasks');
  if (!fs.existsSync(tasksRoot)) return [];
  return fs
    .readdirSync(tasksRoot, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => ({ id: d.name, dir: path.join(tasksRoot, d.name) }))
    .sort((a, b) => a.id.localeCompare(b.id));
}

export function resolveTaskDir(
  taskQuery: string,
  repoRoot = getRepoRoot(),
): { id: string; dir: string } {
  const all = listAllTasks(repoRoot);
  const exact = all.find((t) => t.id === taskQuery);
  if (exact) return exact;

  const normalized = taskQuery.trim().padStart(2, '0');
  const byPrefix = all.find(
    (t) => t.id.startsWith(`${normalized}-`) || t.id.startsWith(taskQuery),
  );
  if (byPrefix) return byPrefix;

  throw new Error(
    `Unknown task "${taskQuery}". Available tasks: ${all.map((t) => t.id).join(', ')}`,
  );
}

function copyDirRecursive(
  src: string,
  dest: string,
  skipNames: Set<string> = new Set(),
) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (skipNames.has(entry.name)) continue;
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath, skipNames);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

export interface SandboxHandle {
  projectDir: string;
  cleanup: () => void;
}

export function prepareSandboxProject(options: {
  taskDir: string;
  candidateDir: string;
  repoRoot?: string;
}): SandboxHandle {
  const repoRoot = options.repoRoot ?? getRepoRoot();
  const templateDir = path.join(repoRoot, 'templates', 'react-vite-ts');
  const templateNodeModules = path.join(templateDir, 'node_modules');

  if (!fs.existsSync(templateNodeModules)) {
    throw new Error(
      `Template node_modules not found at ${templateNodeModules}. Run "pnpm install" first.`,
    );
  }

  const tmpRoot = path.join(repoRoot, '.bench-tmp');
  fs.mkdirSync(tmpRoot, { recursive: true });
  const runId = `${path.basename(options.taskDir)}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const projectDir = path.join(tmpRoot, runId);

  // 1. Copy base template (excluding node_modules and dist)
  copyDirRecursive(templateDir, projectDir, new Set(['node_modules', 'dist']));

  // 2. Symlink node_modules from template for instant dependency resolution
  fs.symlinkSync(
    templateNodeModules,
    path.join(projectDir, 'node_modules'),
    'dir',
  );

  // 3. Overlay task starter/ (mock-api.mjs, initial files)
  const starterDir = path.join(options.taskDir, 'starter');
  copyDirRecursive(starterDir, projectDir, new Set(['node_modules', 'dist']));

  // 4. Overlay candidate solution files
  if (!fs.existsSync(options.candidateDir)) {
    throw new Error(`Candidate directory does not exist: ${options.candidateDir}`);
  }
  const hasSrcDir = fs.existsSync(path.join(options.candidateDir, 'src'));
  if (hasSrcDir) {
    copyDirRecursive(
      options.candidateDir,
      projectDir,
      new Set(['node_modules', 'dist', 'mock-api.mjs']),
    );
  } else {
    // Allow flat directory of source files (e.g. App.tsx, index.css)
    copyDirRecursive(
      options.candidateDir,
      path.join(projectDir, 'src'),
      new Set(['node_modules', 'dist', 'mock-api.mjs']),
    );
  }

  return {
    projectDir,
    cleanup: () => {
      fs.rmSync(projectDir, { recursive: true, force: true });
    },
  };
}

export async function evaluateCandidate(options: {
  taskQuery: string;
  candidateDir: string;
  model?: string;
  outputDir?: string;
  repoRoot?: string;
  generationMeta?: GenerationMeta;
  softTsc?: boolean;
}): Promise<EvaluationResult> {
  const repoRoot = options.repoRoot ?? getRepoRoot();
  const task = resolveTaskDir(options.taskQuery, repoRoot);
  const absCandidateDir = path.resolve(options.candidateDir);

  const sandbox = prepareSandboxProject({
    taskDir: task.dir,
    candidateDir: absCandidateDir,
    repoRoot,
  });

  try {
    return await evaluateTask({
      taskDir: task.dir,
      projectDir: sandbox.projectDir,
      candidateDir: absCandidateDir,
      model: options.model,
      outputDir: options.outputDir,
      generationMeta: options.generationMeta,
      softTsc: options.softTsc,
    });
  } finally {
    sandbox.cleanup();
  }
}
