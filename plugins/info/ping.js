import os from 'os';
import { diag } from '../../lib/lastin.js';

/* بينج: كارت واحد بشكل فخم — صورة إيرن فوق، ONLINE + البنج بالمللي، شريط،
   وقت التشغيل، الرام، والمطور — وأزرار SPEED (بينج تاني) والمطور والقناة. */
const withTimeout = (p, ms) => Promise.race([
  p,
  new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms)),
]);

import { publicBase } from '../../lib/web.js';

/* صورة إيرين بتاعتنا من مجلد assets (بتتقدّم من /media) — مفيش لينك خارجي يموت */
const HERO = () => String(process.env.ERIN_PING_IMAGE || `${publicBase()}/media/erin-bot.jpg`);
const CHANNEL = () => String(process.env.ERIN_CHANNEL_LINK || globalThis.erinChannelUrl || 'https://whatsapp.com/channel/0029Vb8xDV8A2pLCoK6KtH36');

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
/* نفس أرقام كارت المنافس بس بشكلنا: 39m 36s */
const shortUp = (sec) => {
  const s = Math.max(0, Math.floor(sec));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  return `${d ? d + 'd ' : ''}${h ? h + 'h ' : ''}${m ? m + 'm ' : ''}${ss}s`;
};
const bar = (ms) => {
  const n = ms === null ? 4 : Math.max(1, Math.min(10, Math.round(10 - Math.min(10, ms / 90))));
  return '▰'.repeat(n) + '▱'.repeat(10 - n);
};
const level = (ms) => (ms === null ? 'غير معروف' : ms <= 120 ? 'أسطوري' : ms <= 300 ? 'محترف' : ms <= 700 ? 'عادي' : 'بطيء');
const rate = (ms) => {
  if (ms === null) return 'مش متاح دلوقتي 🤷';
  if (ms <= 150) return 'سريع جدًا ⚡';
  if (ms <= 400) return 'سريع 🚀';
  if (ms <= 900) return 'متوسط 🐢';
  return 'بطيء 🐌';
};

/* اسم صاحب النظام على الكارت: البوت الأصلي اسمه Erin، والبوت الفرعي اسم بروفايل اللي نصّبه */
const MAIN_NUM = () => String(process.env.ERIN_MAIN_NUMBER || '').replace(/\D/g, '');
export const ownerName = (conn, m) => {
  const botNum = String(conn?.user?.id || '').split(':')[0].split('@')[0].replace(/\D/g, '');
  if (!botNum || botNum === MAIN_NUM()) return 'Erin';
  const prof = String(conn?.user?.name || conn?.user?.verifiedName || '').trim();
  if (prof) return prof.slice(0, 30);
  const who = String(m?.pushName || m?.name || '').trim();
  if (who) return who.slice(0, 30);
  return '+' + botNum;
};

const pingWhatsApp = async (conn, m) => {
  const num = String(m.sender || '').split('@')[0];
  try {
    const t = Date.now();
    await withTimeout(conn.onWhatsApp(num), 5000);
    return Date.now() - t;
  } catch { return null; }
};

export const sendPingCard = async (m, ctx) => {
  const conn = ctx?.conn || globalThis.erinSock || null;
  console.log('[ERIN-PING] enter', JSON.stringify({
    hasCtx: !!ctx,
    hasConn: !!conn,
    btn: typeof conn?.sendButton === 'function',
    msg: typeof conn?.sendMessage === 'function',
    chat: String(m?.chat || '').slice(0, 28),
  }));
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

  const who = ownerName(conn, m);
  const text = `╭━━━━━━━━━━━━━━━╮
   *𝐄𝐑𝐈𝐍 𝐒𝐘𝐒𝐓𝐄𝐌* 🐦
╰━━━━━━━━━━━━━━━╯
┃ ⌬ ─────────────────
┃   ⚔️ *إيـرن يـيـغـر* ⚔️
┃ ⌬ ─────────────────

${online ? '🟢' : '🔴'} *${online ? 'ONLINE' : 'OFFLINE'}*   ⚡ *${ping === null ? '—' : ping + ' ms'}*

🚀 ${bar(ping)}
      *${level(ping)}*

👤 *${who}* — صاحب النظام
⏱️ *${shortUp(up)}*  ·  🧠 *${mem.toFixed(0)} MB*
⚙️ *${load.toFixed(2)}*  ·  📥 *${diag.inbound}* · 📤 *${diag.sends}*
${clock ? `🕒 *${clock}* (القاهرة)\n` : ''}
┃ ⚡ السرعة: *${rate(ping)}*
┃ ⏳ شغّال من: *${fmtUp(up)}*
┃ 🧠 الذاكرة: *${mem.toFixed(0)} / ${totalMem.toFixed(0)} MB*
╰━━━━━━━━━━━━━━━╯`;

  /* نفس شكل الكارت المجرّب في باقي البوت: imageUrl + bodyText + footerText + أزرار
     (caption/media كان بيتشال والبادي بيضيع، واللايبراري كانت بتحط زر نسخ بلينك السيرفر) */
  const payload = {
    imageUrl: HERO(),
    bodyText: text,
    footerText: '𝐄𝐑𝐈𝐍 𝐁𝐎𝐓 🐦',
    buttons: [
      { name: 'quick_reply', params: { display_text: '⚡ SPEED', id: '.بينج' } },
      { name: 'quick_reply', params: { display_text: '🔗 المطور والقناة', id: '.المطور' } },
    ],
    mentions: [m.sender],
    newsletter: { name: 'إيرن ييغر', jid: globalThis.CH_JID },
    interactiveConfig: { buttons_limits: 10, list_title: 'إيرن ييغر', button_title: 'Click Here' },
  };
  /* الكارت بالأزرار بيتبعت من غير خطأ بس المستلم مش بيشوفه (واتساب بيرمي رسالة
     فيها أزرار/نيوزليتر من جهاز مربوط). فالأصل بقى رسالة نصية — بتوصل مضمونة —
     والكارت بيتفعّل بـERIN_PING_CARD=1 لو رجع يشتغل. */
  if (process.env.ERIN_PING_CARD !== '1') {
    try {
      await conn.sendMessage(m.chat, { text: `${text}\n\n> ${CHANNEL()}` }, { quoted: m });
      console.log('[ERIN-PING] text-sent');
      return;
    } catch (e) {
      console.log('[ERIN-PING] text-fail', String(e?.message || e).slice(0, 120));
    }
  }
  try {
    if (typeof conn?.sendButton !== 'function') throw new Error('no-sendButton');
    await conn.sendButton(m.chat, payload, m);
    console.log('[ERIN-PING] card-sent');
  } catch (e) {
    console.log('[ERIN-PING] card-fallback', String(e?.message || e).slice(0, 80));
    /* الرد النصي في try لوحده: قبل كده لو هو كمان فشل كان الخطأ بيتبلع والرد ميتبعتش خالص */
    try {
      await conn.sendMessage(m.chat, { text: `${text}\n\n> ${CHANNEL()}` }, { quoted: m });
      console.log('[ERIN-PING] text-sent');
    } catch (e2) {
      console.log('[ERIN-PING] text-fail', String(e2?.message || e2).slice(0, 120));
    }
  }
};

const handler = async (m, ctx) => sendPingCard(m, ctx);

handler.command = ["بينج", "بنج", "ping"];
handler.category = "info";
handler.usage = ["بينج"];
export default handler;
