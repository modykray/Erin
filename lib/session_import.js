/* استيراد جلسة واتساب جاهزة (بعد اقتران اتعمل من مكان تاني) بدون أي محاولة اقتران من Railway.
   المسار محمي بنفس توكن المسارات التشخيصية، وبيستقبل JSON بالشكل:
     { "files": { "creds.json": "<base64>", "pre-key-1.json": "<base64>", ... } }
   بيعمل باك أب لأي جلسة موجودة قبل ما يكتب، وبعد الكتابة بيفتح الاتصال بالجلسة الجديدة. */
import fs from 'fs';
import path from 'path';
import { startReconnect, isReconnecting, setReconnectPaused } from './reconnect.js';

const MAX_BODY = 24 * 1024 * 1024;
const NAME_RE = /^[A-Za-z0-9._-]{1,80}$/;

const readBody = (req) => new Promise((resolve, reject) => {
  let size = 0;
  const chunks = [];
  req.on('data', (c) => {
    size += c.length;
    if (size > MAX_BODY) { reject(new Error('body too large')); try { req.destroy(); } catch {} return; }
    chunks.push(c);
  });
  req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
  req.on('error', reject);
});

export const installSessionImportRoute = ({ getClient } = {}) => {
  if (globalThis.__sessionImport) return false;
  globalThis.__sessionImport = true;
  global.webRoutes ??= [];
  global.webRoutes.push({
    prefix: '/session-import',
    handler: async (req, res) => {
      const send = (code, obj) => {
        res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
        res.end(JSON.stringify(obj));
      };
      if (String(req.method || '').toUpperCase() !== 'POST') return send(405, { ok: false, error: 'POST only' });

      let body;
      try { body = JSON.parse(await readBody(req)); } catch (e) { return send(400, { ok: false, error: 'bad json: ' + String(e?.message || e).slice(0, 80) }); }

      const files = body && body.files;
      if (!files || typeof files !== 'object' || Array.isArray(files)) return send(400, { ok: false, error: 'files missing' });
      const names = Object.keys(files);
      if (!names.length || names.length > 4000) return send(400, { ok: false, error: 'bad file count' });
      const bad = names.find((n) => !NAME_RE.test(n));
      if (bad) return send(400, { ok: false, error: 'bad filename' });

      const dir = path.resolve(process.env.SESSION_PATH || './session');
      let backup = null;
      try {
        if (fs.existsSync(dir) && fs.readdirSync(dir).length) {
          backup = dir + '_backup_' + Date.now();
          fs.cpSync(dir, backup, { recursive: true });
        }
        fs.mkdirSync(dir, { recursive: true });
        let bytes = 0;
        for (const n of names) {
          const buf = Buffer.from(String(files[n] || ''), 'base64');
          bytes += buf.length;
          fs.writeFileSync(path.join(dir, n), buf);
        }
        const client = typeof getClient === 'function' ? getClient() : null;
        let reconnected = false;
        if (client && typeof client.restart === 'function' && !isReconnecting()) {
          setReconnectPaused(false); /* الاستيراد بييجي بأمر صريح، فالإيقاف مش بيطبّق هنا */
          reconnected = startReconnect({ client, reason: 'session-import' });
        }
        console.log('[ERIN-IMPORT] session imported', JSON.stringify({ files: names.length, bytes, backup: !!backup, reconnected }));
        return send(200, { ok: true, files: names.length, bytes, backup: !!backup, reconnected });
      } catch (e) {
        console.log('[ERIN-IMPORT] failed', String(e?.message || e).slice(0, 160));
        return send(500, { ok: false, error: String(e?.message || e).slice(0, 160) });
      }
    }
  });
  return true;
};
