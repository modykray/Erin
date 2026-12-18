/* .تي — مسح رسايل البوتات التانية في الجروب. توگل لكل جروب لوحده، مقفول افتراضيًا،
   والحالة على الفوليوم في erin_ticlean.json وبتفضل بعد النشر.
   مفيش أي لمس لرسايل البوت نفسه ولا البوتات الفرعية، ومفيش محاولة تانية على نفس الرسالة. */
import fs from 'node:fs';

const DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.';
const FILE = DIR + '/erin_ticlean.json';

let map = {};
try {
  const j = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  if (j && typeof j === 'object') map = j;
} catch {}

const save = () => {
  try { fs.writeFileSync(FILE, JSON.stringify(map)); }
  catch (e) { console.error('[ERIN-ERR] ticlean save', e?.message); }
};

export const isOn = (chat) => !!map[String(chat || '')];
export const setOn = (chat, v) => {
  const k = String(chat || '');
  if (!k) return false;
  if (v) map[k] = Date.now(); else delete map[k];
  save();
  return isOn(k);
};
export const count = () => Object.keys(map).length;
export const file = () => FILE;
export const _reset = () => { map = {}; };
