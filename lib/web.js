import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'web');
global.webRoutes ??= []; // {prefix, handler(req,res,url)}

/* ===== بوابة توكن للمسارات التشخيصية =====
   المسارات دي بتسرب بيانات أو بتعمل أفعال (إرسال، TTS مدفوع، استهلاك كوتا).
   من غير التوكن الصح بترجع 404 بالظبط زي ما تكون مش موجودة.
   التوكن في env باسم ERIN_ADMIN_TOKEN، ولو مش متظبط كله مقفول. */
const PROTECTED = new Set(['/tgcreds', '/gemtest', '/aitest', '/bans', '/riofix', '/stktest', '/groups', '/cmds', '/adhantest', '/lastin', '/health', '/session-import', '/data-list', '/data-export', '/data-import', '/sub-restore', '/sub-snapshot', '/btn-selftest', '/guard-selftest', '/song-probe', '/azl-probe', '/send', '/gtest', '/rastest']);
const adminToken = () => String(process.env.ERIN_ADMIN_TOKEN || '').trim();
const sameTok = (a, b) => {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
};
const isAdminReq = (req, url) => {
  const t = adminToken();
  if (!t) return false;
  const given = String((req.headers && (req.headers['x-erin-token'] || req.headers['X-Erin-Token'])) || url.searchParams.get('t') || '').trim();
  return !!given && sameTok(given, t);
};
export const publicBase = () => {
  if (process.env.TEST_BASE) return process.env.TEST_BASE;
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, '');
  if (process.env.RAILWAY_PUBLIC_DOMAIN) return 'https://' + process.env.RAILWAY_PUBLIC_DOMAIN;
  return 'https://erin-production-11ef7f8a.up.railway.app';
};
const pages = { '/makeup': 'makeup.html', '/passgen': 'passgen.html' };

/* ===== ملفات الميديا بتاعتنا: /media/<file> من مجلد assets =====
   بنستخدمها في الأوامر اللي بتاخد لينك (زي الكاروسيل) عشان مفيش لينك خارجي يموت */
const ASSETS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets');
const MIME = {
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp',
  '.mp4': 'video/mp4', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4',
};
const serveMedia = (req, res, url) => {
  let name = '';
  try { name = decodeURIComponent(url.pathname.slice('/media/'.length)).replace(/\\/g, '/'); } catch {}
  const file = path.join(ASSETS, name);
  const safe = name && !name.includes('..') && !path.isAbsolute(name) && file.startsWith(ASSETS + path.sep);
  if (!safe || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404, { 'content-type': 'text/plain' });
    return res.end('not found');
  }
  const stat = fs.statSync(file);
  const head = {
    'content-type': MIME[path.extname(name).toLowerCase()] || 'application/octet-stream',
    'accept-ranges': 'bytes',
    'cache-control': 'public, max-age=86400',
  };
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || ''));
  if (m) {
    let start = m[1] ? Number(m[1]) : 0;
    let end = m[2] ? Number(m[2]) : stat.size - 1;
    if (start >= stat.size || start > end) {
      res.writeHead(416, { 'content-range': 'bytes */' + stat.size });
      return res.end();
    }
    end = Math.min(end, stat.size - 1);
    res.writeHead(206, { ...head, 'content-range': `bytes ${start}-${end}/${stat.size}`, 'content-length': end - start + 1 });
    return fs.createReadStream(file, { start, end }).pipe(res);
  }
  res.writeHead(200, { ...head, 'content-length': stat.size });
  return fs.createReadStream(file).pipe(res);
};
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    let p = url.pathname.replace(/\/+$/, '') || '/';
    if (pages[p]) {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' });
      return res.end(fs.readFileSync(path.join(dir, pages[p])));
    }
    if (p.startsWith('/media/')) return serveMedia(req, res, url);
    for (const r of global.webRoutes) {
      if (p !== r.prefix && !p.startsWith(r.prefix + '/')) continue;
      if (PROTECTED.has(r.prefix) && !isAdminReq(req, url)) {
        res.writeHead(404, { 'content-type': 'text/plain' });
        return res.end('not found');
      }
      return await r.handler(req, res, url);
    }
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('not found');
  } catch (e) { try { res.writeHead(500); res.end('error'); } catch {} }
});
server.on('error', e => console.log('[web] error', e.message));
server.listen(Number(process.env.PORT) || 8080, '0.0.0.0', () => console.log('[web] listening'));
