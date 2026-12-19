/* ستيكرات نصية محلية (بدون أي API خارجي):
   عيلة brat بكل ألوانها + نص_ملصق + qc (اقتباس) + smeme (ميم من صورة) + لملصق (صورة/فيديو لملصق).

   كل الرسم على السيرفر بـ sharp. مفيش مفتاح ولا مصدر خارجي.
   الاستخدام: الأمر + النص (أو رد على رسالة/صورة). */
import { renderTextSticker, renderQuoteSticker, renderMeme, toSticker, BRAT_STYLES } from '../../lib/brat.js';

const LOG = (t, o) => console.log('[ERIN-STK2] ' + t, JSON.stringify(o || {}));
const MAX_TEXT = 120;
const COOLDOWN_MS = 4000;
const last = new Map();

const cool = (chat, key) => {
  const k = chat + '|' + key;
  const now = Date.now();
  if (now - (last.get(k) || 0) < COOLDOWN_MS) return Math.ceil((COOLDOWN_MS - (now - (last.get(k) || 0))) / 1000);
  last.set(k, now);
  return 0;
};

const sendSticker = async (conn, m, png, extra = {}) => {
  const webp = await toSticker(png);
  await conn.sendMessage(m.chat, { sticker: webp, ...extra }, { quoted: m });
  return webp.length;
};

const quotedText = (m) => String(m?.quoted?.text || m?.quoted?.body || '').trim();

const bratHandler = (key, label) => {
  const style = BRAT_STYLES[key];
  const handler = async (m, { conn, text }) => {
    const chat = String(m.chat || '');
    let t = String(text || '').trim() || quotedText(m);
    if (!t) return m.reply(`*.${label}* اكتب النص بعده، مثال: .${label} كلام على ستيكر`);
    if (t.length > MAX_TEXT) return m.reply(`*النص طويل، خليه ${MAX_TEXT} حرف أو أقل*`);
    const wait = cool(chat, key);
    if (wait) return m.reply(`⏳ استنى ${wait} ثانية`);
    try {
      const png = await renderTextSticker(t, style);
      const bytes = await sendSticker(conn, m, png);
      LOG('ok', { cmd: label, bytes });
    } catch (e) {
      console.error('[ERIN-ERR] stk2', label, String(e?.message || e).slice(0, 100));
      return m.reply('❌ مش قادر أعمل الملصق دلوقتي. جرّب تاني.');
    }
  };
  handler.usage = [label];
  handler.category = 'sticker';
  handler.command = [label];
  return handler;
};

/* .نص_ملصق — ملصق نص بسيط: أبيض على أسود */
const nasHandler = async (m, { conn, text }) => {
  const t = String(text || '').trim() || quotedText(m);
  if (!t) return m.reply('*.نص_ملصق* اكتب النص، مثال: .نص_ملصق صباح الخير');
  if (t.length > MAX_TEXT) return m.reply(`*النص طويل، خليه ${MAX_TEXT} حرف أو أقل*`);
  const wait = cool(String(m.chat || ''), 'nas');
  if (wait) return m.reply(`⏳ استنى ${wait} ثانية`);
  try {
    const png = await renderTextSticker(t, { bg: '#000000', fg: '#ffffff' });
    const bytes = await sendSticker(conn, m, png);
    LOG('ok', { cmd: 'نص_ملصق', bytes });
  } catch (e) {
    console.error('[ERIN-ERR] stk2 nas', String(e?.message || e).slice(0, 100));
    return m.reply('❌ مش قادر أعمل الملصق دلوقتي. جرّب تاني.');
  }
};
nasHandler.usage = ['نص_ملصق'];
nasHandler.category = 'sticker';
nasHandler.command = ['نص_ملصق'];

