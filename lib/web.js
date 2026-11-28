import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'web');
global.webRoutes ??= []; // {prefix, handler(req,res,url)}
export const publicBase = () => {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, '');
  if (process.env.RAILWAY_PUBLIC_DOMAIN) return 'https://' + process.env.RAILWAY_PUBLIC_DOMAIN;
  return null;
};
const pages = { '/makeup': 'makeup.html' };
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    let p = url.pathname.replace(/\/+$/, '') || '/';
    if (pages[p]) {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' });
      return res.end(fs.readFileSync(path.join(dir, pages[p])));
    }
    for (const r of global.webRoutes) if (p === r.prefix || p.startsWith(r.prefix + '/')) return await r.handler(req, res, url);
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('not found');
  } catch (e) { try { res.writeHead(500); res.end('error'); } catch {} }
});
server.on('error', e => console.log('[web] error', e.message));
server.listen(Number(process.env.PORT) || 3000, '0.0.0.0', () => console.log('[web] listening'));
