/* موقع التنصيب: أي حد يفتح /install، يدخل رقمه، ياخد كود ربط، يدخله في
   واتساب > الأجهزة المرتبطة، فيقوم له بوت فرعي بأوامر إيرن، وياخد لينك لوحة
   خاصة بيه زي لوحة المطور بس محبوسة على جلسة رقمه هو.

   مفيش سقف لعدد البوتات الفرعية (قرار صاحب البوت). اللي موجود:
   - SUB_IP_PER_HOUR: أقصى طلبات من نفس الـIP في الساعة (افتراضي 5، بسيط مش خانق).
   - SUB_NUM_COOLDOWN_MS: أقل مدة بين طلب وطلب لنفس الرقم (افتراضي دقيقة).
   - SUB_INSTALL_OFF=1 أو المفتاح من الأمر .تنصيب_موقع: يقفل الاستقبال كله فورًا.
   - قفل بوت فرعي واحد فورًا: .تنصيب_موقع قفل <رقم> → subBots.removeByPhone.

   العزل: الموقع بيستخدم global.subBots بس (add/on/get) — مبيلمسش سيشن البوت
   الأساسي ولا sock بتاعه، والجلسة بتتخزن في مجلد لوحدها على الفوليوم.
   اللينك اللي بيرجع بيتعمل بتوكن scope='own' مربوط بالرقم ده، فاللوحة بتفتح
   جلسة الرقم ده بس. */
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { issueToken, panelLinkFor } from './panel.js';

const DATA = () => process.env.DATA_DIR || '/data';
const STORE_PATH = () => path.join(DATA(), 'sub_install.json');

const IP_PER_HOUR = () => Math.max(1, Number(process.env.SUB_IP_PER_HOUR || 5) || 5);
const NUM_COOLDOWN_MS = () => Math.max(0, Number(process.env.SUB_NUM_COOLDOWN_MS || 60 * 1000) || 0);
const SESSION_TTL_MS = 10 * 60 * 1000;
const MAX_SESSIONS = 60;

let store = null;
const load = () => {
  if (store) return store;
  try { store = JSON.parse(fs.readFileSync(STORE_PATH(), 'utf8')); } catch { store = null; }
  if (!store || typeof store !== 'object') store = { off: false, nums: {} };
  if (!store.nums || typeof store.nums !== 'object') store.nums = {};
  if (!store.removes || typeof store.removes !== 'object') store.removes = {};
  return store;
};
const save = () => {
  try {
    fs.mkdirSync(DATA(), { recursive: true });
    fs.writeFileSync(STORE_PATH(), JSON.stringify(store), { mode: 0o600 });
  } catch (e) { console.log('[ERIN-INSTALL-WEB] save fail', e?.message); }
};

export const isOff = () => {
  if (String(process.env.SUB_INSTALL_OFF || '') === '1') return true;
  return !!load().off;
};
export const setOff = (v) => { const s = load(); s.off = !!v; save(); console.log('[ERIN-INSTALL-WEB] switch', s.off ? 'off' : 'on'); return s.off; };

/* ===== الأرقام ===== */
export const normalizeNumber = (raw) => {
  let d = String(raw || '').replace(/[^0-9]/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('0') && d.length === 11) d = '20' + d.slice(1);   /* مصري محلي */
  if (d.startsWith('0')) d = d.replace(/^0+/, '');
  if (!/^[1-9]\d{9,14}$/.test(d)) return null;
  return d;
};
const mask = (n) => {
  const s = String(n || '');
  return s.length < 6 ? '***' : s.slice(0, 3) + '••••' + s.slice(-3);
};

/* ===== الحدود ===== */
const ipHits = new Map();
export const ipAllowed = (ip) => {
  const now = Date.now();
  const arr = (ipHits.get(ip) || []).filter((t) => now - t < 3600 * 1000);
  ipHits.set(ip, arr);
  if (ipHits.size > 5000) ipHits.clear();
  return arr.length < IP_PER_HOUR();
};
const noteIp = (ip) => { const a = ipHits.get(ip) || []; a.push(Date.now()); ipHits.set(ip, a); };

