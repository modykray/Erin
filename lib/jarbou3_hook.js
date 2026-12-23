/* هوك "جربوع": بيشتغل بس لو الرسالة رد على رسالة تانية. بيبعت ملصق صوتي واحد ثابت.
   لو الأصل مش متسجل: رد عربي قصير واحد. مفيش أي خطأ خام. */
import { isTrigger, hasPrefix, hasAsset, loadAsset } from './jarbou3.js';
import { sendSoundSticker } from './soundsticker.js';

const NO_ASSET = '*الملصق الصوتي لسه مش متسجل* 🎧';

/* الرد بيتبعت على إيه:
   - لو الرسالة رد على حد → على الرسالة اللي هو رد عليها (مش رسالته هو)
   - لو مفيش رد (مثلاً .جربوع مع منشن) → على رسالته هو اللي فيها الأمر
   - عمره ما بيتبعت على رسالة الشخص اللي اتعمله منشن */
export const replyTarget = (m, chat) => {
  try { if (m?.quoted?.fakeObj) { const o = m.quoted.fakeObj(); if (o?.key?.id && o?.message) return o; } } catch {}
  const ctx = m?.message?.extendedTextMessage?.contextInfo
    || m?.message?.imageMessage?.contextInfo
    || m?.message?.videoMessage?.contextInfo
    || m?.message?.stickerMessage?.contextInfo
    || m?.msg?.contextInfo
    || {};
  const q = m?.quoted;
  const id = ctx.stanzaId || q?.key?.id || q?.id;
  const msg = ctx.quotedMessage || q?.message || q?.msg;
  const participant = ctx.participant || q?.sender || q?.key?.participant;
  if (id && msg) return { key: { remoteJid: chat, fromMe: false, id, participant }, message: msg };
  return m;
};

export const makeJarbou3Hook = ({ sock, log = () => {} } = {}) => {
  const seen = new Map();   /* منع التكرار لنفس الرسالة — لكل هوك */
  const hook = async (m, a) => {
    try {
      if (globalThis.erinOff) return false;
      const text = m.text || m.body || '';
      if (!text || text.length > 40) return false;
      if (!isTrigger(text)) return false;
      const ctx = m.message?.extendedTextMessage?.contextInfo
        || m.message?.imageMessage?.contextInfo
        || m.message?.videoMessage?.contextInfo
        || (m.quoted ? {} : null);
      const isReply = !!(m.quoted || ctx?.quotedMessage || ctx?.stanzaId);
      /* الكلمة لوحدها من غير رد مش أمر؛ لكن ".جربوع" أمر حتى لو مع منشن ومن غير رد */
      if (!isReply && !hasPrefix(text)) return false;

      const chat = m.chat || m.key?.remoteJid;
      if (!chat) return false;
      const id = m.key?.id || '';
      const k = chat + '|' + id;
      if (id && seen.has(k)) return false;      /* نفس الرسالة مرة واحدة */
      if (id) seen.set(k, Date.now());
      if (seen.size > 500) seen.clear();

      const s = (typeof sock === 'function' ? sock(m, a) : sock) || globalThis.__erinSock || globalThis.erinSock;
      if (!s?.sendMessage) return false;

      if (!hasAsset()) {
        await s.sendMessage(chat, { text: NO_ASSET }, { quoted: m });
        log('[ERIN-JRB] no-asset');
        return true;   /* استهلكنا الرسالة: مفيش أي معالجة تانية (مفيش رد مكرر) */
      }
      /* الاسم كان `a` — وهو نفس اسم وسيط الهوك — فـ`const a` كان بيحط الوسيط في TDZ
         و`a` اللي فوق (sock(m, a)) بيرمي «Cannot access 'a' before initialization».
         فكل ضغطة/رد على «جربوع» كانت بتفشل والملصق مايتقالش. الاسم بقى asset. */
      const asset = loadAsset();
      const target = replyTarget(m, chat);
      const where = target === m ? 'own' : 'quoted';
      try {
        await sendSoundSticker(s, chat, { sticker: asset.sticker, audio: asset.audio, durationMs: asset.durationMs, quoted: target, native: asset.native, audioMime: asset.mime });
      } catch (e) {
        if (target === m) throw e;
        /* لو الرد على الرسالة المقتبسة فشل، نرجع نرد على رسالته هو بدل ما مفيش رد */
        log('[ERIN-JRB] target-fallback', String(e?.message || e).slice(0, 80));
        await sendSoundSticker(s, chat, { sticker: asset.sticker, audio: asset.audio, durationMs: asset.durationMs, quoted: m, native: asset.native, audioMime: asset.mime });
      }
      log('[ERIN-JRB] sent', JSON.stringify({ bytes: asset.sticker.length, audio: asset.audio.length, target: where }));
      return true;   /* استهلكنا الرسالة عشان مايتنفذش كأمر تاني */
    } catch (e) {
      log('[ERIN-JRB] fail', String(e?.message || e).slice(0, 100));
      try { const chat = m.chat || m.key?.remoteJid; const s2 = (typeof sock === 'function' ? sock(m, a) : sock) || globalThis.__erinSock || globalThis.erinSock; if (chat) await s2?.sendMessage(chat, { text: '*مقدرتش أبعت الملصق دلوقتي*' }, { quoted: m }); } catch {}
    }
    return false;
  };
  return hook;
};
