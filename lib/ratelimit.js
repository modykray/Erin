/* حد أوامر لكل مستخدم — مقفول افتراضياً في كل جروب.
   عدّاد في الذاكرة بس (نافذة ٦٠ ثانية)، مفيش أي تخزين دائم ولا أي محتوى رسايل.
   الهدف: يمنع سبام الأوامر من شخص واحد من غير ما يضايق الاستخدام العادي. */
const DEFAULT_MAX = 20;
const MIN_MAX = 5;
const MAX_MAX = 60;
const WINDOW_MS = 60 * 1000;
const NOTICE_EVERY_MS = 60 * 1000;

const hits = new Map(); /* chat|jid -> [timestamps] */
const lastNotice = new Map();

const groups = () => {
  if (!global.db) global.db = {};
  if (!global.db.groups) global.db.groups = {};
  return global.db.groups;
};

export const isEnabled = (chat) => {
  try { return groups()[chat]?.rlOn === true; } catch { return false; }
};

export const limitOf = (chat) => {
  try {
    const v = Number(groups()[chat]?.rlMax);
    return Number.isFinite(v) && v >= MIN_MAX && v <= MAX_MAX ? v : DEFAULT_MAX;
  } catch { return DEFAULT_MAX; }
};

export const setEnabled = (chat, on) => {
  const g = (groups()[chat] ||= {});
  if (on) g.rlOn = true; else delete g.rlOn;
  return on === true;
};

export const setLimit = (chat, n) => {
  const v = Math.floor(Number(n) || 0);
  if (v < MIN_MAX || v > MAX_MAX) return null;
  const g = (groups()[chat] ||= {});
  g.rlMax = v;
  return v;
};

/* بيرجّع { allowed, count, limit, notice } */
export const check = (chat, jid, now = Date.now()) => {
  if (!chat || !jid || !String(chat).endsWith('@g.us')) return { allowed: true };
  if (!isEnabled(chat)) return { allowed: true };
  const limit = limitOf(chat);
  const key = `${chat}|${String(jid).split(':')[0].split('@')[0]}`;
  const arr = (hits.get(key) || []).filter((t) => now - t < WINDOW_MS);
  arr.push(now);
  hits.set(key, arr);
  if (hits.size > 5000) hits.clear();
  if (arr.length <= limit) return { allowed: true, count: arr.length, limit };
  const last = lastNotice.get(key) || 0;
  const notice = now - last >= NOTICE_EVERY_MS;
  if (notice) lastNotice.set(key, now);
  return { allowed: false, count: arr.length, limit, notice };
};

export const resetChat = (chat) => {
  let n = 0;
  for (const k of [...hits.keys()]) if (k.startsWith(`${chat}|`)) { hits.delete(k); n += 1; }
  for (const k of [...lastNotice.keys()]) if (k.startsWith(`${chat}|`)) { lastNotice.delete(k); n += 1; }
  return n;
};

export const LIMITS = { DEFAULT_MAX, MIN_MAX, MAX_MAX, WINDOW_MS };

export default { isEnabled, limitOf, setEnabled, setLimit, check, resetChat, LIMITS };
