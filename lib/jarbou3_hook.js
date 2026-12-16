/* هوك "جربوع": بيشتغل بس لو الرسالة رد على رسالة تانية. بيبعت ملصق صوتي واحد ثابت.
   لو الأصل مش متسجل: رد عربي قصير واحد. مفيش أي خطأ خام. */
import { isTrigger, hasAsset, loadAsset } from './jarbou3.js';
import { sendSoundSticker } from './soundsticker.js';

const NO_ASSET = '*الملصق الصوتي لسه مش متسجل* 🎧';

export const makeJarbou3Hook = ({ sock, log = () => {} } = {}) => {
  const seen = new Map();   /* منع التكرار لنفس الرسالة — لكل هوك */
  const hook = async (m) => {
    try {
      if (globalThis.erinOff) return false;
      const text = m.text || m.body || '';
      if (!text || text.length > 40) return false;
      if (!isTrigger(text)) return false;
      /* رد بس — مش أي رسالة فيها الكلمة */
      const ctx = m.message?.extendedTextMessage?.contextInfo
        || m.message?.imageMessage?.contextInfo
        || m.message?.videoMessage?.contextInfo
        || (m.quoted ? {} : null);
      const isReply = !!(m.quoted || ctx?.quotedMessage || ctx?.stanzaId);
      if (!isReply) return false;

      const chat = m.chat || m.key?.remoteJid;
      if (!chat) return false;
      const id = m.key?.id || '';
      const k = chat + '|' + id;
      if (id && seen.has(k)) return false;      /* نفس الرسالة مرة واحدة */
      if (id) seen.set(k, Date.now());
      if (seen.size > 500) seen.clear();

      const s = (typeof sock === 'function' ? sock() : sock) || globalThis.__erinSock;
      if (!s?.sendMessage) return false;

      if (!hasAsset()) {
        await s.sendMessage(chat, { text: NO_ASSET }, { quoted: m });
        log('[ERIN-JRB] no-asset');
        return true;   /* استهلكنا الرسالة: مفيش أي معالجة تانية (مفيش رد مكرر) */
      }
      const a = loadAsset();
      await sendSoundSticker(s, chat, { sticker: a.sticker, audio: a.audio, durationMs: a.durationMs, quoted: m, native: a.native, audioMime: a.mime });
      log('[ERIN-JRB] sent', JSON.stringify({ bytes: a.sticker.length, audio: a.audio.length }));
      return true;   /* استهلكنا الرسالة عشان مايتنفذش كأمر تاني */
    } catch (e) {
      log('[ERIN-JRB] fail', String(e?.message || e).slice(0, 100));
      try { const chat = m.chat || m.key?.remoteJid; const s2 = (typeof sock === 'function' ? sock() : sock) || globalThis.__erinSock; if (chat) await s2?.sendMessage(chat, { text: '*مقدرتش أبعت الملصق دلوقتي*' }, { quoted: m }); } catch {}
    }
    return false;
  };
  return hook;
};
