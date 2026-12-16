/* .لوست_اغنية — كارت حالة أمر الأغاني + زرارين تفعيل/إيقاف (للمالك والمشرفين).
   الضغط على الزرار بيرجع نفس الأمر بوسيط (تفعيل/ايقاف)، فالكارت بيتحدث في مكانه. */
import { parseToggle, toggleCard, noteFor } from '../../lib/toggle_card.js';
import { isSongOn, setSong, offCount } from '../../lib/song_switch.js';

const handler = async (m, { conn, args }) => {
  const chat = m.chat || m.key?.remoteJid;
  if (!chat) return;
  const S = globalThis.erinSwear;
  const ok = (globalThis.erinIsOwnerMsg && globalThis.erinIsOwnerMsg(m)) || (S?.isGroupAdmin ? await S.isGroupAdmin(m) : false);
  if (!ok) return m.reply('*🔒 الأمر ده للمالك والمشرفين بس*');

  const want = parseToggle(args && args[0]);
  const before = isSongOn(chat);
  if (want !== null) setSong(chat, want);
  const note = want === null ? '' : noteFor(isSongOn(chat), before, 'أمر الأغاني');

  await toggleCard(conn, m, {
    title: 'أمر الأغاني (.اغنية)',
    emoji: '🎵',
    on: isSongOn(chat),
    onId: '.لوست_اغنية تفعيل',
    offId: '.لوست_اغنية ايقاف',
    note,
    extra: 'لما يكون مقفول: .اغنية بترد بسطر واحد إنه متوقف. الإعداد ده لكل جروب لوحده وبيفضل بعد الريستارت.',
  });
  console.log('[ERIN-SONG-SW]', JSON.stringify({ on: isSongOn(chat), off: offCount() }));
};

handler.usage = ['لوست_اغنية', 'لوست_اغنية تفعيل', 'لوست_اغنية ايقاف'];
handler.category = 'admin';
handler.command = ['لوست_اغنية', 'لوست_اغنيه'];
export default handler;
