import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import type { EvaluationResult, ModelRunSummary } from '@fe-interact-bench/evaluator';
import { loadModelSummaries } from './generate.js';

// Client-side fetch interceptor injected into static GitHub Pages demo builds
// Enables 100% serverless mock APIs + live Chaos Injection (850ms out-of-order race, HTTP 500, offline)
export const CHAOS_SHIM_JS = `(() => {
  const CATALOG = [
    { id: 'react-core', title: 'react-core', category: 'UI Framework', summary: 'Declarative component library for building interactive user interfaces.' },
    { id: 'react-router-kit', title: 'react-router-kit', category: 'Routing', summary: 'Type-safe nested routing and data loaders for React applications.' },
    { id: 'react-query-lite', title: 'react-query-lite', category: 'Data Fetching', summary: 'Async state caching, deduplication, and background refetching for React.' },
    { id: 'vite-bundler', title: 'vite-bundler', category: 'Build Tool', summary: 'Instant native ESM dev server and optimized Rollup production builds.' },
    { id: 'vite-plugin-pwa', title: 'vite-plugin-pwa', category: 'Build Tool', summary: 'Zero-config service worker and offline caching plugin for Vite.' },
    { id: 'playwright-runner', title: 'playwright-runner', category: 'Testing', summary: 'Cross-browser end-to-end automation and deterministic assertions.' },
    { id: 'typescript-strict', title: 'typescript-strict', category: 'Language', summary: 'Strict static type checking presets for large TypeScript monorepos.' },
    { id: 'axe-a11y-guard', title: 'axe-a11y-guard', category: 'Accessibility', summary: 'Automated WCAG 2.1 AA auditing for modern web interfaces.' }
  ];

  let items = [
    { id: 'item-1', title: 'Design System Tokens', likes: 12, liked: false },
    { id: 'item-2', title: 'Virtual Scroll Engine', likes: 24, liked: true },
    { id: 'item-3', title: 'Accessibility Audit Guide', likes: 8, liked: false },
    { id: 'item-4', title: 'Async State Machine', likes: 15, liked: false }
  ];

  const takenUsers = new Set(['admin', 'root', 'system', 'support']);
  let msgSeq = 1;

  const chaos = {
    raceMode: false,
    force500: false,
    slowMs: 40
  };

  function jsonResp(body, status = 200) {
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  function delay(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  const origFetch = window.fetch.bind(window);
  window.fetch = async (input, init = {}) => {
    const rawUrl = typeof input === 'string' ? input : (input && input.url) || '';
    let url;
    try {
      url = new URL(rawUrl, window.location.origin);
    } catch {
      return origFetch(input, init);
    }
    if (!url.pathname.startsWith('/api/')) {
      return origFetch(input, init);
    }

    const method = ((init && init.method) || 'GET').toUpperCase();
    const signal = init && init.signal;
    const waitWithAbort = (ms) => new Promise((resolve, reject) => {
      if (signal && signal.aborted) {
        reject(new DOMException('The operation was aborted.', 'AbortError'));
        return;
      }
      const timer = setTimeout(() => {
        if (signal) signal.removeEventListener('abort', onAbort);
        resolve();
      }, ms);
      function onAbort() {
        clearTimeout(timer);
        reject(new DOMException('The operation was aborted.', 'AbortError'));
      }
      if (signal) signal.addEventListener('abort', onAbort, { once: true });
    });

    // Task 01: /api/search
    if (url.pathname === '/api/search') {
      const q = (url.searchParams.get('q') || '').trim();
      const lower = q.toLowerCase();
      let ms = chaos.slowMs;
      if (chaos.raceMode) {
        ms = lower.startsWith('react') ? 900 : 40;
      }
      await waitWithAbort(ms);
      if (chaos.force500) return jsonResp({ error: 'Injected HTTP 500' }, 500);
      const matched = lower
        ? CATALOG.filter((i) => i.title.toLowerCase().includes(lower) || i.category.toLowerCase().includes(lower) || i.summary.toLowerCase().includes(lower))
        : [];
      return jsonResp({ query: q, items: matched }, 200);
    }

    // Task 03: /api/items
    if (url.pathname === '/api/items' && method === 'GET') {
      await waitWithAbort(30);
      return jsonResp({ items: items.map((x) => ({ ...x })) }, 200);
    }
    const likeMatch = url.pathname.match(/^\\/api\\/items\\/([^/]+)\\/like$/);
    if (likeMatch && method === 'POST') {
      await waitWithAbort(chaos.force500 ? 350 : 60);
      if (chaos.force500) return jsonResp({ error: 'Injected HTTP 500' }, 500);
      const body = init.body ? JSON.parse(String(init.body)) : {};
      const target = items.find((i) => i.id === likeMatch[1]);
      if (!target) return jsonResp({ error: 'Not found' }, 404);
      const nextLiked = Boolean(body.liked);
      if (nextLiked !== target.liked) {
        target.liked = nextLiked;
        target.likes += nextLiked ? 1 : -1;
      }
      return jsonResp({ id: target.id, liked: target.liked, likes: target.likes }, 200);
    }
    const itemMatch = url.pathname.match(/^\\/api\\/items\\/([^/]+)$/);
    if (itemMatch && method === 'PATCH') {
      await waitWithAbort(chaos.force500 ? 350 : 60);
      if (chaos.force500) return jsonResp({ error: 'Injected HTTP 500' }, 500);
      const body = init.body ? JSON.parse(String(init.body)) : {};
      const target = items.find((i) => i.id === itemMatch[1]);
      if (!target) return jsonResp({ error: 'Not found' }, 404);
      if (typeof body.title === 'string' && body.title.trim()) target.title = body.title.trim();
      return jsonResp({ id: target.id, title: target.title }, 200);
    }
    if (itemMatch && method === 'DELETE') {
      await waitWithAbort(chaos.force500 ? 350 : 60);
      if (chaos.force500) return jsonResp({ error: 'Injected HTTP 500' }, 500);
      items = items.filter((i) => i.id !== itemMatch[1]);
      return jsonResp({ id: itemMatch[1], deleted: true }, 200);
    }

    // Task 07: /api/check-username
    if (url.pathname === '/api/check-username') {
      const u = (url.searchParams.get('u') || '').trim().toLowerCase();
      await waitWithAbort(80);
      return jsonResp({ username: u, available: !takenUsers.has(u) }, 200);
    }

    // Task 09: /api/messages
    if (url.pathname === '/api/messages' && method === 'POST') {
      await waitWithAbort(chaos.force500 ? 250 : 120);
      if (chaos.force500) return jsonResp({ error: 'Injected HTTP 500' }, 500);
      const body = init.body ? JSON.parse(String(init.body)) : {};
      return jsonResp({ id: 'srv-' + (msgSeq++), clientId: body.clientId || '', text: body.text || '' }, 201);
    }

    return origFetch(input, init);
  };

  function setNativeValue(el, value) {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    if (setter) setter.call(el, value);
    else el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  window.addEventListener('message', async (ev) => {
    const msg = ev.data;
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'BENCH_CHAOS_CONFIG') {
      if (typeof msg.raceMode === 'boolean') chaos.raceMode = msg.raceMode;
      if (typeof msg.force500 === 'boolean') chaos.force500 = msg.force500;
    } else if (msg.type === 'BENCH_RUN_RACE_DEMO') {
      chaos.raceMode = true;
      const input = document.querySelector('input[type="search"], input[type="text"]');
      if (!input) return;
      input.focus();
      setNativeValue(input, 'react');
      await delay(130);
      setNativeValue(input, 'vite');
    } else if (msg.type === 'BENCH_SCROLL_BOTTOM') {
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' });
    } else if (msg.type === 'BENCH_SCROLL_TOP') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  });
})();
`;

