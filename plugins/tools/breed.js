import fs from 'node:fs';
/* ============================================================
   .بريد — إيميل مؤقت بأزرار، زي .رقم بالظبط.

   العنوان بيتولّد ونبعته في كارت، وبعدها إيرن يراقب الوارد لوحده
   وبيبعت أي كود أو لينك تحقق أول ما يوصل — من غير ما حد يدوس حاجة.

   الزراير quick_reply وبتتبعت كأمر قصير .بريد خ <حرف>، نفس سبب .رقم:
   sendButton العادي بيطلع تصويت والتصويت مش بيرجع للكود.

   المصدر والحدود في lib/email/temp.js
   ============================================================ */

import * as mail from '../../lib/email/temp.js';

const LOG = (tag, msg) => console.log('[ERIN-MAIL]', tag, String(msg || '').slice(0, 200));
const ERR = (tag, e) => console.error('[ERIN-ERR] breed', tag, String(e?.message || e || '').slice(0, 200));

const COOLDOWN_MS = 8 * 1000;
const last = new Map();
const cool = (chat) => {
  const t = Date.now();
  const prev = last.get(chat) || 0;
  if (t - prev < COOLDOWN_MS) return Math.ceil((COOLDOWN_MS - (t - prev)) / 1000);
  last.set(chat, t);
  return 0;
};

const btn = (text, id) => ({ name: 'quick_reply', params: { display_text: text, id } });

/* نفس صورة كارت .رقم (assets/erin-bot.jpg) وبنفس الاحتياط */
let MENU_IMG = null;
try { MENU_IMG = fs.readFileSync(new URL('../../assets/erin-bot.jpg', import.meta.url)); } catch (e) { console.error('[ERIN-ERR] breed image', e?.message); }
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
const who = (m) => (m && typeof m.sender === 'string' && m.sender ? [m.sender] : []);
const card = async (conn, m, payload) => {
  const base = { ...payload, mentions: who(m) };
  try {
    return await conn.sendButtonNormal(m.chat, { ...base, media: MENU_IMG, mediaType: 'image' }, m);
  } catch (e) {
    ERR('card-media', e);
    return conn.sendButtonNormal(m.chat, { ...base, media: PIXEL, mediaType: 'image' }, m);
  }
};

const minsLeft = (w) => Math.max(1, Math.round((Number(w.until || 0) - Date.now()) / 60000));

const cardText = (address, w) => [
  '📧 *بريد مؤقت — جاهز*',
  '',
  `📮 \`${address}\``,
  '',
  `⏱ بستقبل رسايل ${minsLeft(w)} دقيقة جاية، وبعدها بوقف المراقبة لوحده`,
  '',
  '> أول ما كود يوصل، إيرن يبعتهولك هنا لوحده — كمّل تسجيلك عادي',
  '> ⚠️ العنوان ده عام: أي حد يعرفه يقدر يقرأ اللي فيه. متبعتش عليه حاجة شخصية.',
].join('\n');

const sendCard = async (conn, m, chat, address, w) => card(conn, m, {
  caption: cardText(address, w),
  footer: 'إيرن ييغر',
  buttons: [
    btn('📥 الوارد', '.بريد خ و'),
    btn('🔄 عنوان جديد', '.بريد خ ج'),
    btn('🛑 وقف المتابعة', '.بريد خ ح'),
  ],
});

/* ===== عنوان جديد ===== */
const newOne = async (conn, m, chat, { replace = false } = {}) => {
  if (replace) mail.stopWatch(chat);
  const address = mail.newAddress();
  const w = mail.watch(chat, address, mail.watchMinutes());
  LOG('new', `${'…' + String(chat).slice(-6)} ${address} until=${w ? new Date(w.until).toISOString() : '-'}`);
  return sendCard(conn, m, chat, address, w || { until: Date.now() + mail.watchMinutes() * 60000 });
};

