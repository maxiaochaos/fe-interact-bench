# Task 04: Nested Modals with Focus Trap & Layered Escape

## Objective

Build an accessible nested modal dialog workflow in React + TypeScript (`src/App.tsx` and `src/index.css`) with strict **keyboard focus trapping**, **layer-by-layer Escape dismissal**, and **accurate focus restoration**.

## Functional Requirements

1. **Main Page**:
   - Include a trigger button labeled `Open Settings` and at least one other focusable background control (e.g., a `Help` button) to ensure focus trapping is genuinely tested.
2. **Primary Modal (`Workspace Settings`)**:
   - Clicking `Open Settings` opens a modal with `role="dialog"`, `aria-modal="true"`, and accessible name `Workspace Settings`.
   - Inside the primary modal include focusable controls:
     - Text input labeled `Workspace Name`
     - Checkbox labeled `Enable notifications`
     - Button labeled `Delete Workspace` (opens the secondary confirmation modal)
     - Button labeled `Close` (closes the primary modal)
   - On open, focus moves automatically into the primary modal.
3. **Secondary Confirmation Modal (`Confirm Deletion`)**:
   - Clicking `Delete Workspace` opens a second modal stacked above the first with `role="dialog"` (or `role="alertdialog"`), `aria-modal="true"`, and accessible name `Confirm Deletion`.
   - Inside the secondary modal include focusable buttons `Cancel` and `Confirm Delete`.
   - On open, focus moves automatically into the secondary modal.
4. **Focus Trapping (`Tab` / `Shift+Tab`)**:
   - While any modal is open, pressing `Tab` or `Shift+Tab` MUST wrap focus strictly within the **topmost** open modal.
   - Focus must NEVER escape to the underlying modal or to the background page.
5. **Layered `Escape` & Focus Restoration**:
   - When both modals are open, pressing `Escape` ONCE must close **only** the secondary confirmation modal — the primary modal MUST remain open!
   - Closing the secondary modal (via `Escape` or `Cancel`) MUST restore focus to the `Delete Workspace` button inside the primary modal.
   - Closing the primary modal (via `Escape` or `Close`) MUST restore focus to the `Open Settings` button on the main page.
   - Clicking `Confirm Delete` closes both modals, shows a visible status text `Workspace deleted`, and restores focus to `Open Settings`.
6. **Layout & Accessibility**:
   - Zero horizontal overflow at `1440x900` and `375x812`.
   - WCAG 2.1 AA compliant contrast, landmarks, and ARIA dialog attributes.