function sanitizeSlug(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]+/g, '_');
}

function copyDirSync(src: string, dest: string, skip = new Set<string>()) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (skip.has(entry.name)) continue;
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDirSync(s, d, skip);
    else if (entry.isFile()) fs.copyFileSync(s, d);
  }
}

function buildStaticDemoBundle(options: {
  repoRoot: string;
  taskDir: string;
  candidateDir: string;
  outDemoDir: string;
}): boolean {
  const { repoRoot, taskDir, candidateDir, outDemoDir } = options;
  const templateDir = path.join(repoRoot, 'templates', 'react-vite-ts');
  const templateNodeModules = path.join(templateDir, 'node_modules');
  if (!fs.existsSync(templateNodeModules) || !fs.existsSync(candidateDir)) {
    return false;
  }

  const tmpRoot = path.join(repoRoot, '.bench-tmp');
  fs.mkdirSync(tmpRoot, { recursive: true });
  const workDir = path.join(
    tmpRoot,
    `theater-${path.basename(taskDir)}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  );

  try {
    copyDirSync(templateDir, workDir, new Set(['node_modules', 'dist']));
    fs.symlinkSync(templateNodeModules, path.join(workDir, 'node_modules'), 'dir');
    copyDirSync(path.join(taskDir, 'starter'), workDir, new Set(['node_modules', 'dist']));
    const hasSrc = fs.existsSync(path.join(candidateDir, 'src'));
    copyDirSync(
      candidateDir,
      hasSrc ? workDir : path.join(workDir, 'src'),
      new Set(['node_modules', 'dist', 'mock-api.mjs']),
    );

    const viteBin = path.join(workDir, 'node_modules', '.bin', 'vite');
    const res = spawnSync(viteBin, ['build', '--base=./'], {
      cwd: workDir,
      env: { ...process.env, CI: 'true', FORCE_COLOR: '0' },
      stdio: 'pipe',
      timeout: 45_000,
    });
    if (res.status !== 0) return false;

    const distDir = path.join(workDir, 'dist');
    if (!fs.existsSync(distDir)) return false;

    fs.rmSync(outDemoDir, { recursive: true, force: true });
    copyDirSync(distDir, outDemoDir);
    fs.writeFileSync(path.join(outDemoDir, '__bench_chaos_shim.js'), CHAOS_SHIM_JS, 'utf8');

    const indexPath = path.join(outDemoDir, 'index.html');
    if (fs.existsSync(indexPath)) {
      let html = fs.readFileSync(indexPath, 'utf8');
      html = html.replace(
        '<head>',
        '<head>\n    <script src="./__bench_chaos_shim.js"></script>',
      );
      fs.writeFileSync(indexPath, html, 'utf8');
    }
    return true;
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}

export interface TheaterPayloadTask {
  taskId: string;
  taskTitle: string;
  finalScore: number;
  l1Gate: 0 | 1;
  tscPassed: boolean;
  buildPassed: boolean;
  tscOutput: string;
  l2Score: number;
  l2Passed: number;
  l2Total: number;
  l2Cases: Array<{ title: string; passed: boolean; error?: string }>;
  l3Score: number;
  l3Viewports: Array<{
    name: string;
    width: number;
    height: number;
    score: number;
    scrollWidth: number;
    innerWidth: number;
    violations: Array<{ type: string; message: string }>;
    screenshotDataUri?: string;
  }>;
  l4Score: number;
  l4Violations: Array<{ id: string; impact: string; help: string; nodes: number }>;
  runtimeErrors: Array<{ source: string; phase: string; message: string }>;
  demoUrl?: string;
}

export interface TheaterPayloadModel {
  model: string;
  slug: string;
  averageScore: number;
  l1PassRate: number;
  l2Avg: number;
  l3Avg: number;
  l4Avg: number;
  tasks: Record<string, TheaterPayloadTask>;
}

function safeJsonForScript(obj: unknown): string {
  return JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function generateFailureTheaterSite(options: {
  repoRoot: string;
  resultsDir: string;
  outDir: string;
}): { modelsCount: number; demosBuilt: number; outHtml: string } {
  const { repoRoot, resultsDir, outDir } = options;
  const rawSummaries = loadModelSummaries(resultsDir);

  // Deduplicate by model name keeping latest timestamp
  const latestMap = new Map<string, ModelRunSummary>();
  for (const s of rawSummaries) {
    const prev = latestMap.get(s.model);
    if (!prev || Date.parse(s.timestamp) >= Date.parse(prev.timestamp)) {
      latestMap.set(s.model, s);
    }
  }

  const summaries = Array.from(latestMap.values()).sort(
    (a, b) => b.averageScore - a.averageScore || a.model.localeCompare(b.model),
  );

  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, '.nojekyll'), '', 'utf8');

  let demosBuilt = 0;
  const allTaskIds = Array.from(
    new Set(summaries.flatMap((s) => s.tasks.map((t) => t.taskId))),
  ).sort();

  const taskTitleMap: Record<string, string> = {};
  const payloadModels: TheaterPayloadModel[] = [];

  for (const s of summaries) {
    const slug = sanitizeSlug(s.model);
    const count = s.tasks.length || 1;
    const taskMap: Record<string, TheaterPayloadTask> = {};

    for (const t of s.tasks) {
      taskTitleMap[t.taskId] = t.taskTitle;
      let demoUrl: string | undefined;

      if (t.l1.buildPassed && t.candidateDir && fs.existsSync(t.candidateDir)) {
        const taskDir = path.join(repoRoot, 'tasks', t.taskId);
        const demoRel = `demos/${slug}/${t.taskId}`;
        const demoAbs = path.join(outDir, demoRel);
        if (
          fs.existsSync(taskDir) &&
          buildStaticDemoBundle({
            repoRoot,
            taskDir,
            candidateDir: t.candidateDir,
            outDemoDir: demoAbs,
          })
        ) {
          demoUrl = `./${demoRel}/index.html`;
          demosBuilt++;
        }
      }

      taskMap[t.taskId] = {
        taskId: t.taskId,
        taskTitle: t.taskTitle,
        finalScore: t.finalScore,
        l1Gate: t.l1Gate,
        tscPassed: t.l1.tscPassed,
        buildPassed: t.l1.buildPassed,
        tscOutput: (t.l1.tscOutput || '').slice(0, 1800),
        l2Score: t.l2.score,
        l2Passed: t.l2.passedAssertions,
        l2Total: t.l2.totalAssertions,
        l2Cases: t.l2.cases.map((c) => ({
          title: c.title,
          passed: c.passed,
          error: c.error ? c.error.slice(0, 500) : undefined,
        })),
        l3Score: t.l3.score,
        l3Viewports: t.l3.viewports.map((v) => ({
          name: v.viewport.name,
          width: v.viewport.width,
          height: v.viewport.height,
          score: v.score,
          scrollWidth: v.scrollWidth,
          innerWidth: v.innerWidth,
          violations: v.violations.map((x) => ({ type: x.type, message: x.message })),
          screenshotDataUri: v.screenshotBase64
            ? `data:image/png;base64,${v.screenshotBase64}`
            : undefined,
        })),
        l4Score: t.l4.score,
        l4Violations: t.l4.violations.map((v) => ({
          id: v.id,
          impact: v.impact,
          help: v.help,
          nodes: v.nodes,
        })),
        runtimeErrors: t.l1.runtimeErrors.map((e) => ({
          source: e.source,
          phase: e.phase,
          message: e.message.slice(0, 400),
        })),
        demoUrl,
      };
    }

    payloadModels.push({
      model: s.model,
      slug,
      averageScore: s.averageScore,
      l1PassRate: Number(
        ((s.tasks.filter((t) => t.l1Gate === 1).length / count) * 100).toFixed(1),
      ),
      l2Avg: Number(
        (s.tasks.reduce((a, t) => a + t.l2.score, 0) / count).toFixed(1),
      ),
      l3Avg: Number(
        (s.tasks.reduce((a, t) => a + t.l3.score, 0) / count).toFixed(1),
      ),
      l4Avg: Number(
        (s.tasks.reduce((a, t) => a + t.l4.score, 0) / count).toFixed(1),
      ),
      tasks: taskMap,
    });
  }

  const payload = {
    generatedAt: new Date().toISOString(),
    taskIds: allTaskIds,
    taskTitles: taskTitleMap,
    models: payloadModels,
  };

  const html = buildTheaterHtml(safeJsonForScript(payload));
  const outHtml = path.join(outDir, 'index.html');
  fs.writeFileSync(outHtml, html, 'utf8');

  return { modelsCount: payloadModels.length, demosBuilt, outHtml };
}

function buildTheaterHtml(serializedPayload: string): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>fe-interact-bench — Live LLM Frontend Failure Theater</title>
  <style>
    :root {
      --bg: #090d16;
      --surface: #111827;
      --surface-2: #1a2335;
      --border: #263248;
      --text: #f8fafc;
      --muted: #94a3b8;
      --green: #10b981;
      --amber: #f59e0b;
      --red: #ef4444;
      --blue: #3b82f6;
      --purple: #8b5cf6;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
    }
    .wrap { max-width: 1380px; margin: 0 auto; padding: 2rem 1.25rem 5rem; }
    .hero {
      padding: 2rem;
      border-radius: 16px;
      background: radial-gradient(circle at top right, rgba(239,68,68,0.16), transparent 45%),
                  radial-gradient(circle at bottom left, rgba(59,130,246,0.16), transparent 45%),
                  var(--surface);
      border: 1px solid var(--border);
      margin-bottom: 1.75rem;
    }
    .pill-row { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 0.75rem; }
    .pill {
      font-size: 0.76rem; font-weight: 700; padding: 0.22rem 0.65rem; border-radius: 999px;
      background: rgba(59,130,246,0.15); color: #93c5fd; border: 1px solid rgba(59,130,246,0.3);
    }
    .pill-red { background: rgba(239,68,68,0.16); color: #fca5a5; border-color: rgba(239,68,68,0.35); }
    h1 { margin: 0 0 0.5rem; font-size: clamp(1.5rem, 3vw, 2.35rem); letter-spacing: -0.025em; }
    .lead { margin: 0; color: #cbd5e1; max-width: 78ch; font-size: 1rem; }
    .formula-note {
      margin-top: 0.9rem; font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 0.82rem; color: var(--muted);
    }
    h2 { margin: 2rem 0 0.85rem; font-size: 1.25rem; display: flex; align-items: center; gap: 0.5rem; }
    .card { background: var(--surface); border: 1px solid var(--border); border-radius: 14px; overflow: hidden; }
    .theater-controls {
      padding: 1rem 1.25rem;
      background: var(--surface-2);
      border-bottom: 1px solid var(--border);
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem;
      align-items: center;
      justify-content: space-between;
    }
    .ctrl-group { display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; }
    label.ctrl-label { font-size: 0.8rem; color: var(--muted); font-weight: 600; }
    select, .btn {
      font: inherit; font-size: 0.86rem; border-radius: 8px; padding: 0.48rem 0.8rem;
      border: 1px solid var(--border); background: #0b1120; color: var(--text); cursor: pointer;
    }
    .btn { font-weight: 600; transition: transform 0.1s, background 0.15s; }
    .btn:hover { background: #1e293b; }
    .btn-chaos {
      background: linear-gradient(135deg, #dc2626, #b91c1c);
      border-color: #ef4444; color: #fff;
    }
    .btn-chaos:hover { background: #ef4444; }
    .btn-chaos.active { box-shadow: 0 0 0 2px rgba(239,68,68,0.45); }
    .btn-active { background: #1d4ed8; border-color: #3b82f6; color: #fff; }
    .stage-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 1rem;
      padding: 1rem 1.25rem 1.25rem;
    }
    @media (max-width: 980px) {
      .stage-grid { grid-template-columns: minmax(0, 1fr); }
    }
    .pane {
      background: #0b1120;
      border: 1px solid var(--border);
      border-radius: 12px;
      overflow: hidden;
      display: flex;
      flex-direction: column;
    }
    .pane-head {
      padding: 0.7rem 1rem;
      border-bottom: 1px solid var(--border);
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 0.5rem;
      background: rgba(17,24,39,0.85);
    }
    .pane-title { font-weight: 700; font-size: 0.95rem; }
    .score-pill {
      padding: 0.16rem 0.55rem; border-radius: 999px; font-weight: 700; font-size: 0.8rem;
    }
    .s-high { background: rgba(16,185,129,0.18); color: #34d399; }
    .s-mid { background: rgba(245,158,11,0.18); color: #fbbf24; }
    .s-low { background: rgba(239,68,68,0.2); color: #f87171; }
    .iframe-host {
      display: flex;
      justify-content: center;
      align-items: flex-start;
      background: #050811;
      padding: 0.75rem;
      min-height: 460px;
      overflow: auto;
    }
    .demo-frame {
      background: #ffffff;
      border: 2px solid #334155;
      border-radius: 10px;
      width: 100%;
      height: 460px;
      transition: width 0.25s ease;
    }
    .demo-frame.mobile-frame {
      width: 375px;
      height: 540px;
      border-width: 6px;
      border-color: #475569;
      border-radius: 20px;
    }
    .empty-frame {
      padding: 2rem; color: #fca5a5; font-size: 0.88rem; width: 100%;
    }
    .empty-frame pre {
      background: #020617; padding: 0.85rem; border-radius: 8px; overflow-x: auto;
      white-space: pre-wrap; color: #fecaca; font-size: 0.78rem;
    }
    .pane-forensics {
      padding: 0.75rem 1rem;
      border-top: 1px solid var(--border);
      font-size: 0.84rem;
    }
    .chip-row { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-bottom: 0.5rem; }
    .chip {
      font-size: 0.75rem; padding: 0.15rem 0.5rem; border-radius: 6px;
      background: var(--surface-2); border: 1px solid var(--border); color: #cbd5e1;
    }
    .table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
    th, td { padding: 0.75rem 0.95rem; text-align: left; border-bottom: 1px solid var(--border); }
    th { background: rgba(15,23,42,0.7); color: var(--muted); font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.04em; }
    tr:last-child td { border-bottom: none; }
    .bar-wrap { display: flex; align-items: center; gap: 0.65rem; min-width: 165px; }
    .bar-bg { flex: 1; height: 8px; background: #0b1120; border-radius: 999px; overflow: hidden; }
    .bar-fg { height: 100%; border-radius: 999px; }
    .bar-fg.s-high { background: var(--green); }
    .bar-fg.s-mid { background: var(--amber); }
    .bar-fg.s-low { background: var(--red); }
    .matrix-cell-btn {
      width: 100%; min-width: 82px; padding: 0.42rem 0.55rem; border-radius: 8px;
      border: 1px solid var(--border); cursor: pointer; font: inherit; font-weight: 700;
      display: flex; flex-direction: column; align-items: center; gap: 0.1rem;
    }
    .matrix-cell-btn:hover { border-color: var(--blue); transform: translateY(-1px); }
    .m-sub { font-size: 0.7rem; font-weight: 500; opacity: 0.85; }
    .forensics-panel {
      margin-top: 1.25rem; padding: 1.25rem;
      background: var(--surface); border: 1px solid var(--blue); border-radius: 14px;
    }
    .shot-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 1rem; margin-top: 0.75rem; }
    .shot-card { background: #0b1120; border: 1px solid var(--border); border-radius: 10px; padding: 0.75rem; }
    .shot-card img { width: 100%; border-radius: 6px; border: 1px solid var(--red); margin-top: 0.5rem; display: block; }
    .case-ul { list-style: none; padding: 0; margin: 0.5rem 0 0; display: grid; gap: 0.4rem; }
    .case-ul li { padding: 0.45rem 0.65rem; border-radius: 6px; background: #0b1120; border: 1px solid var(--border); font-size: 0.84rem; }
    .tag-pass { color: #34d399; font-weight: 700; margin-right: 0.45rem; }
    .tag-fail { color: #f87171; font-weight: 700; margin-right: 0.45rem; }
    .muted { color: var(--muted); }
  </style>
</head>
<body>
  <div class="wrap">
    <section class="hero">
      <div class="pill-row">
        <span class="pill">fe-interact-bench</span>
        <span class="pill pill-red">Live Failure Theater</span>
        <span class="pill">0 Human Judges · Deterministic Playwright + DOM Geometry + WCAG 2.1 AA</span>
      </div>
      <h1>Every LLM Can Draw a Pretty Landing Page.<br/>Watch Where They Break in Real Production Frontend.</h1>
      <p class="lead">
        Pick any model &amp; task below, then hit the red <strong>Chaos Injection</strong> buttons to trigger 850ms out-of-order network races, HTTP 500 rollbacks, or 375px mobile viewports directly inside live sandboxed builds.
      </p>
      <div class="formula-note">
        Score = L1_BuildGate × L2_Functional × (0.55 + 0.25·L3_Geometry + 0.20·L4_WCAG) × RuntimePenalty × TscPenalty
      </div>
    </section>

    <h2>🎬 Interactive Side-by-Side Failure Theater</h2>
    <div class="card">
      <div class="theater-controls">
        <div class="ctrl-group">
          <label class="ctrl-label" for="sel-task">Task</label>
          <select id="sel-task"></select>

          <label class="ctrl-label" for="sel-left">Left</label>
          <select id="sel-left"></select>

          <label class="ctrl-label" for="sel-right">Right</label>
          <select id="sel-right"></select>
        </div>

        <div class="ctrl-group">
          <button type="button" id="btn-desktop" class="btn btn-active">🖥 Desktop</button>
          <button type="button" id="btn-mobile" class="btn">📱 375px Mobile</button>
          <button type="button" id="btn-race" class="btn btn-chaos">💥 Inject 850ms Race</button>
          <button type="button" id="btn-500" class="btn btn-chaos">💥 Force HTTP 500: OFF</button>
          <button type="button" id="btn-bottom" class="btn">⬇ Scroll Bottom</button>
        </div>
      </div>

      <div class="stage-grid">
        <div class="pane" id="pane-left"></div>
        <div class="pane" id="pane-right"></div>
      </div>
    </div>

    <h2>🏆 Model Leaderboard</h2>
    <div class="card table-wrap">
      <table>
        <thead>
          <tr>
            <th>Rank</th>
            <th>Model</th>
            <th>Avg Score</th>
            <th>L1 Build</th>
            <th>L2 Functional</th>
            <th>L3 Geometry</th>
            <th>L4 WCAG AA</th>
          </tr>
        </thead>
        <tbody id="leaderboard-body"></tbody>
      </table>
    </div>

    <h2>🔍 Task Score Matrix <span class="muted" style="font-size:0.85rem;font-weight:400">(click any cell to inspect in Theater + Forensic Screenshots)</span></h2>
    <div class="card table-wrap">
      <table>
        <thead id="matrix-head"></thead>
        <tbody id="matrix-body"></tbody>
      </table>
    </div>

    <section id="forensics-drawer" class="forensics-panel" hidden></section>
  </div>

  <script id="bench-data" type="application/json">${serializedPayload}</script>
  <script>
    (function () {
      var DATA = JSON.parse(document.getElementById('bench-data').textContent);
      var state = {
        taskId: DATA.taskIds[0] || '',
        leftModel: (DATA.models[0] && DATA.models[0].model) || '',
        rightModel: (DATA.models[1] && DATA.models[1].model) || (DATA.models[0] && DATA.models[0].model) || '',
        mobile: false,
        force500: false
      };

      // Default right pane to a failing/lower-scoring model if available for instant contrast
      for (var i = DATA.models.length - 1; i >= 0; i--) {
        if (DATA.models[i].tasks[state.taskId] && DATA.models[i].tasks[state.taskId].demoUrl && DATA.models[i].model !== state.leftModel) {
          state.rightModel = DATA.models[i].model;
          break;
        }
      }

      function esc(str) {
        return String(str == null ? '' : str)
          .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
      }

      function scoreCls(s) {
        if (s >= 85) return 's-high';
        if (s >= 40) return 's-mid';
        return 's-low';
      }

      function getModel(name) {
        return DATA.models.find(function (m) { return m.model === name; }) || DATA.models[0];
      }

      function initSelectors() {
        var selTask = document.getElementById('sel-task');
        var selLeft = document.getElementById('sel-left');
        var selRight = document.getElementById('sel-right');

        selTask.innerHTML = DATA.taskIds.map(function (id) {
          return '<option value="' + esc(id) + '">' + esc(id + ' — ' + (DATA.taskTitles[id] || id)) + '</option>';
        }).join('');
        selTask.value = state.taskId;

        var modelOpts = DATA.models.map(function (m) {
          return '<option value="' + esc(m.model) + '">' + esc(m.model + ' (' + m.averageScore.toFixed(1) + ')') + '</option>';
        }).join('');
        selLeft.innerHTML = modelOpts;
        selRight.innerHTML = modelOpts;
        selLeft.value = state.leftModel;
        selRight.value = state.rightModel;

        selTask.onchange = function () { state.taskId = selTask.value; renderStage(); };
        selLeft.onchange = function () { state.leftModel = selLeft.value; renderStage(); };
        selRight.onchange = function () { state.rightModel = selRight.value; renderStage(); };

        document.getElementById('btn-desktop').onclick = function () {
          state.mobile = false;
          document.getElementById('btn-desktop').classList.add('btn-active');
          document.getElementById('btn-mobile').classList.remove('btn-active');
          updateFramesViewport();
        };
        document.getElementById('btn-mobile').onclick = function () {
          state.mobile = true;
          document.getElementById('btn-mobile').classList.add('btn-active');
          document.getElementById('btn-desktop').classList.remove('btn-active');
          updateFramesViewport();
        };
        document.getElementById('btn-race').onclick = function () {
          postToFrames({ type: 'BENCH_RUN_RACE_DEMO' });
        };
        document.getElementById('btn-500').onclick = function () {
          state.force500 = !state.force500;
          var btn = document.getElementById('btn-500');
          btn.textContent = '💥 Force HTTP 500: ' + (state.force500 ? 'ON' : 'OFF');
          btn.classList.toggle('active', state.force500);
          postToFrames({ type: 'BENCH_CHAOS_CONFIG', force500: state.force500 });
        };
        document.getElementById('btn-bottom').onclick = function () {
          postToFrames({ type: 'BENCH_SCROLL_BOTTOM' });
        };
      }

      function postToFrames(payload) {
        document.querySelectorAll('.demo-frame').forEach(function (f) {
          try { f.contentWindow.postMessage(payload, '*'); } catch (e) {}
        });
      }

      function updateFramesViewport() {
        document.querySelectorAll('.demo-frame').forEach(function (f) {
          f.classList.toggle('mobile-frame', state.mobile);
        });
      }

      function renderPane(elId, modelName) {
        var host = document.getElementById(elId);
        var m = getModel(modelName);
        var t = m && m.tasks[state.taskId];
        if (!m || !t) {
          host.innerHTML = '<div class="pane-head"><span class="pane-title">' + esc(modelName) + '</span><span class="muted">Not evaluated on this task</span></div><div class="empty-frame">No evaluation data for this task.</div>';
          return;
        }
        var cls = scoreCls(t.finalScore);
        var bodyHtml = t.demoUrl
          ? '<div class="iframe-host"><iframe class="demo-frame ' + (state.mobile ? 'mobile-frame' : '') + '" src="' + esc(t.demoUrl) + '" sandbox="allow-scripts allow-same-origin allow-forms"></iframe></div>'
          : '<div class="empty-frame"><strong>L1 Build Failed (cannot render live demo)</strong><pre>' + esc(t.tscOutput || 'Build failed.') + '</pre></div>';

        var failedCases = t.l2Cases.filter(function (c) { return !c.passed; });
        var geoErrs = t.l3Viewports.reduce(function (acc, v) { return acc + v.violations.length; }, 0);

        host.innerHTML =
          '<div class="pane-head">' +
            '<span class="pane-title">' + esc(m.model) + '</span>' +
            '<span class="score-pill ' + cls + '">' + t.finalScore.toFixed(1) + ' / 100</span>' +
          '</div>' +
          bodyHtml +
          '<div class="pane-forensics">' +
            '<div class="chip-row">' +
              '<span class="chip">L2: ' + t.l2Passed + '/' + t.l2Total + ' (' + t.l2Score + ')</span>' +
              '<span class="chip">L3 Geom: ' + t.l3Score + ' (' + geoErrs + ' issues)</span>' +
              '<span class="chip">L4 WCAG: ' + t.l4Score + '</span>' +
              '<span class="chip">tsc: ' + (t.tscPassed ? 'OK' : 'FAIL -15%') + '</span>' +
              '<span class="chip">Runtime Errs: ' + t.runtimeErrors.length + '</span>' +
            '</div>' +
            (failedCases.length
              ? '<div class="muted">Failed: ' + esc(failedCases.map(function (c) { return c.title.split(' > ').pop(); }).join(' · ')) + '</div>'
              : '<div style="color:#34d399;font-weight:600">All functional assertions passed.</div>') +
          '</div>';
      }

      function renderStage() {
        renderPane('pane-left', state.leftModel);
        renderPane('pane-right', state.rightModel);
      }

      function showForensics(modelName, taskId) {
        state.taskId = taskId;
        state.rightModel = modelName;
        document.getElementById('sel-task').value = taskId;
        document.getElementById('sel-right').value = modelName;
        renderStage();

        var m = getModel(modelName);
        var t = m && m.tasks[taskId];
        var drawer = document.getElementById('forensics-drawer');
        if (!t) { drawer.hidden = true; return; }

        var casesHtml = t.l2Cases.map(function (c) {
          return '<li><span class="' + (c.passed ? 'tag-pass' : 'tag-fail') + '">' + (c.passed ? 'PASS' : 'FAIL') + '</span>' + esc(c.title) +
            (c.error ? '<pre style="margin:0.4rem 0 0;color:#fca5a5;font-size:0.76rem;white-space:pre-wrap">' + esc(c.error) + '</pre>' : '') + '</li>';
        }).join('');

        var shotsHtml = t.l3Viewports.map(function (v) {
          return '<div class="shot-card"><strong>' + esc(v.name) + ' (' + v.width + '×' + v.height + ') — Score ' + v.score + '</strong>' +
            '<div class="muted" style="font-size:0.78rem">scrollWidth=' + v.scrollWidth + 'px / innerWidth=' + v.innerWidth + 'px</div>' +
            (v.violations.length
              ? '<ul style="margin:0.4rem 0 0;padding-left:1.1rem;color:#fecaca;font-size:0.8rem">' + v.violations.map(function (x) { return '<li>[' + esc(x.type) + '] ' + esc(x.message) + '</li>'; }).join('') + '</ul>'
              : '<div style="color:#34d399;font-size:0.8rem;margin-top:0.35rem">No geometry violations.</div>') +
            (v.screenshotDataUri ? '<img src="' + v.screenshotDataUri + '" alt="Red-box geometry failure screenshot" />' : '') +
          '</div>';
        }).join('');

        drawer.innerHTML =
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:1rem">' +
            '<div><h3 style="margin:0">' + esc(modelName) + ' — ' + esc(taskId) + '</h3>' +
            '<div class="muted" style="font-size:0.85rem">Final: ' + t.finalScore.toFixed(2) + ' · L2: ' + t.l2Score + ' · L3: ' + t.l3Score + ' · L4: ' + t.l4Score + '</div></div>' +
            '<button type="button" class="btn" onclick="document.getElementById(\\'forensics-drawer\\').hidden=true">Close</button>' +
          '</div>' +
          (t.l2Cases.length ? '<h4 style="margin:1rem 0 0.4rem">L2 Functional Assertions</h4><ul class="case-ul">' + casesHtml + '</ul>' : '') +
          (t.l3Viewports.length ? '<h4 style="margin:1rem 0 0.4rem">L3 DOM Geometry &amp; Red-Box Screenshots</h4><div class="shot-grid">' + shotsHtml + '</div>' : '');

        drawer.hidden = false;
        drawer.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }

      function renderTables() {
        var lb = document.getElementById('leaderboard-body');
        lb.innerHTML = DATA.models.map(function (m, idx) {
          var cls = scoreCls(m.averageScore);
          return '<tr>' +
            '<td><strong>#' + (idx + 1) + '</strong></td>' +
            '<td><strong>' + esc(m.model) + '</strong></td>' +
            '<td><div class="bar-wrap"><span class="score-pill ' + cls + '">' + m.averageScore.toFixed(1) + '</span>' +
              '<div class="bar-bg"><div class="bar-fg ' + cls + '" style="width:' + Math.min(100, Math.max(0, m.averageScore)) + '%"></div></div></div></td>' +
            '<td>' + m.l1PassRate + '%</td>' +
            '<td>' + m.l2Avg + '</td>' +
            '<td>' + m.l3Avg + '</td>' +
            '<td>' + m.l4Avg + '</td>' +
          '</tr>';
        }).join('');

        document.getElementById('matrix-head').innerHTML =
          '<tr><th>Model</th>' + DATA.taskIds.map(function (id) {
            return '<th title="' + esc(DATA.taskTitles[id] || id) + '">' + esc(id.slice(0, 2)) + '</th>';
          }).join('') + '</tr>';

        var mb = document.getElementById('matrix-body');
        mb.innerHTML = DATA.models.map(function (m) {
          var cells = DATA.taskIds.map(function (id) {
            var t = m.tasks[id];
            if (!t) return '<td class="muted" style="text-align:center">—</td>';
            var cls = scoreCls(t.finalScore);
            return '<td><button type="button" class="matrix-cell-btn ' + cls + '" data-m="' + esc(m.model) + '" data-t="' + esc(id) + '">' +
              '<span>' + t.finalScore.toFixed(1) + '</span>' +
              '<span class="m-sub">' + t.l2Passed + '/' + t.l2Total + '</span>' +
            '</button></td>';
          }).join('');
          return '<tr><td><strong>' + esc(m.model) + '</strong></td>' + cells + '</tr>';
        }).join('');

        mb.querySelectorAll('.matrix-cell-btn').forEach(function (btn) {
          btn.onclick = function () {
            showForensics(btn.getAttribute('data-m'), btn.getAttribute('data-t'));
          };
        });
      }

      initSelectors();
      renderStage();
      renderTables();
    })();
  </script>
</body>
</html>`;
}
