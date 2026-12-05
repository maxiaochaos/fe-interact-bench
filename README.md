# fe-interact-bench

Deterministic frontend engineering benchmark focused on **real interactions, async race conditions, DOM layout geometry, and WCAG 2.1 AA accessibility** — without human judges.

## Architecture

```
fe-interact-bench/
├── packages/
│   ├── evaluator/   # 4-layer funnel scoring engine (L1 Gate, L2 Functional, L3 Geometry, L4 A11y)
│   ├── cli/         # CLI commands: run / eval / report + OpenAI-compatible adapter
│   └── reporter/    # Single-file static HTML leaderboard generator
├── templates/
│   └── react-vite-ts/ # Unified React 19 + Vite template with mock API middleware
└── tasks/           # 5 seed tasks with physically isolated prompt.md, starter/, solution/, eval.spec.ts
```

## 4-Layer Scoring Formula

$$\text{FinalScore} = \text{L1\_Gate} \times (\text{L2} \times 0.55 + \text{L3} \times 0.25 + \text{L4} \times 0.20) \times \text{RuntimePenalty}$$

- **L1 Static & Runtime Gate**: `tsc --noEmit` and `vite build` must pass (`0` or `1`). Uncaught `pageerror` or `console.error` during browser runs applies a 30% penalty (or hard fail if `strictRuntimeErrors: true`).
- **L2 Functional Assertions (55%)**: Hidden Playwright `eval.spec.ts` using strictly semantic locators (`getByRole`, `getByLabel`, `getByPlaceholder`, `getByText`).
- **L3 DOM Geometry Health (25%)**: Automated checks at `1440x900` and `375x812` for horizontal overflow, interactive element clickability/occlusion (`elementFromPoint` at top & bottom scroll), and sibling text overlap, capturing red-boxed PNG screenshots on failure.
- **L4 Accessibility (20%)**: `@axe-core/playwright` (WCAG 2.1 AA). Starts at 100, `-25` per `critical`, `-15` per `serious`, floored at 0.

## Seed Tasks

| ID | Task | Focus |
|----|------|-------|
| `01-search-race-condition` | Async Search Race Condition List | Out-of-order response cancellation, stale error & clear-input protection |
| `02-virtual-table-filter` | Virtualized 10k Row Filter & Selection Table | `< 100` DOM rows, persistent selection across scroll, scoped Select-All |
| `03-optimistic-rollback` | Optimistic Updates with Precise Rollback | Optimistic Like/Rename/Delete with exact 500 rollback & rapid-click safety |
| `04-modal-focus-trap` | Nested Modals with Focus Trap & Layered Escape | Strict Tab wrapping, single-layer Esc dismissal, focus restoration |
| `05-responsive-pricing-grid` | Responsive Pricing Grid with Extreme Text & Sticky Bar | 375px zero overflow on unbroken strings, unobstructed last card button |

## CLI Usage

```bash
# Install dependencies & build packages
pnpm install
pnpm build

# 1. Evaluate a local solution directory on a task
pnpm bench eval --task 01 --dir ./tasks/01-search-race-condition/solution --out ./results

# 2. Run an OpenAI-compatible model across tasks
OPENAI_API_KEY=... pnpm bench run --model gpt-5 --base-url https://api.openai.com/v1 --tasks 01,02

# 3. Generate a single-file shareable HTML leaderboard report
pnpm bench report --in ./results --out ./dist/leaderboard.html
```
