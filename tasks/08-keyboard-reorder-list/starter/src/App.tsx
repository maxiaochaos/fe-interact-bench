import { INITIAL_TASKS } from './tasks';

export default function App() {
  return (
    <main className="page">
      <h1>Priority Queue</h1>
      <p>Loaded {INITIAL_TASKS.length} tasks. Implement accessible button &amp; keyboard reordering with Undo.</p>
    </main>
  );
}
