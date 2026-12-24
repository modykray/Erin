/* ردود نصية جاهزة.
   - triggers: مطابقة كاملة للرسالة زي ما هي (من الأول).
   - PHRASE: جُمل بتتقري لوحدها أو جوه جملة (مطابقة بعد التطبيع)، بكولداون قصير لكل شات
     عشان لو حد كرر الجملة ما يتحولش البوت لسبام. مفيش أي شرط على صاحب البوت: أي حد. */

const PHRASE = [
  /* طلب إيرين (٢٤/١٢): «اديني واحده حبيبي» → الرد بنفس الكتابة اللي هو كتبها، من غير تصحيح */
  { key: 'اديني واحده حبيبي', replies: ['حبيب دين امي نوقطة'], cd: 10 },
];

import { VOICES } from '../ai/char_voices.js';
import { speakChain } from '../../lib/voicebot.js';

const COOL = new Map();
const norm = (s) => String(s || '')
  .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
  .replace(/[أإآٱ]/g, 'ا')
  .replace(/ى/g, 'ي')
  .replace(/ة/g, 'ه')
  .replace(/[^\p{L}\p{N}\s]/gu, ' ')
  .replace(/\s+/g, ' ')
  .trim();

/* اسم صوت جوه الرسالة؟ (ضياء / اسلام / سوكونا …) — الأسماء القصيرة أقل من ٣ حروف بتتخطى
   عشان ما تلتقطش كلام عادي بالغلط. */
const pickVoice = (normed) => {
  if (!normed) return null;
  for (const v of VOICES) {
    for (const n of (v.names || [])) {
      const k = norm(n);
      if (k && k.length >= 3 && normed.includes(k)) return v;
    }
  }
  return null;
};

export default async function before(m, { conn , bot }) {
  const triggers = {
    "السلام عليكم": ["*وعليكم السلام منور يغالي 🤎*", "*وعليكم السلام ورحمة الله وبركاته ❤️*"],
    "تست": ["تست", "تست تست"],
    "هلا": ["*هلا وغلا*", "*هلا بيك*", "*يا هلا*"],
    "صباح الخير": ["*صباح النور*", "*صباح الورد*", "*صباح الفل*"],
    "مساء الخير": ["*مساء النور*", "*مساء الورد*", "*مساء الفل*", "*مساء الجوري*"],
    "مساء النور": ["*مساء الورد*", "*مساء الفل*", "*الله نورك*"]
  };

  const replies = triggers[m.text];
  if (replies) {
    const ranReply = replies[Math.floor(Math.random() * replies.length)];
    m.reply(ranReply);
  }

  /* جُمل جوه الكلام */
  const body = norm(m.text || m.body || '');
  if (body) {
    const chat = m.chat || (m.key && m.key.remoteJid) || '';
    for (const p of PHRASE) {
      if (!body.includes(norm(p.key))) continue;
      const now = Date.now();
      const last = COOL.get(chat) || 0;
      if (now - last < p.cd * 1000) break;
      COOL.set(chat, now);
      const pick = p.replies[Math.floor(Math.random() * p.replies.length)];
      /* فويس دايمًا (قرار إيرين ٢٤/١٢): اسم صوت في الرسالة → صوته، من غير اسم → صوت إيرن.
         لو الصوت وقع: «الصوت مش متاح دلوقتي» بس — مفيش الجملة النصية خالص. */
      const v = pickVoice(body) || VOICES.find((x) => x.tag === 'ERIN') || null;
      if (v && conn && typeof conn.sendMessage === 'function') {
        const tag = v.tag;
        const voiceId = typeof v.voice === 'function' ? v.voice() : String(v.voice || '');
        speakChain(pick, voiceId).then(async (got) => {
          if (!got?.buf?.length) {
            await m.reply('الصوت مش متاح دلوقتي 😕 جرب تاني بعد شوية');
            console.log('[ERIN-PHRASE]', JSON.stringify({ hit: p.key, via: 'voice-down', tag }));
            return;
          }
          await conn.sendMessage(chat, { audio: got.buf, mimetype: 'audio/ogg; codecs=opus', ptt: true }, { quoted: m });
          console.log('[ERIN-PHRASE]', JSON.stringify({ hit: p.key, via: 'voice', tag, bytes: got.buf.length }));
        }).catch(async (e) => {
          console.error('[ERIN-ERR] phrase voice', String(e?.message || e).slice(0, 90));
          try { await m.reply('الصوت مش متاح دلوقتي 😕 جرب تاني بعد شوية'); } catch {}
        });
      } else {
        try { await m.reply(pick); } catch (e) { console.error('[ERIN-ERR] phrase reply', e && e.message); }
        console.log('[ERIN-PHRASE]', JSON.stringify({ hit: p.key, via: 'text', chars: pick.length }));
      }
      break;
    }
  }

  return false;
}
