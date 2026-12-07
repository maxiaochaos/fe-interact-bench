import { SERIES_7D } from './metrics';

export default function App() {
  return (
    <main className="page">
      <h1>Traffic Metrics</h1>
      <p>Loaded {SERIES_7D.length} points. Implement responsive chart with clamped accessible tooltip.</p>
    </main>
  );
}
