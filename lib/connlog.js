/* سجل الانقطاعات: كل قفلة اتصال في سطر واحد فيه الكود والسبب، وعدّاد لكل يوم.
   الغرض إن أي تكرار يبان ويتحسب (كام مرة النهاردة، بأي أكواد) بدل ما يفضل لغز
   بيتفسّر من لوج طويل. العدّادات بتتحفظ على الفوليوم وتتنضف بعد 14 يوم. */
import fs from 'fs';

const DIR = process.env.DATA_DIR || '/data';
const FILE = DIR + '/erin_disconnects.json';

/* أكواد واتساب المعروفة وسببها بالكلام */
export const CAUSE = {
  401: 'loggedOut',
  405: 'refused',
  408: 'timeout',
  428: 'restartRequired',
  440: 'conflict',
  500: 'badSession',
  503: 'unavailable',
  515: 'restartRequired',
};

const day = (t = Date.now()) => new Date(t).toISOString().slice(0, 10);

let store = {};
try {
  const j = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  if (j && typeof j === 'object' && !Array.isArray(j)) store = j;
} catch {}
const save = () => {
  try {
    fs.mkdirSync(DIR, { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify(store));
  } catch (e) { console.error('[ERIN-ERR] disc save', e?.message); }
};

/* بيتنادى مرة واحدة لكل close، من session_guard. بيرجّع عدّاد اليوم بعد الزيادة. */
export const noteDisconnect = ({ code, reason = '', text = '' } = {}) => {
  const c = Number(code) || 0;
  const d = day();
  const row = store[d] && typeof store[d] === 'object' ? store[d] : { total: 0, byCode: {} };
  row.total = Number(row.total || 0) + 1;
  row.byCode = row.byCode && typeof row.byCode === 'object' ? row.byCode : {};
  row.byCode[c] = Number(row.byCode[c] || 0) + 1;
  row.lastAt = new Date().toISOString();
  store[d] = row;
  const days = Object.keys(store).sort();
  while (days.length > 14) { delete store[days.shift()]; }
  save();
  console.log('[ERIN-DISC]', JSON.stringify({
    code: c,
    cause: CAUSE[c] || 'other',
    reason: String(reason || '').slice(0, 60),
    why: String(text || '').slice(0, 120),
    n: row.total,
    day: d,
  }));
  return row;
};

export const disconnectToday = () => {
  const r = store[day()];
  return r && typeof r === 'object' ? r : { total: 0, byCode: {} };
};
export const disconnectStats = () => ({ ...store });
