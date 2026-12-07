# Task 07: Accessible Form Validation, First-Error Focus & Dirty Guard

## Objective

Build an accessible profile settings form in React + TypeScript (`src/App.tsx` and `src/index.css`) with **accessible inline validation**, **async username availability checking**, **first-error auto-focus**, and an **unsaved-changes navigation guard**.

## API Contract

```
GET /api/check-username?u=<username>
```

Response (`200 OK`): `{ username: string, available: boolean }` (e.g. `admin` and `root` return `available: false`).

## Functional Requirements

1. **Form Fields** (all with explicit `<label>`s):
   - `Username`: required, 3–20 alphanumeric/underscore characters, and must be available via `GET /api/check-username?u=...`.
   - `Email`: required, must match valid email syntax (`^[^\s@]+@[^\s@]+\.[^\s@]+$`).
   - `Bio`: optional, maximum 120 characters (show character count).
2. **Accessible Validation & First-Error Focus**:
   - Use `noValidate` on `<form>` so custom accessible validation runs consistently.
   - Invalid fields MUST have `aria-invalid="true"` and `aria-describedby` pointing to their visible inline error message element.
   - Submitting with one or more invalid fields MUST automatically move keyboard focus to the **first** invalid input (in DOM order: `Username` -> `Email` -> `Bio`).
   - Submitting valid fields with an available username saves the profile, marks the form clean, and displays a `role="status"` confirmation (`Profile saved.`).
3. **Dirty-State Unsaved Changes Guard**:
   - Include a `Leave Page` button.
   - If the form has **no unsaved changes** (initial state or immediately after saving), clicking `Leave Page` navigates immediately to a confirmation view showing `Navigated away safely.` without opening a dialog.
   - If the form has **unsaved edits**, clicking `Leave Page` MUST open a modal dialog (`role="alertdialog"` or `role="dialog"`, `aria-modal="true"`, accessible name `Unsaved Changes`) with `Stay` and `Discard Changes` buttons.
   - Clicking `Stay` closes the dialog and preserves the user's edits; clicking `Discard Changes` proceeds to `Navigated away safely.`.
4. **Layout & Accessibility**:
   - Zero horizontal overflow at `1440x900` and `375x812`; mobile interactive targets `>= 24x24px`; WCAG 2.1 AA compliant.
