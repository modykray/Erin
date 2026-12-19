/* ============================================================
   حالة منيو الأرقام — لكل شات على حدة، وبتموت لوحدها بعد فترة.
   بنحفظ: الخدمة، الدولة، الأرقام اللي اتعرضت، وآخر كود.

   وكمان "التسليمات" (handouts): لحظة ما ٤ أرقام تتسلّم لشات، بنسجّلهم
   مع أول ٦ وأول ٣ وآخر ٣ أرقام، وبنستنى كود منهم ٢٠ دقيقة بس.
   ده اللي بيخلي الريلاي يشتغل لوحده من غير ما حد يدوس حاجة.
   ============================================================ */

import fs from 'node:fs';

const TTL_MS = 20 * 60 * 1000;        /* 20 دقيقة وسقوط الشات من الذاكرة */
/* أرقام .رقم: ٤٥ دقيقة، عشان الكود الحقيقي بياخد وقت. بيتظبط بـ NUM_HANDOUT_MIN */
const HANDOUT_TTL = Math.max(5, Number(process.env.NUM_HANDOUT_MIN || 45)) * 60 * 1000;
export const PANEL_TTL = Number(process.env.NUM_WATCH_MIN || 60) * 60 * 1000; /* أرقام كارت البانل: ساعة */

const chats = new Map(); /* chat -> { serviceId, countryId, numbers: [], at, lastCode } */
const handouts = new Map(); /* chat -> { at, until, items: [{ number, head3, prefix6, tail3, at }] } */

/* ===== حفظ التسليمات على /data =====
   التسليمات كانت في الذاكرة بس، وأي ديبلوي/ريستارت بيمسحها، فالرقم اللي
   اتطلب بيضيع قبل ما الكود يوصل. بنحفظها في ملف ونرجّعها عند التشغيل. */
const PERSIST_DIRS = ['/data', '/tmp'];
const PERSIST_FILE = 'erin_num_handouts.json';
let lastReq = null;
const persist = () => {
  const data = { handouts: [...handouts].map(([chat, h]) => [chat, h]), lastRequester: lastReq };
  for (const d of PERSIST_DIRS) { try { fs.writeFileSync(`${d}/${PERSIST_FILE}`, JSON.stringify(data)); return; } catch {} }
};
const restore = () => {
  for (const d of PERSIST_DIRS) {
    let raw;
    try { raw = fs.readFileSync(`${d}/${PERSIST_FILE}`, 'utf8'); } catch { continue; }
    try {
      const data = JSON.parse(raw) || {};
      const t = Date.now();
      for (const [chat, h] of data.handouts || []) {
        if (!chat || !h || !Array.isArray(h.items)) continue;
        const items = h.items.filter((x) => x && x.number && t <= (x.until || h.until || 0));
        if (!items.length) continue;
        handouts.set(chat, { ...h, items });
      }
      if (data.lastRequester && data.lastRequester.chat) lastReq = data.lastRequester;
    } catch {}
    return;
  }
};

const now = () => Date.now();

const norm = (n) => String(n || '').replace(/[^\d+]/g, '').replace(/^\+/, '');
const digits = (n) => String(n || '').replace(/\D/g, '');

const keys = (number) => {
  const d = digits(number);
  if (d.length < 8) return null;
  return { number: d, head3: d.slice(0, 3), prefix6: d.slice(0, 6), tail3: d.slice(-3) };
};

const clean = () => {
  const t = now();
  for (const [k, v] of chats) if (!v || t - (v.at || 0) > TTL_MS) chats.delete(k);
  for (const [k, v] of handouts) if (!v || t > (v.until || 0)) handouts.delete(k);
};

export const get = (chat) => {
  clean();
  return chats.get(chat) || null;
};

export const set = (chat, patch) => {
  if (!chat) return null;
  clean();
  const cur = chats.get(chat) || { serviceId: null, countryId: null, numbers: [], at: now(), lastCode: null };
  const next = { ...cur, ...patch, at: now() };
  chats.set(chat, next);
  return next;
};

export const clear = (chat) => { chats.delete(chat); };

export const setNumbers = (chat, numbers) => set(chat, { numbers: (numbers || []).map((x) => (typeof x === 'string' ? { number: x } : x)).filter((x) => x && x.number) });

/* ===== التسليمات ===== */

