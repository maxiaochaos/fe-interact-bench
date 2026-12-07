---
name: frontend-hardening
description: Production frontend engineering guardrails for React 19 + TypeScript. Eliminates async race conditions, optimistic rollback corruption, modal focus-trap escapes, 375px mobile overflow/occlusion, and WCAG 2.1/2.2 AA violations.
---

# Frontend Hardening Guardrails

Apply these 10 non-negotiable engineering invariants whenever building or modifying interactive React + TypeScript UIs.

## 1. Async Race-Condition Safety
- Cancel superseded `fetch` calls with `AbortController` AND guard every state commit with a monotonic `requestSeqRef.current` counter.
- Ignore `AbortError` and any stale response or stale HTTP 500 error whose `seq !== requestSeqRef.current`.
- Clearing a search/filter input MUST increment `requestSeqRef` and abort in-flight requests so late responses never populate an empty input.

## 2. Windowed Virtualization & Scoped Selection
- Never render >100 rows in the DOM for large lists; use windowing (`startIndex`..`endIndex` + overscan) with `paddingTop` / `paddingBottom` spacers inside a valid ARIA `role="rowgroup"`.
- Store selected IDs in a `Set<number | string>` (never per-row local state) so selection survives scroll unmounting.
- "Select all" MUST add/remove ONLY the currently filtered subset while preserving selections outside the filter, and set `.indeterminate` accurately.

## 3. Optimistic Mutations & Exact Rollback
- Keep a `confirmedRef` map of last server-confirmed item state and a per-item monotonic sequence counter.
- Update UI immediately; on HTTP 500 or network error (only if sequence is still latest), restore the exact pre-mutation snapshot (including original array index for failed deletes) and announce the rollback in `role="alert"`.

## 4. Nested Modals, Focus Traps & Layered Escape
- Every modal uses `role="dialog"` or `role="alertdialog"`, `aria-modal="true"`, and `aria-labelledby`.
- Trap `Tab` and `Shift+Tab` strictly inside the **topmost** open modal.
- Pressing `Escape` ONCE closes **only** the topmost modal (`e.preventDefault(); e.stopPropagation()`) and restores focus to the exact trigger element that opened that layer.

## 5. 375px Mobile Layout & Zero Occlusion
- Grid columns use `minmax(0, 1fr)` and cards set `min-width: 0` so extreme unbroken strings wrap via `overflow-wrap: anywhere; word-break: break-word`.
- Never allow `document.documentElement.scrollWidth > window.innerWidth` at `375x812` or `1440x900`.
- When using a `position: fixed; bottom: 0` bar, reserve sufficient `padding-bottom` (at least `barHeight + 24px`) on `<main>` so the last interactive button is unobstructed when scrolled to the bottom.
- Keep all mobile interactive touch targets `>= 24x24px` (prefer `min-height: 40px` for buttons/inputs).

## 6. URL State Sync & Browser History
- Hydrate filters/pagination from `URLSearchParams(window.location.search)`, update via `history.pushState`, and listen to `window.addEventListener('popstate', ...)`.
- Reset `page` to `1` on filter changes and clamp out-of-range/invalid `?page=` values to `[1, totalPages]`.

## 7. Accessible Forms & Dirty-State Guards
- Use `<form noValidate>` with explicit `<label htmlFor>`, `aria-invalid`, and `aria-describedby` pointing to visible inline error text.
- On invalid submit, focus the **first** invalid control in DOM order.
- Track dirty state against last saved snapshot; show an unsaved-changes dialog only when dirty.

## 8. Keyboard Reordering & Live Announcements
- Provide `Move up` / `Move down` buttons (disabled at boundaries) AND `ArrowUp`/`ArrowDown` handling on a focusable handle that keeps focus on the moved item (`requestAnimationFrame(() => ref.focus())`).
- Announce every move in `role="status" aria-live="polite"`.

## 9. Offline-Resilient Sequential FIFO Queue
- Queue offline mutations with stable `clientId`s; on reconnect, drain strictly sequentially (`await` item `i` before sending item `i+1`, concurrency = 1) with a re-entrancy lock so rapid toggles never duplicate sends.

## 10. Viewport-Clamped Tooltips & Strict TypeScript Hygiene
- Clamp dynamic tooltip `left` to `[4, containerWidth - tooltipWidth - 4]` so leftmost/rightmost elements never overflow 375px viewports; dismiss on `Escape`.
- Always narrow `catch (err: unknown)` with `err instanceof Error`, type `useState<string | null>(null)` explicitly, cast focus targets (`as HTMLElement`), and match visible button text inside `aria-label` (avoid `label-content-name-mismatch`).
