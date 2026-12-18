/* البند: قائمة الجروبات المبنّدة. البوت بيخرج منها ومش بيرد فيها تاني،
   والحالة على الفوليوم في erin_banned.json عشان تفضل بعد النشر. */
import fs from 'node:fs';

const DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.';
const FILE = DIR + '/erin_banned.json';

let map = {};
try {
  const j = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  if (j && typeof j === 'object') map = j;
} catch {}

const save = () => {
  try { fs.writeFileSync(FILE, JSON.stringify(map)); }
  catch (e) { console.error('[ERIN-ERR] band save', e?.message); }
};

export const isBanned = (jid) => !!map[String(jid || '')];
export const ban = (jid, why = 'owner') => {
  const k = String(jid || '');
  if (!k) return false;
  map[k] = { at: Date.now(), why: String(why).slice(0, 20) };
  save();
  return true;
};
export const unban = (jid) => {
  const k = String(jid || '');
  if (!map[k]) return false;
  delete map[k];
  save();
  return true;
};
export const bannedList = () => Object.keys(map);
export const count = () => Object.keys(map).length;
export const file = () => FILE;
export const _reset = () => { map = {}; };
