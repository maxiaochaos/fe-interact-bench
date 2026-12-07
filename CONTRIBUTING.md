# Contributing to `fe-interact-bench`

Got a real production frontend bug that frontier LLMs *still* fail on? Submit a task!

## What Makes a Great Task

1. **Deterministic & Objective**: Must be verifiable via headless Chromium Playwright assertions, DOM geometry checks, or `axe-core` WCAG 2.1 AA — no human judges or MLLM judges.
2. **Semantic Selectors Only**: `eval.spec.ts` MUST use `getByRole`, `getByLabel`, `getByPlaceholder`, or `getByText` (never CSS class names or internal test IDs).
3. **Physically Isolated**: Put all hidden assertions in `eval.spec.ts`; the model only ever sees `prompt.md` and `starter/`.
4. **Verified Reference Solution**: Your `solution/` MUST score **100.00 / 100** under `--strict-tsc`:

```bash
pnpm bench eval --task <your-task-id> --dir ./tasks/<your-task-id>/solution --strict-tsc
```

## Task Folder Checklist

```
tasks/<nn>-<slug>/
├── meta.json          # id, title, timeoutMs, viewports, weights
├── prompt.md          # Complete requirements & API contract
├── eval.spec.ts       # Hidden Playwright functional assertions
├── starter/           # Minimal skeleton + optional mock-api.mjs
└── solution/          # Reference implementation (must score 100.00)
```
