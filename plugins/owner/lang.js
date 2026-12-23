/* .اس — مفتاح عام للسب الخفيف في كل الأصوات (٢٢ صوت): كارت بحالتين تشغيل/إيقاف.
   الحالة على الفوليوم في erin_lang.json، والافتراضي شغال، وبتفضل بعد أي نشر أو ريستارت.
   الضغط على الزرار بيرجع نفس الأمر بوسيط، فالتحقق من المالك بيتم من جديد. */
import { parseToggle, toggleCard, noteFor } from '../../lib/toggle_card.js';
import { isLangOn, setLang } from '../../lib/lang_switch.js';

const handler = async (m, { conn, args }) => {
  const chat = m.chat || m.key?.remoteJid;
  if (!chat) return;
  const owner = !!(m.isOwner || (globalThis.erinIsOwnerMsg && globalThis.erinIsOwnerMsg(m)));
  if (!owner) return m.reply('*🔒 الأمر ده للمالك بس*');

  const want = parseToggle(args && args[0]);
  const before = isLangOn();
  if (want !== null) setLang(want);
  const note = want === null ? '' : noteFor(isLangOn(), before, 'السب الخفيف');

  await toggleCard(conn, m, {
    title: 'السب الخفيف في الأصوات (.اس)',
    emoji: '🗣️',
    on: isLangOn(),
    onId: '.اس تشغيل',
    offId: '.اس ايقاف',
    note,
    extra: 'لما يكون مقفول: السطر والأمثلة بتتشال من برومبت كل الأصوات (نص وفويس). الإعداد ده لكل البوت، وبيفضل بعد الريستارت.',
  });
  console.log('[ERIN-LANG]', JSON.stringify({ on: isLangOn(), by: 'owner' }));
};

handler.usage = ['اس', 'اس تشغيل', 'اس ايقاف'];
handler.category = 'owner';
handler.command = ['اس'];
handler.owner = true;
/* أوامر المالك مبتشتغلش على بوت فرعي: نفس نظام الأوامر ونفس العملية، فلو
   مشغّلة على الفرعي بيبقى تصعيد صلاحيات على التطبيق كله. */
handler.noSub = true;
export default handler;
