/* استرجاع مخزن البوتات الفرعية من نسخة احتياطية — بمسار محمي بالتوكن.
   ليه: بعد تتابع نشر/ريستارت سريع، التحميل رجع "Loaded 0 saved bots" والمخزن فيه ملفات.
   الخطوات: نسخة جانبيه من المخزن الحالي الأول (إجباري)، وبعدها استبدال شاردات المخزن
   بأحدث snapshot، وبعدها إعادة تشغيل العملية عشان التحميل يحصل من جديد. */
import fs from 'fs';
import path from 'path';
import { storeDir, backupDir, snapshotStore } from './sub_backup.js';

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

/* كل نداء على المسارين بيتسجّل: مين (IP + user-agent) وامتى وإيه اللي اتعمل.
   التوكن هو اللي بيحدد الهوية، والـIP/UA بيساعدوا نعرف مصدر أي نداء غريب. */
const logCall = (route, req, extra = {}) => {
  let ip = '';
  try { ip = String((req.headers && (req.headers['x-forwarded-for'] || req.headers['x-real-ip'])) || req.socket?.remoteAddress || '').split(',')[0].trim(); } catch {}
  const ua = String((req.headers && req.headers['user-agent']) || '').slice(0, 80);
  console.log('[ERIN-SUBRESTORE] call ' + JSON.stringify({ route, ip, ua, at: new Date().toISOString(), ...extra }));
};

/* تشخيص المخزن: إيه اللي على الديسك فعلًا، والمكتبة شايفة إيه.
   مقنّع: أسماء وأحجام بس — مفيش أي محتوى جلسة بيطلع. */
