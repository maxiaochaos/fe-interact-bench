import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, type Plugin, type ViteDevServer, type PreviewServer } from 'vite';
import react from '@vitejs/plugin-react';

type MockHandler = (
  req: IncomingMessage,
  res: ServerResponse,
  next: () => void,
) => void | Promise<void>;

function createMockApiPlugin(): Plugin {
  let cachedHandler: MockHandler | null | undefined;

  async function loadHandler(root: string): Promise<MockHandler | null> {
    if (cachedHandler !== undefined) return cachedHandler;
    const candidates = [
      path.join(root, 'mock-api.mjs'),
      path.join(root, 'src', 'mock-api.mjs'),
    ];
    for (const file of candidates) {
      if (fs.existsSync(file)) {
        const mod = await import(pathToFileURL(file).href);
        const fn = mod.default ?? mod.handleMockApi;
        if (typeof fn === 'function') {
          cachedHandler = fn as MockHandler;
          return cachedHandler;
        }
      }
    }
    cachedHandler = null;
    return null;
  }

  function attach(server: ViteDevServer | PreviewServer) {
    const root = server.config.root;
    server.middlewares.use((req, res, next) => {
      if (!req.url || !req.url.startsWith('/api/')) {
        next();
        return;
      }
      loadHandler(root)
        .then((handler) => {
          if (!handler) {
            next();
            return;
          }
          return handler(req, res, next);
        })
        .catch((err) => {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: String(err) }));
        });
    });
  }

  return {
    name: 'fe-interact-bench-mock-api',
    configureServer(server) {
      attach(server);
    },
    configurePreviewServer(server) {
      attach(server);
    },
  };
}

export default defineConfig({
  plugins: [react(), createMockApiPlugin()],
  server: {
    host: '127.0.0.1',
  },
  preview: {
    host: '127.0.0.1',
  },
});
