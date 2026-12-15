/* .رصاص و.كرتون — تحويل الصورة المردود عليها محلياً بالكامل.
   رد على صورة واكتب الأمر. مفيش أي رفع للصورة لأي خدمة خارجية. */
import { quotedImage } from '../../lib/media_tools.js';
import { cooldown } from '../../lib/funlib.js';
import { pencil, cartoon } from '../../lib/sketch.js';

const NO_IMAGE = '*رد على صورة واكتب الأمر*';

const build = (tag, label, fn) => {
  const handler = async (m, { conn }) => {
    if (!cooldown(tag, m.chat, 5000)) return;
    let buf = null;
    try {
      buf = await quotedImage(m);
    } catch (e) {
      console.log(`[ERIN-${tag}] download-fail`, String(e?.message || e).slice(0, 120));
    }
    if (!buf) return m.reply(NO_IMAGE);
    try {
      const out = await fn(buf);
      if (!out || !out.length) return m.reply('*مش قادر أحوّل الصورة دي. جرّب صورة تانية*');
      await conn.sendMessage(m.chat, { image: out, caption: label }, { quoted: m });
      console.log(`[ERIN-${tag}] ok`, JSON.stringify({ bytes: out.length }));
    } catch (e) {
      console.log(`[ERIN-${tag}] fail`, String(e?.message || e).slice(0, 120));
      await m.reply('*التحويل فشل على الصورة دي. جرّب صورة تانية*');
    }
  };
  handler.category = 'media';
  return handler;
};

const rassas = build('SKETCH', '✏️ *رسم رصاص* (فلتر محلي على صورتك)', (b) => pencil(b));
rassas.command = ['رصاص'];
rassas.usage = ['رصاص'];

const carton = build('TOON', '🖍️ *كرتون* (فلتر محلي على صورتك)', (b) => cartoon(b));
carton.command = ['كرتون'];
carton.usage = ['كرتون'];

/* اللودر بيقرا default بس: أكتر من أمر في ملف واحد لازم يبقوا مصفوفة */
export default [rassas, carton];
