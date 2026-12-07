# Task 08: Accessible Keyboard-Reorderable Priority List

## Objective

Build an accessible reorderable task priority list in React + TypeScript (`src/App.tsx` and `src/index.css`) using `INITIAL_TASKS` from `src/tasks.ts`, supporting **button reordering**, **keyboard reordering with focus preservation**, **ARIA live announcements**, and **Undo**.

## Functional Requirements

1. **Semantic List & Reorder Controls**:
   - Render tasks in an ordered list (`<ol>` / `<li>`).
   - Each item displays its title and has:
     - Focusable drag/keyboard handle button (`aria-label="Reorder <title>"`)
     - `Move <title> up` button (disabled on the first item)
     - `Move <title> down` button (disabled on the last item)
2. **Keyboard Reordering & Focus Preservation**:
   - When a task's `Reorder <title>` button is focused, pressing `ArrowUp` or `ArrowDown` moves that item up or down by 1 position AND keeps keyboard focus on that same item's `Reorder <title>` button!
   - Also support HTML5 drag-and-drop on list items.
3. **Live Screen-Reader Announcements**:
   - Include a `role="status"` / `aria-live="polite"` region that announces every move, e.g., `Moved "Database Migration" to position 1 of 5.`.
4. **Undo Stack**:
   - Provide an `Undo` button (disabled when there is nothing to undo) that reverts the last reorder operation step by step.
5. **Layout & Accessibility**:
   - Zero horizontal overflow at `1440x900` and `375x812`; mobile interactive targets `>= 24x24px`; WCAG 2.1 AA compliant.
