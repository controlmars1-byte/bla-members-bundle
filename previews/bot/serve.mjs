// Local review only: node previews/bot/serve.mjs, then open http://localhost:4180/bot-preview/
// Passes GET requests to a site you are already running (PREVIEW_API). Everything else is refused, so it cannot write.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';

const HERE = resolve(new URL('.', import.meta.url).pathname), SITE = resolve(HERE, '../../site');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' };
export function previewServer(api) {
  return createServer(async (req, res) => {
    if (req.method !== 'GET') { res.writeHead(405); return res.end('Read-only preview'); }
    const url = new URL(req.url, 'http://preview');
    if (url.pathname.startsWith('/api/')) {
      try {
        const r = await fetch(new URL(url.pathname + url.search, api), { headers: { cookie: req.headers.cookie || '' } });
        res.writeHead(r.status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return res.end(Buffer.from(await r.arrayBuffer()));
      } catch { res.writeHead(502); return res.end('{}'); }
    }
    const own = url.pathname.startsWith('/bot-preview/'), root = own ? HERE : SITE;
    const file = resolve(root, '.' + decodeURIComponent(own ? url.pathname.slice(12) : url.pathname).replace(/\/$/, '/index.html'));
    try {
      if (!file.startsWith(root + sep)) throw 0;
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(body);
    } catch { res.writeHead(404); res.end('Not found'); }
  });
}
if (process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname)) {
  previewServer(process.env.PREVIEW_API || 'http://localhost:8787').listen(4180, '127.0.0.1', () => console.log('http://localhost:4180/bot-preview/'));
}
