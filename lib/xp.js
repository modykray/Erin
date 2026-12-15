/* نظام النقط: نقطة لكل رسالة جروب مع كول داون، وتجميع أسبوعي وشهري للترتيب.
   بنخزّن أعداد بس — مفيش أي محتوى رسايل ولا نصوص.
   الرتب نفسها من lib/levels.js (النقط الكلية بتتحفظ في سجل العضو نفسه). */
import fs from 'fs';

const DATA_DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.';
const FILE = DATA_DIR + '/erin_xp.json';
const TZ = 2 * 3600e3;
const COOLDOWN_MS = Number(process.env.ERIN_XP_COOLDOWN_MS || 60 * 1000);
const XP_PER_MSG = 1;
const KEEP_WEEKS = 8;
const KEEP_MONTHS = 3;

let data = { weeks: {}, months: {}, lang: {} };
try { const j = JSON.parse(fs.readFileSync(FILE, 'utf8')); if (j && typeof j === 'object') data = j; } catch {}
if (!data.weeks) data.weeks = {};
if (!data.months) data.months = {};
if (!data.lang) data.lang = {};

let dirty = false;
const save = () => {
  if (!dirty) return;
  dirty = false;
  try { fs.writeFileSync(FILE, JSON.stringify(data)); } catch (e) { console.error('[ERIN-ERR] xp save', e?.message); }
};
try { const t = setInterval(save, 30000); if (t.unref) t.unref(); } catch {}

const numOf = (j) => String(j || '').split(':')[0].split('@')[0];

export const weekKey = (now = Date.now()) => {
  const d = new Date(now + TZ);
  const day = (d.getUTCDay() + 6) % 7; /* الاثنين = 0 */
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
  dirty = true;
  return row.n;
};

const last = new Map(); /* chat|jid -> وقت آخر نقطة */

/* بيدّي نقطة لو عدّى الكول داون، وبيرجّع true لو النقطة اتحسبت */
export const awardXp = (user, chat, jid, name = '') => {
  if (!user || !chat || !jid) return false;
  if (!String(chat).endsWith('@g.us')) return false;
  const k = `${chat}|${numOf(jid)}`;
  const now = Date.now();
  if (now - (last.get(k) || 0) < COOLDOWN_MS) return false;
  last.set(k, now);
  if (last.size > 5000) last.clear();

  user.xp = (Number(user.xp) || 0) + XP_PER_MSG;
  prune();
  bump(data.weeks[weekKey()] || (data.weeks[weekKey()] = {}), chat, jid, name);
  bump(data.months[monthKey()] || (data.months[monthKey()] = {}), chat, jid, name);
  return true;
};

/* ترتيب فترة معيّنة: [{ jid, name, n }] الأكبر الأول */
const topOf = (bucket, chat, limit = 10) => {
  const chatMap = bucket?.[chat] || {};
  return Object.entries(chatMap)
    .map(([jid, row]) => ({ jid, name: row?.name || '', n: Number(row?.n) || 0 }))
    .filter((r) => r.n > 0)
    .sort((a, b) => b.n - a.n)
    .slice(0, limit);
};

export const topWeek = (chat, limit = 10) => topOf(data.weeks[weekKey()], chat, limit);
export const topMonth = (chat, limit = 10) => topOf(data.months[monthKey()], chat, limit);

/* ===== لغة كل مستخدم (ar/en) — بتتطبق على أوامر النقط والترتيب ===== */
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

export default { awardXp, topWeek, topMonth, weekKey, monthKey, getLang, setLang };
