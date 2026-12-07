# fe-interact-bench — Live LLM Frontend Failure Theater

**Every LLM can draw a pretty Tailwind landing page in 10 seconds. Here's where they still break in real production frontend.**

**所有大模型都能 10 秒画个漂亮的落地页——把它们丢进 10 个真实前端工程陷阱（网络乱序竞态、10k 虚拟滚动、HTTP 500 乐观回滚、嵌套焦点陷阱、375px 黏性栏遮挡），现场看谁在裸泳。**

[![Live Failure Theater](https://img.shields.io/badge/Live_Demo-Failure_Theater-ef4444?style=for-the-badge)](https://maxiaochaos.github.io/fe-interact-bench/)
[![License: MIT](https://img.shields.io/badge/License-MIT-3b82f6?style=for-the-badge)](./LICENSE)
[![Tasks](https://img.shields.io/badge/Tasks-10_Production_Traps-10b981?style=for-the-badge)](#benchmark-suite-10-production-traps)

![Live Failure Theater Preview](./docs/theater-preview.png)

---

## 🎬 Live Interactive Failure Theater (Zero Setup)

Open **[`docs/index.html`](./docs/index.html)** (or enable GitHub Pages on `/docs` → `https://maxiaochaos.github.io/fe-interact-bench/`):

- **Side-by-Side Live Sandboxed Apps**: Compare two models' real compiled React bundles side by side directly in your browser.
- **One-Click Chaos Injection**:
  - `💥 Inject 850ms Race`: fires a slow `"react"` search followed by a fast `"vite"` search — watch broken models flicker and overwrite fresh results with stale data in front of your eyes.
  - `💥 Force HTTP 500`: forces every Like/Rename/Delete mutation to fail — test whether optimistic rollback actually restores state.
  - `📱 375px Mobile` + `⬇ Scroll Bottom`: shrink to an iPhone viewport and watch sticky bars cover the last button or unbroken strings blow out cards.
- **Forensic Red-Box Screenshots**: Click any cell in the task matrix to inspect failed Playwright assertions, Console/TypeScript errors, and red-boxed DOM overflow/occlusion screenshots.

---

## 🏆 Initial Open-Source Baseline Results (Local Apple M3 Pro, 0-Shot)

Evaluated with the **Anti-Empty-Page Multiplicative Formula** (empty `L2=0` shells score `0.00` — zero free L3/L4 points):

| Rank | Model | Avg Score | 01 Race | 02 10k Table | 03 Optimistic 500 | 04 Focus Trap | 05 Sticky 375px |
|---:|---|---:|---:|---:|---:|---:|---:|
| #1 | `reference-solution` (10/10 tasks) | **100.00** | 100.00 | 100.00 | 100.00 | 100.00 | 100.00 |
| #2 | `qwen2.5-coder-7b` (Q4_K_M) | **28.38** | 72.85 | 14.24 | 0.00 | 16.57 | 38.25 |
| #3 | `qwen2.5-coder-3b` (Q4_K_M) | **18.01** | 51.00 | 0.00 | 0.00 | 0.00 | 39.05 |
| #4 | `broken-baseline` (Task 01) | **13.40** | 13.40 | — | — | — | — |
| #5 | `llama-3.2-3b` (Q4_K_M) | **2.40** | 11.99 | 0.00 | 0.00 | 0.00 | 0.00 |

> Want to run frontier models (`Claude`, `GPT`, `Gemini`, `DeepSeek-V3`, `Qwen3-Coder`) and publish your own Failure Theater? One OpenRouter API key runs all 10 tasks in minutes (see below).

---

## 💊 The Antidote: Drop-In `frontend-hardening` Skill

We distilled the 10 production invariants that separate `100.00` implementations from AI slop into a single drop-in Skill for Claude Code, Cursor, Antigravity, and Codex:

👉 **[`skills/frontend-hardening/SKILL.md`](./skills/frontend-hardening/SKILL.md)**

Measure the exact Before vs. After lift on **any** model with `--skill`:

```bash
# Baseline run
OPENAI_API_KEY=... pnpm bench run --model openai/gpt-4o --base-url https://openrouter.ai/api/v1 --label gpt-4o-base

# With frontend-hardening Skill
OPENAI_API_KEY=... pnpm bench run --model openai/gpt-4o --base-url https://openrouter.ai/api/v1 \
  --skill ./skills/frontend-hardening/SKILL.md \
  --label "gpt-4o + skill"

# Rebuild the Live Failure Theater site in ./docs
pnpm bench theater --in ./results --out ./docs
```

---

## 🧪 4-Layer Deterministic Scoring (Zero Human Judges)

$$\text{FinalScore} = \text{L1\_Gate} \times \text{L2} \times \left(0.55 + 0.25 \cdot \frac{\text{L3}}{100} + 0.20 \cdot \frac{\text{L4}}{100}\right) \times \text{RuntimePenalty} \times \text{TscPenalty}$$

1. **L1 Build & Type Gate**: `vite build` is the hard gate (`0` or `1`). By default (`soft-tsc`), `tsc --noEmit` errors deduct `15%` (`0.85x`); pass `--strict-tsc` to enforce `tsc` as a hard 0-score gate. Uncaught `pageerror` / `console.error` deducts `30%`.
2. **L2 Functional Assertions**: Hidden Playwright `eval.spec.ts` using **strictly semantic locators** (`getByRole`, `getByLabel`, `getByPlaceholder`, `getByText`) + deterministic `page.route` fault injection.
3. **L3 DOM Geometry Health**: Single-pass headless Chromium audit at `1440×900` and `375×812` catching horizontal overflow, top & scroll-to-bottom interactive occlusion (`elementFromPoint`), sibling text overlap, silently clipped text without ellipsis, and WCAG 2.2 AA mobile touch targets (`< 24×24px`) — automatically capturing red-boxed PNG screenshots on failure.
4. **L4 Accessibility**: `@axe-core/playwright` WCAG 2.1 AA (`-25` per `critical`, `-15` per `serious`).

---

## 📋 Benchmark Suite (10 Production Traps)

| # | Task | What Breaks Most LLMs |
|---|---|---|
| `01` | [Async Search Race Condition](./tasks/01-search-race-condition/prompt.md) | Slow earlier request (850ms) overwrites faster newer query; stale HTTP 500 overwrites fresh success |
| `02` | [10k Virtualized Filter Table](./tasks/02-virtual-table-filter/prompt.md) | `< 100` DOM rows, selection persists across 25,000px scroll, Select-All scoped to filtered subset only |
| `03` | [Optimistic Rollback on 500](./tasks/03-optimistic-rollback/prompt.md) | Instant Like/Rename/Delete with exact rollback on HTTP 500 & rapid-click race protection |
| `04` | [Nested Modal Focus Trap](./tasks/04-modal-focus-trap/prompt.md) | Tab wrap inside topmost dialog, single `Escape` closes only secondary modal, exact focus restoration |
| `05` | [Extreme Text & Sticky Bar](./tasks/05-responsive-pricing-grid/prompt.md) | Unbroken 70-char words/URLs at 375px + fixed bottom bar must never occlude last card button |
| `06` | [URL-Synced History Pagination](./tasks/06-url-state-pagination/prompt.md) | `?q=&category=&page=` sync, browser Back/Forward `popstate`, filter page reset & `?page=999` clamping |
| `07` | [Form Validation & Dirty Guard](./tasks/07-form-validation-dirty-guard/prompt.md) | `aria-invalid`/`aria-describedby`, async username check, first-error auto-focus, unsaved-leave guard |
| `08` | [Keyboard Reorderable List](./tasks/08-keyboard-reorder-list/prompt.md) | ArrowUp/Down reordering keeping handle focus, boundary button disable, `aria-live` announcements, Undo |
| `09` | [Offline FIFO Message Queue](./tasks/09-realtime-offline-queue/prompt.md) | Offline queueing, strictly sequential (concurrency=1) FIFO drain on reconnect, idempotent `clientId` retry |
| `10` | [Clamped Chart Tooltip](./tasks/10-responsive-chart-tooltip/prompt.md) | 7D/30D switch, keyboard-focusable bars, `Escape` dismiss, tooltip clamped inside 375px viewport |

---

## ⚡ Quick Start

```bash
git clone https://github.com/maxiaochaos/fe-interact-bench.git
cd fe-interact-bench
pnpm install
pnpm build

# 1. Run frontier models via OpenRouter (or OpenAI / DeepSeek / local Ollama)
OPENAI_API_KEY=sk-or-... pnpm bench run \
  --model anthropic/claude-sonnet-4 \
  --base-url https://openrouter.ai/api/v1 \
  --concurrency 2 \
  --out ./results

# 2. Evaluate any local solution directory
pnpm bench eval --task 01 --dir ./tasks/01-search-race-condition/solution --strict-tsc

# 3. Generate single-file leaderboard OR full Live Failure Theater site (for GitHub Pages)
pnpm bench report --in ./results --out ./dist/leaderboard.html
pnpm bench theater --in ./results --out ./docs
```

## 🤝 Contribute a Production Trap

See [CONTRIBUTING.md](./CONTRIBUTING.md) — submit the real frontend bug your AI coding tool keeps breaking!
