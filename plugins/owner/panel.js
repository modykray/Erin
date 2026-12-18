/* .لوحة — باسورد لوحة التحكم في الويب.
   بيشتغل في الخاص بس (عشان محدش يشوف الباسورد في جروب)، وللمالك بس.
   .لوحة جديد = باسورد جديد وكل الجلسات القديمة تتقفل. */
import { panelUrl, panelPassword, rotatePassword } from '../../lib/panel.js';

const handler = async (m, { args }) => {
  const chat = m.chat || m.key?.remoteJid || '';
  if (String(chat).endsWith('@g.us')) {
    return m.reply('*🔒 أمر اللوحة في الخاص بس*\nابعتلي *.لوحة* في شاتي على الخاص عشان الباسورد ميبانش لحد.');
  }
  const a0 = String((args && args[0]) || '').trim();
  if (a0 === 'جديد' || a0 === 'تغيير' || a0 === 'reset') {
    const pw = rotatePassword();
    return m.reply(`*🔑 باسورد جديد للوحة*\n\n${panelUrl()}\n\n*الباسورد:* \`${pw}\`\n\n> كل الأجهزة اللي داخلة قبل كده اتقفلت.`);
  }
  const pw = panelPassword();
  return m.reply(`*🖥️ لوحة تحكم إيرن*\n\n${panelUrl()}\n\n*الباسورد:* \`${pw}\`\n\n> اللوحة للمالك بس. تقدر تنفّذ أي أمر على أي جروب، تعمل تاج للكل، تقفل/تفتح جروب، وتبعت رسالة جماعية.\n> لو الباسورد اتسرّب اكتب *.لوحة جديد* وبتبقى واحد تاني.`);
};

handler.command = ['لوحة', 'اللوحة', 'panel'];
handler.category = 'owner';
handler.owner = true;
handler.usage = ['لوحة', 'لوحة جديد'];

export default handler;