const numWaitMs = (num) => {
  const last = Number(load().nums[num] || 0);
  if (!last) return 0;
  const left = NUM_COOLDOWN_MS() - (Date.now() - last);
  return left > 0 ? left : 0;
};
const noteNum = (num) => {
  const s = load();
  s.nums[num] = Date.now();
  const keys = Object.keys(s.nums);
  if (keys.length > 500) {
    keys.sort((a, b) => s.nums[a] - s.nums[b]).slice(0, keys.length - 500).forEach((k) => delete s.nums[k]);
  }
  save();
};

export const subCount = () => {
  try {
    const list = global.subBots?.list?.();
    if (Array.isArray(list)) return list.length;
  } catch {}
  return 0;
};

/* قفل بوت فرعي واحد فورًا (للمالك): بنفصل الجلسة ونشيلها من المخزن */
export const closeSub = async (number) => {
  const num = normalizeNumber(number) || String(number || '').replace(/[^0-9]/g, '');
  const sub = global.subBots;
  if (!num) return { ok: false, why: 'bad_number' };
  if (!sub) return { ok: false, why: 'no_sub' };
  try {
    if (typeof sub.removeByPhone === 'function') {
      const done = await sub.removeByPhone(num);
      console.log('[ERIN-INSTALL-WEB] closed sub', JSON.stringify({ num: mask(num), done: !!done }));
      return { ok: !!done, num: mask(num) };
    }
  } catch (e) {
    console.log('[ERIN-INSTALL-WEB] close fail', String(e?.message || e).slice(0, 60));
  }
  return { ok: false, why: 'close_failed', num: mask(num) };
};

/* ===== طلب حذف من صاحب الرقم =====
   الصفحة بتسجّل الطلب بس (مفيش تحقق من ملكية الرقم من غير اقتران)،
   والمالك بينفّذه بأمر .تنصيب_موقع حذف <رقم>. وبرضه صاحب الرقم يقدر يفصل
   نفسه فورًا من واتساب > الأجهزة المرتبطة من غير ما يستنى حد. */
export const requestRemoval = ({ number, ip } = {}) => {
  const num = normalizeNumber(number);
  if (!num) return { error: 'bad_number' };
  const key = 'rm:' + String(ip || '');
  if (!ipAllowed(key)) return { error: 'ip_limit' };
  noteIp(key);
  const s = load();
  s.removes[num] = { at: Date.now(), ip: String(ip || '').slice(0, 40) };
  const keys = Object.keys(s.removes);
  if (keys.length > 500) {
    keys.sort((a, b) => (s.removes[a].at || 0) - (s.removes[b].at || 0)).slice(0, keys.length - 500).forEach((k) => delete s.removes[k]);
  }
  save();
  console.log('[ERIN-INSTALL-WEB] removal requested', JSON.stringify({ num: mask(num) }));
  return { ok: true, num: mask(num) };
};

export const pendingRemovals = () => Object.entries(load().removes)
  .map(([num, v]) => ({ num, at: v?.at || 0 }))
  .sort((a, b) => b.at - a.at)
  .map((x) => ({ num: mask(x.num), at: x.at }));

/* حذف فعلي: فصل الجلسة + مسح مجلداتها من على الفوليوم */
export const purgeSub = async (number) => {
  const num = normalizeNumber(number) || String(number || '').replace(/[^0-9]/g, '');
  if (!num) return { ok: false, why: 'bad_number' };
  const closed = await closeSub(num);
  let removedDirs = 0;
  try {
    const root = path.join(DATA(), 'sub');
    for (const name of fs.readdirSync(root)) {
      if (!String(name).includes(num)) continue;
      const full = path.join(root, name);
      if (!full.startsWith(root + path.sep)) continue;
      fs.rmSync(full, { recursive: true, force: true });
      removedDirs++;
    }
  } catch (e) {
    console.log('[ERIN-INSTALL-WEB] purge dirs fail', String(e?.message || e).slice(0, 60));
  }
  const s = load();
  if (s.removes[num]) { delete s.removes[num]; save(); }
  console.log('[ERIN-INSTALL-WEB] purged', JSON.stringify({ num: mask(num), dirs: removedDirs, closed: !!closed.ok }));
  return { ok: true, num: mask(num), closed: !!closed.ok, dirs: removedDirs };
};

/* ===== الجلسات المؤقتة ===== */
const sessions = new Map();      /* sid -> {num, uid, code, state, at, panel} */
const byUid = new Map();         /* uid -> sid */

