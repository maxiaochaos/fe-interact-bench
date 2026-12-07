import fs from 'node:fs';
import path from 'node:path';
import type { EvaluationResult, ModelRunSummary } from '@fe-interact-bench/evaluator';

const HTML_ESCAPE_MAP: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
  '`': '&#96;',
};

function escapeHtml(str: string): string {
  if (typeof str !== 'string') return '';
  return str
    .replace(/\u0000/g, '')
    .replace(/[&<>"'`]/g, (ch) => HTML_ESCAPE_MAP[ch] ?? ch);
}

export function loadModelSummaries(resultsDir: string): ModelRunSummary[] {
  if (!fs.existsSync(resultsDir)) {
    return [];
  }

  const summaries: ModelRunSummary[] = [];
  const entries = fs.readdirSync(resultsDir, { withFileTypes: true });

  // Support both:
  // 1) results/<model-run>.json (ModelRunSummary)
  // 2) results/<model-name>/summary.json (ModelRunSummary)
  // 3) results/<model-name>/<task-id>/result.json (EvaluationResult[])
  for (const entry of entries) {
    const fullPath = path.join(resultsDir, entry.name);
    if (entry.isFile() && entry.name.endsWith('.json')) {
      try {
        const parsed = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
        if (parsed && Array.isArray(parsed.tasks) && typeof parsed.model === 'string') {
          summaries.push(parsed as ModelRunSummary);
        } else if (parsed && typeof parsed.taskId === 'string') {
          const single = parsed as EvaluationResult;
          summaries.push({
            model: single.model || path.basename(entry.name, '.json'),
            timestamp: single.timestamp,
            averageScore: single.finalScore,
            tasks: [single],
          });
        }
      } catch {
        // skip unreadable JSON
      }
    } else if (entry.isDirectory()) {
      const summaryFile = path.join(fullPath, 'summary.json');
      if (fs.existsSync(summaryFile)) {
        try {
          const parsed = JSON.parse(
            fs.readFileSync(summaryFile, 'utf8'),
          ) as ModelRunSummary;
          if (Array.isArray(parsed.tasks)) {
            summaries.push(parsed);
            continue;
          }
        } catch {
          // fallback to scanning task subdirs
        }
      }

      const taskResults: EvaluationResult[] = [];
      for (const sub of fs.readdirSync(fullPath, { withFileTypes: true })) {
        if (!sub.isDirectory()) continue;
        const resultFile = path.join(fullPath, sub.name, 'result.json');
        if (fs.existsSync(resultFile)) {
          try {
            taskResults.push(
              JSON.parse(fs.readFileSync(resultFile, 'utf8')) as EvaluationResult,
            );
          } catch {
            // skip
          }
        }
      }

      if (taskResults.length > 0) {
        const avg = Number(
          (
            taskResults.reduce((acc, r) => acc + r.finalScore, 0) /
            taskResults.length
          ).toFixed(2),
        );
        summaries.push({
          model: taskResults[0].model || entry.name,
          timestamp: taskResults[0].timestamp,
          averageScore: avg,
          tasks: taskResults.sort((a, b) => a.taskId.localeCompare(b.taskId)),
        });
      }
    }
  }

  return summaries.sort((a, b) => b.averageScore - a.averageScore);
}

function scoreColorClass(score: number): string {
  if (score >= 90) return 'score-high';
  if (score >= 60) return 'score-mid';
  return 'score-low';
}

export function generateLeaderboardHtml(summaries: ModelRunSummary[]): string {
  // Deduplicate repeated runs of the same model keeping latest timestamp
  const latestByModel = new Map<string, ModelRunSummary>();
  for (const s of summaries) {
    const prev = latestByModel.get(s.model);
    if (!prev || Date.parse(s.timestamp) >= Date.parse(prev.timestamp)) {
      latestByModel.set(s.model, s);
    }
  }
  const avgL2 = (s: ModelRunSummary) =>
    s.tasks.length
      ? s.tasks.reduce((a, t) => a + t.l2.score, 0) / s.tasks.length
      : 0;
  const totalErrs = (s: ModelRunSummary) =>
    s.tasks.reduce((a, t) => a + t.l1.runtimeErrors.length, 0);

  const sorted = Array.from(latestByModel.values()).sort(
    (a, b) =>
      b.averageScore - a.averageScore ||
      avgL2(b) - avgL2(a) ||
      totalErrs(a) - totalErrs(b) ||
      a.model.localeCompare(b.model),
  );
  const taskIds = Array.from(
    new Set(sorted.flatMap((s) => s.tasks.map((t) => t.taskId))),
  ).sort();

  const taskTitles = new Map<string, string>();
  for (const s of sorted) {
    for (const t of s.tasks) {
      if (!taskTitles.has(t.taskId)) {
        taskTitles.set(t.taskId, t.taskTitle);
      }
    }
  }

  const topModel = sorted[0];

  const leaderboardRows = sorted
    .map((s, idx) => {
      const count = s.tasks.length || 1;
      const l1Rate = Math.round(
        (s.tasks.filter((t) => t.l1Gate === 1).length / count) * 100,
      );
      const l2Avg = (
        s.tasks.reduce((acc, t) => acc + t.l2.score, 0) / count
      ).toFixed(1);
      const l3Avg = (
        s.tasks.reduce((acc, t) => acc + t.l3.score, 0) / count
      ).toFixed(1);
      const l4Avg = (
        s.tasks.reduce((acc, t) => acc + t.l4.score, 0) / count
      ).toFixed(1);
      const errCount = s.tasks.reduce(
        (acc, t) => acc + t.l1.runtimeErrors.length,
        0,
      );

      return `
        <tr>
          <td class="rank">#${idx + 1}</td>
          <td class="model-name">${escapeHtml(s.model)}</td>
          <td>
            <div class="score-cell">
              <span class="badge ${scoreColorClass(s.averageScore)}">${s.averageScore.toFixed(1)}</span>
              <div class="bar-track"><div class="bar-fill ${scoreColorClass(s.averageScore)}" style="width:${Math.min(100, Math.max(0, s.averageScore))}%"></div></div>
            </div>
          </td>
          <td>${l1Rate}%</td>
          <td>${l2Avg}</td>
          <td>${l3Avg}</td>
          <td>${l4Avg}</td>
          <td>${errCount > 0 ? `<span class="err-pill">${errCount}</span>` : '<span class="ok-pill">0</span>'}</td>
        </tr>
      `;
    })
    .join('\n');

  const matrixHeaders = taskIds
    .map(
      (id) =>
        `<th title="${escapeHtml(taskTitles.get(id) || id)}">${escapeHtml(id)}</th>`,
    )
    .join('');

  const detailPanels: string[] = [];

  const matrixRows = sorted
    .map((s, mIdx) => {
      const byTask = new Map(s.tasks.map((t) => [t.taskId, t]));
      const cells = taskIds
        .map((taskId, tIdx) => {
          const res = byTask.get(taskId);
          if (!res) {
            return `<td class="matrix-empty">—</td>`;
          }
          const detailId = `detail-${mIdx}-${tIdx}`;
          const failedCases = res.l2.cases.filter((c) => !c.passed);
          const geoScreenshots = res.l3.viewports.filter(
            (v) => v.screenshotBase64,
          );
          const hasIssues =
            res.l1Gate === 0 ||
            failedCases.length > 0 ||
            res.l1.runtimeErrors.length > 0 ||
            geoScreenshots.length > 0 ||
            res.l4.violations.length > 0;

          const l2ItemsHtml = res.l2.cases
            .map(
              (c) => `
              <li class="${c.passed ? 'case-pass' : 'case-fail'}">
                <span class="case-icon">${c.passed ? 'PASS' : 'FAIL'}</span>
                <span class="case-title">${escapeHtml(c.title)}</span>
                ${c.error ? `<pre class="err-pre">${escapeHtml(c.error)}</pre>` : ''}
              </li>`,
            )
            .join('');

          const runtimeErrHtml =
            res.l1.runtimeErrors.length > 0
              ? `<h4>Console / Page Errors (${res.l1.runtimeErrors.length})</h4>
                 <pre class="err-pre">${escapeHtml(
                   res.l1.runtimeErrors
                     .map((e) => `[${e.phase.toUpperCase()} ${e.source}] ${e.message}`)
                     .join('\n\n'),
                 )}</pre>`
              : '';

          const l1GateHtml =
            res.l1Gate === 0
              ? `<h4>L1 Static Build Gate Failed</h4>
                 <pre class="err-pre">tsc: ${escapeHtml(res.l1.tscOutput)}\n\nvite build: ${escapeHtml(res.l1.buildOutput)}</pre>`
              : '';

          const l3Html = res.l3.viewports
            .map(
              (v) => `
              <div class="vp-card">
                <div class="vp-header">
                  <strong>${escapeHtml(v.viewport.name)} (${v.viewport.width}×${v.viewport.height})</strong>
                  <span class="badge ${scoreColorClass(v.score)}">${v.score}</span>
                  <span class="muted">scrollWidth=${v.scrollWidth}px / innerWidth=${v.innerWidth}px</span>
                </div>
                ${
                  v.violations.length > 0
                    ? `<ul class="violation-list">${v.violations
                        .map(
                          (viol) =>
                            `<li><strong>[${escapeHtml(viol.type)}]</strong> ${escapeHtml(viol.message)}</li>`,
                        )
                        .join('')}</ul>`
                    : '<p class="ok-text">No geometry violations detected.</p>'
                }
                ${
                  v.screenshotBase64
                    ? `<div class="shot-wrap"><img src="data:image/png;base64,${v.screenshotBase64}" alt="Geometry failure screenshot for ${escapeHtml(v.viewport.name)}" loading="lazy" /></div>`
                    : ''
                }
              </div>`,
            )
            .join('');

          const l4Html =
            res.l4.violations.length > 0
              ? `<ul class="violation-list">${res.l4.violations
                  .map(
                    (v) =>
                      `<li><span class="impact-tag impact-${escapeHtml(v.impact)}">${escapeHtml(v.impact)}</span> <strong>${escapeHtml(v.id)}</strong>: ${escapeHtml(v.help)} (${v.nodes} node${v.nodes === 1 ? '' : 's'})</li>`,
                  )
                  .join('')}</ul>`
              : '<p class="ok-text">0 WCAG 2.1 AA violations.</p>';

          detailPanels.push(`
            <section id="${detailId}" class="detail-panel" hidden>
              <div class="detail-head">
                <div>
                  <h3>${escapeHtml(s.model)} — ${escapeHtml(res.taskId)} (${escapeHtml(res.taskTitle)})</h3>
                  <p class="muted">Final: <strong>${res.finalScore}</strong> | L1 Gate: ${res.l1Gate} | L2: ${res.l2.score} (${res.l2.passedAssertions}/${res.l2.totalAssertions}) | L3: ${res.l3.score} | L4: ${res.l4.score} | Duration: ${(res.durationMs / 1000).toFixed(1)}s</p>
                </div>
                <button type="button" class="close-btn" onclick="document.getElementById('${detailId}').hidden = true">Close</button>
              </div>
              ${l1GateHtml}
              ${runtimeErrHtml}
              <h4>L2 Functional Assertions (${res.l2.passedAssertions}/${res.l2.totalAssertions})</h4>
              <ul class="case-list">${l2ItemsHtml}</ul>
              <h4>L3 DOM Geometry Health (${res.l3.score})</h4>
              <div class="vp-grid">${l3Html}</div>
              <h4>L4 Accessibility — WCAG 2.1 AA (${res.l4.score})</h4>
              ${l4Html}
            </section>
          `);

          return `
            <td>
              <button type="button" class="matrix-btn ${scoreColorClass(res.finalScore)} ${hasIssues ? 'has-issues' : ''}" onclick="showDetail('${detailId}')">
                <span class="m-score">${res.finalScore.toFixed(1)}</span>
                <span class="m-sub">L2 ${res.l2.passedAssertions}/${res.l2.totalAssertions}</span>
              </button>
            </td>
          `;
        })
        .join('');

      return `
        <tr>
          <td class="model-name">${escapeHtml(s.model)}</td>
          ${cells}
        </tr>
      `;
    })
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>fe-interact-bench Leaderboard</title>
  <style>
    :root {
      --bg: #0f172a;
      --surface: #1e293b;
      --surface-2: #0b1220;
      --border: #334155;
      --text: #f8fafc;
      --muted: #94a3b8;
      --green: #10b981;
      --amber: #f59e0b;
      --red: #ef4444;
      --blue: #3b82f6;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
    }
    .container { max-width: 1280px; margin: 0 auto; padding: 2rem 1.25rem 4rem; }
    header { margin-bottom: 2rem; }
    h1 { margin: 0 0 0.35rem; font-size: 1.9rem; letter-spacing: -0.02em; }
    h2 { margin: 2rem 0 0.85rem; font-size: 1.25rem; }
    h3 { margin: 0 0 0.25rem; font-size: 1.1rem; }
    h4 { margin: 1.25rem 0 0.5rem; font-size: 0.95rem; color: #cbd5e1; }
    .muted { color: var(--muted); font-size: 0.9rem; margin: 0; }
    .kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 1rem; margin-bottom: 1.5rem; }
    .kpi { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 1rem 1.25rem; }
    .kpi-label { font-size: 0.8rem; color: var(--muted); text-transform: uppercase; letter-spacing: 0.05em; }
    .kpi-value { font-size: 1.6rem; font-weight: 700; margin-top: 0.25rem; }
    .card { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; overflow: hidden; }
    .table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 0.92rem; }
    th, td { padding: 0.8rem 1rem; text-align: left; border-bottom: 1px solid var(--border); }
    th { background: rgba(15, 23, 42, 0.55); color: var(--muted); font-weight: 600; font-size: 0.82rem; text-transform: uppercase; letter-spacing: 0.04em; }
    tr:last-child td { border-bottom: none; }
    .rank { font-weight: 700; color: var(--muted); width: 52px; }
    .model-name { font-weight: 600; white-space: nowrap; }
    .score-cell { display: flex; align-items: center; gap: 0.75rem; min-width: 170px; }
    .bar-track { flex: 1; height: 8px; background: #0f172a; border-radius: 999px; overflow: hidden; }
    .bar-fill { height: 100%; border-radius: 999px; }
    .badge { display: inline-block; padding: 0.15rem 0.55rem; border-radius: 999px; font-weight: 700; font-size: 0.82rem; }
    .score-high { background: rgba(16, 185, 129, 0.18); color: #34d399; }
    .bar-fill.score-high { background: var(--green); }
    .score-mid { background: rgba(245, 158, 11, 0.18); color: #fbbf24; }
    .bar-fill.score-mid { background: var(--amber); }
    .score-low { background: rgba(239, 68, 68, 0.18); color: #f87171; }
    .bar-fill.score-low { background: var(--red); }
    .err-pill { background: rgba(239, 68, 68, 0.2); color: #fca5a5; padding: 0.1rem 0.5rem; border-radius: 999px; font-weight: 600; font-size: 0.8rem; }
    .ok-pill { background: rgba(16, 185, 129, 0.15); color: #6ee7b7; padding: 0.1rem 0.5rem; border-radius: 999px; font-weight: 600; font-size: 0.8rem; }
    .matrix-btn {
      width: 100%; min-width: 96px; padding: 0.5rem 0.65rem; border-radius: 8px;
      border: 1px solid var(--border); cursor: pointer; display: flex; flex-direction: column;
      align-items: center; gap: 0.15rem; font: inherit; transition: transform 0.12s, border-color 0.12s;
    }
    .matrix-btn:hover { transform: translateY(-1px); border-color: var(--blue); }
    .m-score { font-weight: 700; font-size: 0.95rem; }
    .m-sub { font-size: 0.75rem; opacity: 0.85; }
    .matrix-empty { text-align: center; color: var(--muted); }
    .detail-panel {
      margin-top: 1.5rem; background: var(--surface); border: 1px solid var(--blue);
      border-radius: 12px; padding: 1.25rem 1.5rem;
    }
    .detail-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; border-bottom: 1px solid var(--border); padding-bottom: 0.85rem; }
    .close-btn {
      background: #334155; color: #f8fafc; border: none; border-radius: 6px;
      padding: 0.4rem 0.85rem; cursor: pointer; font-weight: 600;
    }
    .close-btn:hover { background: #475569; }
    .case-list { list-style: none; padding: 0; margin: 0; display: grid; gap: 0.45rem; }
    .case-list li { padding: 0.55rem 0.75rem; border-radius: 8px; background: var(--surface-2); border: 1px solid var(--border); }
    .case-icon { font-size: 0.72rem; font-weight: 700; padding: 0.1rem 0.45rem; border-radius: 4px; margin-right: 0.5rem; }
    .case-pass .case-icon { background: rgba(16, 185, 129, 0.2); color: #34d399; }
    .case-fail .case-icon { background: rgba(239, 68, 68, 0.2); color: #f87171; }
    .err-pre {
      margin: 0.5rem 0 0; padding: 0.75rem; background: #020617; color: #fca5a5;
      border-radius: 6px; overflow-x: auto; font-size: 0.8rem; white-space: pre-wrap;
    }
    .vp-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 1rem; }
    .vp-card { background: var(--surface-2); border: 1px solid var(--border); border-radius: 8px; padding: 0.85rem; }
    .vp-header { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; margin-bottom: 0.5rem; }
    .violation-list { margin: 0.4rem 0 0; padding-left: 1.2rem; font-size: 0.86rem; color: #fecaca; }
    .ok-text { color: #6ee7b7; font-size: 0.88rem; margin: 0.25rem 0; }
    .shot-wrap { margin-top: 0.75rem; border: 1px solid #ef4444; border-radius: 6px; overflow: hidden; }
    .shot-wrap img { display: block; width: 100%; height: auto; }
    .impact-tag { font-size: 0.72rem; font-weight: 700; text-transform: uppercase; padding: 0.1rem 0.4rem; border-radius: 4px; margin-right: 0.35rem; }
    .impact-critical { background: rgba(239, 68, 68, 0.25); color: #fca5a5; }
    .impact-serious { background: rgba(245, 158, 11, 0.25); color: #fde68a; }
    .impact-moderate, .impact-minor { background: rgba(148, 163, 184, 0.2); color: #cbd5e1; }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <h1>fe-interact-bench Leaderboard</h1>
      <p class="muted">Deterministic frontend benchmark — L1 Gate × L2 × (0.55 + 0.25·L3 + 0.20·L4) × Penalties (anti-empty-page quality formula)</p>
    </header>

    <div class="kpi-grid">
      <div class="kpi">
        <div class="kpi-label">Models / Runs</div>
        <div class="kpi-value">${sorted.length}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Tasks</div>
        <div class="kpi-value">${taskIds.length}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Top Performer</div>
        <div class="kpi-value">${topModel ? escapeHtml(topModel.model) : '—'}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Best Avg Score</div>
        <div class="kpi-value">${topModel ? topModel.averageScore.toFixed(1) : '—'}</div>
      </div>
    </div>

    <h2>Model Ranking &amp; 4-Layer Breakdown</h2>
    <div class="card table-wrap">
      <table>
        <thead>
          <tr>
            <th>Rank</th>
            <th>Model</th>
            <th>Avg Score</th>
            <th>L1 Gate</th>
            <th>L2 Func (55%)</th>
            <th>L3 Geom (25%)</th>
            <th>L4 A11y (20%)</th>
            <th>Runtime Errors</th>
          </tr>
        </thead>
        <tbody>
          ${leaderboardRows || '<tr><td colspan="8" class="muted">No evaluation results found.</td></tr>'}
        </tbody>
      </table>
    </div>

    <h2>Per-Task Score Matrix <span class="muted">(click any cell to inspect assertions, screenshots &amp; console logs)</span></h2>
    <div class="card table-wrap">
      <table>
        <thead>
          <tr>
            <th>Model</th>
            ${matrixHeaders}
          </tr>
        </thead>
        <tbody>
          ${matrixRows || '<tr><td class="muted">No task data available.</td></tr>'}
        </tbody>
      </table>
    </div>

    <div id="details-host">
      ${detailPanels.join('\n')}
    </div>
  </div>

  <script>
    function showDetail(id) {
      document.querySelectorAll('.detail-panel').forEach(function(el) {
        el.hidden = true;
      });
      var target = document.getElementById(id);
      if (target) {
        target.hidden = false;
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  </script>
</body>
</html>`;
}

export function writeLeaderboardReport(options: {
  resultsDir: string;
  outPath: string;
}): { modelsCount: number; outPath: string } {
  const summaries = loadModelSummaries(options.resultsDir);
  const html = generateLeaderboardHtml(summaries);
  const absOut = path.resolve(options.outPath);
  fs.mkdirSync(path.dirname(absOut), { recursive: true });
  fs.writeFileSync(absOut, html, 'utf8');
  return { modelsCount: summaries.length, outPath: absOut };
}
