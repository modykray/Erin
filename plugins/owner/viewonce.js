/* .عرض — للمطور بس: رد على رسالة "لمرة واحدة" (أو أي ميديا) والبوت يعيد إرسالها
   في نفس الشات بشكل عادي، بنفس النوع، من غير أي كابشن زيادة.
   اللوج مكتوب من غير أي بيانات محتوى: الشات والنوع بس. */
import { downloadContentFromMessage } from '@whiskeysockets/baileys';
import { unwrapMedia, kindOf, downloadNode, resendSame } from '../../lib/viewonce.js';

const handler = async (m, { conn }) => {
  const isOwner = globalThis.erinIsOwnerMsg ? globalThis.erinIsOwnerMsg(m) : !!m.isOwner;
  if (!isOwner) return m.reply('*🔒 الأمر ده للمطور بس*');

  if (!m.quoted) return m.reply('*📎 اعمل رد على الرسالة اللي عايز تعرضها واكتب .عرض*');

  const ctx = m.msg?.contextInfo || m.message?.extendedTextMessage?.contextInfo || {};
  const quotedMessage = ctx.quotedMessage || m.quoted.message || {};
  const found = unwrapMedia(quotedMessage);

  /* مفيش ميديا في الرسالة اللي اترد عليها */
  if (!found) return m.reply('*⚠️ الرسالة اللي رديت عليها مفيش فيها ميديا (صورة/فيديو/فويس)*');

  const kind = kindOf(found.type);
  if (!kind) return m.reply('*⚠️ نوع الميديا ده مش مدعوم في .عرض*');

  let buf = null;
  try {
    buf = await downloadNode(found.node, found.type, (node, type) => downloadContentFromMessage(node, type));
  } catch (e) {
    /* واتساب مسحها أو البوت مش قادر ينزّلها */
    return m.reply('*⚠️ مش قادر أجيب الميديا دي — ممكن واتساب مسحها أو انتهت صلاحيتها. اطلب من اللي بعتها يبعتها تاني.*');
  }

  try {
    await resendSame(conn, m.chat, kind, buf, found.node);
    console.log('[ERIN-VIEWONCE] ok', JSON.stringify({ chat: m.chat, type: kind }));
  } catch (e) {
    return m.reply('*⚠️ الميديا اتحملت بس مش قادر أبعت ها هنا. جرب تاني.*');
  }
};

handler.usage = ['عرض'];
handler.category = 'owner';
handler.command = ['عرض'];
export default handler;