const gc = () => {
  const now = Date.now();
  for (const [sid, rec] of sessions) {
    if (now - rec.at > SESSION_TTL_MS) { sessions.delete(sid); byUid.delete(rec.uid); }
  }
  if (sessions.size > MAX_SESSIONS) {
    const first = sessions.keys().next().value;
    if (first) { const r = sessions.get(first); sessions.delete(first); if (r) byUid.delete(r.uid); }
  }
};

const newSid = () => crypto.randomBytes(18).toString('hex');

export const publicInfo = () => ({
  open: !isOff(),
  off: isOff(),
  subs: subCount(),
});

/* ===== بدء التنصيب =====
   بيرجع {sid, code} لما الكود يوصل، أو {error}. مبيلمسش سيشن البوت الأساسي. */
export const startInstall = async ({ number, ip, waitMs = 9000 } = {}) => {
  if (isOff()) return { error: 'off' };
  const num = normalizeNumber(number);
  if (!num) return { error: 'bad_number' };
  if (globalThis.erinInstallBusy) return { error: 'busy' };
  const wait = numWaitMs(num);
  if (wait) return { error: 'num_wait', waitSec: Math.ceil(wait / 1000) };
  if (!ipAllowed(ip)) return { error: 'ip_limit' };

  const sub = global.subBots;
  if (!sub || typeof sub.add !== 'function') return { error: 'no_sub' };

  /* حماية: لو الرقم ده مربوط وشغّال بالفعل، طلب كود جديد بيعمل جهاز تاني على نفس
     الرقم — وواتساب بيقفل واحد منهم (500 badSession / 401 loggedOut). فبنرفض. */
  try {
    const live = (sub.list?.() || []).find((b) => b && b.connected === true && String(b.phone || '').replace(/\D/g, '') === num);
    if (live) { console.log('[ERIN-INSTALL-WEB] refuse-live', JSON.stringify({ num: mask(num) })); return { error: 'already_live', number: mask(num) }; }
  } catch {}

  gc();
  noteIp(ip);
  noteNum(num);

  const sid = newSid();
  const rec = { num, uid: null, code: null, state: 'starting', at: Date.now(), panel: null };
  sessions.set(sid, rec);

  /* المكتبة بتبعت 'pair' ساعات قبل ما add ترجّع الـuid، فالحدث كان بيضيع والكود يفضل
     null والصفحة تقعد على شرايط فاضية. بنسجّل كل حدث pair ونطابقه بعد ما الـuid يوصل. */
  const pairSeen = [];
  const onPair = (id, code) => {
    const pid = String(id || '');
    pairSeen.push({ id: pid, code: String(code || ''), at: Date.now() });
    if (pairSeen.length > 20) pairSeen.shift();
    if (!rec.uid || pid !== String(rec.uid)) return;
    rec.code = String(code || '');
    rec.state = 'code';
    console.log('[ERIN-INSTALL-WEB] code ready', JSON.stringify({ num: mask(num) }));
  };
  const onReady = (id) => {
    if (!rec.uid || id !== rec.uid) return;
    rec.state = 'ready';
    /* البوت اللي بيتولد من التنصيب لازم يتكتب في الفهرس (مع مسح أي صف قديم لنفس الرقم)،
       وإلا يضيع مع أول نشر أو يتفتح مرتين على نفس الرقم. */
    try { import('./sub_restore.js').then((m) => m.upsertSubIndex?.(rec.uid, rec.num)).catch(() => {}); } catch {}
    try { rec.panel = panelLinkFor(issueToken(num, 'own')); } catch (e) { rec.panel = null; }
    console.log('[ERIN-INSTALL-WEB] sub ready', JSON.stringify({ num: mask(num) }));
    cleanup();
  };
  const onError = (id, err) => {
    if (!rec.uid || id !== rec.uid) return;
    rec.state = 'error';
    console.log('[ERIN-INSTALL-WEB] sub error', String(err?.message || err).slice(0, 60));
    cleanup();
  };
  const cleanup = () => {
    try { sub.off?.('pair', onPair); sub.off?.('ready', onReady); sub.off?.('error', onError); } catch {}
  };

  try {
    sub.on('pair', onPair);
    sub.on('ready', onReady);
    sub.on('error', onError);
    globalThis.erinNewPairCode?.();
    globalThis.erinInstallBusy = true;
    rec.uid = await sub.add(num);
    byUid.set(rec.uid, sid);
    const early = pairSeen.filter((x) => x.id === String(rec.uid)).pop();
    if (early && !rec.code) {
      rec.code = early.code;
      rec.state = 'code';
      console.log('[ERIN-INSTALL-WEB] code ready', JSON.stringify({ num: mask(num), early: true }));
    }
  } catch (e) {
    cleanup();
    globalThis.erinInstallBusy = false;
    sessions.delete(sid);
    console.log('[ERIN-INSTALL-WEB] add failed', String(e?.message || e).slice(0, 80));
    return { error: 'add_failed' };
  }

  const until = Date.now() + Math.max(1000, Math.min(waitMs, 20000));
  while (Date.now() < until && !rec.code && rec.state === 'starting') {
    await new Promise((r) => setTimeout(r, 250));
  }
  if (rec.state !== 'error') globalThis.erinInstallBusy = false;

  if (rec.state === 'error') return { error: 'add_failed' };
  return { sid, code: rec.code || null, state: rec.state, number: mask(num) };
};

