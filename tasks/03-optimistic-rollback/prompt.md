# Task 03: Optimistic Updates with Precise Rollback

## Objective

Build an item management list in React + TypeScript (`src/App.tsx` and `src/index.css`) supporting **optimistic Like, Rename, and Delete** mutations with **exact rollback** on API failure and safe handling of rapid consecutive clicks.

## API Contract

- `GET /api/items` -> `200 OK`: `{ items: Item[] }`
- `POST /api/items/:id/like` with JSON body `{ liked: boolean }` -> `200 OK`: `{ id: string, liked: boolean, likes: number }`
- `PATCH /api/items/:id` with JSON body `{ title: string }` -> `200 OK`: `{ id: string, title: string }`
- `DELETE /api/items/:id` -> `200 OK`: `{ id: string, deleted: true }`

```ts
export interface Item {
  id: string;
  title: string;
  likes: number;
  liked: boolean;
}
```

## Functional Requirements

1. **Optimistic Like Toggle**:
   - Each item has a like button with `aria-pressed={item.liked}` and accessible name containing `Like` and the item's title (e.g., `aria-label="Like Design System"`), displaying the current like count.
   - Clicking immediately toggles `liked` and increments/decrements `likes` BEFORE the network request resolves.
   - If the request fails (e.g., HTTP 500), restore the exact pre-click `liked` state and `likes` count and show a visible error message with `role="alert"`.
2. **Rapid Click Ordering**:
   - Rapidly clicking Like multiple times (e.g., 3 clicks in quick succession) must keep the UI deterministic and never let an earlier out-of-order response overwrite a later click's state.
3. **Optimistic Rename**:
   - Each item has a `Rename` button (accessible label `Rename <title>`).
   - Clicking opens an inline input (accessible label `Edit title`) and `Save` / `Cancel` buttons.
   - Saving immediately updates the item's title optimistically; if `PATCH /api/items/:id` returns HTTP 500, restore the exact original title and show `role="alert"`.
4. **Optimistic Delete**:
   - Each item has a `Delete` button (accessible label `Delete <title>`).
   - Clicking immediately removes the item from the list; if `DELETE /api/items/:id` returns HTTP 500, restore the item to its original position in the list and show `role="alert"`.
5. **Layout & Accessibility**:
   - Zero horizontal overflow on `1440x900` and `375x812`.
   - WCAG 2.1 AA compliant contrast, landmarks, labels, and alerts.
