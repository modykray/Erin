/* نظام نقط الجروبات — مقفول افتراضياً.
   التتبع بيبدأ بس لما مشرف في الجروب يفعّله بأمر صريح (.نقط تفعيل)،
   وأي عضو يقدر يخفّي نفسه من العدّ والترتيب (.اخفاء_نقط).
   بنخزّن أعداد بس: مفيش أي نص رسالة ولا محتوى. النقط لكل جروب لوحده. */
import fs from 'fs';

const DATA_DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.';
const FILE = DATA_DIR + '/erin_group_xp.json';
/* ملف قديم اتكتب في نسخة قصيرة كانت شغالة افتراضياً دقيقتين قبل ما الجروب يتفعّل.
   محتواه كله سابق للتفعيل، فبيتمسح مرة واحدة (أعداد بس، مفيش أي نص). */
const LEGACY = DATA_DIR + '/erin_xp.json';
const TZ = 2 * 3600e3;
const cooldownMs = () => Number(process.env.ERIN_XP_COOLDOWN_MS || 60 * 1000);
const KEEP_WEEKS = 8;
const KEEP_MONTHS = 3;
const MAX_PER_CHAT = 2000;

try {
  if (fs.existsSync(LEGACY)) {
    const sz = fs.statSync(LEGACY).size;
    fs.unlinkSync(LEGACY);
    console.log('[ERIN-XP] removed pre-enable legacy store', JSON.stringify({ bytes: sz }));
  }
} catch (e) { console.error('[ERIN-XP] legacy cleanup failed', e?.message); }

let data = { weeks: {}, months: {}, life: {}, lang: {}, optout: {} };
try { const j = JSON.parse(fs.readFileSync(FILE, 'utf8')); if (j && typeof j === 'object') data = j; } catch {}
for (const k of ['weeks', 'months', 'life', 'lang', 'optout']) if (!data[k]) data[k] = {};

let dirty = false;
const save = () => {
  if (!dirty) return;
  dirty = false;
  try { fs.writeFileSync(FILE, JSON.stringify(data)); } catch (e) { console.error('[ERIN-ERR] xp save', e?.message); }
};
try { const t = setInterval(save, 30000); if (t.unref) t.unref(); } catch {}

const numOf = (j) => String(j || '').split(':')[0].split('@')[0];

/* ===== تشغيل/إيقاف لكل جروب (افتراضي: مقفول) ===== */
const groups = () => {
  if (!global.db) global.db = {};
  if (!global.db.groups) global.db.groups = {};
  return global.db.groups;
};
export const isEnabled = (chat) => {
  try { return groups()[chat]?.xpOn === true; } catch { return false; }
};
export const setEnabled = (chat, on) => {
  const g = (groups()[chat] ||= {});
  if (on) g.xpOn = true; else delete g.xpOn;
  return on === true;
};

/* ===== إخفاء عضو من العدّ والترتيب ===== */
export const isOptedOut = (jid) => data.optout[numOf(jid)] === true;
export const setOptOut = (jid, out) => {
  const k = numOf(jid);
  if (!k) return false;
  if (out) data.optout[k] = true; else delete data.optout[k];
  dirty = true;
  return out === true;
};

/* ===== الفترات ===== */
export const weekKey = (now = Date.now()) => {
  const d = new Date(now + TZ);
  const day = (d.getUTCDay() + 6) % 7;
  const thursday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day + 3));
  const firstThu = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 4));
  const week = 1 + Math.round(((thursday - firstThu) / 86400000 - 3 + ((firstThu.getUTCDay() + 6) % 7)) / 7);
  return `${thursday.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
};
export const monthKey = (now = Date.now()) => new Date(now + TZ).toISOString().slice(0, 7);

const prune = () => {
  const wk = Object.keys(data.weeks).sort();
  while (wk.length > KEEP_WEEKS) delete data.weeks[wk.shift()];
  const mo = Object.keys(data.months).sort();
  while (mo.length > KEEP_MONTHS) delete data.months[mo.shift()];
};

const bump = (bucket, chat, jid, name) => {
  const chatMap = bucket[chat] || (bucket[chat] = {});
  const k = numOf(jid);
  const row = chatMap[k] || (chatMap[k] = { n: 0, name: '' });
  row.n += 1;
  if (name) row.name = String(name).slice(0, 40);
  if (Object.keys(chatMap).length > MAX_PER_CHAT) {
    const lowest = Object.entries(chatMap).sort((a, b) => (a[1]?.n || 0) - (b[1]?.n || 0))[0];
    if (lowest) delete chatMap[lowest[0]];
  }
  dirty = true;
  return row.n;
};

const last = new Map();

/* نقطة واحدة لو الجروب مفعّل والعضو مش مخفي وعدّى الكول داون */
export const award = (chat, jid, name = '') => {
  if (!chat || !jid) return false;
  if (!String(chat).endsWith('@g.us')) return false;
  if (!isEnabled(chat)) return false;
  if (isOptedOut(jid)) return false;
  const k = `${chat}|${numOf(jid)}`;
  const now = Date.now();
  if (now - (last.get(k) || 0) < cooldownMs()) return false;
  last.set(k, now);
  if (last.size > 5000) last.clear();

  prune();
  bump(data.life, chat, jid, name);
  bump(data.weeks[weekKey()] || (data.weeks[weekKey()] = {}), chat, jid, name);
  bump(data.months[monthKey()] || (data.months[monthKey()] = {}), chat, jid, name);
  return true;
};

export const xpOf = (chat, jid) => {
  const row = data.life?.[chat]?.[numOf(jid)];
  return Number(row?.n || 0);
};

const topOf = (bucket, chat, limit = 10) => {
  const chatMap = bucket?.[chat] || {};
  return Object.entries(chatMap)
    .filter(([jid]) => !isOptedOut(jid))
    .map(([jid, row]) => ({ jid, name: row?.name || '', n: Number(row?.n || 0) }))
    .filter((r) => r.n > 0)
    .sort((a, b) => b.n - a.n)
    .slice(0, limit);
};

export const topWeek = (chat, limit = 10) => topOf(data.weeks[weekKey()], chat, limit);
export const topMonth = (chat, limit = 10) => topOf(data.months[monthKey()], chat, limit);

/* تصفير جروب بالكامل (للمشرف بس) */
export const resetGroup = (chat) => {
  let n = 0;
  if (data.life[chat]) { delete data.life[chat]; n += 1; }
  for (const bucket of [data.weeks, data.months]) {
    for (const key of Object.keys(bucket)) {
      if (bucket[key]?.[chat]) { delete bucket[key][chat]; n += 1; }
    }
  }
  dirty = true;
  return n;
};

/* ===== لغة كل مستخدم (ar/en) ===== */
export const getLang = (jid) => (data.lang[numOf(jid)] === 'en' ? 'en' : 'ar');
export const setLang = (jid, lang) => {
  const k = numOf(jid);
  const v = lang === 'en' ? 'en' : 'ar';
  if (!k) return null;
  if (v === 'ar') delete data.lang[k];
  else data.lang[k] = v;
  dirty = true;
  return v;
};

export default { award, xpOf, topWeek, topMonth, weekKey, monthKey, getLang, setLang, isEnabled, setEnabled, isOptedOut, setOptOut, resetGroup };
