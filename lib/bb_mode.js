/* مفتاح .bb: احترام كامل من الأصوات (سوكونا دلوقتي) لإيرين لوحده.
   الحالة على الفوليوم في erin_bb.json، الافتراضي مقفول، وبتفضل بعد أي نشر أو ريستارت.
   .bb بيكسب على .اس في حالة إيرين بس؛ باقي الناس زي ما هما. */
import fs from 'node:fs';

const DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.';
const FILE = DIR + '/erin_bb.json';

let on = false;
try {
  const j = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  if (j && typeof j === 'object' && 'on' in j) on = j.on === true;
} catch {}

const save = () => {
  try { fs.writeFileSync(FILE, JSON.stringify({ on, at: Date.now() })); }
  catch (e) { console.error('[ERIN-ERR] bb save', e?.message); }
};

export const isBBOn = () => on;
export const setBB = (v) => {
  on = v === true;
  save();
  console.log('[ERIN-BB]', JSON.stringify({ on, at: 'set' }));
  return on;
};
export const bbFile = () => FILE;

/* هل نحترم إيرين في الرد ده؟ (المفتاح شغال + اللي بيكلم إيرين نفسه + الصوت مسموح له بالمفتاح) */
export const respectFor = (voiceHasFlag, toOwner) => !!(voiceHasFlag && toOwner && on);
