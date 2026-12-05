import { useEffect, useState } from 'react';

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

// Deliberately broken implementation:
// - No AbortController or request sequence guard (classic race condition)
// - Does not ignore stale errors or stale responses after clearing
// - Missing accessible form label (a11y violation)
// - Fixed wide container causing horizontal overflow on mobile
export default function App() {
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<SearchItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!query.trim()) {
      setItems([]);
      return;
    }

    fetch(`/api/search?q=${encodeURIComponent(query)}`)
      .then((res) => {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        return res.json() as Promise<SearchResponse>;
      })
      .then((data) => {
        setItems(data.items);
        setError(null);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Error');
      });
  }, [query]);

  return (
    <div style={{ width: '900px', margin: '0 auto', padding: '24px' }}>
      <h1>Package Search</h1>
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search packages..."
      />
      {error && <div role="alert">{error}</div>}
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            <strong>{item.title}</strong> - {item.summary}
          </li>
        ))}
      </ul>
    </div>
  );
}
