// Tiny static server for local preview and tests: node scripts/serve.mjs [port]
import http from 'node:http'; import { readFile } from 'node:fs/promises'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../site'), port = +process.argv[2] || 4173;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.xml': 'application/xml', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
http.createServer(async (q, s) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(root, path.normalize(p)); if (!f.startsWith(root)) { s.statusCode = 403; return s.end(); }
  try { const b = await readFile(f); s.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream'); s.end(b); } catch { s.statusCode = 404; s.end('not found'); }
}).listen(port, () => console.log(`http://localhost:${port}`));
