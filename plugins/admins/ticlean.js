/* .تي — تشغيل/إيقاف مسح رسايل البوتات التانية في الجروب (للأدمن والمطور).
   `.تي` لوحده بيقلب الحالة، و`.تي حالة` بيقول شغال ولا مقفول. */
import { isOn, setOn } from '../../lib/ticlean.js';
import { botAdminInfo } from '../../lib/bot_admin.js';
import { normArg } from '../../lib/toggle_card.js';
import { giBuffered } from '../../lib/gi_pack.js';
import { videoStickerHandler } from '../tools/gi_video_sticker.js';

const handler = async (m, { conn, args }) => {
  const chat = m.chat || m.key?.remoteJid;
  /* .تي بقى له معنيين: لو في فيديو مردود عليه أو فيديوهات في البافر → استيكرات فيديو.
     غير كده يفضل أمر تنضيف رسايل البوتات زي ما هو. */
  try {
    const qv = !!m.quoted && (String(m.quoted.mtype || '') === 'videoMessage' || /^video\//.test(String(m.quoted.mimetype || '')));
    if (qv || giBuffered(String(chat || ''), 'video').length) return videoStickerHandler(m, { conn });
  } catch {}
  if (!String(chat || '').endsWith('@g.us')) return m.reply('*الأمر ده للجروبات بس*');

  let ok = false;
  try { ok = (globalThis.erinIsOwnerMsg && globalThis.erinIsOwnerMsg(m)) || (await globalThis.erinSwear.isGroupAdmin(m)); } catch {}
  if (!ok) return m.reply('*🔒 الأمر ده للمشرفين والمطور بس*');

  const a = normArg(args && args[0]);
  if (a === 'حاله' || a === 'حالة' || a === 'status') {
    return m.reply(isOn(chat) ? '*✅ مسح رسايل البوتات شغال في الجروب ده*' : '*🚫 مسح رسايل البوتات مقفول في الجروب ده*');
  }

  /* لازم أدمن قبل ما نشغّل: من غير أدمن مش هنقدر نمسح رسايل حد */
  const info = await botAdminInfo(conn, chat).catch(() => ({ ok: false, reason: 'meta-fail' }));
  if (!info.ok) {
    console.log('[ERIN-TI]', JSON.stringify({ on: isOn(chat), botAdmin: false, reason: info.reason }));
    return m.reply('*♡📌 لازم أكون أدمن عشان أمسح رسايل البوتات 📌♡*\n> حطني أدمن وجرب تاني');
  }

  const want = a === 'تشغيل' || a === 'تفعيل' || a === 'on' ? true
    : (a === 'ايقاف' || a === 'قفل' || a === 'off' ? false : !isOn(chat));
  setOn(chat, want);
  console.log('[ERIN-TI]', JSON.stringify({ on: want, botAdmin: true }));
  return m.reply(want
    ? '*✅ تمام — أي رسالة من بوت تاني هنا هتتمسح على طول*\n> للإيقاف: .تي'
    : '*🚫 وقفت مسح رسايل البوتات في الجروب ده*');
};

handler.usage = ['تي', 'تي حالة', 'تي تشغيل', 'تي ايقاف'];
handler.category = 'admin';
handler.command = ['تي'];
export default handler;
