/* استرجاع مخزن البوتات الفرعية من نسخة احتياطية — بمسار محمي بالتوكن.
   ليه: بعد تتابع نشر/ريستارت سريع، التحميل رجع "Loaded 0 saved bots" والمخزن فيه ملفات.
   الخطوات: نسخة جانبيه من المخزن الحالي الأول (إجباري)، وبعدها استبدال شاردات المخزن
   بأحدث snapshot، وبعدها إعادة تشغيل العملية عشان التحميل يحصل من جديد. */
import fs from 'fs';
import path from 'path';
import { storeDir, backupDir } from './sub_backup.js';

const tokOf = () => String(process.env.ERIN_ADMIN_TOKEN || '').trim();
const authed = (req) => {
  const t = tokOf();
  if (!t) return false;
  const g = String((req.headers && req.headers['x-erin-token']) || '').trim();
  return !!g && g === t;
};
const counts = (dir) => {
  let files = 0, bytes = 0;
  try {
    for (const d of fs.readdirSync(dir)) {
      const p = path.join(dir, d);
      let st = null; try { st = fs.statSync(p); } catch { continue; }
      if (!st.isDirectory()) { files++; bytes += st.size; continue; }
      for (const f of fs.readdirSync(p)) { try { const s2 = fs.statSync(path.join(p, f)); files++; bytes += s2.size; } catch {} }
    }
  } catch {}
  return { files, bytes };
};

export const installSubRestoreRoute = () => {
  if (globalThis.__subRestoreRoute) return false;
  globalThis.__subRestoreRoute = true;
  global.webRoutes ??= [];
  global.webRoutes.push({
    prefix: '/sub-restore',
    handler: async (req, res, url) => {
      const send = (c, o) => { res.writeHead(c, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
      if (!authed(req)) return send(404, { ok: false });
      const store = storeDir();
      const bak = backupDir();
      const snaps = (() => { try { return fs.readdirSync(bak).filter((n) => /^snap-\d+$/.test(n)).sort((a, b) => Number(b.slice(5)) - Number(a.slice(5))); } catch { return []; } })();
      const info = { store, storeCount: counts(store), snaps: snaps.slice(0, 3).map((n) => ({ name: n, ...counts(path.join(bak, n)) })) };
      const go = String((url && url.searchParams.get('go')) || '') === '1';
      if (!go) return send(200, { ok: true, dry: true, ...info });
      if (!snaps.length) return send(400, { ok: false, error: 'no-snapshot', ...info });
      const aside = path.join(bak, 'aside-' + Date.now());
      try { fs.cpSync(store, aside, { recursive: true }); }
      catch (e) { return send(500, { ok: false, error: 'aside-failed ' + String(e?.message || e).slice(0, 80), ...info }); }
      const src = path.join(bak, snaps[0]);
      let copied = 0, failed = [];
      try {
        for (const name of fs.readdirSync(src)) {
          if (name === 'LOCK' || name === '.erin.lock') continue;
          const sp = path.join(src, name);
          const dp = path.join(store, name);
          try {
            if (fs.statSync(sp).isDirectory()) { fs.rmSync(dp, { recursive: true, force: true }); fs.cpSync(sp, dp, { recursive: true }); }
            else fs.copyFileSync(sp, dp);
            copied++;
          } catch (e) { failed.push(name); }
        }
      } catch (e) { return send(500, { ok: false, error: 'copy-failed ' + String(e?.message || e).slice(0, 80), aside }); }
      console.log('[ERIN-SUBRESTORE] restored', JSON.stringify({ from: snaps[0], aside, copied, failed }));
      setTimeout(() => { try { process.exit(1); } catch {} }, 1500);
      return send(200, { ok: true, from: snaps[0], aside, copied, failed, storeCount: counts(store), restarting: true });
    }
  });
  return true;
};
