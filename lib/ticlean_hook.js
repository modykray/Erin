/* هوك .تي: أي رسالة من بوت تاني في جروب شغال عليه الأمر بتتمسح فورًا.
   البوت لازم يكون أدمن. مفيش محاولة تانية لنفس الرسالة، ومفيش لمس لرسايلنا أو رسايل النظام. */
import { isOn } from './ticlean.js';
import { isBotId, isSentByUs } from './selfchat.js';

const tried = new Set();
const MAX_TRIED = 500;

const isOurOwn = (m) => {
  if (m?.key?.fromMe) return true;
  const id = String(m?.key?.id || '');
  return !!(id && isSentByUs(id));
};

/* رسايل النظام/الحالة/البروتوكول ممنوع تتلمس */
const isSystemish = (m) => {
  const msg = m?.message || {};
  return !!(msg.protocolMessage || msg.senderKeyDistributionMessage || msg.messageStubType
    || /@broadcast$|@newsletter$/i.test(String(m?.key?.remoteJid || '')));
};

/* بوت تاني؟ (مش إحنا): آيدي رسايل البوتات بيبدأ بـ3EB0/BAE5، أو الجهة @bot */
export const looksLikeOtherBot = (m) => {
  if (!m || isOurOwn(m) || isSystemish(m)) return false;
  const id = String(m?.key?.id || '');
  const from = String(m?.sender || m?.key?.participant || m?.key?.remoteJid || '');
  if (/@bot$/i.test(from)) return true;
  if (/^3EB0/i.test(id) || /^BAE5/i.test(id)) return true;
  return false;
};

export const makeTicleanHook = ({ log = () => {} } = {}) => async (m) => {
  try {
    if (globalThis.erinOff) return false;
    const chat = String(m?.chat || m?.key?.remoteJid || '');
    if (!chat.endsWith('@g.us')) return false;
    if (!isOn(chat)) return false;
    if (!looksLikeOtherBot(m)) return false;

    const id = String(m?.key?.id || '');
    if (!id || tried.has(id)) return false;
    tried.add(id);
    if (tried.size > MAX_TRIED) tried.delete(tried.values().next().value);

    let conn = null;
    try { conn = typeof m.client === 'function' ? await m.client() : null; } catch {}
    if (!conn) { log('[ERIN-TI] no-sock'); return false; }
    try {
      await conn.sendMessage(chat, { delete: m.key });
      log('[ERIN-TI] deleted', JSON.stringify({ chat: true }));
    } catch (e) {
      /* مرة واحدة بس: مفيش retry على نفس الرسالة */
      log('[ERIN-TI] del-fail', String(e?.message || e).slice(0, 60));
    }
  } catch (e) { console.error('[ERIN-ERR] ticlean', e?.message); }
  return false;
};

export const _resetTried = () => tried.clear();