/* بنسجّل الأرقام اللي اتسلّمت للشات ده، والمراقبة بتبدأ من اللحظة دي */
export const watchNumbers = (chat, numbers, ttlMs = HANDOUT_TTL) => {
  if (!chat) return null;
  const t = now();
  const items = [];
  for (const n of numbers || []) {
    const k = keys(typeof n === 'string' ? n : n && n.number);
    if (!k) continue;
    items.push({ ...k, at: t });
  }
  if (!items.length) return null;
  /* دمج مش استبدال: طلب أرقام تانية مايلغيش الأرقام اللي لسه مستنية كود،
     وإلا كود الرقم القديم يتضيّع ويترمي كـcode-no-request وهو طلب مفتوح. */
  const cur = handouts.get(chat);
  const until = t + ttlMs;
  const merged = [];
  for (const it of (cur && t <= (cur.until || 0) ? cur.items || [] : [])) {
    if (t > (it.until || cur.until || 0)) continue;
    merged.push({ ...it, until });
  }
  for (const it of items) {
    const ex = merged.find((x) => x.number === it.number);
    if (ex) { ex.at = Math.max(ex.at || 0, it.at || 0); ex.until = until; continue; }
    merged.push({ ...it, until });
  }
  const h = { at: Math.min((cur && cur.at) || t, t), until, items: merged };
  handouts.set(chat, h);
  persist();
  return h;
};

/* رقم ظهر في شات البانل: بنضيفه للمراقبة من غير ما نمسح الباقي */
export const addWatch = (chat, numbers, ttlMs = PANEL_TTL) => {
  if (!chat) return 0;
  const t = now();
  clean();
  const h = handouts.get(chat) || { at: t, until: t + ttlMs, items: [] };
  let added = 0;
  for (const n of numbers || []) {
    const k = keys(typeof n === 'string' ? n : n && n.number);
    if (!k) continue;
    const ex = h.items.find((x) => x.number === k.number);
    if (ex) { ex.until = Math.max(ex.until || 0, t + ttlMs); continue; }
    h.items.push({ ...k, at: t, until: t + ttlMs });
    added += 1;
  }
  if (!h.items.length) return 0;
  h.until = Math.max(h.until || 0, t + ttlMs);
  handouts.set(chat, h);
  persist();
  return added;
};

/* كل الأرقام اللي لسه مستنية كود، لكل الشاتات */
export const handoutEntries = () => {
  clean();
  const out = [];
  const t = now();
  for (const [chat, h] of handouts) {
    for (const it of (h && h.items) || []) {
      const until = it.until || h.until;
      if (t <= until) out.push({ chat, ...it, until });
    }
  }
  return out;
};

/* الرقم ده استقبل كوده خلاص — بنشيله من الانتظار */
export const dropNumber = (chat, number) => {
  const h = handouts.get(chat);
  if (!h) return false;
  const d = digits(number);
  const before = h.items.length;
  h.items = h.items.filter((x) => digits(x.number) !== d);
  if (!h.items.length) handouts.delete(chat);
  persist();
  return h.items.length !== before;
};

export const handoutFor = (chat) => { clean(); return handouts.get(chat) || null; };

/* للتوافق مع الكود القديم: مفيش "watch" منفصل عن التسليم */
export const clearWatch = (chat) => { handouts.delete(chat); persist(); };

/* آخر شات طلب رقم — عشان أرقام البانل تتسجّل للشات الصح مش للخاص دايمًا */
export const setLastRequester = (chat) => { if (!chat) return; lastReq = { chat, at: now() }; persist(); };
export const lastRequester = () => lastReq;
export const activeCount = () => handoutEntries().length;

export const setLastCode = (chat, code) => set(chat, { lastCode: code || null });

restore();
try { console.log('[ERIN-NUM] handouts restored', handoutEntries().length, lastReq ? 'last=' + String(lastReq.chat).slice(-8) : 'last=-'); } catch {}

/* أي قيمة شبه بادئة أو رقم اتسلّم قبل كده — مش كود */
export const isKnownToken = (code) => {
  const c = String(code || '').replace(/\D/g, '');
  if (!c) return true;
  clean();
  for (const v of chats.values()) {
    for (const x of (v && v.numbers) || []) {
      const d = norm(x.number);
      if (!d) continue;
      if (d === c || d.endsWith(c) || d.startsWith(c)) return true;
      if (d.slice(0, 6) === c || d.slice(0, 5) === c) return true;
    }
  }
  return false;
};

export const size = () => { clean(); return chats.size; };

export const _norm = norm;
export const _keys = keys;
