# Task 02: Virtualized 10,000-Row Filter & Selection Table

## Objective

Build a high-performance, accessible, virtualized data table in React + TypeScript (`src/App.tsx` and `src/index.css`) using the 10,000-row dataset exported from `src/data.ts`.

## Starter Data (`src/data.ts`)

`src/data.ts` exports:

```ts
export type Department = 'Engineering' | 'Design' | 'Marketing' | 'Sales' | 'Support';
export type RecordStatus = 'Active' | 'Paused' | 'Archived';

export interface TableRecord {
  id: number;
  name: string;
  department: Department;
  status: RecordStatus;
  score: number;
}

export const RECORDS: TableRecord[]; // 10,000 deterministic rows
```

## Functional Requirements

1. **Virtual Scrolling**:
   - Display `RECORDS` inside a scrollable table container (e.g., `height: 480px; overflow-y: auto`) using windowing / virtualization.
   - The number of rendered `[role="row"]` elements in the DOM at any time MUST be strictly `< 100`.
   - Use semantic ARIA grid/table roles (`role="table"`, `role="rowgroup"`, `role="row"`, `role="columnheader"`, `role="cell"`) or native `<table>` structure so rows are discoverable via `getByRole('row')`.
2. **Multi-Condition Filtering**:
   - Search input with label `Search records` and placeholder `Search by name...`.
   - Department `<select>` with label `Department` (`All`, `Engineering`, `Design`, `Marketing`, `Sales`, `Support`).
   - Status `<select>` with label `Status` (`All`, `Active`, `Paused`, `Archived`).
   - Display visible count (e.g., `Showing 10000 of 10000 records`) and selected count (e.g., `Selected: 0`).
3. **Sorting**:
   - Provide a button `Sort by Score` (or sortable column header button) that sorts by `score` descending on first click and ascending on second click.
4. **Selection & Scoped "Select All"**:
   - Each rendered row has a checkbox (`aria-label="Select <record.name>"`).
   - Selecting a row and scrolling far down (unmounting that row from the DOM) and scrolling back up MUST preserve the checked state.
   - Header has a checkbox with label `Select all filtered rows`.
   - Checking "Select all filtered rows" MUST select **only** the rows matching the current filter set (not all 10,000 rows).
   - Unchecking "Select all filtered rows" MUST deselect **only** the currently filtered rows, preserving any previously selected rows outside the current filter.
5. **Layout & Accessibility**:
   - Zero horizontal overflow at `1440x900` and `375x812`.
   - WCAG 2.1 AA compliant labels, contrast, and keyboard accessibility.
