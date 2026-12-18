/* .عرض — للمطور بس: رد على رسالة "لمرة واحدة" (أو أي ميديا) والبوت يعيد إرسالها
   في نفس الشات بشكل عادي، بنفس النوع، من غير أي كابشن زيادة.

   المصدر الأول: الكاش (البوت بينزّل الميديا لحظة وصولها ويحفظها بالـmessage id).
   لو مش في الكاش (رسالة قديمة أو البوت كان مقفول) بنحاول ننزّلها مباشرة، ولو فشلت
   بنقول للمطور إنها مش محفوظة.
   اللوج من غير أي بيانات محتوى: الشات والنوع بس. */
import { downloadContentFromMessage } from '@whiskeysockets/baileys';
import { unwrapMedia, kindOf, downloadNode, resendSame } from '../../lib/viewonce.js';
import { voCacheTake, voCacheHas } from '../../lib/vo_cache.js';

const quotedId = (m) =>
  String(m?.msg?.contextInfo?.stanzaId || m?.quoted?.key?.id || m?.quoted?.id || m?.message?.extendedTextMessage?.contextInfo?.stanzaId || '').trim();

const handler = async (m, { conn }) => {
  const isOwner = globalThis.erinIsOwnerMsg ? globalThis.erinIsOwnerMsg(m) : !!m.isOwner;
  if (!isOwner) return m.reply('*🔒 الأمر ده للمطور بس*');

  if (!m.quoted) return m.reply('*📎 اعمل رد على الرسالة اللي عايز تعرضها واكتب .عرض*');

  /* ١) الكاش: أسرع وأضمن حتى لو واتساب مسح الميديا */
  const id = quotedId(m);
  if (id && voCacheHas(id)) {
    const hit = voCacheTake(id);
    if (hit?.buf?.length) {
      try {
        await resendSame(conn, m.chat, hit.type, hit.buf, { mimetype: hit.mime });
        console.log('[ERIN-VIEWONCE] ok', JSON.stringify({ chat: m.chat, type: hit.type, via: 'cache' }));
        return;
      } catch (e) {
        return m.reply('*⚠️ الميديا محفوظة عندي بس مش قادر أبعت ها هنا. جرب تاني.*');
      }
    }
  }

  /* ٢) تنزيل مباشر (لو لسه متاحة) */
  const ctx = m.msg?.contextInfo || m.message?.extendedTextMessage?.contextInfo || {};
  const quotedMessage = ctx.quotedMessage || m.quoted.message || {};
  const found = unwrapMedia(quotedMessage);

  if (!found) return m.reply('*⚠️ الرسالة اللي رديت عليها مفيش فيها ميديا (صورة/فيديو/فويس)*');

  const kind = kindOf(found.type);
  if (!kind) return m.reply('*⚠️ نوع الميديا ده مش مدعوم في .عرض*');

  let buf = null;
  try {
    buf = await downloadNode(found.node, found.type, (node, type) => downloadContentFromMessage(node, type));
  } catch (e) {
    return m.reply('*⚠️ الميديا دي مش محفوظة عندي ومش قادر أنزّلها دلوقتي (ممكن واتساب مسحها). اطلب من اللي بعتها يبعتها تاني.*');
  }

  try {
    await resendSame(conn, m.chat, kind, buf, found.node);
    console.log('[ERIN-VIEWONCE] ok', JSON.stringify({ chat: m.chat, type: kind, via: 'download' }));
  } catch (e) {
    return m.reply('*⚠️ الميديا اتحملت بس مش قادر أبعت ها هنا. جرب تاني.*');
  }
};

handler.usage = ['عرض'];
handler.category = 'owner';
handler.command = ['عرض'];
export default handler;
