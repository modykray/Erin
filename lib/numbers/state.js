/* ============================================================
   حالة منيو الأرقام — لكل شات على حدة، وبتموت لوحدها بعد فترة.
   بنحفظ: الخدمة، الدولة، الأرقام اللي اتعرضت، وآخر كود.

   وكمان "التسليمات" (handouts): لحظة ما ٤ أرقام تتسلّم لشات، بنسجّلهم
   مع أول ٦ وأول ٣ وآخر ٣ أرقام، وبنستنى كود منهم ٢٠ دقيقة بس.
   ده اللي بيخلي الريلاي يشتغل لوحده من غير ما حد يدوس حاجة.
   ============================================================ */

const TTL_MS = 20 * 60 * 1000;        /* 20 دقيقة وسقوط الشات من الذاكرة */
const HANDOUT_TTL = 20 * 60 * 1000;   /* ونفس المدة للأرقام اللي مستنيين كود */

const chats = new Map(); /* chat -> { serviceId, countryId, numbers: [], at, lastCode } */
const handouts = new Map(); /* chat -> { at, until, items: [{ number, head3, prefix6, tail3, at }] } */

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
  const h = { at: t, until: t + ttlMs, items };
  handouts.set(chat, h);
  return h;
};

/* كل الأرقام اللي لسه مستنية كود، لكل الشاتات */
export const handoutEntries = () => {
  clean();
  const out = [];
  for (const [chat, h] of handouts) {
    for (const it of (h && h.items) || []) out.push({ chat, ...it, until: h.until });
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
  return h.items.length !== before;
};

export const handoutFor = (chat) => { clean(); return handouts.get(chat) || null; };

/* للتوافق مع الكود القديم: مفيش "watch" منفصل عن التسليم */
export const clearWatch = (chat) => { handouts.delete(chat); };

export const setLastCode = (chat, code) => set(chat, { lastCode: code || null });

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
