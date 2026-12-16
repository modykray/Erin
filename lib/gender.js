/* سجل الجنس: مين بنت ومين ولد، عشان أصوات الشخصيات تخاطب كل واحد بصيغته.
   بيتحفظ على الفوليوم، وبيتسجل لكل الهويات المعروفة للعضو (LID + رقم حقيقي) عشان البحث يشتغل بأي واحدة منهم. */
import fs from 'node:fs';

const DATA_DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.';
const FILE = DATA_DIR + '/erin_gender.json';

export const MIN_MENTIONS = 3;
export const MAX_MENTIONS = 50;

let data = {};
try {
  const j = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  if (j && typeof j === 'object' && !Array.isArray(j)) data = j;
} catch {}

const save = () => { try { fs.writeFileSync(FILE, JSON.stringify(data)); } catch (e) { console.error('[ERIN-ERR] gender save', e?.message); } };

/* تنظيف معرّف: بيشيل علامات الاتجاه والبادئة الرقمية الزيادة */
export const clean = (j) => String(j || '')
  .replace(/[\u200e\u200f\u061c\u202a-\u202e\ufeff]/g, '')
  .trim()
  .replace(/:\d+@/, '@');

export const isJid = (j) => /@(s\.whatsapp\.net|lid)$/.test(clean(j));

/* بيتسجل لكل الهويات اللي اتبعتت؛ بيرجع عدد الهويات اللي اتسجلت */
export const setGender = (jids, g) => {
  const val = g === 'f' ? 'f' : g === 'm' ? 'm' : null;
  if (!val) return 0;
  let n = 0;
  for (const raw of (Array.isArray(jids) ? jids : [jids])) {
    const j = clean(raw);
    if (!isJid(j)) continue;
    data[j] = val;
    n++;
  }
  if (n) save();
  return n;
};

export const genderOf = (jid) => {
  const j = clean(jid);
  if (!j) return null;
  const v = data[j];
  return v === 'f' || v === 'm' ? v : null;
};

export const clearGender = (jids) => {
  let n = 0;
  for (const raw of (Array.isArray(jids) ? jids : [jids])) {
    const j = clean(raw);
    if (data[j]) { delete data[j]; n++; }
  }
  if (n) save();
  return n;
};

export const genderCount = () => ({ f: Object.values(data).filter((v) => v === 'f').length, m: Object.values(data).filter((v) => v === 'm').length });

/* السطر اللي بيتضاف لشخصية الصوت */
export const genderLine = (jid) => {
  const g = genderOf(jid);
  if (g === 'f') return 'الشخص اللي بتكلمه بنت: خاطبها بصيغة المؤنث طول الوقت.';
  if (g === 'm') return 'الشخص اللي بتكلمه ولد: خاطبه بصيغة المذكر طول الوقت.';
  return '';
};

/* نظام الشخصية + سطر الجنس لو معروف */
export const withGender = (system, jid) => {
  const line = genderLine(jid);
  return line ? `${system} ${line}` : system;
};
