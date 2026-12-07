# Task 10: Responsive Bar Chart with Clamped Accessible Tooltip

## Objective

Build a responsive, keyboard-accessible bar chart in React + TypeScript (`src/App.tsx` and `src/index.css`) using `SERIES_7D` and `SERIES_30D` from `src/metrics.ts`, with **range switching**, **keyboard-accessible bar inspection**, and a **viewport-clamped tooltip** that never overflows on 375px mobile screens.

## Starter Data (`src/metrics.ts`)

`src/metrics.ts` exports `SERIES_7D` (7 points: `Mon`..`Sun`) and `SERIES_30D` (6 weekly/5-day buckets: `W1`..`W6`), each `{ id: string, label: string, requests: number, errorRate: string }`.

## Functional Requirements

1. **Period Switcher**:
   - Provide `7D` and `30D` buttons (`aria-pressed`) that switch the chart dataset and update a visible total summary (e.g., `Total Requests: 24,510`).
2. **Accessible Interactive Bars**:
   - Each bar is a focusable `<button>` with an accessible label containing its label and value (e.g., `aria-label="Sun: 4,820 requests"`).
   - Hovering OR focusing a bar displays an element with `role="tooltip"` containing that bar's label, request count, and error rate.
   - Pressing `Escape` hides the active tooltip.
3. **Viewport-Clamped Tooltip (Zero Overflow at 375px)**:
   - At `375x812` mobile viewport, activating the **leftmost** or **rightmost** bar MUST clamp the tooltip strictly inside the viewport (`left >= 0` and `right <= 375`) and MUST NOT cause horizontal overflow (`scrollWidth <= innerWidth`).
4. **Layout & Accessibility**:
   - Zero horizontal overflow at `1440x900` and `375x812`; mobile interactive targets `>= 24x24px`; WCAG 2.1 AA compliant.