export const installStatus = (sid) => {
  const rec = sessions.get(String(sid || ''));
  if (!rec) return { error: 'expired' };
  return {
    state: rec.state,
    code: rec.code,
    number: mask(rec.num),
    panel: rec.state === 'ready' ? rec.panel : null,
  };
};

/* ===== الراوتر ===== */
export const installInstallSite = () => {
  if (globalThis.__erinInstallSite) return false;
  globalThis.__erinInstallSite = true;
  global.webRoutes ??= [];
  const pagePath = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'web', 'install.html');

  const json = (res, code, o) => {
    res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
    res.end(JSON.stringify(o));
  };
  const readJson = (req, max = 4096) => new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > max) { try { req.destroy(); } catch {} reject(new Error('too_large')); return; } chunks.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch { reject(new Error('bad_json')); } });
    req.on('error', reject);
  });
  const ipOf = (req) => String((req.headers['x-forwarded-for'] || '').split(',')[0] || req.socket?.remoteAddress || '?').trim();

  global.webRoutes.push({
    prefix: '/install',
    handler: async (req, res, url) => {
      const p = url.pathname.replace(/\/+$/, '') || '/install';
      if (p === '/install') {
        let html = '';
        try { html = fs.readFileSync(pagePath, 'utf8'); } catch { res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' }); return res.end('install page missing'); }
        res.writeHead(200, {
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'no-store',
          'x-frame-options': 'DENY',
          'x-content-type-options': 'nosniff',
          'referrer-policy': 'no-referrer',
          'content-security-policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'",
        });
        return res.end(html);
      }
      if (!p.startsWith('/install/api/')) return json(res, 404, { error: 'not_found' });
      const act = p.slice('/install/api/'.length);

      if (act === 'info') return json(res, 200, publicInfo());

      if (act === 'start') {
        if (req.method !== 'POST') return json(res, 405, { error: 'post_only' });
        const o = String(req.headers?.origin || '');
        if (o) {
          try { if (new URL(o).host !== String(req.headers?.host || '')) return json(res, 403, { error: 'bad_origin' }); }
          catch { return json(res, 403, { error: 'bad_origin' }); }
        }
        let body = {};
        try { body = await readJson(req); } catch { return json(res, 400, { error: 'bad_body' }); }
        const r = await startInstall({ number: body.number, ip: ipOf(req) });
        if (r.error) {
          const code = r.error === 'off' ? 503 : (r.error === 'ip_limit' || r.error === 'num_wait' ? 429 : 400);
          return json(res, code, r);
        }
        return json(res, 200, r);
      }

      if (act === 'remove') {
        if (req.method !== 'POST') return json(res, 405, { error: 'post_only' });
        const o = String(req.headers?.origin || '');
        if (o) {
          try { if (new URL(o).host !== String(req.headers?.host || '')) return json(res, 403, { error: 'bad_origin' }); }
          catch { return json(res, 403, { error: 'bad_origin' }); }
        }
        let body = {};
        try { body = await readJson(req); } catch { return json(res, 400, { error: 'bad_body' }); }
        const r = requestRemoval({ number: body.number, ip: ipOf(req) });
        return json(res, r.error ? (r.error === 'ip_limit' ? 429 : 400) : 200, r);
      }

      if (act === 'status') {
        const r = installStatus(url.searchParams.get('sid'));
        return json(res, r.error ? 404 : 200, r);
      }

      return json(res, 404, { error: 'not_found' });
    },
  });
  return true;
};
