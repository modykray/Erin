/* .قناة — كارت القناة الرسمية بتاعت إيرن.
   من غير أي باراميتر: كارت فيه اسم القناة واللينك وزرار يفتحها.
   ولو المستخدم بعت لينك أو كود دعوة: بيعرض معلومات القناة دي (السلوك القديم). */
import { publicBase } from '../../lib/web.js';
import { channelUrl } from '../../lib/channel.js';

const HERO = () => String(process.env.ERIN_PING_IMAGE || `${publicBase()}/media/erin-bot.jpg`);

const channelCard = async (m, conn) => {
  const url = channelUrl();
  await conn.sendButton(m.chat, {
    imageUrl: HERO(),
    bodyText:
      `📢 *قناة إيرن الرسمية*\n` +
      `━━━━━━━━━━━━━━━\n\n` +
      `كل جديد عن البوت، التحديثات، وأوامر جديدة بتنزل هناك الأول.\n\n` +
      `🔗 ${url}\n\n` +
      `> تابعها عشان مايفوتكش حاجة`,
    footerText: 'إيرن / مودي',
    buttons: [
      { name: 'cta_url', params: { display_text: '📢 تابع القناة', url } },
      { name: 'quick_reply', params: { display_text: '🧩 الأوامر', id: '.منيو' } },
    ],
    mentions: [m.sender],
    interactiveConfig: {
      buttons_limits: 2,
      list_title: 'قناة إيرن',
      button_title: 'خيارات',
    },
  }, global.reply_status);
};

/* معلومات قناة أي لينك/كود دعوة */
const inviteInfo = async (m, conn, text) => {
  const invite = text.includes('https') ? text.split('/').pop().split('?')[0] : text.trim();
  const res = await conn.newsletterMetadata('invite', invite);
  const meta = res.thread_metadata;
  const name = meta.name?.text || 'غير معروف';
  const desc = meta.description?.text || 'مفيش وصف';
  const subs = meta.subscribers_count || '0';
  const created = meta.creation_time ? new Date(parseInt(meta.creation_time) * 1000).toLocaleString('ar-EG') : 'غير معروف';
  const status = res.state?.type || 'غير معروف';
  const verify = meta.verification || 'غير معروف';
  const jid = res.id;

  let msg = `📢 *معلومات القناة*\n\n`;
  msg += `👤 الاسم: ${name}\n`;
  msg += `👥 المشتركين: ${subs}\n`;
  msg += `📅 تاريخ الإنشاء: ${created}\n`;
  msg += `📡 الحالة: ${status}\n`;
  msg += `✔️ التوثيق: ${verify}\n\n`;
  msg += `📝 الوصف:\n${desc}`;

  const img = meta.preview?.direct_path ? 'https://mmg.whatsapp.net' + meta.preview.direct_path : null;

  await conn.sendButton(m.chat, {
    imageUrl: img,
    bodyText: msg,
    footerText: 'إيرن / مودي',
    buttons: [{ name: 'cta_copy', params: { display_text: '📋 انسخ المعرّف', copy_code: jid } }],
    mentions: [m.sender],
    newsletter: { name, jid },
    interactiveConfig: { buttons_limits: 1, list_title: name, button_title: 'خيارات' },
  }, global.reply_status);
};

const handler = async (m, { conn, text }) => {
  try {
    if (!text || !String(text).trim()) return channelCard(m, conn);
    return inviteInfo(m, conn, String(text).trim());
  } catch (e) {
    return m.reply('❌ مش قادر أجيب معلومات القناة دي. اتأكد من اللينك أو الكود.');
  }
};

handler.command = ['قناة', 'channel'];
handler.category = 'info';
handler.usage = ['قناة'];
export default handler;
