/* نقل بيانات الفوليوم: تصدير /data كملف tar.gz، استيراده على فوليوم جديد، وقائمة الملفات.
   + مسار إرسال محمي عشان اختبار حقيقي بعد النقل. كل المسارات بتتحمي بتوكن /web.js. */
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';

const DATA = () => process.env.DATA_DIR || '/data';
const TMP = '/tmp/erin_data_upload.tgz';

const tarExists = () => new Promise((resolve) => {
  try {
    const p = spawn('tar', ['--version']);
    p.on('error', () => resolve(false));
    p.on('close', (c) => resolve(c === 0));
  } catch { resolve(false); }
});

const walk = (dir, out) => {
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    try {
      if (e.isDirectory()) walk(p, out);
      else if (e.isFile()) out.push({ p, size: fs.statSync(p).size });
    } catch {}
  }
  return out;
};

const readBodyToFile = (req, file, maxBytes) => new Promise((resolve, reject) => {
  let size = 0;
  const ws = fs.createWriteStream(file);
  req.on('data', (c) => {
    size += c.length;
    if (size > maxBytes) { try { req.destroy(); ws.destroy(); } catch {} reject(new Error('too large')); return; }
    ws.write(c);
  });
  req.on('end', () => ws.end(() => resolve(size)));
  req.on('error', reject);
});

export const installDataRoutes = ({ getClient } = {}) => {
  if (globalThis.__dataOps) return false;
  globalThis.__dataOps = true;
  global.webRoutes ??= [];

  /* GET /data-list — إحصاء بسيط قبل النقل */
  global.webRoutes.push({
    prefix: '/data-list',
    handler: async (req, res) => {
      const send = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
      const files = walk(DATA(), []);
      const bytes = files.reduce((a, f) => a + f.size, 0);
      const top = files.sort((a, b) => b.size - a.size).slice(0, 12).map((f) => ({ name: f.p.replace(DATA(), ''), kb: Math.round(f.size / 1024) }));
      return send(200, { ok: true, dir: DATA(), files: files.length, mb: Math.round(bytes / 1048576 * 10) / 10, top });
    }
  });

  /* GET /data-export — tar.gz كامل للفوليوم */
  global.webRoutes.push({
    prefix: '/data-export',
    handler: async (req, res) => {
      if (String(req.method || '').toUpperCase() !== 'GET') { res.writeHead(405); return res.end('GET only'); }
      const hasTar = await tarExists();
      if (!hasTar) { res.writeHead(500, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ ok: false, error: 'tar missing' })); }
      const files = walk(DATA(), []);
      console.log('[ERIN-DATA] export start', JSON.stringify({ files: files.length }));
      res.writeHead(200, { 'content-type': 'application/gzip', 'content-disposition': 'attachment; filename="erin-data.tgz"', 'cache-control': 'no-store' });
      const p = spawn('tar', ['-czf', '-', '-C', DATA(), '.']);
      p.stdout.pipe(res);
      let err = '';
      p.stderr.on('data', (d) => { err += d.toString(); });
      p.on('close', (code) => {
        console.log('[ERIN-DATA] export done', JSON.stringify({ code, err: err.slice(0, 120) }));
        try { res.end(); } catch {}
      });
    }
  });

  /* POST /data-import — نفس الملف يرجع يتفك على /data (بعد ما الفوليوم الجديد يتركّب) */
  global.webRoutes.push({
    prefix: '/data-import',
    handler: async (req, res) => {
      const send = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
      if (String(req.method || '').toUpperCase() !== 'POST') return send(405, { ok: false, error: 'POST only' });
      try {
        const size = await readBodyToFile(req, TMP, 800 * 1024 * 1024);
        const hasTar = await tarExists();
        if (!hasTar) return send(500, { ok: false, error: 'tar missing' });
        const code = await new Promise((resolve) => {
          const p = spawn('tar', ['-xzf', TMP, '-C', DATA()]);
          let err = '';
          p.stderr.on('data', (d) => { err += d.toString(); });
          p.on('close', (c) => { console.log('[ERIN-DATA] import tar', JSON.stringify({ c, err: err.slice(0, 160) })); resolve(c); });
        });
        const files = walk(DATA(), []);
        const bytes = files.reduce((a, f) => a + f.size, 0);
        console.log('[ERIN-DATA] import done', JSON.stringify({ size, code, files: files.length, mb: Math.round(bytes / 1048576) }));
        return send(code === 0 ? 200 : 500, { ok: code === 0, bytes: size, files: files.length, mb: Math.round(bytes / 1048576) });
      } catch (e) {
        return send(500, { ok: false, error: String(e?.message || e).slice(0, 160) });
      }
    }
  });

  /* POST /send {to,text} — اختبار إرسال حقيقي من البوت */
  global.webRoutes.push({
    prefix: '/send',
    handler: async (req, res) => {
      const send = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
      if (String(req.method || '').toUpperCase() !== 'POST') return send(405, { ok: false, error: 'POST only' });
      let body = '';
      req.on('data', (c) => { body += c; if (body.length > 20000) req.destroy(); });
      req.on('end', async () => {
        try {
          const j = JSON.parse(body || '{}');
          const to = String(j.to || '').replace(/[^0-9]/g, '');
          const text = String(j.text || '').slice(0, 1000);
          if (!to || !text) return send(400, { ok: false, error: 'to/text required' });
          const client = typeof getClient === 'function' ? getClient() : null;
          const sock = client && client.sock;
          if (!sock) return send(503, { ok: false, error: 'not connected' });
          const r = await sock.sendMessage(to + '@s.whatsapp.net', { text });
          console.log('[ERIN-DATA] send ok', JSON.stringify({ tail: to.slice(-3), id: r?.key?.id || '' }));
          return send(200, { ok: true, id: r?.key?.id || '' });
        } catch (e) {
          console.log('[ERIN-DATA] send failed', String(e?.message || e).slice(0, 160));
          return send(500, { ok: false, error: String(e?.message || e).slice(0, 160) });
        }
      });
    }
  });

  return true;
};
