/* حد .سونو لكل مستخدم في اليوم — منفصل عن كوتة .صنع عشان ماياكلش حصتها.
   الافتراضي ٣ في اليوم، واليوم بتوقيت القاهرة، والعداد على الفوليوم. */
import fs from 'node:fs';

const DATA_DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.';
const FILE = DATA_DIR + '/erin_suno_uses.json';
const TZ = process.env.SONG_QUOTA_TZ || 'Africa/Cairo';

export const perDay = (env = process.env) => Math.max(1, Number(env.SUNO_USER_DAILY || 3));

export const dayKey = (now = Date.now(), tz = TZ) => {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now)); } catch { return new Date(now).toISOString().slice(0, 10); }
};

let data = { day: '', users: {} };
try {
  const j = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  if (j && typeof j === 'object') data = { day: String(j.day || ''), users: j.users && typeof j.users === 'object' ? j.users : {} };
} catch {}
const save = () => { try { fs.writeFileSync(FILE, JSON.stringify(data)); } catch (e) { console.error('[ERIN-ERR] suno limit save', e?.message); } };
const roll = (now) => { const d = dayKey(now); if (data.day !== d) { data = { day: d, users: {} }; save(); } return d; };

export const used = (user, now = Date.now()) => { roll(now); return Number(data.users[String(user || '')] || 0); };
export const remaining = (user, now = Date.now(), env = process.env) => Math.max(0, perDay(env) - used(user, now));

export const take = (user, now = Date.now(), env = process.env) => {
  const k = String(user || '').trim();
  if (!k) return false;
  roll(now);
  if (used(k, now) >= perDay(env)) return false;
  data.users[k] = used(k, now) + 1;
  save();
  return true;
};

export const refund = (user, now = Date.now()) => {
  const k = String(user || '').trim();
  if (!k) return false;
  roll(now);
  const n = used(k, now);
  if (n <= 0) return false;
  if (n - 1 > 0) data.users[k] = n - 1; else delete data.users[k];
  save();
  return true;
};

export const _reset = () => { data = { day: '', users: {} }; save(); };
