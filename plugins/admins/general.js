/* .عام — مفتاح تشغيل/إيقاف ردود البوت في الجروب (لكل جروب لوحده).
   من غير أي وسيط: كارت بالحالة الحالية + زرارين «تفعيل» و«إيقاف».
   التبديل بيحصل بس لما حد يدوس الزرار (والزرار بيرجع أمر عادي فبيتحقق من الصلاحية تاني).
   للمالك والمطور وأدمن الجروب. المفتاح العام (.عام الكل) للمالك والمطور بس. */
import { isGeneralOn, setGeneral, setGeneralGlobal, generalState, clearGeneral } from '../../lib/general_mode.js';
import { parseToggle, toggleCard, noteFor, normArg } from '../../lib/toggle_card.js';
import { isDev } from '../../lib/devlist.js';

/* المالك + المطور + أدمن الجروب (قرار المالك ٢٣ ديسمبر: الأدمن داخل).
   المفتاح العام (.عام الكل) بيفضل للمالك والمطور بس — بيأثر على كل الجروبات. */
const isOwnerOrDev = (m) => {
  if (m?.isOwner) return true;
  try { if (globalThis.erinIsOwnerMsg && globalThis.erinIsOwnerMsg(m)) return true; } catch {}
  try { if (isDev(m?.sender || m?.key?.participant)) return true; } catch {}
  return false;
};
const isMaker = async (m) => {
  if (isOwnerOrDev(m)) return true;
  try {
    const S = globalThis.erinSwear;
    const chat = m?.chat || m?.key?.remoteJid || '';
    if (S?.isGroupAdmin && String(chat).endsWith('@g.us') && await S.isGroupAdmin(m)) return true;
  } catch {}
  return false;
};

const show = async (conn, m, note = '', extra = '') => {
  const chat = m.chat || m.key?.remoteJid || '';
  const st = generalState(chat);
  const src = st.own === null ? 'الحالة دي جاية من المفتاح العام' : 'الحالة دي مظبوطة للجروب ده لوحده';
  await toggleCard(conn, m, {
    title: 'وضع العام',
    emoji: '🔘',
    on: st.on,
    onId: '.عام تشغيل',
    offId: '.عام ايقاف',
    note,
    extra: `> ${src} (المفتاح العام: ${st.global ? 'شغال' : 'مقفول'}).\n`
      + `> لو مقفول: البوت بيرد على المالك والمطور والأدمن بس، وأي عضو عادي بيتم تجاهله.\n`
      + `> للأزرار مفيش مدة، شغالة في أي وقت.${extra ? '\n> ' + extra : ''}`,
  });
};

const handler = async (m, { conn, args }) => {
  const chat = m.chat || m.key?.remoteJid || '';
  if (!String(chat).endsWith('@g.us')) return m.reply('*❌ الأمر ده جوه الجروبات بس*');
  if (!(await isMaker(m))) return m.reply('*🔒 الأمر ده للمالك والمطور وأدمن الجروب بس*');

  const a0 = normArg(args && args[0]);
  const a1 = normArg(args && args[1]);

  /* المفتاح العام لكل الشاتات: .عام الكل تشغيل / .عام الكل ايقاف */
  if (a0 === 'الكل' || a0 === 'global') {
    if (!isOwnerOrDev(m)) return m.reply('*🔒 المفتاح العام للمالك والمطور بس*');
    const want = parseToggle(a1);
    if (want === null) return m.reply('*❌ اكتب: .عام الكل تشغيل — أو — .عام الكل ايقاف*');
    setGeneralGlobal(want);
    return show(conn, m, want ? '✅ المفتاح العام بقى *شغال* لكل الجروبات اللي ملهاش حالة خاصة.' : '🚫 المفتاح العام بقى *مقفول* لكل الجروبات اللي ملهاش حالة خاصة.');
  }

  /* رجوع الجروب للمفتاح العام: .عام افتراضي */
  if (a0 === 'افتراضي' || a0 === 'مسح' || a0 === 'reset') {
    const had = clearGeneral(chat);
    return show(conn, m, had ? '♻️ اتمسحت حالة الجروب ده ورجع يتبع المفتاح العام.' : 'ℹ️ الجروب ده أصلاً ملهوش حالة خاصة.');
  }

  const want = parseToggle(args && args[0]);
  /* من غير وسيط: كارت بس، مفيش أي تبديل */
  if (want === null) return show(conn, m, a0 ? '❓ الوسيط مش مفهوم — استخدم الأزرار.' : '');

  const before = isGeneralOn(chat);
  setGeneral(chat, want);
  return show(conn, m, noteFor(isGeneralOn(chat), before, 'وضع العام'));
};

handler.command = ['عام'];
handler.category = 'admin';
handler.description = 'تشغيل/إيقاف ردود البوت في الجروب (للمالك والمطور)';
handler.usage = ['عام', 'عام تشغيل', 'عام ايقاف', 'عام الكل تشغيل', 'عام افتراضي'];

export default handler;
