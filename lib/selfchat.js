/* شات البوت مع نفسه: الرسالة اللي بيكتبها صاحب الرقم في محادثة البوت مع نفسه بتتعامل
   زي رسالة مستخدم عادي (أوامر + فويس نوت)، من غير ما البوت يرد على ردوده هو.

   حماية اللوب (مش فلاج):
   ١) أي رسالة id بتاعها من اللي إحنا بعتيناها (مسجّل في set محدود) بتتسقط فورًا.
   ٢) أي id بيبدأ بـ3EB0 (نمط إرسال البوت) بيتسقط كمان، حتى لو الـset اتمسح.
   ٣) عدّاد: أقصى ٣ ردود متتالية في نفس الشات خلال ٣٠ ثانية، وبعدها بيتوقف ويسجّل سطر.
   وكل ده بيشتغل في شات البوت نفسه بس (jid = رقم البوت)، مش في جروبات ولا أي fromMe تاني. */
import { clean, isJid } from './gender.js';

const SENT = new Set();
const MAX_SENT = 800;
const LOOP = { max: 3, windowMs: 30000 };
const streaks = new Map();   /* chat -> { n, at } */

const numOf = (j) => clean(j).split('@')[0];

export const noteSent = (id) => {
  const k = String(id || '');
  if (!k) return;
  SENT.add(k);
  if (SENT.size > MAX_SENT) SENT.clear();
};
export const isSentByUs = (id) => SENT.has(String(id || ''));
export const isBotId = (id) => /^3EB0/i.test(String(id || ''));

/* كل أرقام البوتات الشغالة (الأم + الفرعية) */
export const selfNumbers = ({ mainSock = null, subBots = null } = {}) => {
  const out = new Set();
  const add = (sock) => {
    for (const j of [sock?.user?.id, sock?.user?.lid]) {
      const n = numOf(j);
      if (n) out.add(n);
    }
  };
  add(mainSock);
  try {
    for (const b of (subBots?.list?.() || [])) {
      const inst = subBots.get?.(b.id);
      add(inst?.sock);
      const p = String(b.phone || '').replace(/\D/g, '');
      if (p) out.add(p);
    }
  } catch {}
  return out;
};

/* هل الرسالة دي في شات البوت مع نفسه؟ */
export const isSelfChat = (m, numbers) => {
  if (!m?.key?.fromMe) return false;
  const chat = clean(m.chat || m.key?.remoteJid);
  if (!isJid(chat)) return false;
  return numbers.has(numOf(chat));
};

/* بوابة اللوب: بترجع true لو مسموح بالرد */
export const allowReply = (chat, { log = () => {}, now = Date.now() } = {}) => {
  const k = String(chat || '');
  const s = streaks.get(k) || { n: 0, at: 0 };
  if (now - s.at > LOOP.windowMs) { s.n = 0; s.at = now; }
  if (!s.at) s.at = now;
  s.n++;
  streaks.set(k, s);
  if (s.n > LOOP.max) {
    log('[ERIN-SELF] loop-guard', JSON.stringify({ n: s.n, windowMs: LOOP.windowMs }));
    return false;
  }
  return true;
};
export const resetStreak = (chat) => { streaks.delete(String(chat || '')); };
export const LIMITS = { ...LOOP, MAX_SENT };
