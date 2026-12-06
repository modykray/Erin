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

export const size = () => { clean(); return chats.size; };

export const _norm = norm;