/* .qc — اقتباس: رد على رسالة، والملصق بياخد نصها واسم صاحبها */
const QC_COLORS = [
  { bg: '#111827', fg: '#ffffff' }, { bg: '#1f2937', fg: '#fde68a' },
  { bg: '#4c1d95', fg: '#ffffff' }, { bg: '#065f46', fg: '#ffffff' },
];
const qcHandler = async (m, { conn, text }) => {
  const t = String(text || '').trim() || quotedText(m);
  if (!t) return m.reply('*.qc* رد على رسالة أو اكتب النص بعده');
  if (t.length > 200) return m.reply('*النص طويل للاقتباس، خليه ٢٠٠ حرف أو أقل*');
  const wait = cool(String(m.chat || ''), 'qc');
  if (wait) return m.reply(`⏳ استنى ${wait} ثانية`);
  try {
    const name = String(m?.quoted?.pushName || m?.quoted?.name || '').trim().slice(0, 24);
    const color = QC_COLORS[Math.floor(Math.random() * QC_COLORS.length)];
    const png = await renderQuoteSticker(t, name, color);
    const bytes = await sendSticker(conn, m, png);
    LOG('ok', { cmd: 'qc', bytes });
  } catch (e) {
    console.error('[ERIN-ERR] stk2 qc', String(e?.message || e).slice(0, 100));
    return m.reply('❌ مش قادر أعمل الاقتباس دلوقتي.');
  }
};
qcHandler.usage = ['qc'];
qcHandler.category = 'sticker';
qcHandler.command = ['qc'];

/* .smeme — صورة من الرد + نص فوق/تحت (النص: "فوق | تحت") */
const smemeHandler = async (m, { conn, text }) => {
  const q = m.quoted || null;
  if (!q || typeof q.download !== 'function') return m.reply('*.smeme* رد على صورة واكتب النص\n> مثال: .smeme فوق | تحت');
  const raw = String(text || '').trim();
  const [top, bottom] = raw.includes('|') ? raw.split('|').map((s) => s.trim()) : [raw, ''];
  if (!top && !bottom) return m.reply('*.smeme* اكتب النص اللي فوق، ولو عايز تحت حط | بينهم');
  const wait = cool(String(m.chat || ''), 'smeme');
  if (wait) return m.reply(`⏳ استنى ${wait} ثانية`);
  try {
    const img = await q.download();
    if (!img || !img.length) return m.reply('❌ مش قادر أنزّل الصورة.');
    const png = await renderMeme(img, top, bottom);
    const bytes = await sendSticker(conn, m, png);
    LOG('ok', { cmd: 'smeme', bytes });
  } catch (e) {
    console.error('[ERIN-ERR] stk2 smeme', String(e?.message || e).slice(0, 100));
    return m.reply('❌ مش قادر أعمل الميم دلوقتي.');
  }
};
smemeHandler.usage = ['smeme'];
smemeHandler.category = 'sticker';
smemeHandler.command = ['smeme'];

/* .لملصق — أي صورة أو فيديو مرفوع في الرد → ملصق 512 */
const toStkHandler = async (m, { conn }) => {
  const q = m.quoted || null;
  if (!q || typeof q.download !== 'function') return m.reply('*.لملصق* رد على صورة أو فيديو');
  const wait = cool(String(m.chat || ''), 'lelms');
  if (wait) return m.reply(`⏳ استنى ${wait} ثانية`);
  try {
    const buf = await q.download();
    if (!buf || !buf.length) return m.reply('❌ مش قادر أنزّل الملف.');
    const bytes = await sendSticker(conn, m, buf);
    LOG('ok', { cmd: 'لملصق', bytes });
  } catch (e) {
    console.error('[ERIN-ERR] stk2 lelms', String(e?.message || e).slice(0, 100));
    return m.reply('❌ مش قادر أحوّله ملصق دلوقتي.');
  }
};
toStkHandler.usage = ['لملصق'];
toStkHandler.category = 'sticker';
toStkHandler.command = ['لملصق'];

const BRAT = [
  ['bratwhite', 'bratwhite'], ['bratgreen', 'bratgreen'], ['brathd', 'brathd'],
  ['bratbahlil', 'bratbahlil'], ['bratcewek', 'bratcewek'], ['bratpatrick', 'bratpatrick'],
  ['bratsquidward', 'bratsquidward'], ['anime_brat', 'انمي_برات'],
];

export default [...BRAT.map(([k, label]) => bratHandler(k, label)), nasHandler, qcHandler, smemeHandler, toStkHandler];
