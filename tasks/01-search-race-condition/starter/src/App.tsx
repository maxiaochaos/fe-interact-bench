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

export default function App() {
  return (
    <main className="page">
      <h1>Package Search</h1>
      <p>Implement live search against GET /api/search?q=...</p>
    </main>
  );
}
