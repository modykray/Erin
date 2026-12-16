/* تشغيل/إيقاف أمر الأغاني لكل شات — الحالة على الفوليوم وبتبقى بعد الريستارت.
   الافتراضي مفعل؛ الملف بيحفظ الشاتات اللي مقفولة بس. */
import fs from 'node:fs';

const DATA_DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.';
const FILE = DATA_DIR + '/erin_song_switch.json';

let off = new Set();
try {
  const j = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  if (Array.isArray(j)) off = new Set(j.filter((x) => typeof x === 'string'));
  else if (j && Array.isArray(j.off)) off = new Set(j.off.filter((x) => typeof x === 'string'));
} catch {}

const save = () => { try { fs.writeFileSync(FILE, JSON.stringify([...off])); } catch (e) { console.error('[ERIN-ERR] song switch save', e?.message); } };

export const isSongOn = (chat) => !off.has(String(chat || ''));
export const setSong = (chat, on) => {
  const k = String(chat || '');
  if (!k) return false;
  if (on) off.delete(k); else off.add(k);
  save();
  return isSongOn(k);
};
export const offCount = () => off.size;
export const offChats = () => [...off];
