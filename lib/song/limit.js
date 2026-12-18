/* حد الأغاني لكل مستخدم: ٣ في الساعة افتراضيًا (الكوتة المجانية بتخلص بسرعة).
   الحالة على الفوليوم عشان تفضل بعد الريستارت. */
import fs from 'node:fs';

const DATA_DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.';
const FILE = DATA_DIR + '/erin_song_uses.json';

export const perHour = (env = process.env) => Math.max(1, Number(env.SONG_PER_HOUR || 3));
const WINDOW_MS = 60 * 60 * 1000;
const MAX_KEYS = 5000;

let data = {};
try {
  const j = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  if (j && typeof j === 'object' && !Array.isArray(j)) data = j;
} catch {}

const save = () => { try { fs.writeFileSync(FILE, JSON.stringify(data)); } catch (e) { console.error('[ERIN-ERR] song limit save', e?.message); } };

const keyOf = (user) => String(user || '').trim();

const prune = (now) => {
  for (const [k, arr] of Object.entries(data)) {
    const keep = Array.isArray(arr) ? arr.filter((t) => now - Number(t) < WINDOW_MS) : [];
    if (keep.length) data[k] = keep; else delete data[k];
  }
  const keys = Object.keys(data);
  if (keys.length > MAX_KEYS) for (const k of keys.slice(0, keys.length - MAX_KEYS)) delete data[k];
};

export const usedInWindow = (user, now = Date.now()) => {
  const k = keyOf(user);
  if (!k) return 0;
  const arr = Array.isArray(data[k]) ? data[k] : [];
  return arr.filter((t) => now - Number(t) < WINDOW_MS).length;
};

export const remaining = (user, now = Date.now(), env = process.env) => Math.max(0, perHour(env) - usedInWindow(user, now));

/* بياخد مكان قبل التوليد. لو الرد فشل، النداء اللي بعده بيرجّع المكان بـrefund. */
export const take = (user, now = Date.now(), env = process.env) => {
  const k = keyOf(user);
  if (!k) return false;
  prune(now);
  if (usedInWindow(k, now) >= perHour(env)) return false;
  data[k] = [...(Array.isArray(data[k]) ? data[k] : []), now];
  save();
  return true;
};

export const refund = (user, now = Date.now()) => {
  const k = keyOf(user);
  const arr = Array.isArray(data[k]) ? data[k] : [];
  if (!arr.length) return false;
  /* بنشيل آخر استخدام في النافذة */
  const idx = arr.map((t) => Number(t)).lastIndexOf(arr.map((t) => Number(t)).filter((t) => now - t < WINDOW_MS).pop());
  if (idx < 0) return false;
  arr.splice(idx, 1);
  if (arr.length) data[k] = arr; else delete data[k];
  save();
  return true;
};

export const _reset = () => { data = {}; save(); };
export const _file = FILE;
