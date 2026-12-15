/* .بيتا — كارت حالة كشف سرقة الاستيكرات + زرين تفعيل/إيقاف (للمشرفين بس). */
import { parseToggle, toggleCard, noteFor } from '../../lib/toggle_card.js';

const handler = async (m, { conn, args }) => {
  const chat = m.chat;
  if (!String(chat).endsWith('@g.us')) return m.reply('*الأمر ده للجروبات بس*');
  const B = globalThis.erinBeta;
  if (!B) return m.reply('*مش متاح دلوقتي، جرب بعد شوية*');
  let ok = false;
  try { ok = (globalThis.erinIsOwnerMsg && globalThis.erinIsOwnerMsg(m)) || (await globalThis.erinSwear.isGroupAdmin(m)); } catch {}
  if (!ok) return m.reply('*🔒 الأمر ده للمشرفين بس*');

  const want = parseToggle(args && args[0]);
  const before = B.isOn(chat);
  if (want !== null) B.setOn(chat, want);
  const note = want === null ? '' : noteFor(B.isOn(chat), before, 'كشف سرقة الاستيكرات');
  const n = B.count(chat);

  await toggleCard(conn, m, {
    title: 'كشف سرقة الاستيكرات',
    emoji: '🕵️',
    on: B.isOn(chat),
    onId: '.بيتا تفعيل',
    offId: '.بيتا ايقاف',
    note,
    extra: `> أول واحد يبعت استيكر بيتسجل اسمه، وأي حد يبعته بعده بيتقال عليه إنه سرقه.\n> عندي ${n ? `${n} استيكر متسجلين من قبل` : 'لسه مفيش استيكرات مسجلة'}`
  });
};

handler.usage = ['بيتا', 'بيتا تفعيل', 'بيتا ايقاف'];
handler.category = 'admin';
handler.command = ['بيتا'];
export default handler;
