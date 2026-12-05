const CATALOG = [
  {
    id: 'react-core',
    title: 'react-core',
    category: 'UI Framework',
    summary: 'Declarative component library for building interactive user interfaces.',
  },
  {
    id: 'react-router-kit',
    title: 'react-router-kit',
    category: 'Routing',
    summary: 'Type-safe nested routing and data loaders for React applications.',
  },
  {
    id: 'react-query-lite',
    title: 'react-query-lite',
    category: 'Data Fetching',
    summary: 'Async state caching, deduplication, and background refetching for React.',
  },
  {
    id: 'vite-bundler',
    title: 'vite-bundler',
    category: 'Build Tool',
    summary: 'Instant native ESM dev server and optimized Rollup production builds.',
  },
  {
    id: 'vite-plugin-pwa',
    title: 'vite-plugin-pwa',
    category: 'Build Tool',
    summary: 'Zero-config service worker and offline caching plugin for Vite.',
  },
  {
    id: 'playwright-runner',
    title: 'playwright-runner',
    category: 'Testing',
    summary: 'Cross-browser end-to-end automation and deterministic assertions.',
  },
  {
    id: 'typescript-strict',
    title: 'typescript-strict',
    category: 'Language',
    summary: 'Strict static type checking presets for large TypeScript monorepos.',
  },
  {
    id: 'axe-a11y-guard',
    title: 'axe-a11y-guard',
    category: 'Accessibility',
    summary: 'Automated WCAG 2.1 AA auditing for modern web interfaces.',
  },
];

export default function handleMockApi(req, res, next) {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (url.pathname !== '/api/search') {
    next();
    return;
  }

  const q = (url.searchParams.get('q') || '').trim();
  const delayParam = Number(url.searchParams.get('delay') || '40');
  const delay = Number.isFinite(delayParam) && delayParam >= 0 ? delayParam : 40;

  const lower = q.toLowerCase();
  const items = lower
    ? CATALOG.filter(
        (item) =>
          item.title.toLowerCase().includes(lower) ||
          item.category.toLowerCase().includes(lower) ||
          item.summary.toLowerCase().includes(lower),
      )
    : [];

  setTimeout(() => {
    if (res.writableEnded) return;
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ query: q, items }));
  }, delay);
}
