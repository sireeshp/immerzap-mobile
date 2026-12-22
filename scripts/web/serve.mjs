// Serves the built website as a static host would: node scripts/web/serve.mjs [folder] [port]
import { createServer } from 'node:http';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';

const root = resolve(process.argv[2] ?? 'dist');
const port = Number(process.argv[3] ?? 8090);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.ttf': 'font/ttf', '.xml': 'application/xml', '.txt': 'text/plain' };
const file = p => existsSync(p) && statSync(p).isFile();

/** An address with an id, such as /shop/abc, is served by the page built as /shop/[id]. */
function dynamic(parts) {
  const last = parts.length - 1;
  const folder = join(root, ...parts.slice(0, last));
  const page = existsSync(folder) ? readdirSync(folder).find(n => /^\[[^\]]+\]\.html$/.test(n)) : undefined;
  if (page) return join(folder, page);
  return join(root, '+not-found.html');
}

createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  const at = join(root, path);
  const found = [at, `${at}.html`, join(at, 'index.html'), join(root, '(tabs)', `${path}.html`)].find(file)
    ?? dynamic(path.split('/').filter(Boolean));
  res.writeHead(found.endsWith('+not-found.html') ? 404 : 200, { 'Content-Type': TYPES[extname(found)] ?? 'application/octet-stream' });
  res.end(readFileSync(found));
}).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}`));
