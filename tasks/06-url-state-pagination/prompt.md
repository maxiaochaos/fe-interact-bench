# Task 06: URL-Synced Filter & History Pagination

## Objective

Build a product catalog in React + TypeScript (`src/App.tsx` and `src/index.css`) using `PRODUCTS` and `CATEGORIES` from `src/catalog.ts`, with **bidirectional URL query synchronization**, **browser Back/Forward (`popstate`) support**, and **safe pagination boundary clamping**.

## Starter Data (`src/catalog.ts`)

`src/catalog.ts` exports 48 deterministic `Product` items across 4 categories (`Compute`, `Storage`, `Network`, `Security`). Use a fixed page size of **8 items per page**.

## Functional Requirements

1. **Filters & Pagination Controls**:
   - Search input with `<label>` `Search catalog` and placeholder `Search products...`.
   - Category `<select>` with `<label>` `Category` (`All`, `Compute`, `Storage`, `Network`, `Security`).
   - Pagination navigation (`<nav aria-label="Pagination">`) with `Previous` and `Next` buttons and status text `Page <current> of <total>`.
   - Disable `Previous` on page 1 and `Next` on the last page.
2. **Bidirectional URL Query Sync (`?q=&category=&page=`)**:
   - On initial load, hydrate `q`, `category`, and `page` from `window.location.search`.
   - When the user changes search, category, or page, update the browser URL via `window.history.pushState` (without full page reload).
   - Listen to `window.addEventListener('popstate', ...)` so navigating with browser **Back** and **Forward** accurately restores the previous filter, category, page number, and rendered items.
3. **Edge Cases & Clamping**:
   - Changing `category` or `q` MUST reset `page` back to `1`.
   - Invalid or out-of-range URL params (e.g., `?page=999`, `?page=-3`, `?page=abc`, or unknown `?category=Invalid`) MUST safely clamp to valid bounds (`1..totalPages`, `'All'`) without rendering an empty page or throwing errors.
   - When a search yields 0 items, show `No products found` and `Page 1 of 1`.
4. **Layout & Accessibility**:
   - Zero horizontal overflow at `1440x900` and `375x812`; mobile interactive targets `>= 24x24px`; WCAG 2.1 AA compliant.
