import { useEffect, useRef, useState } from 'react';
import { SERIES_30D, SERIES_7D, type MetricPoint } from './metrics';

type RangeKey = '7D' | '30D';

const TOOLTIP_WIDTH = 196;

export default function App() {
  const [range, setRange] = useState<RangeKey>('7D');
  const [activePoint, setActivePoint] = useState<MetricPoint | null>(null);
  const [tooltipLeft, setTooltipLeft] = useState(0);

  const chartAreaRef = useRef<HTMLDivElement | null>(null);

  const data = range === '7D' ? SERIES_7D : SERIES_30D;
  const maxRequests = Math.max(...data.map((d) => d.requests), 1);
  const totalRequests = data.reduce((acc, d) => acc + d.requests, 0);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActivePoint(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const activateBar = (point: MetricPoint, targetEl: HTMLElement) => {
    const container = chartAreaRef.current;
    if (container) {
      const cRect = container.getBoundingClientRect();
      const bRect = targetEl.getBoundingClientRect();
      const desiredCenter = bRect.left - cRect.left + bRect.width / 2;
      const half = TOOLTIP_WIDTH / 2;
      const minLeft = 4;
      const maxLeft = Math.max(minLeft, cRect.width - TOOLTIP_WIDTH - 4);
      const clamped = Math.min(maxLeft, Math.max(minLeft, desiredCenter - half));
      setTooltipLeft(clamped);
    }
    setActivePoint(point);
  };

  return (
    <main className="page">
      <header className="header">
        <div>
          <h1>Traffic Metrics</h1>
          <p className="subtitle">
            Responsive request volume chart with keyboard navigation and viewport-clamped tooltips.
          </p>
        </div>

        <div className="range-toggle" role="group" aria-label="Time range">
          <button
            type="button"
            className={`toggle-btn ${range === '7D' ? 'is-active' : ''}`}
            aria-pressed={range === '7D'}
            onClick={() => {
              setRange('7D');
              setActivePoint(null);
            }}
          >
            7D
          </button>
          <button
            type="button"
            className={`toggle-btn ${range === '30D' ? 'is-active' : ''}`}
            aria-pressed={range === '30D'}
            onClick={() => {
              setRange('30D');
              setActivePoint(null);
            }}
          >
            30D
          </button>
        </div>
      </header>

      <p className="summary-line" role="status">
        Total Requests: <strong>{totalRequests.toLocaleString('en-US')}</strong>
      </p>

      <section
        className="chart-card"
        aria-label="Request volume bar chart"
        onMouseLeave={() => setActivePoint(null)}
      >
        <div ref={chartAreaRef} className="chart-area">
          {activePoint && (
            <div
              role="tooltip"
              className="chart-tooltip"
              style={{ left: `${tooltipLeft}px`, width: `${TOOLTIP_WIDTH}px` }}
            >
              <div className="tt-title">{activePoint.label}</div>
              <div className="tt-value">
                {activePoint.requests.toLocaleString('en-US')} requests
              </div>
              <div className="tt-sub">Error rate: {activePoint.errorRate}</div>
            </div>
          )}

          <div
            className="bars-row"
            style={{
              gridTemplateColumns: `repeat(${data.length}, minmax(0, 1fr))`,
            }}
          >
            {data.map((point) => {
              const pct = Math.max(18, Math.round((point.requests / maxRequests) * 100));
              const isActive = activePoint?.id === point.id;
              return (
                <div key={point.id} className="bar-col">
                  <div className="bar-track">
                    <button
                      type="button"
                      className={`bar-btn ${isActive ? 'is-active' : ''}`}
                      style={{ height: `${pct}%` }}
                      aria-label={`${point.label}: ${point.requests.toLocaleString('en-US')} requests`}
                      onMouseEnter={(e) => activateBar(point, e.currentTarget)}
                      onFocus={(e) => activateBar(point, e.currentTarget)}
                      onClick={(e) => activateBar(point, e.currentTarget)}
                    >
                      <span className="sr-only">{point.label}</span>
                    </button>
                  </div>
                  <span className="bar-label" aria-hidden="true">
                    {point.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </main>
  );
}
