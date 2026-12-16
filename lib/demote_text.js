/* نص إعلان الخفض: قابل للتغيير من المالك بدون تعديل كود، ومتخزن على /data. */
import fs from 'node:fs';
import path from 'node:path';

const DIR = (process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.') || '.';
const FILE = path.join(DIR, 'erin_demote_text.json');

/* النص ده بطلب صريح من صاحب البوت (هزار بينه وبين أدمنته). قابل للتغيير من المالك
   بأمر .نص_خفض من غير أي تعديل كود. */
export const DEFAULT_TEXT = 'تم خفضك من الأدمن وأصبحت الآن عبد حقير كما كنت';

export const getDemoteText = () => {
  try {
    const j = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    if (j && typeof j.text === 'string' && j.text.trim()) return j.text.trim().slice(0, 300);
  } catch {}
  return DEFAULT_TEXT;
};

export const setDemoteText = (text) => {
  const t = String(text || '').trim().slice(0, 300);
  if (!t) return false;
  try { fs.writeFileSync(FILE, JSON.stringify({ text: t, at: Date.now() })); return true; } catch { return false; }
};

/* بيحط المنشن مكان @منشن (أو في الآخر لو مفيش مكان) */
export const renderDemoteText = (tpl, mentionText) => {
  const t = String(tpl || DEFAULT_TEXT);
  return t.includes('@منشن') ? t.replace(/@منشن/g, mentionText) : `${mentionText} ${t}`;
};
