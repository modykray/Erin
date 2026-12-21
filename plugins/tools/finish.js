/* ============================================================
   .فنش — أمر شكلي بحت.

   الاستخدام: رد على رسالة فيها رقم واكتب .فنش.
   بيظهر رسالة تحميل «جاري تفنيش رقمك»، وبعدها «تم التفنيش بعد 48 ساعة».

   مهم: الأمر ده مش بيعمل أي حاجة حقيقية بأي رقم — مفيش أي نداء لأي خدمة،
   مفيش أي تخزين، مفيش أي تأثير. عرض على الشات بس.
   ومفيش أي سطر تحته (لا هزار ولا جد ولا غيره) — ده مطلوب صريح.
   ============================================================ */

const LOG = (tag, msg) => console.log('[ERIN-FINISH]', tag, String(msg || '').slice(0, 200));
const ERR = (tag, e) => console.error('[ERIN-ERR] finish', tag, String(e?.message || e || '').slice(0, 200));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const COOLDOWN_MS = 10 * 1000;
const last = new Map();
const cool = (chat) => {
  const t = Date.now();
  const prev = last.get(chat) || 0;
  if (t - prev < COOLDOWN_MS) return Math.ceil((COOLDOWN_MS - (t - prev)) / 1000);
  last.set(chat, t);
  return 0;
};

const run = async (m, { conn }) => {
  if (!m.quoted) return m.reply('❌ اعمل رد على الرسالة اللي فيها الرقم واكتب .فنش');
  const wait = cool(m.chat);
  if (wait) return m.reply(`⏳ استنى ${wait} ثانية`);

  try { m.react('⏳'); } catch {}
  let sent = null;
  try {
    sent = await conn.sendMessage(m.chat, { text: '⏳ جاري تفنيش رقمك…' }, { quoted: m });
    const frames = ['⌛ جاري تفنيش رقمك…', '⏳ جاري تفنيش رقمك… 35%', '⌛ جاري تفنيش رقمك… 80%'];
    for (const f of frames) {
      await sleep(1700);
      try { await conn.sendMessage(m.chat, { text: f, edit: sent?.key }); } catch {}
    }
    await sleep(1900);
    await conn.sendMessage(m.chat, { text: '✅ تم التفنيش بعد 48 ساعة', edit: sent?.key });
    LOG('done', `${'…' + String(m.chat).slice(-6)}`);
  } catch (e) {
    ERR('run', e);
  }
  try { m.react('✅'); } catch {}
  return true;
};

run.command = ['فنش', 'finish'];
run.usage = ['فنش'];
run.category = 'tools';

export default run;
