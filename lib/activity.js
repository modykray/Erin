/* تتبع نشاط الجروبات: آخر رسالة لكل عضو + عدد رسايل النهاردة (ملف صغير على الديسك) */
import fs from 'fs';
const DATA_DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.';
const FILE = DATA_DIR + '/erin_activity.json';
const TZ = 2 * 3600e3;
const dayKey = () => new Date(Date.now() + TZ).toISOString().slice(0, 10);
let data = { days: {}, last: {} };
try { const j = JSON.parse(fs.readFileSync(FILE, 'utf8')); if (j) data = j; } catch {}
if (!data.days) data.days = {};
if (!data.last) data.last = {};
let dirty = false;
const save = () => { if (!dirty) return; dirty = false; try { fs.writeFileSync(FILE, JSON.stringify(data)); } catch (e) { console.error('[ERIN-ERR] activity save', e?.message); } };
const timer = setInterval(save, 30000); if (timer.unref) timer.unref();
export const record = (chat, sender) => {
  if (!chat || !sender) return;
  if (!String(chat).endsWith('@g.us')) return;
  const d = dayKey();
  const day = data.days[d] || (data.days[d] = {});
  const g = day[chat] || (day[chat] = {});
  g[sender] = (g[sender] || 0) + 1;
  if (!data.last[chat]) data.last[chat] = {};
  data.last[chat][sender] = Date.now();
  const keys = Object.keys(data.days).sort();
  while (keys.length > 14) delete data.days[keys.shift()];
  dirty = true;
};
export const todayStats = (chat) => {
  const g = (data.days[dayKey()] || {})[chat] || {};
  const entries = Object.entries(g).sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((s, [, n]) => s + n, 0);
  return { total, unique: entries.length, top: entries.slice(0, 3) };
};
export const lastSeen = (chat, sender) => (data.last[chat] || {})[sender] || 0;
