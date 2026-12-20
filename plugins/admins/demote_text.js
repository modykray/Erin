/* .نص_خفض <النص> — المالك بس: بيغير سطر إعلان الخفض من غير كود. */
import { getDemoteText, setDemoteText, DEFAULT_TEXT } from '../../lib/demote_text.js';

const isOwner = (m) => {
  try { if (typeof globalThis.erinIsOwnerMsg === 'function') return !!globalThis.erinIsOwnerMsg(m); } catch {}
  return !!(m && m.isOwner === true);
};

const run = async (m, { text }) => {
  if (!isOwner(m)) return; /* غير المالك: مفيش أي رد */
  const t = String(text || '').trim();
  if (!t) return m.reply(`*النص الحالي:*\n${getDemoteText()}\n\n*للتغيير:* .نص_خفض <النص>\\n> حط @منشن مكان اسم العضو، أو سيبه وأنا هحطه في الأول.\n*الافتراضي:* ${DEFAULT_TEXT}`);
  if (t === 'افتراضي' || t === 'default') {
    setDemoteText(DEFAULT_TEXT);
    return m.reply('*✅ رجع للنص الافتراضي*');
  }
  return setDemoteText(t) ? m.reply('*✅ اتغير النص*') : m.reply('*❌ مش قادر أحفظ النص*');
};

run.command = ['نص_خفض'];
run.usage = ['نص_خفض تم خفض @منشن من الأدمن 😄'];
run.category = 'admin';
run.owner = true; /* مفتاح المكتبة الصحيح (ownerOnly كان ميت والأمر كان شغال لأي عضو) */
export default run;
