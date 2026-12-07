const TAKEN = new Set(['admin', 'root', 'system', 'support']);

export default function handleMockApi(req, res, next) {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (url.pathname !== '/api/check-username') {
    next();
    return;
  }
  const u = (url.searchParams.get('u') || '').trim().toLowerCase();
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({ username: u, available: !TAKEN.has(u) }));
}
