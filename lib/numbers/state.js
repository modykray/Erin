/* ============================================================
   حالة منيو الأرقام — لكل شات على حدة، وبتموت لوحدها بعد فترة.
   بنحفظ: الخدمة، الدولة، الأرقام اللي اتعرضت، وآخر كود.
   ============================================================ */

const TTL_MS = 20 * 60 * 1000; /* 20 دقيقة وسقوط الشات من الذاكرة */

const chats = new Map(); /* chat -> { serviceId, countryId, numbers: [], at, lastCode } */

const now = () => Date.now();

const norm = (n) => String(n || '').replace(/[^\d+]/g, '').replace(/^\+/, '');

const clean = () => {
  const t = now();
  for (const [k, v] of chats) if (!v || t - (v.at || 0) > TTL_MS) chats.delete(k);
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

/* الشات اللي مستني الكود ده */
export const chatForNumber = (number) => {
  const n = norm(number);
  if (!n) return null;
  clean();
  for (const [chat, v] of chats) {
    if (!v || !Array.isArray(v.numbers)) continue;
    if (v.numbers.some((x) => norm(x.number) === n || norm(x.number).endsWith(n.slice(-9)))) return chat;
  }
  return null;
};

export const setLastCode = (chat, code) => set(chat, { lastCode: code || null });

/* ===== الطلبات اللي مستنية كود =====
   التمرير passive: مفيش كود بيتبعت غير لما الشات يطلب صراحةً
   (زرار "تأكيد الكود")، والكود لازم يوصل بعد اللحظة دي. */
const watches = new Map(); /* chat -> { number, since } */

export const watch = (chat, number) => {
  if (!chat) return null;
  const n = norm(number);
  if (!n) return null;
  const w = { number: n, since: Date.now() };
  watches.set(chat, w);
  return w;
};

export const clearWatch = (chat) => { watches.delete(chat); };

/* الشات اللي طلب كود الرقم ده، وامتى طلبه */
export const watchFor = (number) => {
  const n = norm(number);
  if (!n) return null;
  for (const [chat, w] of watches) {
    if (!w || !w.number) continue;
    if (w.number === n || n.endsWith(w.number.slice(-9)) || w.number.endsWith(n.slice(-9))) return { chat, since: w.since, number: w.number };
  }
  return null;
};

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
