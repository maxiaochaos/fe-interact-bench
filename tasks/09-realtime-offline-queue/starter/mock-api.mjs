let seq = 1;

export default function handleMockApi(req, res, next) {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (req.method !== 'POST' || url.pathname !== '/api/messages') {
    next();
    return;
  }

  let raw = '';
  req.on('data', (c) => {
    raw += c;
  });
  req.on('end', () => {
    let body = {};
    try {
      body = raw ? JSON.parse(raw) : {};
    } catch {
      body = {};
    }
    res.statusCode = 201;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        id: `srv-${seq++}`,
        clientId: body.clientId || '',
        text: body.text || '',
      }),
    );
  });
}
