/**
 * EataLyft Horizon — Custom Next.js Dev Server
 * Uses the Next.js programmatic API directly, bypassing the unstable
 * parent-child IPC architecture used by `next dev` in v15.5.x.
 */

const { createServer } = require('http');
const { parse } = require('url');
const next = require('next');
const { startWebSocketServer } = require('./websocket');

const port = parseInt(process.env.PORT || '5000', 10);
const hostname = process.env.HOST || '0.0.0.0';
const dev = process.env.NODE_ENV !== 'production';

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
      const parsedUrl = parse(req.url, true);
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

