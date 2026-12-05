# Task 01: Async Search Race Condition List

## Objective

Build an accessible, responsive live package search interface in React + TypeScript (`src/App.tsx` and `src/index.css`) that cleanly handles **out-of-order asynchronous network responses** without stale overwrites, flicker, or uncaught errors.

## API Contract

The application calls:

```
GET /api/search?q=<encodedQuery>
```

Response (`200 OK`, `application/json`):

```ts
export interface SearchItem {
  id: string;
  title: string;
  category: string;
  summary: string;
}

export interface SearchResponse {
  query: string;
  items: SearchItem[];
}
```

## Functional Requirements

1. **Search Input**:
   - Provide an accessible search input with a visible `<label>` (e.g., `Search packages`) and placeholder `Search packages...`.
   - Trigger search requests promptly on input change (either immediately or with a very short debounce `<= 80ms`).
   - Include a clear button (accessible label `Clear search`) when the input is non-empty.
2. **Race Condition Prevention**:
   - Rapidly changing the query can produce overlapping in-flight requests whose responses arrive **out of order** (e.g., an earlier query takes 900ms while a later query takes 50ms).
   - Cancel superseded requests with `AbortController` AND guard state updates with a monotonic request ID so a stale response can **never** overwrite newer results.
   - If the user clears the input while a request is in flight, cancel/ignore the in-flight request so stale results never appear afterward.
   - If an older request fails with HTTP 500 after a newer request succeeds, the stale error must **not** overwrite the newer results or show an error banner.
3. **UI States**:
   - **Empty query**: show a helpful prompt (e.g., `Type a keyword to search packages.`).
   - **Loading**: while the latest request is in flight, show an element with `role="status"` containing `Searching...` (or `Loading...`).
   - **Results**: render results in a semantic list (`<ul>` / `<li>`) displaying each item's `title`, `category`, and `summary`, along with a summary count (e.g., `3 results for "react"`).
   - **No results**: when a non-empty query returns an empty array, show `No results found`.
   - **Error**: when the latest request fails (non-2xx or network error, excluding `AbortError`), display an accessible error message with `role="alert"`.
4. **Layout & Accessibility**:
   - Must have zero horizontal overflow on both `1440x900` (desktop) and `375x812` (mobile).
   - Must satisfy WCAG 2.1 AA contrast, landmark (`<main>`), heading (`<h1>`), and form label requirements.
