import os from 'os';
import { diag } from '../../lib/lastin.js';

/* بينج: كارت واحد بيقول حالة الاتصال وسرعته وحالة السيرفر — كل فحص بمهلة عشان الأمر يرد دايمًا */
const withTimeout = (p, ms) => Promise.race([
  p,
  new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms)),
]);

/* صيغة عربية طبيعية: 3 ساعات و10 دقايق */
const ar = (n, one, two, few, many) => {
  if (n === 1) return one;
  if (n === 2) return two;
  if (n >= 3 && n <= 10) return `${n} ${few}`;
  return `${n} ${many}`;
};
const fmtUp = (sec) => {
  const s = Math.max(0, Math.floor(sec));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  const parts = [];
  if (d) parts.push(ar(d, 'يوم', 'يومين', 'أيام', 'يوم'));
  if (h) parts.push(ar(h, 'ساعة', 'ساعتين', 'ساعات', 'ساعة'));
  if (m) parts.push(ar(m, 'دقيقة', 'دقيقتين', 'دقايق', 'دقيقة'));
  if (!parts.length) parts.push(ar(ss, 'ثانية', 'ثانيتين', 'ثواني', 'ثانية'));
  return parts.join(' و');
};

const rate = (ms) => {
  if (ms === null) return 'مش متاح دلوقتي 🤷';
  if (ms <= 150) return 'سريع جدًا ⚡';
  if (ms <= 400) return 'سريع 🚀';
  if (ms <= 900) return 'متوسط 🐢';
  return 'بطيء 🐌';
};

/* زمن الذهاب والعودة لسيرفرات واتساب — نداء حقيقي، ومهلة قصيرة */
const pingWhatsApp = async (conn, m) => {
  const num = String(m.sender || '').split('@')[0];
  try {
    const t = Date.now();
    await withTimeout(conn.onWhatsApp(num), 5000);
    return Date.now() - t;
  } catch { return null; }
};

const handler = async (m, { conn }) => {
  const ping = await pingWhatsApp(conn, m);
  const up = (Date.now() - (diag.bootAt || Date.now())) / 1000;
  const mem = process.memoryUsage().rss / 1024 / 1024;
  const totalMem = os.totalmem() / 1024 / 1024;
  const load = os.loadavg()[0];
  const online = diag.conn === 'open' || diag.conn === null;
  let clock = '';
  try {
    clock = new Date().toLocaleTimeString('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit' });
  } catch {}

  const card = `╭─┈─┈─┈─⟞🏓⟝─┈─┈─┈─╮
┃   *بـيـنـج إيـرن* 🐦
╰─┈─┈─┈─⟞🏓⟝─┈─┈─┈─╯

┃ 🔌 الاتصال: *${online ? 'متصل ✅' : 'متعثر ⚠️'}*
┃ 📡 واتساب: *${ping === null ? '—' : ping + ' ms'}*
┃ ⏱️ شغّال من: *${fmtUp(up)}*
┃ 🧠 الذاكرة: *${mem.toFixed(0)} / ${totalMem.toFixed(0)} MB*
┃ ⚙️ حِمل السيرفر: *${load.toFixed(2)}*
┃ 📥 واردة: *${diag.inbound}* · 📤 صادرة: *${diag.sends}*
${clock ? `┃ 🕒 الساعة: *${clock}*\n` : ''}
╭─┈─┈─┈─⟞🐦⟝─┈─┈─┈─╮
┃ الحالة: *${rate(ping)}*
╰─┈─┈─┈─⟞🐦⟝─┈─┈─┈─╯`;

  await conn.sendMessage(m.chat, { text: card }, { quoted: m });
};

handler.command = ["بينج", "بنج", "ping"];
handler.category = "info";
handler.usage = ["بينج"];
export default handler;
