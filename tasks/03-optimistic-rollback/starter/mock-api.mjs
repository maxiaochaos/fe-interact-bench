let items = [
  { id: 'item-1', title: 'Design System Tokens', likes: 12, liked: false },
  { id: 'item-2', title: 'Virtual Scroll Engine', likes: 24, liked: true },
  { id: 'item-3', title: 'Accessibility Audit Guide', likes: 8, liked: false },
  { id: 'item-4', title: 'Async State Machine', likes: 15, liked: false },
];

function readBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        resolve({});
      }
    });
  });
}

export default async function handleMockApi(req, res, next) {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (!url.pathname.startsWith('/api/items')) {
    next();
    return;
  }

  if (req.method === 'GET' && url.pathname === '/api/items') {
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ items }));
    return;
  }

  const likeMatch = url.pathname.match(/^\/api\/items\/([^/]+)\/like$/);
  if (req.method === 'POST' && likeMatch) {
    const id = likeMatch[1];
    const body = await readBody(req);
    const target = items.find((i) => i.id === id);
    if (!target) {
      res.statusCode = 404;
      res.end(JSON.stringify({ error: 'Not found' }));
      return;
    }
    const nextLiked = Boolean(body.liked);
    if (nextLiked !== target.liked) {
      target.liked = nextLiked;
      target.likes += nextLiked ? 1 : -1;
    }
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ id: target.id, liked: target.liked, likes: target.likes }));
    return;
  }

  const itemMatch = url.pathname.match(/^\/api\/items\/([^/]+)$/);
  if (req.method === 'PATCH' && itemMatch) {
    const id = itemMatch[1];
    const body = await readBody(req);
    const target = items.find((i) => i.id === id);
    if (!target) {
      res.statusCode = 404;
      res.end(JSON.stringify({ error: 'Not found' }));
      return;
    }
    if (typeof body.title === 'string' && body.title.trim()) {
      target.title = body.title.trim();
    }
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ id: target.id, title: target.title }));
    return;
  }

  if (req.method === 'DELETE' && itemMatch) {
    const id = itemMatch[1];
    items = items.filter((i) => i.id !== id);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ id, deleted: true }));
    return;
  }

  next();
}
