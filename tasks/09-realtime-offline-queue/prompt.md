# Task 09: Offline-Resilient FIFO Message Queue & Sync

## Objective

Build an offline-resilient message outbox in React + TypeScript (`src/App.tsx` and `src/index.css`) that queues messages when offline, flushes them **strictly sequentially in FIFO order** on reconnect, and supports **safe retry** when a send fails.

## API Contract

```
POST /api/messages
Content-Type: application/json
Body: { "clientId": string, "text": string }
```

Response (`201 Created`): `{ "id": string, "clientId": string, "text": string }`

## Functional Requirements

1. **Connectivity Toggle & Status**:
   - Provide a button to simulate connectivity (`Go Offline` when online; `Go Online` when offline).
   - Display current connection status (`Online` or `Offline`) and pending queue count (`Queued: <n>`).
2. **Composer**:
   - Text input with `<label>` `Message` and placeholder `Write a message...`, plus `Send` submit button.
   - Submitting clears the input and appends the message to a semantic list (`<ul>`/`<li>`).
3. **Offline Queuing & Strict Sequential FIFO Drain**:
   - While **Offline**, submitting MUST NOT call `POST /api/messages`; messages appear immediately with status `Queued`.
   - When switching back to **Online**, automatically drain all `Queued` messages **strictly one by one in FIFO order** (do NOT fire all requests in parallel; await message 1 before sending message 2).
   - Each successfully delivered message updates its status to `Sent`.
   - Each message is sent at most once per attempt (no duplicate sends if toggled rapidly).
4. **Failure & Retry**:
   - If `POST /api/messages` returns HTTP 500, mark that message `Failed`, show a `role="alert"` notice, and render a `Retry` button (`aria-label="Retry <text>"`) that re-sends with the same `clientId` and updates to `Sent` on success.
5. **Layout & Accessibility**:
   - Zero horizontal overflow at `1440x900` and `375x812`; mobile interactive targets `>= 24x24px`; WCAG 2.1 AA compliant.
