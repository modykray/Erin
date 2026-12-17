/* مفتاح عام للسب الخفيف (احا/احي/احو) لكل الأصوات.
   بيتحفظ على الفوليوم في erin_lang.json، والافتراضي «شغال». */
import fs from 'node:fs';

const DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.';
const FILE = DIR + '/erin_lang.json';

let on = true;
try {
  const j = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  if (j && typeof j === 'object' && 'on' in j) on = j.on !== false;
} catch {}

const save = () => {
  try { fs.writeFileSync(FILE, JSON.stringify({ on, at: Date.now() })); }
  catch (e) { console.error('[ERIN-ERR] lang save', e?.message); }
};

export const isLangOn = () => on;
export const setLang = (v) => { on = v !== false; save(); return on; };
export const langFile = () => FILE;
