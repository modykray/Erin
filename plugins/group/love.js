/* حب: نسبة حب للهزار. من غير هدف = اتنين عشوائيين من الجروب. بمنشن أو رد = نسبة الكاتب ناحيته ونسبته ناحية الكاتب (رقمين منفصلين). ثابتة طول اليوم لنفس الاتجاه */
import crypto from 'crypto';
const numOf = (j) => String(j || '').split(':')[0].split('@')[0];
const pct = (a, b) => {
  const day = new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 10);
  const h = crypto.createHash('sha1').update(`${numOf(a)}>${numOf(b)}|${day}`).digest();
  return h.readUInt16BE(0) % 101;
};
const comment = (p) => p >= 90 ? 'قلبين في بعض 💞' : p >= 70 ? 'حب جامد 😍' : p >= 50 ? 'في أمل 😏' : p >= 30 ? 'معجب من بعيد 🙈' : p >= 10 ? 'برود شوية 🥶' : 'ولا نظرة 💔';
const bar = (p) => '❤️'.repeat(Math.round(p / 10)) + '🤍'.repeat(10 - Math.round(p / 10));
const cd = new Map();

const handler = async (m, { conn }) => {
  if (!String(m.chat).endsWith('@g.us')) return m.reply('*الأمر ده للجروبات 🐦*');
  const last = cd.get(m.chat) || 0;
  if (Date.now() - last < 8000) return;
  cd.set(m.chat, Date.now());
  let a, b;
  const target = m.quoted?.sender || m.mentionedJid?.[0];
  if (target && numOf(target) !== numOf(m.sender)) {
    a = m.sender; b = target;
  } else if (target) {
    return m.reply('*حب نفسك؟ 😂 منشن حد تاني*');
  } else {
    const md = await conn.groupMetadata(m.chat);
    const me = [conn.user?.id, conn.user?.lid].filter(Boolean).map(numOf);
    const pool = (md.participants || []).map((p) => p.id).filter((id) => id && !me.includes(numOf(id)));
    if (pool.length < 2) return m.reply('*مفيش أعضاء كفاية 😅*');
    const i = Math.floor(Math.random() * pool.length);
    let j = Math.floor(Math.random() * (pool.length - 1));
    if (j >= i) j++;
    a = pool[i]; b = pool[j];
  }
  const ab = pct(a, b), ba = pct(b, a);
  const tag = (x) => '@' + numOf(x);
  const text = `💘 *مقياس الحب* 💘\n\n${tag(a)} ➜ ${tag(b)}\n${bar(ab)} *${ab}%*\n${comment(ab)}\n\n${tag(b)} ➜ ${tag(a)}\n${bar(ba)} *${ba}%*\n${comment(ba)}\n\n_للهزار بس 🐦_`;
  await conn.sendMessage(m.chat, { text, mentions: [a, b] }, { quoted: m });
};
handler.usage = ['حب'];
handler.category = 'group';
handler.command = ['حب'];
export default handler;
