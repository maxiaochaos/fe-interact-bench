import { RECORDS } from './data';

export default function App() {
  return (
    <main className="page">
      <h1>Virtualized Data Table</h1>
      <p>Loaded {RECORDS.length} records. Implement virtualized table with filters and selection.</p>
    </main>
  );
}
