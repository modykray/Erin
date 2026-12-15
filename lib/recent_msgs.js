/* آخر رسايل أعضاء الجروب — مفاتيح وأسماء أنواع بس، من غير أي محتوى، عشان أمر .مسح يلاقي اللي قبله.
   رسايل البوت نفسه مش بتتخزن خالص (مش هدف للمسح)، والأعضاء والمشرفين الاتنين بيتخزنوا.
   في الذاكرة بس (بتتمسح مع إعادة التشغيل)، آخر ٦٠ رسالة لكل جروب. */
const MAX = 60;
const chats = new Map();

const typeOf = (msg) => {
  if (!msg) return 'unknown';
  const k = Object.keys(msg)[0] || 'unknown';
  return k.replace(/Message$/, '');
};

const tsNum = (t) => (typeof t === 'number' ? t : (t && typeof t.toNumber === 'function' ? t.toNumber() : (t && typeof t.low === 'number' ? t.low : 0)));

export const push = (key, msg, tsSec) => {
  const chat = key?.remoteJid || '';
  if (!chat.endsWith('@g.us')) return;
  const id = key?.id;
  if (!id) return;
  /* البوت مش بيمسح رسايله هو — ومش بيحتفظ بمفاتيحها من الأساس */
  if (key.fromMe) return;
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
    type: typeOf(msg)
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