/* ===== الوارد ===== */
const sendInbox = async (conn, m, chat) => {
  const w = mail.getWatch(chat);
  if (!w) return newOne(conn, m, chat);
  let box;
  try {
    box = await mail.fetchMailbox(w.address);
  } catch (e) {
    ERR('inbox', e);
    return m.reply('⏳ مقدرتش أسأل على الوارد دلوقتي. جرّب تاني بعد لحظة.');
  }
  if (!box.messages.length) {
    return card(conn, m, {
      caption: ['📥 *الوارد فاضي*', '', `📮 \`${w.address}\``, '', '> لسه مفيش رسالة وصلت. سجّل بالعنوان ده والكود هييجي لوحده.'].join('\n'),
      footer: `فاضل ${minsLeft(w)} دقيقة مراقبة`,
      buttons: [btn('🔄 تحديث', '.بريد خ و'), btn('🔄 عنوان جديد', '.بريد خ ج')],
    });
  }
  const lines = box.messages.slice(0, 6).map((x, i) => {
    const when = x.date ? new Date(x.date) : null;
    const stamp = when && !Number.isNaN(when.getTime()) ? when.toISOString().slice(5, 16).replace('T', ' ') : '';
    return `${i + 1}) ${x.subject || '(بدون موضوع)'}\n    من: ${x.from || '?'}${stamp ? ' — ' + stamp : ''}`;
  });
  /* الكود بيتقرا من نص الرسالة نفسها، وبنبعته هنا كمان لو موجود */
  let code = '';
  try {
    const first = box.messages[0];
    const full = await mail.fetchMessage(first.id, w.address);
    code = mail.extractCode(`${full.text || ''} ${mail._stripHtml(full.html)}`) || mail.extractCode(first.subject || '');
  } catch (e) { ERR('inbox-code', e); }
  const out = [
    `📥 *الوارد — ${box.messages.length} رسالة*`,
    '',
    lines.join('\n'),
  ];
  if (code) out.push('', `🔢 *${code}*`);
  out.push('', `> 📮 \`${w.address}\``);
  return card(conn, m, {
    caption: out.join('\n'),
    footer: `فاضل ${minsLeft(w)} دقيقة مراقبة`,
    buttons: [btn('🔄 تحديث', '.بريد خ و'), btn('🔄 عنوان جديد', '.بريد خ ج')],
  });
};

/* ===== الأمر ===== */
const breed = async (m, { conn, text }) => {
  const chat = m.chat;
  try { mail.setSender(async (to, body) => conn.sendMessage(to, { text: body })); } catch {}
  const raw = String(text || '').trim();
  const words = raw.split(/\s+/);

  if (words[0] === 'خ') return choice(m, { conn, text: words.slice(1).join(' ') });

  const wait = cool(chat);
  if (wait) return m.reply(`⏳ استنى ${wait} ثانية`);

  const w = mail.getWatch(chat);
  if (w) return sendCard(conn, m, chat, w.address, w);
  return newOne(conn, m, chat);
};

const choice = async (m, { conn, text }) => {
  const chat = m.chat;
  try { mail.setSender(async (to, body) => conn.sendMessage(to, { text: body })); } catch {}
  const [action] = String(text || '').trim().split(/\s+/);
  try {
    if (action === 'و') return sendInbox(conn, m, chat);
    if (action === 'ج') {
      const wait = cool(chat);
      if (wait) return m.reply(`⏳ استنى ${wait} ثانية`);
      return newOne(conn, m, chat, { replace: true });
    }
    if (action === 'ح') {
      const had = mail.stopWatch(chat);
      LOG('stop', `${'…' + String(chat).slice(-6)} had=${had}`);
      return m.reply(had ? '🛑 وقفت متابعة البريد. اكتب .بريد لو عايز عنوان جديد.' : '❌ مفيش بريد شغال دلوقتي. اكتب .بريد من الأول.');
    }
  } catch (e) {
    ERR('choice', e);
    return m.reply('❌ حصلت مشكلة. جرّب تاني.');
  }
  return m.reply('❌ اختيار مش معروف. اكتب .بريد من الأول.');
};

breed.usage = ['بريد'];
breed.category = 'tools';
breed.command = ['بريد', 'email'];

choice.usage = ['بريد_خ'];
choice.category = 'tools';
choice.command = ['بريد_خ'];

export { choice };
export default breed;
