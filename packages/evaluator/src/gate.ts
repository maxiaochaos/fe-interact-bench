import { spawn } from 'node:child_process';
import path from 'node:path';

export interface CommandRunResult {
  exitCode: number;
  output: string;
}

function runBin(
  binPath: string,
  args: string[],
  cwd: string,
  timeoutMs = 60_000,
): Promise<CommandRunResult> {
  return new Promise((resolve) => {
    const child = spawn(binPath, args, {
      cwd,
      env: { ...process.env, CI: 'true', FORCE_COLOR: '0' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let output = '';
    let settled = false;

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        child.kill('SIGKILL');
        resolve({
          exitCode: 124,
          output: `${output}\n[gate] Timed out after ${timeoutMs}ms`,
        });
      }
    }, timeoutMs);

    child.stdout.on('data', (chunk: Buffer) => {
      output += chunk.toString();
    });
    child.stderr.on('data', (chunk: Buffer) => {
      output += chunk.toString();
    });

    child.on('error', (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve({ exitCode: 1, output: `${output}\n${err.message}` });
      }
    });

    child.on('close', (code) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve({ exitCode: code ?? 1, output: output.trim() });
      }
    });
  });
}

export interface StaticGateResult {
  passed: boolean;
  tscPassed: boolean;
  buildPassed: boolean;
  tscOutput: string;
  buildOutput: string;
}

export async function runStaticGate(
  projectDir: string,
  timeoutMs = 60_000,
  softTsc = false,
): Promise<StaticGateResult> {
  const tscBin = path.join(projectDir, 'node_modules', '.bin', 'tsc');
  const viteBin = path.join(projectDir, 'node_modules', '.bin', 'vite');

  const tscRes = await runBin(tscBin, ['--noEmit'], projectDir, timeoutMs);
  const tscPassed = tscRes.exitCode === 0;
  if (!tscPassed && !softTsc) {
    return {
      passed: false,
      tscPassed: false,
      buildPassed: false,
      tscOutput: tscRes.output,
      buildOutput: 'Skipped because tsc --noEmit failed.',
    };
  }

  const buildRes = await runBin(viteBin, ['build'], projectDir, timeoutMs);
  const buildPassed = buildRes.exitCode === 0;
  return {
    passed: softTsc ? buildPassed : tscPassed && buildPassed,
    tscPassed,
    buildPassed,
    tscOutput: tscRes.output,
    buildOutput: buildRes.output,
  };
}
