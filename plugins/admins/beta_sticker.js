/* .بيتا: تشغيل/إيقاف كشف سرقة الاستيكرات في الجروب (للمشرفين بس) */
const handler = async (m) => {
  const chat = m.chat;
  if (!String(chat).endsWith('@g.us')) return m.reply('*الأمر ده للجروبات بس*');
  const B = globalThis.erinBeta;
  if (!B) return m.reply('*مش متاح دلوقتي، جرب بعد شوية*');
  let ok = false;
  try { ok = (globalThis.erinIsOwnerMsg && globalThis.erinIsOwnerMsg(m)) || (await globalThis.erinSwear.isGroupAdmin(m)); } catch {}
  if (!ok) return m.reply('*🔒 الأمر ده للمشرفين بس*');
  if (B.isOn(chat)) {
    B.setOn(chat, false);
    return m.reply('*🔕 بيتا اتقفل*\n> مش هبلّغ عن سرقة استيكرات في الجروب ده تاني');
  }
  B.setOn(chat, true);
  const n = B.count(chat);
  return m.reply(`*🕵️ بيتا اتفتح*\n> أول واحد يبعت استيكر بيتسجل اسمه، وأي حد يبعته بعده بيتقال عليه إنه سرقه.\n> ${n ? `عندي ${n} استيكر متسجلين من قبل` : 'لسه مفيش استيكرات مسجلة'}\n> اكتب *.بيتا* تاني عشان تقفله`);
};
handler.usage = ['بيتا'];
handler.category = 'admin';
handler.command = ['بيتا'];
export default handler;
