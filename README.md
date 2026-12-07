# fe-interact-bench

Deterministic frontend engineering benchmark focused on **real interactions, async race conditions, DOM layout geometry, and WCAG 2.1/2.2 AA accessibility** — zero human judges, zero LLM-judge variance.

## Architecture

```
fe-interact-bench/
├── packages/
│   ├── evaluator/   # 4-layer funnel scoring engine (L1 Gate, L2 Functional, L3 Geometry, L4 A11y)
│   ├── cli/         # CLI commands: run / eval / report + OpenAI-compatible & local Ollama adapter
│   └── reporter/    # Single-file static HTML leaderboard generator (XSS-hardened, deduplicated)
├── templates/
│   └── react-vite-ts/ # Unified React 19 + Vite template with mock API middleware
└── tasks/           # 10 core tasks with physically isolated prompt.md, starter/, solution/, eval.spec.ts
```

## Anti-Empty-Page 4-Layer Scoring Formula

$$\text{FinalScore} = \text{L1\_Gate} \times \text{L2} \times \left(0.55 + 0.25 \cdot \frac{\text{L3}}{100} + 0.20 \cdot \frac{\text{L4}}{100}\right) \times \text{RuntimePenalty} \times \text{TscPenalty}$$

- **Why multiplicative?** An empty/non-functional shell (`L2 = 0`) scores **0.00** instead of farming free L3/L4 points. Only working functionality earns layout and accessibility multipliers.
- **L1 Build & Type Gate**: `vite build` is the hard gate (`0` or `1`). By default (`soft-tsc`), `tsc --noEmit` errors apply a `-15%` penalty (`0.85x`) so runnable apps still expose L2/L3/L4 signal; pass `--strict-tsc` to enforce `tsc` as a hard 0-score gate. Uncaught `pageerror` or `console.error` applies a `-30%` penalty (`0.7x`).
- **L2 Functional Assertions**: Hidden Playwright `eval.spec.ts` using strictly semantic locators (`getByRole`, `getByLabel`, `getByPlaceholder`, `getByText`) with deterministic network fault injection (`page.route`).
- **L3 DOM Geometry Health**: Automated single-pass checks at `1440x900` and `375x812` for horizontal overflow, interactive element occlusion (`elementFromPoint` at top & bottom scroll), sibling text overlap, silently clipped text without ellipsis, and WCAG 2.2 AA mobile touch targets (`< 24x24px`), saving red-boxed PNG screenshots on failure.
- **L4 Accessibility**: `@axe-core/playwright` (WCAG 2.1 AA). Starts at 100, `-25` per `critical`, `-15` per `serious`, floored at 0.

## Benchmark Suite (10 Tasks)

| ID | Task | Focus |
|----|------|-------|
| `01-search-race-condition` | Async Search Race Condition List | Out-of-order response cancellation, stale error & clear-input protection |
| `02-virtual-table-filter` | Virtualized 10k Row Filter & Selection Table | `< 100` DOM rows, persistent selection across scroll, scoped Select-All |
| `03-optimistic-rollback` | Optimistic Updates with Precise Rollback | Optimistic Like/Rename/Delete with exact 500 rollback & rapid-click safety |
| `04-modal-focus-trap` | Nested Modals with Focus Trap & Layered Escape | Strict Tab wrapping, single-layer Esc dismissal, focus restoration |
| `05-responsive-pricing-grid` | Responsive Pricing Grid with Extreme Text & Sticky Bar | 375px zero overflow on unbroken strings, unobstructed last card button |
| `06-url-state-pagination` | URL-Synced Filter & History Pagination | `?q=&category=&page=` sync, browser Back/Forward `popstate`, page clamping |
| `07-form-validation-dirty-guard` | Accessible Form Validation & Dirty Guard | `aria-invalid`/`aria-describedby`, async username check, first-error focus, unsaved guard |
| `08-keyboard-reorder-list` | Accessible Keyboard-Reorderable Priority List | Button & Arrow-key reordering with focus preservation, live announcements, Undo |
| `09-realtime-offline-queue` | Offline-Resilient FIFO Message Queue & Sync | Offline queuing, strictly sequential FIFO reconnect drain, idempotent HTTP 500 retry |
| `10-responsive-chart-tooltip` | Responsive Bar Chart with Clamped Accessible Tooltip | 7D/30D switch, keyboard-focusable bars, Escape dismiss, 375px viewport-clamped tooltip |

## CLI Usage

```bash
# Install dependencies & build packages
pnpm install
pnpm build

# 1. Evaluate a local solution directory (default soft-tsc; add --strict-tsc for hard tsc gate)
pnpm bench eval --task 01 --dir ./tasks/01-search-race-condition/solution --out ./results

# 2. Run an OpenAI-compatible or local Ollama model across tasks
OPENAI_API_KEY=... pnpm bench run --model gpt-5 --base-url https://api.openai.com/v1 --tasks 01,02
pnpm bench run --model qwen2.5-coder-7b --base-url http://127.0.0.1:11434/v1 --concurrency 1 --repair-turns 1

# 3. Generate a single-file shareable HTML leaderboard report
pnpm bench report --in ./results --out ./dist/leaderboard.html
```
