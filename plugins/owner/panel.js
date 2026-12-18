/* .لوحة — باسورد لوحة التحكم في الويب.
   بيشتغل في الخاص بس (عشان محدش يشوف الباسورد في جروب)، وللمالك بس.
   .لوحة جديد = باسورد جديد وكل الجلسات القديمة تتقفل. */
import { panelUrl, panelPassword, rotatePassword, issueToken, revokeTokens, panelLinkFor } from '../../lib/panel.js';

const handler = async (m, { args }) => {
  const chat = m.chat || m.key?.remoteJid || '';
  const a0 = String((args && args[0]) || '').trim();

  /* التوكن بيربط بالجلسة اللي جاله الأمر: كل رقم مربوط بالبوت له لوحته */
  let sock = null;
  try { sock = typeof m.client === 'function' ? await m.client() : null; } catch {}
  const num = String(sock?.user?.id || m.sender || '').split(':')[0].split('@')[0].replace(/\D/g, '');
  const mainNum = String(process.env.BOT_NUMBER || '').replace(/\D/g, '');
  const isMain = !mainNum || num === mainNum;
  if (!num) return m.reply('*مش قادر أعرف رقم الجلسة دلوقتي، جرب بعد شوية*');

  const isOwner = !!(m.isOwner || (globalThis.erinIsOwnerMsg && globalThis.erinIsOwnerMsg(m)));
  if (!isMain && !isOwner) {
    return m.reply('*🔒 أمر اللوحة لصاحب البوت بس*');
  }

  /* الباسورد القديم للمطور (كل الجلسات) لسه شغال، بس التوكن هو اللي بيفتح لوحة الرقم */
  if (a0 === 'باسورد' || a0 === 'password') {
    if (String(chat).endsWith('@g.us')) return m.reply('*🔒 الباسورد في الخاص بس*');
    return m.reply(`*🔑 باسورد لوحة المطور*\n\n${panelUrl()}\n\n*الباسورد:* \`${panelPassword()}\`\n\n> الباسورد بيفتح كل الجلسات.`);
  }

  if (a0 === 'جديد' || a0 === 'تغيير' || a0 === 'reset') {
    const n = revokeTokens(num);
    const t = issueToken(num, isMain ? 'all' : 'own');
    if (String(chat).endsWith('@g.us')) return m.reply('*🔒 لينك اللوحة في الخاص بس*\n> ابعتلي *.لوحة* في شاتي على الخاص.');
    return m.reply(`*🔑 لينك لوحة الجلسة (جديد)*\n\n${panelLinkFor(t)}\n\n> الرقم: *${num}*\n> اللينكات القديمة بتاعت الجلسة دي اتلغت${n ? ` (${n})` : ''}.`);
  }

  if (String(chat).endsWith('@g.us')) return m.reply('*🔒 لينك اللوحة في الخاص بس*\n> ابعتلي *.لوحة* في شاتي على الخاص.');

  const t = issueToken(num, isMain ? 'all' : 'own');
  return m.reply(`*🖥️ لوحة تحكم إيرن*\n\n${panelLinkFor(t)}\n\n> الرقم: *${num}*\n> اللوحة دي بتاعت الجلسة دي بس${isMain ? ' (وبتشوف كل الجلسات لأنها البوت الأصلي)' : ''}.\n> لو اللينك اتسرّب اكتب *.لوحة جديد*.`);
};

handler.command = ['لوحة', 'اللوحة', 'panel'];
handler.category = 'owner';
handler.owner = true;
handler.usage = ['لوحة', 'لوحة جديد', 'لوحة باسورد'];

export default handler;