export const installSubDumpRoute = () => {
  if (globalThis.__subDumpRoute) return false;
  globalThis.__subDumpRoute = true;
  global.webRoutes ??= [];
  global.webRoutes.push({
    prefix: '/sub-dump',
    handler: async (req, res) => {
      const send = (c, o) => { res.writeHead(c, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
      if (!authed(req)) return send(404, { ok: false });
      const store = storeDir();
      const tree = [];
      const walk = (dir, depth = 0) => {
        let names = [];
        try { names = fs.readdirSync(dir); } catch { return; }
        for (const n of names.slice(0, 60)) {
          const p = path.join(dir, n);
          let st = null; try { st = fs.statSync(p); } catch { continue; }
          if (st.isDirectory()) { tree.push({ p: p.replace(store, ''), dir: true }); if (depth < 2) walk(p, depth + 1); }
          else tree.push({ p: p.replace(store, ''), size: st.size });
        }
      };
      walk(store);
      let listed = null, listedErr = null;
      try { listed = (global.subBots && typeof global.subBots.list === 'function') ? global.subBots.list() : null; } catch (e) { listedErr = String(e?.message || e).slice(0, 80); }
      /* المكتبة بتحفظ فهرس البوتات (uid::phone) في global config بتاعها. لو مكانه
         نسبي جوه الحاوية، كل نشر بيمسحه وتفضل الجلسات بس — وده اللي بيخلي load()
         يرجع صفر والمخزن مليان. بنشوف المسارات دي بالظبط. */
      const cwd = process.cwd();
      const look = (d) => {
        try {
          return fs.readdirSync(d).slice(0, 40).map((n) => {
            let st = null; try { st = fs.statSync(path.join(d, n)); } catch {}
            return { n, dir: !!(st && st.isDirectory()), size: st ? st.size : 0 };
          });
        } catch (e) { return { error: String(e?.message || e).slice(0, 60) }; }
      };
      /* المسارات المرشّحة لفهرس المكتبة: ./system و ./data جوه الحاوية — لو أي
         واحد منهم مجلد حقيقي مش لينك على الفوليوم، فهو بيتمسح مع كل نشر. */
      const pathInfo = (rel) => {
        const p2 = path.join(cwd, rel);
        try {
          const st = fs.lstatSync(p2);
          const real = st.isSymbolicLink() ? fs.realpathSync(p2) : null;
          let entries = [];
          try { entries = fs.readdirSync(p2).slice(0, 12); } catch {}
          return { rel, symlink: st.isSymbolicLink(), real, dir: st.isDirectory(), entries };
        } catch (e) { return { rel, missing: true }; }
      };
      const paths = ['sub', 'system', 'data'].map(pathInfo);
      let cfgPhoneKeys = null;
      try {
        const m = await import('meowsab');
        const g = m.getGlobalConfig ? await m.getGlobalConfig() : null;
        cfgPhoneKeys = g ? Object.keys(g).filter((k) => /::phone$/.test(k)).length : null;
      } catch (e) { cfgPhoneKeys = 'err:' + String(e?.message || e).slice(0, 40); }
      return send(200, { ok: true, store, counts: counts(store), listed: Array.isArray(listed) ? listed.map(String) : listed, listedErr,
        cwd, cwdEntries: look(cwd), dataDir: look(path.join(cwd, 'data')), paths, cfgPhoneKeys, tree: tree.slice(0, 80) });
    },
  });
  console.log('[ERIN-SUBDUMP] route on /sub-dump');
  return true;
};

/* قراية مفاتيح المخزن من غير مكتبة: شاردات LevelDB، بنقرا البايتات كـlatin1
   ونطلّع أي مفتاح شكله <uid>::<suffix>. قراية بس — مفيش أي كتابة. */
export const installSubKeysRoute = () => {
  if (globalThis.__subKeysRoute) return false;
  globalThis.__subKeysRoute = true;
  global.webRoutes ??= [];
  global.webRoutes.push({
    prefix: '/sub-keys',
    handler: async (req, res, url) => {
      const send = (c, o) => { res.writeHead(c, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
      if (!authed(req)) return send(404, { ok: false });
      const phone = String((url && url.searchParams.get('phone')) || '').replace(/\D/g, '');
      const store = storeDir();
      const suffixes = {};
      const uids = new Set();
      let scanned = 0, bytes = 0, phoneHits = 0, phoneContext = [];
      const keyRe = /([A-Za-z0-9._@+\-]{6,64})::([a-z][a-z0-9\-]{1,24})/g;
      let dirs = [];
      try { dirs = fs.readdirSync(store); } catch (e) { return send(500, { ok: false, error: 'store-unreadable' }); }
      for (const d of dirs) {
        const dp = path.join(store, d);
        let st = null; try { st = fs.statSync(dp); } catch { continue; }
        if (!st.isDirectory()) continue;
        let names = [];
        try { names = fs.readdirSync(dp); } catch { continue; }
        for (const n of names) {
          if (!/\.(ldb|log)$/i.test(n)) continue;
          let buf = null;
          try { buf = fs.readFileSync(path.join(dp, n)); } catch { continue; }
          scanned++; bytes += buf.length;
          const txt = buf.toString('latin1');
          let m;
          keyRe.lastIndex = 0;
          while ((m = keyRe.exec(txt))) {
            const suf = m[2];
            suffixes[suf] = (suffixes[suf] || 0) + 1;
            if (/^[0-9A-Za-z._@+\-]{6,}$/.test(m[1])) uids.add(m[1].slice(0, 4) + '…' + m[1].slice(-4));
          }
          if (phone && phone.length >= 8) {
            let idx = txt.indexOf(phone);
            while (idx >= 0 && phoneContext.length < 5) {
              phoneHits++;
              phoneContext.push(txt.slice(Math.max(0, idx - 40), idx + phone.length + 40).replace(/[^\x20-\x7e]/g, '.'));
              idx = txt.indexOf(phone, idx + 1);
            }
            if (idx >= 0) phoneHits++;
          }
        }
      }
      return send(200, {
        ok: true,
        store,
        scanned,
        bytes,
        suffixCounts: Object.entries(suffixes).sort((a, b) => b[1] - a[1]).slice(0, 20),
        uidSamples: [...uids].slice(0, 15),
        uidCount: uids.size,
        phoneAsked: phone ? phone.length : 0,
        phoneHits,
        phoneContext,
      });
    },
  });
  console.log('[ERIN-SUBKEYS] route on /sub-keys');
  return true;
};

/* إعادة بناء فهرس البوتات الفرعية من الديسك:
   المكتبة بتحمّل البوتات من مفاتيح <uid>::phone، والمفاتيح دي ضاعت والمخزن فيه
   الجلسات بس. بنقرا الشاردات، بنطلّع uid لكل جلسة والرقم من جوه الـcreds، وبعدين
   بنشغّل البوت بنفس الـuid — من غير أي اقتران جديد.
   ما بيتكتبش أي حاجة في المخزن: التشغيل بيقرا الجلسة الموجودة زي ما هي. */
const credsOfStore = (store) => {
  const found = new Map();
  let dirs = [];
  try { dirs = fs.readdirSync(store); } catch { return found; }
  const keyRe = /([0-9a-f]{12})::creds/g;
  const jidRe = /(\d{10,15}):\d+@s\.whatsapp\.net/g;
  for (const d of dirs) {
    const dp = path.join(store, d);
    let st = null; try { st = fs.statSync(dp); } catch { continue; }
    if (!st.isDirectory()) continue;
    let names = [];
    try { names = fs.readdirSync(dp); } catch { continue; }
    for (const n of names) {
      if (!/\.(ldb|log)$/i.test(n)) continue;
      let buf = null;
      try { buf = fs.readFileSync(path.join(dp, n)); } catch { continue; }
      const txt = buf.toString('latin1');
      const uids = new Set();
      let m;
      keyRe.lastIndex = 0;
      while ((m = keyRe.exec(txt))) uids.add(m[1]);
      if (!uids.size) continue;
      const phones = new Set();
      let j;
      jidRe.lastIndex = 0;
      while ((j = jidRe.exec(txt))) phones.add(j[1]);
      for (const uid of uids) {
        if (found.has(uid)) continue;
        found.set(uid, phones.size === 1 ? [...phones][0] : '?');
      }
    }
  }
  return found;
};

export const rebuildSubIndex = async ({ go = false, expect = '' } = {}) => {
  const store = storeDir();
  /* لو في رقم متوقع، الربط بييجي من بايتات المخزن (creds جوه نفس الشارد) —
     ده أدق من خريطة الملف الواحد. غير كده بنستخدم الخريطة العامة. */
  const map = credsOfStore(store);
  const wantNum = String(expect || '').replace(/\D/g, '');
  if (wantNum) {
    try {
      const binds = bindFromStore(store, wantNum).filter((r) => r.kind !== 'wanted' && r.isWanted);
      for (const b of binds) map.set(b.uid, wantNum);
    } catch {}
  }
  const want = String(expect || '').replace(/\D/g, '');
  const mask = (p) => (p && p.length > 3 ? '••••' + p.slice(-3) : p);
  const rows = [...map.entries()].map(([uid, phone]) => ({ uid, phone, match: want ? phone === want : null }));
  const sb = global.subBots;
  const listed = (() => { try { return sb && typeof sb.list === 'function' ? sb.list().map((b) => String(b.phone || '')) : []; } catch { return []; } })();
  const base = {
    ok: true,
    dry: !go,
    store,
    sessions: rows.length,
    phones: rows.map((r) => ({ uid: r.uid.slice(0, 4) + '…', phone: mask(r.phone), match: r.match })),
    running: listed.map(mask),
    matches: rows.filter((r) => r.match === true).length,
  };
  if (!go) return base;
  if (want && base.matches === 0) return { ...base, ok: false, error: 'no-session-for-phone' };
  if (!sb || typeof sb.spawn_ !== 'function') return { ...base, ok: false, error: 'no-spawn-api' };
  const gcfg = typeof sb.gCfg_ === 'function' ? await sb.gCfg_() : {};
  const ver = typeof sb.ver_ === 'function' ? await sb.ver_() : undefined;
  const started = [];
  const failed = [];
  for (const r of rows) {
    if (!r.phone || r.phone === '?') continue;
    if (want && r.phone !== want) continue;
    if (listed.includes(r.phone)) continue;
    try {
      await sb.spawn_(r.uid, r.phone, gcfg, ver);
      const b = typeof sb.get === 'function' ? sb.get(r.uid) : null;
      if (b && typeof b.start === 'function') { try { await b.start(true); } catch (e) { console.error('[ERIN-ERR] sub start', String(e?.message || e).slice(0, 60)); } }
      upsertSubIndex(r.uid, r.phone);
      started.push({ uid: r.uid.slice(0, 4) + '…', phone: mask(r.phone) });
    } catch (e) {
      failed.push({ uid: r.uid.slice(0, 4) + '…', why: String(e?.message || e).slice(0, 60) });
    }
  }
  let after = [];
  try { after = sb.list().map((b) => String(b.phone || '')); } catch {}
  return { ...base, dry: false, started, failed, listedAfter: after.map(mask), listCount: after.length };
};

/* ربط الـuid بالرقم من بايتات المخزن نفسها:
   لكل مفتاح <uid>::creds بنشوف أقرب jid بعده في نفس الملف، والمسافة بينهم.
   ده دليل على المستوى البايتي، مش تخمين — والقرار بيرجع للي بيقرا. */
const bindFromStore = (store, phone) => {
  const want = String(phone || '').replace(/\D/g, '');
  const out = [];
  let dirs = [];
  try { dirs = fs.readdirSync(store); } catch { return out; }
  const keyRe = /([0-9a-f]{12})::creds/g;
  /* بلوكات LevelDB بتقطع اسم الدومين، فبنتعرف على الـjid من الشكل اللي بيفضل
     سليم: أرقام :device@s. */
  const jidRe = /(\d{10,15}):\d+@s\./g;
  const maskJid = (j) => (j && j.length > 6 ? j.slice(0, 4) + '....' + j.slice(-3) : j);
  for (const d of dirs) {
    const dp = path.join(store, d);
    let st = null; try { st = fs.statSync(dp); } catch { continue; }
    if (!st.isDirectory()) continue;
    let names = [];
    try { names = fs.readdirSync(dp); } catch { continue; }
    for (const n of names) {
      if (!/\.(ldb|log)$/i.test(n)) continue;
      let buf = null;
      try { buf = fs.readFileSync(path.join(dp, n)); } catch { continue; }
      /* بايتات LevelDB فيها بايتات تحكم جوه النصوص، فبنشيل كل اللي مش قابل
         للطبع قبل المطابقة — وإلا الـjid بيتقطع (s.w..app.net). */
      const txt = buf.toString('latin1').replace(/[^\x20-\x7e]/g, '');
      const jids = [];
      let j;
      jidRe.lastIndex = 0;
      while ((j = jidRe.exec(txt))) jids.push({ at: j.index, phone: j[1] });
      if (!jids.length) continue;
      /* كمان: أقرب مفتاح (أي نوع) قبل كل jid — بيثبت المفتاح اللي جواه الرقم. */
      const anyKey = [];
      const anyRe = /([0-9a-f]{12})::([a-z][a-z0-9-]{1,24})/g;
      let ak;
      while ((ak = anyRe.exec(txt))) anyKey.push({ at: ak.index, uid: ak[1], suffix: ak[2] });
      const wanted = [];
      for (const jd of jids) {
        if (want && jd.phone !== want) continue;
        let before = null;
        for (const k of anyKey) { if (k.at < jd.at && (!before || k.at > before.at)) before = k; }
        wanted.push({
          jidAt: jd.at,
          phone: maskJid(jd.phone),
          shard: d,
          file: n,
          keyBefore: before ? { uid: before.uid, suffix: before.suffix, distance: jd.at - before.at } : null,
          context: txt.slice(Math.max(0, jd.at - 120), jd.at + 120).replace(/[^\x20-\x7e]/g, '.'),
        });
      }
      if (wanted.length) out.push({ kind: 'wanted', shard: d, file: n, hits: wanted });
      let m;
      keyRe.lastIndex = 0;
      while ((m = keyRe.exec(txt))) {
        const keyAt = m.index;
        let nearest = null;
        for (const jd of jids) {
          const dist = jd.at - keyAt;
          if (dist < 0 || dist > 40000) continue;
          if (!nearest || dist < nearest.dist) nearest = { dist, phone: jd.phone, at: jd.at };
        }
        if (!nearest) continue;
        const ctx = txt.slice(Math.max(0, nearest.at - 60), nearest.at + 60).replace(/[^\x20-\x7e]/g, '.');
        out.push({
          uid: m[1],
          shard: d,
          file: n,
          keyAt,
          jidAt: nearest.at,
          distance: nearest.dist,
          phone: maskJid(nearest.phone),
          isWanted: want ? nearest.phone === want : null,
          context: ctx,
        });
      }
    }
  }
  return out;
};

const readJsonBody = (req) => new Promise((resolve) => {
  let b = '';
  req.on('data', (c) => { b += c; if (b.length > 65536) req.destroy(); });
  req.on('end', () => { try { resolve(JSON.parse(b || '{}')); } catch { resolve({}); } });
  req.on('error', () => resolve({}));
});

/* قراية/تنضيف فهرس البوتات الدايم — ملف الفهرس بس (/data/sub-index.json)،
   مش المخزن. بنشيل الأرقام الميتة عشان الـwatcher ما يفضلش يحاول يشغّلها. */
export const installSubIndexRoute = () => {
  if (globalThis.__subIndexRoute) return false;
  globalThis.__subIndexRoute = true;
  global.webRoutes ??= [];
  global.webRoutes.push({
    prefix: '/sub-index',
    handler: async (req, res, url) => {
      const send = (c, o) => { res.writeHead(c, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
      if (!authed(req)) return send(404, { ok: false });
      const mask = (p) => (p && p.length > 3 ? '••••' + p.slice(-3) : p);
      const idx = readSubIndex();
      const view = () => Object.entries(idx).map(([uid, phone]) => ({ uid: uid.slice(0, 8), phone: mask(String(phone)) }));
      if (String(req.method || '').toUpperCase() !== 'POST') {
        return send(200, { ok: true, file: indexFile(), count: Object.keys(idx).length, entries: view() });
      }
      const b = await readJsonBody(req);
      const prune = (Array.isArray(b && b.prune) ? b.prune : []).map((x) => String(x).replace(/\D/g, '')).filter(Boolean);
      const removed = [];
      for (const [uid, phone] of Object.entries(idx)) {
        if (prune.includes(String(phone))) { delete idx[uid]; removed.push({ uid: uid.slice(0, 8), phone: mask(String(phone)) }); }
      }
      const wrote = writeSubIndex(idx);
      logCall('/sub-index', req, { prune: prune.length, removed: removed.length, wrote });
      return send(200, { ok: wrote, file: indexFile(), removed, count: Object.keys(idx).length, entries: view() });
    },
  });
  console.log('[ERIN-SUBINDEXRT] route on /sub-index');
  return true;
};

export const installSubBindRoute = () => {
  if (globalThis.__subBindRoute) return false;
  globalThis.__subBindRoute = true;
  global.webRoutes ??= [];
  global.webRoutes.push({
    prefix: '/sub-bind',
    handler: async (req, res, url) => {
      const send = (c, o) => { res.writeHead(c, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
      if (!authed(req)) return send(404, { ok: false });
      const phone = String((url && url.searchParams.get('phone')) || '');
      if (!phone) return send(400, { ok: false, error: 'phone-required' });
      const rows = bindFromStore(storeDir(), phone);
      const wantedRows = rows.filter((r) => r.kind === 'wanted');
      const keyRows = rows.filter((r) => r.kind !== 'wanted');
      const bindings = keyRows.filter((r) => r.isWanted);
      return send(200, {
        ok: true,
        rows: keyRows.length,
        wanted: bindings.length,
        bindings,
        all: keyRows.slice(0, 12),
        jidHits: wantedRows.reduce((n, r) => n + r.hits.length, 0),
        jidEvidence: wantedRows,
      });
    },
  });
  console.log('[ERIN-SUBBIND] route on /sub-bind');
  return true;
};

export const installSubRebuildRoute = () => {
  if (globalThis.__subRebuildRoute) return false;
  globalThis.__subRebuildRoute = true;
  global.webRoutes ??= [];
  global.webRoutes.push({
    prefix: '/sub-rebuild',
    handler: async (req, res, url) => {
      const send = (c, o) => { res.writeHead(c, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
      if (!authed(req)) return send(404, { ok: false });
      const go = String((url && url.searchParams.get('go')) || '') === '1';
      const expect = String((url && url.searchParams.get('phone')) || '');
      logCall('/sub-rebuild', req, { go, expect: expect ? expect.slice(-3) : '' });
      try {
        return send(200, await rebuildSubIndex({ go, expect }));
      } catch (e) {
        return send(500, { ok: false, error: String(e?.message || e).slice(0, 120) });
      }
    },
  });
  console.log('[ERIN-SUBREBUILD] route on /sub-rebuild');
  return true;
};

/* فهرس دائم على الفوليوم: المكتبة بتحمّل من مفاتيح <uid>::phone اللي ضاعت،
   فبنكتب إحنا فهرس صغير جنب المخزن (/data/sub-index.json) ونستخدمه وقت الإقلاع
   عشان الجلسات ترجع لوحدها بعد كل نشر. */
export const indexFile = () => {
  /* storeDir بييجي /app/sub (لينك)، وdirname بتاعه /app = مؤقت بيتمسح مع النشر.
     لازم نحل اللينك الأول (/data/sub) عشان الفهرس يعيش على الفوليوم. */
  let dir = storeDir();
  try { dir = fs.realpathSync(dir); } catch {}
  return path.join(path.dirname(dir), 'sub-index.json');
};
export const readSubIndex = () => {
  try { return JSON.parse(fs.readFileSync(indexFile(), 'utf8')) || {}; } catch { return {}; }
};
const writeSubIndex = (map) => {
  try { fs.writeFileSync(indexFile(), JSON.stringify(map, null, 0)); return true; } catch { return false; }
};

/* كتابة/تحديث صف واحد في الفهرس. بنشيل أي uid قديم لنفس الرقم الأول: الرقم الواحد
   بيبقى عليه جهاز واحد، ووجود اتنين في المخزن بيخلّي واتساب يقفل واحد منهم.
   ده كمان اللي بيمنع البوت الجديد (اللي بيتولد من التنصيب) إنه يضيع مع أول نشر. */
export const upsertSubIndex = (uid, phone) => {
  const id = String(uid || '');
  const num = String(phone || '').replace(/\D/g, '');
  if (!id || !num) return { ok: false, why: 'need-uid-and-phone' };
  const idx = readSubIndex();
  const removed = [];
  for (const [k, v] of Object.entries(idx)) {
    if (String(v).replace(/\D/g, '') === num && k !== id) { delete idx[k]; removed.push(k.slice(0, 8)); }
  }
  idx[id] = num;
  const wrote = writeSubIndex(idx);
  console.log('[ERIN-SUBINDEX] upsert', JSON.stringify({ uid: id.slice(0, 8), phone: '••••' + num.slice(-3), removed }));
  return { ok: wrote, removed };
};

/* بعد التحميل: لو نفس الرقم ظاهر بأكتر من uid (بوت قديم ميت + واحد جديد من التنصيب)،
   بنسيب اللي في الفهرس وبنشيل التاني — قبل ما اتنين يفتحوا سوكت على رقم واحد. */
export const dedupeSubBots = async () => {
  const sb = global.subBots;
  if (!sb || typeof sb.list !== 'function' || typeof sb.remove !== 'function') return { ok: false, why: 'no-api' };
  const idx = readSubIndex();
  let list = [];
  try { list = sb.list() || []; } catch { return { ok: false, why: 'list-failed' }; }
  const byPhone = new Map();
  for (const b of list) {
    const id = String(b?.id || b?.uid || '');
    const num = String(b?.phone || '').replace(/\D/g, '');
    if (!id || !num) continue;
    if (!byPhone.has(num)) byPhone.set(num, []);
    byPhone.get(num).push(id);
  }
  const removed = [];
  for (const [num, ids] of byPhone) {
    if (ids.length < 2) continue;
    const keep = ids.find((id) => idx[id]) || ids[0];
    for (const id of ids) {
      if (id === keep) continue;
      try { await sb.remove(id); removed.push({ uid: id.slice(0, 8), kept: keep.slice(0, 8), phone: '••••' + num.slice(-3) }); }
      catch (e) { console.error('[ERIN-ERR] sub dedupe remove', String(e?.message || e).slice(0, 60)); }
    }
  }
  if (removed.length) console.log('[ERIN-SUBDEDUPE]', JSON.stringify({ removed }));
  return { ok: true, removed };
};

/* بيتنادى بعد load: يشغّل أي جلسة في الفهرس ومش شغالة. */
export const autoloadSubIndex = async () => {
  const idx = readSubIndex();
  const uids = Object.keys(idx);
  if (!uids.length) return { ok: true, index: 0, started: 0 };
  const sb = global.subBots;
  if (!sb || typeof sb.spawn_ !== 'function') return { ok: false, error: 'no-spawn-api' };
  const running = new Set();
  try { for (const b of sb.list()) running.add(String(b.phone || '')); } catch {}
  const gcfg = typeof sb.gCfg_ === 'function' ? await sb.gCfg_() : {};
  const ver = typeof sb.ver_ === 'function' ? await sb.ver_() : undefined;
  let started = 0;
  for (const uid of uids) {
    const phone = String(idx[uid] || '');
    if (!phone || running.has(phone)) continue;
    try {
      await sb.spawn_(uid, phone, gcfg, ver);
      const b = typeof sb.get === 'function' ? sb.get(uid) : null;
      if (b && typeof b.start === 'function') { try { await b.start(true); } catch (e) { console.error('[ERIN-ERR] sub start', String(e?.message || e).slice(0, 60)); } }
      started++;
    }
    catch (e) { console.error('[ERIN-ERR] sub autoload', JSON.stringify({ uid: uid.slice(0, 4), why: String(e?.message || e).slice(0, 50) })); }
  }
  console.log('[ERIN-SUBAUTOLOAD]', JSON.stringify({ index: uids.length, started }));
  return { ok: true, index: uids.length, started };
};

export const installSubRestoreRoute = () => {
  if (globalThis.__subRestoreRoute) return false;
  globalThis.__subRestoreRoute = true;
  global.webRoutes ??= [];
  global.webRoutes.push({
    prefix: '/sub-restore',
    handler: async (req, res, url) => {
      const send = (c, o) => { res.writeHead(c, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
      if (!authed(req)) { logCall('/sub-restore', req, { denied: true }); return send(404, { ok: false }); }
      logCall('/sub-restore', req, { go: String((url && url.searchParams.get('go')) || '') === '1' });
      const store = storeDir();
      const bak = backupDir();
      const snaps = (() => { try { return fs.readdirSync(bak).filter((n) => /^snap-\d+$/.test(n)).sort((a, b) => Number(b.slice(5)) - Number(a.slice(5))); } catch { return []; } })();
      const info = { store, storeCount: counts(store), snaps: snaps.slice(0, 5).map((n) => ({ name: n, ...counts(path.join(bak, n)) })) };
      const go = String((url && url.searchParams.get('go')) || '') === '1';
      if (!go) return send(200, { ok: true, dry: true, ...info });
      if (!snaps.length) return send(400, { ok: false, error: 'no-snapshot', ...info });
      const aside = path.join(bak, 'aside-' + Date.now());
      try { fs.cpSync(store, aside, { recursive: true }); }
      catch (e) { return send(500, { ok: false, error: 'aside-failed ' + String(e?.message || e).slice(0, 80), ...info }); }
      /* اختيار النسخة: ?snap=<name> — لازم تكون من القايمة نفسها، مش أي مسار.
         السبب: النسخة الأحدث ساعات بتكون متاخدة بعد ما المخزن اتكسر. */
      const want = String((url && url.searchParams.get('snap')) || '').trim();
      const pick = want && snaps.includes(want) ? want : snaps[0];
      const src = path.join(bak, pick);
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
      console.log('[ERIN-SUBRESTORE] restored', JSON.stringify({ from: pick, aside, copied, failed }));
      setTimeout(() => { try { process.exit(1); } catch {} }, 1500);
      return send(200, { ok: true, from: pick, aside, copied, failed, storeCount: counts(store), restarting: true });
    }
  });

  /* POST/GET /sub-snapshot — نسخة أمان من المخزن قبل أي نشر.
     إجراء النشر: ننادي المسار ده الأول؛ لو رجع ok=false النشر مايبدأش. */
  global.webRoutes.push({
    prefix: '/sub-snapshot',
    handler: async (req, res) => {
      const send = (c, o) => { res.writeHead(c, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
      if (!authed(req)) { logCall('/sub-snapshot', req, { denied: true }); return send(404, { ok: false }); }
      logCall('/sub-snapshot', req, {});
      const keep = Math.max(3, Number(process.env.SUB_SNAP_KEEP || 6));
      const r = snapshotStore({ keep });
      const snaps = (() => { try { return fs.readdirSync(backupDir()).filter((n) => /^snap-\d+$/.test(n)).sort((a, b) => Number(b.slice(5)) - Number(a.slice(5))); } catch { return []; } })();
      return send(r?.ok ? 200 : 500, { ...r, keep, snaps: snaps.slice(0, keep), newest: snaps[0] || null });
    }
  });
  return true;
};
