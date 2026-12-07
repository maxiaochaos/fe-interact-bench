(() => {
  const CATALOG = [
    { id: 'react-core', title: 'react-core', category: 'UI Framework', summary: 'Declarative component library for building interactive user interfaces.' },
    { id: 'react-router-kit', title: 'react-router-kit', category: 'Routing', summary: 'Type-safe nested routing and data loaders for React applications.' },
    { id: 'react-query-lite', title: 'react-query-lite', category: 'Data Fetching', summary: 'Async state caching, deduplication, and background refetching for React.' },
    { id: 'vite-bundler', title: 'vite-bundler', category: 'Build Tool', summary: 'Instant native ESM dev server and optimized Rollup production builds.' },
    { id: 'vite-plugin-pwa', title: 'vite-plugin-pwa', category: 'Build Tool', summary: 'Zero-config service worker and offline caching plugin for Vite.' },
    { id: 'playwright-runner', title: 'playwright-runner', category: 'Testing', summary: 'Cross-browser end-to-end automation and deterministic assertions.' },
    { id: 'typescript-strict', title: 'typescript-strict', category: 'Language', summary: 'Strict static type checking presets for large TypeScript monorepos.' },
    { id: 'axe-a11y-guard', title: 'axe-a11y-guard', category: 'Accessibility', summary: 'Automated WCAG 2.1 AA auditing for modern web interfaces.' }
  ];

  let items = [
    { id: 'item-1', title: 'Design System Tokens', likes: 12, liked: false },
    { id: 'item-2', title: 'Virtual Scroll Engine', likes: 24, liked: true },
    { id: 'item-3', title: 'Accessibility Audit Guide', likes: 8, liked: false },
    { id: 'item-4', title: 'Async State Machine', likes: 15, liked: false }
  ];

  const takenUsers = new Set(['admin', 'root', 'system', 'support']);
  let msgSeq = 1;

  const chaos = {
    raceMode: false,
    force500: false,
    slowMs: 40
  };

  function jsonResp(body, status = 200) {
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  function delay(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  const origFetch = window.fetch.bind(window);
  window.fetch = async (input, init = {}) => {
    const rawUrl = typeof input === 'string' ? input : (input && input.url) || '';
    let url;
    try {
      url = new URL(rawUrl, window.location.origin);
    } catch {
      return origFetch(input, init);
    }
    if (!url.pathname.startsWith('/api/')) {
      return origFetch(input, init);
    }

    const method = ((init && init.method) || 'GET').toUpperCase();
    const signal = init && init.signal;
    const waitWithAbort = (ms) => new Promise((resolve, reject) => {
      if (signal && signal.aborted) {
        reject(new DOMException('The operation was aborted.', 'AbortError'));
        return;
      }
      const timer = setTimeout(() => {
        if (signal) signal.removeEventListener('abort', onAbort);
        resolve();
      }, ms);
      function onAbort() {
        clearTimeout(timer);
        reject(new DOMException('The operation was aborted.', 'AbortError'));
      }
      if (signal) signal.addEventListener('abort', onAbort, { once: true });
    });

    // Task 01: /api/search
    if (url.pathname === '/api/search') {
      const q = (url.searchParams.get('q') || '').trim();
      const lower = q.toLowerCase();
      let ms = chaos.slowMs;
      if (chaos.raceMode) {
        ms = lower.startsWith('react') ? 900 : 40;
      }
      await waitWithAbort(ms);
      if (chaos.force500) return jsonResp({ error: 'Injected HTTP 500' }, 500);
      const matched = lower
        ? CATALOG.filter((i) => i.title.toLowerCase().includes(lower) || i.category.toLowerCase().includes(lower) || i.summary.toLowerCase().includes(lower))
        : [];
      return jsonResp({ query: q, items: matched }, 200);
    }

    // Task 03: /api/items
    if (url.pathname === '/api/items' && method === 'GET') {
      await waitWithAbort(30);
      return jsonResp({ items: items.map((x) => ({ ...x })) }, 200);
    }
    const likeMatch = url.pathname.match(/^\/api\/items\/([^/]+)\/like$/);
    if (likeMatch && method === 'POST') {
      await waitWithAbort(chaos.force500 ? 350 : 60);
      if (chaos.force500) return jsonResp({ error: 'Injected HTTP 500' }, 500);
      const body = init.body ? JSON.parse(String(init.body)) : {};
      const target = items.find((i) => i.id === likeMatch[1]);
      if (!target) return jsonResp({ error: 'Not found' }, 404);
      const nextLiked = Boolean(body.liked);
      if (nextLiked !== target.liked) {
        target.liked = nextLiked;
        target.likes += nextLiked ? 1 : -1;
      }
      return jsonResp({ id: target.id, liked: target.liked, likes: target.likes }, 200);
    }
    const itemMatch = url.pathname.match(/^\/api\/items\/([^/]+)$/);
    if (itemMatch && method === 'PATCH') {
      await waitWithAbort(chaos.force500 ? 350 : 60);
      if (chaos.force500) return jsonResp({ error: 'Injected HTTP 500' }, 500);
      const body = init.body ? JSON.parse(String(init.body)) : {};
      const target = items.find((i) => i.id === itemMatch[1]);
      if (!target) return jsonResp({ error: 'Not found' }, 404);
      if (typeof body.title === 'string' && body.title.trim()) target.title = body.title.trim();
      return jsonResp({ id: target.id, title: target.title }, 200);
    }
    if (itemMatch && method === 'DELETE') {
      await waitWithAbort(chaos.force500 ? 350 : 60);
      if (chaos.force500) return jsonResp({ error: 'Injected HTTP 500' }, 500);
      items = items.filter((i) => i.id !== itemMatch[1]);
      return jsonResp({ id: itemMatch[1], deleted: true }, 200);
    }

    // Task 07: /api/check-username
    if (url.pathname === '/api/check-username') {
      const u = (url.searchParams.get('u') || '').trim().toLowerCase();
      await waitWithAbort(80);
      return jsonResp({ username: u, available: !takenUsers.has(u) }, 200);
    }

    // Task 09: /api/messages
    if (url.pathname === '/api/messages' && method === 'POST') {
      await waitWithAbort(chaos.force500 ? 250 : 120);
      if (chaos.force500) return jsonResp({ error: 'Injected HTTP 500' }, 500);
      const body = init.body ? JSON.parse(String(init.body)) : {};
      return jsonResp({ id: 'srv-' + (msgSeq++), clientId: body.clientId || '', text: body.text || '' }, 201);
    }

    return origFetch(input, init);
  };

  function setNativeValue(el, value) {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    if (setter) setter.call(el, value);
    else el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  window.addEventListener('message', async (ev) => {
    const msg = ev.data;
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'BENCH_CHAOS_CONFIG') {
      if (typeof msg.raceMode === 'boolean') chaos.raceMode = msg.raceMode;
      if (typeof msg.force500 === 'boolean') chaos.force500 = msg.force500;
    } else if (msg.type === 'BENCH_RUN_RACE_DEMO') {
      chaos.raceMode = true;
      const input = document.querySelector('input[type="search"], input[type="text"]');
      if (!input) return;
      input.focus();
      setNativeValue(input, 'react');
      await delay(130);
      setNativeValue(input, 'vite');
    } else if (msg.type === 'BENCH_SCROLL_BOTTOM') {
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' });
    } else if (msg.type === 'BENCH_SCROLL_TOP') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  });
})();
