/* .bb — احترام كامل من سوكونا (وأي صوت عليه العلامة) لإيرين لوحده.
   كارت بحالتين تشغيل/إيقاف زي .اس، والحالة على الفوليوم في erin_bb.json والافتراضي مقفول.
   الضغط على الزرار بيرجع نفس الأمر بوسيط، فالتحقق من المالك بيتم من جديد. */
import { parseToggle, toggleCard, noteFor } from '../../lib/toggle_card.js';
import { isBBOn, setBB } from '../../lib/bb_mode.js';

const handler = async (m, { conn, args }) => {
  const chat = m.chat || m.key?.remoteJid;
  if (!chat) return;
  const owner = !!(m.isOwner || (globalThis.erinIsOwnerMsg && globalThis.erinIsOwnerMsg(m)));
  if (!owner) return m.reply('*🔒 الأمر ده للمالك بس*');

  const want = parseToggle(args && args[0]);
  const before = isBBOn();
  if (want !== null) setBB(want);
  const note = want === null ? '' : noteFor(isBBOn(), before, 'احترام إيرين');

  await toggleCard(conn, m, {
    title: 'احترام إيرين في الأصوات (.bb)',
    emoji: '🎩',
    on: isBBOn(),
    onId: '.bb تشغيل',
    offId: '.bb ايقاف',
    note,
    extra: 'لما يكون شغال: سوكونا بيكلم إيرين (رقم المالك) باحترام كامل — من غير سب ولا تهديد ولا تنمّر. '
      + 'أي حد تاني بيتكلم معاه عادي زي ما كان، مفيش احترام زيادة. '
      + 'الاحترام مربوط بالرقم اللي بيبعت مش بالجروب: نفس الشات، المالك محترم وغيره عادي. '
      + 'الإعداد لكل البوت وبيفضل بعد الريستارت، وبيعلى على مفتاح .اس في حالة إيرين بس.',
  });
  console.log('[ERIN-BB]', JSON.stringify({ on: isBBOn(), by: 'owner' }));
};

handler.usage = ['bb', 'bb تشغيل', 'bb ايقاف'];
handler.category = 'owner';
handler.command = ['bb'];
handler.owner = true;
/* أوامر المالك مبتشتغلش على بوت فرعي: نفس نظام الأوامر ونفس العملية، فلو
   مشغّلة على الفرعي بيبقى تصعيد صلاحيات على التطبيق كله. */
handler.noSub = true;
export default handler;
