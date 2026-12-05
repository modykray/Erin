/* أزرار تفاعلية (native flow): نبني interactiveMessage ونبعته بـ relayMessage
   مع النودز اللي واتساب محتاجها عشان يعرضها (biz → interactive → native_flow، وbot في الشات الفردي). */
import { generateWAMessageFromContent } from '@whiskeysockets/baileys';

const BIZ_NODE = {
  tag: 'biz',
  attrs: {},
  content: [{
    tag: 'interactive',
    attrs: { type: 'native_flow', v: '1' },
    content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }],
  }],
};

/* variant: 'docwrap' (الغلاف اللي بيعرض الأزرار في MD) أو 'plain' أو 'viewonce' */
export const sendInteractive = async (sock, jid, { text, footer, title, buttons, quoted, variant = 'plain' }) => {
  if (!sock || typeof sock.relayMessage !== 'function' || !sock.user?.id) throw new Error('socket not ready');
  if (!Array.isArray(buttons) || !buttons.length) throw new Error('no buttons');
  const interactiveMessage = {
    body: { text: String(text || '') },
    footer: { text: String(footer || '') },
    nativeFlowMessage: {
      buttons: buttons.map((b) => ({ name: b.name, buttonParamsJson: JSON.stringify(b.params) })),
      messageVersion: 1,
    },
  };
  if (title) interactiveMessage.header = { title: String(title), hasMediaAttachment: false };
  /* الأزرار مش بتظهر من غير غلاف في وضع Multi-Device، فبنجرب documentWithCaptionMessage الأول */
  const payload = variant === 'docwrap'
    ? { documentWithCaptionMessage: { message: { interactiveMessage } } }
    : variant === 'viewonce'
      ? { viewOnceMessage: { message: { interactiveMessage, messageContextInfo: {} } } }
      : { interactiveMessage };
  const built = generateWAMessageFromContent(jid, payload, { userJid: sock.user.id, quoted });
  if (!built?.message || !built.key?.id) throw new Error('message build failed');
  const additionalNodes = [BIZ_NODE];
  if (!String(jid).endsWith('@g.us')) additionalNodes.push({ tag: 'bot', attrs: { biz_bot: '1' } });
  await sock.relayMessage(jid, built.message, { messageId: built.key.id, additionalNodes });
  return built.key.id;
};
