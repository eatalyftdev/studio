/**
 * EataLyft Horizon — Custom Next.js Dev Server
 * Uses the Next.js programmatic API directly, bypassing the unstable
 * parent-child IPC architecture used by `next dev` in v15.5.x.
 */

const { createServer } = require('http');
const next = require('next');
const { startWebSocketServer } = require('./websocket');

const port = parseInt(process.env.PORT || '5000', 10);
const hostname = process.env.HOST || '0.0.0.0';
const dev = process.env.NODE_ENV !== 'production';

// Parse the request URL without the legacy `url.parse` (Node DEP0169).
// Next.js consumes the object we hand it (`pathname` + `query`), so building
// the legacy shape from WHATWG `URL` keeps behaviour identical, warning-free.
function parseRequestUrl(rawUrl) {
  const base = `http://${hostname === '0.0.0.0' ? 'localhost' : hostname}:${port}`;
  const url = new URL(rawUrl || '/', base);
  const query = Object.create(null);
  for (const [key, value] of url.searchParams) {
    if (key in query) query[key] = [].concat(query[key], value);
    else query[key] = value;
  }
  return {
    pathname: url.pathname,
    search: url.search,
    query,
    path: `${url.pathname}${url.search}`,
    href: `${url.pathname}${url.search}`,
  };
}

console.log(`\n > EataLyft Horizon starting on http://${hostname}:${port} (dev=${dev})\n`);

// Start WebSocket Engine within system
try {
  startWebSocketServer();
} catch (wsErr) {
  console.warn('WebSocket server failed to start alongside Next.js:', wsErr.message);
}

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  createServer(async (req, res) => {
    try {
      const parsedUrl = parseRequestUrl(req.url);
      await handle(req, res, parsedUrl);
    } catch (err) {
      console.error('Request handler error:', req.url, err);
      res.statusCode = 500;
      res.end('Internal server error');
    }
  })
    .once('error', (err) => {
      console.error('Server error:', err);
      process.exit(1);
    })
    .listen(port, hostname, () => {
      console.log(`\n ✓ EataLyft Horizon ready on http://localhost:${port}\n`);
    });
}).catch((err) => {
  console.error('Failed to prepare Next.js app:', err);
  process.exit(1);
});

