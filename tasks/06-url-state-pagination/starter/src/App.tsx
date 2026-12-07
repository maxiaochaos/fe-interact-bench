import { PRODUCTS } from './catalog';

export default function App() {
  return (
    <main className="page">
      <h1>Cloud Catalog</h1>
      <p>Loaded {PRODUCTS.length} products. Implement URL-synced filtering and pagination.</p>
    </main>
  );
}
