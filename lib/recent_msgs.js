/* آخر رسايل الجروب بكل أنواعها (نص/صورة/فيديو/استيكر/صوت/مستند) — مفاتيح وأسماء أنواع بس، من غير أي محتوى،
   عشان أمر .مسح يلاقي اللي قبله. رسايل الأعضاء والمشرفين وردود البوت نفسه كلها بتتخزن.
   في الذاكرة بس (بتتمسح مع إعادة التشغيل)، آخر ٢٠٠ رسالة لكل جروب. */
const MAX = 200;
const chats = new Map();

const typeOf = (msg) => {
  if (!msg) return 'unknown';
  const k = Object.keys(msg)[0] || 'unknown';
  return k.replace(/Message$/, '');
};

const tsNum = (t) => (typeof t === 'number' ? t : (t && typeof t.toNumber === 'function' ? t.toNumber() : (t && typeof t.low === 'number' ? t.low : 0)));

/* نص قصير للرسالة (أو الكابشن) عشان الأدلة في .بند تبان بالنص مش بالنوع بس.
   مفيش أي ميديا بتتخزن هنا: نص مقصوص + النوع، وخلاص. */
const TEXT_MAX = 240;
const textOf = (msg) => {
  if (!msg) return '';
  const t = msg.conversation
    || msg.extendedTextMessage?.text
    || msg.imageMessage?.caption
    || msg.videoMessage?.caption
    || msg.documentMessage?.caption
    || msg.documentWithCaptionMessage?.message?.documentMessage?.caption
    || msg.audioMessage?.caption
    || '';
  return String(t || '').replace(/\s+/g, ' ').trim().slice(0, TEXT_MAX);
};

export const push = (key, msg, tsSec, name) => {
  const chat = key?.remoteJid || '';
  if (!chat.endsWith('@g.us')) return;
  const id = key?.id;
  if (!id) return;
  let arr = chats.get(chat);
  if (!arr) { arr = []; chats.set(chat, arr); }
  if (arr.some((x) => x.id === id)) return;
  const t0 = tsNum(tsSec);
  const ts = t0 ? t0 * 1000 : Date.now();
  arr.push({
    id,
    participant: key.participant || key.participantAlt || null,
    fromMe: !!key.fromMe,
    ts,
    type: typeOf(msg),
    text: textOf(msg),
    name: String(name || '').slice(0, 40)
  });
  if (arr.length > MAX) arr.splice(0, arr.length - MAX);
};

export const snapshot = (chat) => [...(chats.get(chat) || [])];

export const drop = (chat, ids) => {
  const arr = chats.get(chat);
  if (!arr) return;
  const set = new Set(ids);
  const left = arr.filter((x) => !set.has(x.id));
  chats.set(chat, left);
};

export const size = (chat) => (chats.get(chat) || []).length;

export const keyOf = (chat, entry) => ({
  remoteJid: chat,
  id: entry.id,
  participant: entry.participant || undefined,
  fromMe: !!entry.fromMe
});
