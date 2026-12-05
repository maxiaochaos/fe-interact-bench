import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DEPARTMENTS,
  RECORDS,
  STATUSES,
  type Department,
  type RecordStatus,
} from './data';

const ROW_HEIGHT = 44;
const VIEWPORT_HEIGHT = 440;
const OVERSCAN = 6;

type SortOrder = 'none' | 'desc' | 'asc';

export default function App() {
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState<'All' | Department>('All');
  const [status, setStatus] = useState<'All' | RecordStatus>('All');
  const [sortOrder, setSortOrder] = useState<SortOrder>('none');
  const [selectedIds, setSelectedIds] = useState<Set<number>>(() => new Set());
  const [scrollTop, setScrollTop] = useState(0);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const selectAllRef = useRef<HTMLInputElement | null>(null);

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = RECORDS.filter((row) => {
      if (department !== 'All' && row.department !== department) return false;
      if (status !== 'All' && row.status !== status) return false;
      if (q && !row.name.toLowerCase().includes(q)) return false;
      return true;
    });

    if (sortOrder === 'desc') {
      return [...list].sort((a, b) => b.score - a.score || a.id - b.id);
    }
    if (sortOrder === 'asc') {
      return [...list].sort((a, b) => a.score - b.score || a.id - b.id);
    }
    return list;
  }, [search, department, status, sortOrder]);

  // Reset scroll position when filter/sort changes
  useEffect(() => {
    setScrollTop(0);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [search, department, status, sortOrder]);

  const selectedInFilteredCount = useMemo(() => {
    if (selectedIds.size === 0 || filteredRecords.length === 0) return 0;
    let count = 0;
    for (const r of filteredRecords) {
      if (selectedIds.has(r.id)) count++;
    }
    return count;
  }, [filteredRecords, selectedIds]);

  const allFilteredSelected =
    filteredRecords.length > 0 &&
    selectedInFilteredCount === filteredRecords.length;
  const someFilteredSelected =
    selectedInFilteredCount > 0 && !allFilteredSelected;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someFilteredSelected;
    }
  }, [someFilteredSelected]);

  const toggleSelectAllFiltered = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        for (const r of filteredRecords) {
          next.delete(r.id);
        }
      } else {
        for (const r of filteredRecords) {
          next.add(r.id);
        }
      }
      return next;
    });
  };

  const toggleRow = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const cycleSort = () => {
    setSortOrder((prev) => {
      if (prev === 'none') return 'desc';
      if (prev === 'desc') return 'asc';
      return 'none';
    });
  };

  const totalRows = filteredRecords.length;
  const startIndex = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
  const visibleCount = Math.ceil(VIEWPORT_HEIGHT / ROW_HEIGHT) + OVERSCAN * 2;
  const endIndex = Math.min(totalRows, startIndex + visibleCount);
  const visibleRows = filteredRecords.slice(startIndex, endIndex);
  const paddingTop = startIndex * ROW_HEIGHT;
  const paddingBottom = Math.max(0, (totalRows - endIndex) * ROW_HEIGHT);

  const sortLabel =
    sortOrder === 'desc'
      ? 'Sort by Score (Desc)'
      : sortOrder === 'asc'
        ? 'Sort by Score (Asc)'
        : 'Sort by Score';

  return (
    <main className="page">
      <header className="header">
        <h1>Virtualized Data Table</h1>
        <p className="subtitle">
          10,000 records with virtual scrolling, multi-condition filtering, and scoped selection.
        </p>
      </header>

      <section className="controls" aria-label="Table filters">
        <div className="field">
          <label htmlFor="search-records">Search records</label>
          <input
            id="search-records"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name..."
          />
        </div>

        <div className="field">
          <label htmlFor="filter-department">Department</label>
          <select
            id="filter-department"
            value={department}
            onChange={(e) => setDepartment(e.target.value as 'All' | Department)}
          >
            <option value="All">All</option>
            {DEPARTMENTS.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="filter-status">Status</label>
          <select
            id="filter-status"
            value={status}
            onChange={(e) => setStatus(e.target.value as 'All' | RecordStatus)}
          >
            <option value="All">All</option>
            {STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <div className="field action-field">
          <button type="button" className="sort-btn" onClick={cycleSort}>
            {sortLabel}
          </button>
        </div>
      </section>

      <div className="summary-bar" role="status" aria-live="polite">
        <span>
          Showing <strong>{filteredRecords.length}</strong> of{' '}
          <strong>{RECORDS.length}</strong> records
        </span>
        <span>
          Selected: <strong>{selectedIds.size}</strong>
        </span>
      </div>

      <div
        className="table-shell"
        role="table"
        aria-label="Records table"
        aria-rowcount={filteredRecords.length + 1}
      >
        <div role="rowgroup" className="table-head">
          <div role="row" aria-rowindex={1} className="table-row header-row">
            <div role="columnheader" className="cell cell-check">
              <input
                ref={selectAllRef}
                type="checkbox"
                aria-label="Select all filtered rows"
                checked={allFilteredSelected}
                onChange={toggleSelectAllFiltered}
              />
            </div>
            <div role="columnheader" className="cell">
              Name
            </div>
            <div role="columnheader" className="cell">
              Department
            </div>
            <div role="columnheader" className="cell">
              Status
            </div>
            <div role="columnheader" className="cell cell-num">
              Score
            </div>
          </div>
        </div>

        <div
          ref={scrollContainerRef}
          role="rowgroup"
          className="table-body"
          style={{ height: `${VIEWPORT_HEIGHT}px` }}
          onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
        >
          <div
            role="presentation"
            style={{
              paddingTop: `${paddingTop}px`,
              paddingBottom: `${paddingBottom}px`,
            }}
          >
            {visibleRows.map((row, idx) => {
              const checked = selectedIds.has(row.id);
              return (
                <div
                  key={row.id}
                  role="row"
                  aria-rowindex={startIndex + idx + 2}
                  className={`table-row body-row ${checked ? 'is-selected' : ''}`}
                  style={{ height: `${ROW_HEIGHT}px` }}
                >
                  <div role="cell" className="cell cell-check">
                    <input
                      type="checkbox"
                      aria-label={`Select ${row.name}`}
                      checked={checked}
                      onChange={() => toggleRow(row.id)}
                    />
                  </div>
                  <div role="cell" className="cell cell-name">
                    {row.name}
                  </div>
                  <div role="cell" className="cell">
                    {row.department}
                  </div>
                  <div role="cell" className="cell">
                    <span className={`status-pill status-${row.status.toLowerCase()}`}>
                      {row.status}
                    </span>
                  </div>
                  <div role="cell" className="cell cell-num">
                    {row.score}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </main>
  );
}
