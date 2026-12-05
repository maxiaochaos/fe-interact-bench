import { useEffect, useRef, useState } from 'react';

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
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<SearchItem[]>([]);
  const [resolvedQuery, setResolvedQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const requestSeqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const trimmed = query.trim();

    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }

    const seq = ++requestSeqRef.current;

    if (!trimmed) {
      setItems([]);
      setResolvedQuery('');
      setLoading(false);
      setError(null);
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError(null);

    fetch(`/api/search?q=${encodeURIComponent(trimmed)}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`Search failed with status ${res.status}`);
        }
        return (await res.json()) as SearchResponse;
      })
      .then((data) => {
        if (seq !== requestSeqRef.current) return;
        setItems(data.items);
        setResolvedQuery(data.query);
        setLoading(false);
        setError(null);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || seq !== requestSeqRef.current) return;
        const message =
          err instanceof Error ? err.message : 'Unable to complete search.';
        setError(message);
        setItems([]);
        setLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [query]);

  return (
    <main className="page">
      <header className="header">
        <h1>Package Search</h1>
        <p className="subtitle">
          Search packages in real time with race-condition protection.
        </p>
      </header>

      <div className="search-box">
        <label htmlFor="package-search-input" className="search-label">
          Search packages
        </label>
        <div className="input-row">
          <input
            id="package-search-input"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search packages..."
            autoComplete="off"
          />
          {query.length > 0 && (
            <button
              type="button"
              className="clear-btn"
              onClick={() => setQuery('')}
              aria-label="Clear search"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      <section aria-label="Search results" className="results-section">
        {loading && (
          <p role="status" className="status-text">
            Searching...
          </p>
        )}

        {error && (
          <div role="alert" className="error-box">
            {error}
          </div>
        )}

        {!query.trim() && !loading && !error && (
          <p className="empty-text">Type a keyword to search packages.</p>
        )}

        {query.trim() && !loading && !error && items.length === 0 && (
          <p className="empty-text">No results found for &ldquo;{resolvedQuery || query.trim()}&rdquo;.</p>
        )}

        {query.trim() && !error && items.length > 0 && (
          <>
            <p className="result-count">
              {items.length} {items.length === 1 ? 'result' : 'results'} for &ldquo;{resolvedQuery}&rdquo;
            </p>
            <ul className="result-list">
              {items.map((item) => (
                <li key={item.id} className="result-card">
                  <div className="card-top">
                    <h2 className="card-title">{item.title}</h2>
                    <span className="card-badge">{item.category}</span>
                  </div>
                  <p className="card-summary">{item.summary}</p>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </main>
  );
}
