/* ذكر: كارت حالة الذكر الدوري + زرين تفعيل/إيقاف (للمالك بس، وبدون أي رد على غير المالك) */
import { isOn, setOn } from '../../system/dhikr.js';
import { parseToggle, toggleCard, noteFor } from '../../lib/toggle_card.js';

const handler = async (m, { conn, args, text }) => {
  if (!m.isOwner) return;
  if (process.env.DHIKR_ENABLED !== '1') return conn.sendMessage(m.chat, { text: '⏸ *الذكر الدوري ملغي*' }, { quoted: m });

  const a0 = (args && args[0]) || String(text || '').trim().split(/\s+/).slice(1)[0] || '';
  const want = parseToggle(a0);
  const before = isOn();
  if (want !== null) setOn(want);
  const note = want === null ? '' : noteFor(isOn(), before, 'الذكر الدوري');

  await toggleCard(conn, m, {
    title: 'الذكر الدوري',
    emoji: '📿',
    on: isOn(),
    onId: '.ذكر تفعيل',
    offId: '.ذكر ايقاف',
    note,
    extra: 'لما يكون شغال: البوت بينشر ذكر كل ٣٠ دقيقة.'
  });
};

handler.usage = ['ذكر', 'ذكر تفعيل', 'ذكر ايقاف'];
handler.category = 'owner';
/* .ذكر بقى بيتنازع مع أمر تسجيل الجنس (٣ منشن وأكتر)، فالمالك بقى يقدر يوصله بـ.ذكر لوحده
   من خلال أمر الجنس اللي بيفوّض له، والاسم المباشر بقى .ذكر_دوري */
handler.command = ['ذكر_دوري'];
handler.usePrefix = false;
export default handler;
