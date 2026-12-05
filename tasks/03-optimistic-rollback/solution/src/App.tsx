import { useEffect, useRef, useState } from 'react';

export interface Item {
  id: string;
  title: string;
  likes: number;
  liked: boolean;
}

export default function App() {
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');

  // Track last server-confirmed state & per-item sequence for race-free optimistic rollback
  const confirmedRef = useRef<Map<string, Item>>(new Map());
  const likeSeqRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    let active = true;
    fetch('/api/items')
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to load items (${res.status})`);
        return res.json() as Promise<{ items: Item[] }>;
      })
      .then((data) => {
        if (!active) return;
        setItems(data.items);
        confirmedRef.current = new Map(data.items.map((i) => [i.id, { ...i }]));
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setErrorBanner(err instanceof Error ? err.message : 'Failed to load items');
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleToggleLike = (item: Item) => {
    const nextLiked = !item.liked;
    const nextLikes = item.likes + (nextLiked ? 1 : -1);
    const seq = (likeSeqRef.current.get(item.id) ?? 0) + 1;
    likeSeqRef.current.set(item.id, seq);

    setErrorBanner(null);
    setItems((prev) =>
      prev.map((it) =>
        it.id === item.id ? { ...it, liked: nextLiked, likes: nextLikes } : it,
      ),
    );

    fetch(`/api/items/${encodeURIComponent(item.id)}/like`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ liked: nextLiked }),
    })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`Like update failed (HTTP ${res.status}). Changes rolled back.`);
        }
        return (await res.json()) as { id: string; liked: boolean; likes: number };
      })
      .then((serverData) => {
        if (likeSeqRef.current.get(item.id) !== seq) return;
        const confirmed = confirmedRef.current.get(item.id);
        const updatedConfirmed: Item = {
          ...(confirmed ?? item),
          liked: serverData.liked,
          likes: serverData.likes,
        };
        confirmedRef.current.set(item.id, updatedConfirmed);
        setItems((prev) =>
          prev.map((it) =>
            it.id === item.id
              ? { ...it, liked: serverData.liked, likes: serverData.likes }
              : it,
          ),
        );
      })
      .catch((err: unknown) => {
        if (likeSeqRef.current.get(item.id) !== seq) return;
        const confirmed = confirmedRef.current.get(item.id);
        if (confirmed) {
          setItems((prev) =>
            prev.map((it) =>
              it.id === item.id
                ? { ...it, liked: confirmed.liked, likes: confirmed.likes }
                : it,
            ),
          );
        }
        setErrorBanner(
          err instanceof Error ? err.message : 'Failed to update like. Rolled back.',
        );
      });
  };

  const startRename = (item: Item) => {
    setEditingId(item.id);
    setDraftTitle(item.title);
    setErrorBanner(null);
  };

  const cancelRename = () => {
    setEditingId(null);
    setDraftTitle('');
  };

  const saveRename = (item: Item) => {
    const trimmed = draftTitle.trim();
    if (!trimmed || trimmed === item.title) {
      cancelRename();
      return;
    }

    const previousTitle = item.title;
    setEditingId(null);
    setDraftTitle('');
    setErrorBanner(null);

    setItems((prev) =>
      prev.map((it) => (it.id === item.id ? { ...it, title: trimmed } : it)),
    );

    fetch(`/api/items/${encodeURIComponent(item.id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: trimmed }),
    })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`Rename failed (HTTP ${res.status}). Restored "${previousTitle}".`);
        }
        return (await res.json()) as { id: string; title: string };
      })
      .then((serverData) => {
        const confirmed = confirmedRef.current.get(item.id);
        if (confirmed) {
          confirmedRef.current.set(item.id, { ...confirmed, title: serverData.title });
        }
        setItems((prev) =>
          prev.map((it) =>
            it.id === item.id ? { ...it, title: serverData.title } : it,
          ),
        );
      })
      .catch((err: unknown) => {
        setItems((prev) =>
          prev.map((it) =>
            it.id === item.id ? { ...it, title: previousTitle } : it,
          ),
        );
        setErrorBanner(
          err instanceof Error ? err.message : 'Rename failed. Rolled back.',
        );
      });
  };

  const handleDelete = (item: Item, originalIndex: number) => {
    setErrorBanner(null);
    if (editingId === item.id) {
      cancelRename();
    }

    setItems((prev) => prev.filter((it) => it.id !== item.id));

    fetch(`/api/items/${encodeURIComponent(item.id)}`, {
      method: 'DELETE',
    })
      .then((res) => {
        if (!res.ok) {
          throw new Error(`Delete failed (HTTP ${res.status}). Restored "${item.title}".`);
        }
        confirmedRef.current.delete(item.id);
      })
      .catch((err: unknown) => {
        const snapshot = confirmedRef.current.get(item.id) ?? item;
        setItems((prev) => {
          if (prev.some((it) => it.id === snapshot.id)) return prev;
          const next = [...prev];
          const insertAt = Math.min(originalIndex, next.length);
          next.splice(insertAt, 0, snapshot);
          return next;
        });
        setErrorBanner(
          err instanceof Error ? err.message : 'Delete failed. Item restored.',
        );
      });
  };

  return (
    <main className="page">
      <header className="header">
        <h1>Optimistic Item Manager</h1>
        <p className="subtitle">
          Instant optimistic mutations with exact rollback when the server returns an error.
        </p>
      </header>

      {errorBanner && (
        <div role="alert" className="alert-banner">
          <span>{errorBanner}</span>
          <button
            type="button"
            className="dismiss-btn"
            onClick={() => setErrorBanner(null)}
            aria-label="Dismiss error"
          >
            Dismiss
          </button>
        </div>
      )}

      {loading ? (
        <p role="status">Loading items...</p>
      ) : items.length === 0 ? (
        <p className="empty-state">No items remaining.</p>
      ) : (
        <ul className="item-list">
          {items.map((item, index) => {
            const isEditing = editingId === item.id;
            return (
              <li key={item.id} className="item-card">
                <div className="item-main">
                  {isEditing ? (
                    <div className="edit-row">
                      <label htmlFor={`edit-${item.id}`} className="sr-only">
                        Edit title
                      </label>
                      <input
                        id={`edit-${item.id}`}
                        type="text"
                        aria-label="Edit title"
                        value={draftTitle}
                        onChange={(e) => setDraftTitle(e.target.value)}
                      />
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => saveRename(item)}
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={cancelRename}
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <h2 className="item-title">{item.title}</h2>
                  )}
                </div>

                <div className="item-actions">
                  <button
                    type="button"
                    className={`btn btn-like ${item.liked ? 'is-liked' : ''}`}
                    aria-pressed={item.liked}
                    aria-label={`${item.liked ? 'Liked' : 'Like'} (${item.likes}) ${item.title}`}
                    onClick={() => handleToggleLike(item)}
                  >
                    {item.liked ? 'Liked' : 'Like'} ({item.likes})
                  </button>

                  {!isEditing && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      aria-label={`Rename ${item.title}`}
                      onClick={() => startRename(item)}
                    >
                      Rename
                    </button>
                  )}

                  <button
                    type="button"
                    className="btn btn-danger"
                    aria-label={`Delete ${item.title}`}
                    onClick={() => handleDelete(item, index)}
                  >
                    Delete
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
