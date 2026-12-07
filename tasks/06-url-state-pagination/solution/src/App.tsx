import { useEffect, useMemo, useState } from 'react';
import { CATEGORIES, PRODUCTS, type Category } from './catalog';

const PAGE_SIZE = 8;

type FilterCategory = 'All' | Category;

interface UrlState {
  q: string;
  category: FilterCategory;
  page: number;
}

function readUrlState(): UrlState {
  const params = new URLSearchParams(window.location.search);
  const q = params.get('q') ?? '';
  const rawCat = params.get('category') ?? 'All';
  const category: FilterCategory = (CATEGORIES as string[]).includes(rawCat)
    ? (rawCat as Category)
    : 'All';
  const rawPage = Number.parseInt(params.get('page') ?? '1', 10);
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;
  return { q, category, page };
}

function buildSearchString(state: UrlState): string {
  const params = new URLSearchParams();
  if (state.q.trim()) params.set('q', state.q.trim());
  if (state.category !== 'All') params.set('category', state.category);
  if (state.page > 1) params.set('page', String(state.page));
  const qs = params.toString();
  return qs ? `?${qs}` : window.location.pathname;
}

export default function App() {
  const [urlState, setUrlState] = useState<UrlState>(() => readUrlState());

  useEffect(() => {
    const onPopState = () => {
      setUrlState(readUrlState());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const filtered = useMemo(() => {
    const lower = urlState.q.trim().toLowerCase();
    return PRODUCTS.filter((p) => {
      if (urlState.category !== 'All' && p.category !== urlState.category) {
        return false;
      }
      if (lower && !p.name.toLowerCase().includes(lower)) return false;
      return true;
    });
  }, [urlState.q, urlState.category]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(Math.max(1, urlState.page), totalPages);

  // Clamp invalid out-of-range page in URL without breaking history stack
  useEffect(() => {
    if (urlState.page !== currentPage) {
      const clamped: UrlState = { ...urlState, page: currentPage };
      setUrlState(clamped);
      window.history.replaceState(null, '', buildSearchString(clamped));
    }
  }, [urlState, currentPage]);

  const commitState = (next: UrlState) => {
    setUrlState(next);
    window.history.pushState(null, '', buildSearchString(next));
  };

  const pageItems = filtered.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );

  return (
    <main className="page">
      <header className="header">
        <h1>Cloud Catalog</h1>
        <p className="subtitle">
          URL-synchronized search, category filtering, and browser history pagination.
        </p>
      </header>

      <section className="controls" aria-label="Catalog filters">
        <div className="field">
          <label htmlFor="catalog-search">Search catalog</label>
          <input
            id="catalog-search"
            type="search"
            value={urlState.q}
            placeholder="Search products..."
            onChange={(e) =>
              commitState({
                q: e.target.value,
                category: urlState.category,
                page: 1,
              })
            }
          />
        </div>

        <div className="field">
          <label htmlFor="catalog-category">Category</label>
          <select
            id="catalog-category"
            value={urlState.category}
            onChange={(e) =>
              commitState({
                q: urlState.q,
                category: e.target.value as FilterCategory,
                page: 1,
              })
            }
          >
            <option value="All">All</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </section>

      <p className="count-line" role="status">
        Showing {pageItems.length} of {filtered.length} products
      </p>

      {pageItems.length === 0 ? (
        <p className="empty">No products found.</p>
      ) : (
        <ul className="product-grid">
          {pageItems.map((item) => (
            <li key={item.id} className="product-card">
              <span className="cat-pill">{item.category}</span>
              <h2 className="product-name">{item.name}</h2>
              <p className="product-price">${item.price}/mo</p>
            </li>
          ))}
        </ul>
      )}

      <nav className="pagination" aria-label="Pagination">
        <button
          type="button"
          className="page-btn"
          disabled={currentPage <= 1}
          onClick={() =>
            commitState({ ...urlState, page: Math.max(1, currentPage - 1) })
          }
        >
          Previous
        </button>
        <span className="page-indicator">
          Page {currentPage} of {totalPages}
        </span>
        <button
          type="button"
          className="page-btn"
          disabled={currentPage >= totalPages}
          onClick={() =>
            commitState({
              ...urlState,
              page: Math.min(totalPages, currentPage + 1),
            })
          }
        >
          Next
        </button>
      </nav>
    </main>
  );
}
