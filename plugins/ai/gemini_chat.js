/* .جيمناي — شات ذكاء اصطناعي بأسلوب البوت: ردود قصيرة بالعربي المصري،
   وذاكرة محادثة لكل شات بحد أقصى (عدد رسائل + عدد حروف + مدة صلاحية)،
   وبميزانية وقت عشان مفيش تعليق لو المزوّد بطيء.

   الباك إند هو نفس سلسلة lib/gemini.js اللي كل الأوامر بتستخدمها،
   فلو جيميني مشغول أو خلص حدّه بيكمل على البدائل، ولو كله وقع بيرجع رسالة عربي قصيرة. */
import { geminiText, geminiReady, AI_DOWN_LINE } from '../../lib/gemini.js';

const SYS = 'أنت إيرن، بوت واتساب مصري خفيف الدم. ردودك قصيرة ومباشرة بالعربي المصري، من غير مقدمات ولا حشو، وبحد أقصى ٦ أسطر إلا لو المستخدم طلب تفصيل. متستخدمش markdown غير نجمة واحدة للعناوين الغامقة (*هكذا*)، ومتستخدمش جداول ولا LaTeX. لو مش عارف حاجة قول مش عارف.';

const MAX_Q = 1200;
const BUDGET_MS = 45000;      /* أقصى انتظار قبل ما نقول للمستخدم إننا مش قادرين */
const MAX_TURNS = 8;          /* ٨ رسائل (٤ تبادل) لكل شات */
const MAX_CHARS = 3000;       /* سقف حجم الذاكرة لكل شات */
const IDLE_MS = 30 * 60 * 1000;

const chats = new Map();      /* chat → { at, turns: [{ role, text }] } */
const busy = new Map();

const clean = (t) => String(t || '')
  .replace(/\*\*(.+?)\*\*/g, '*$1*')
  .replace(/^#{1,6}\s*/gm, '')
  .replace(/\\\(|\\\)|\\\[|\\\]/g, '')
  .trim();

const chunks = (t, n = 3500) => {
  const out = []; let cur = '';
  for (const p of String(t).split('\n')) {
    if ((cur + '\n' + p).length > n && cur) { out.push(cur); cur = p; } else cur = cur ? cur + '\n' + p : p;
  }
  if (cur) out.push(cur);
  return out;
};

const histOf = (chat) => {
  const h = chats.get(chat);
  if (!h) return [];
  if (Date.now() - h.at > IDLE_MS) { chats.delete(chat); return []; }
  return h.turns;
};

const pushTurn = (chat, role, text) => {
  const turns = histOf(chat);
  turns.push({ role, text: String(text).slice(0, 1200) });
  while (turns.length > MAX_TURNS) turns.shift();
  let total = turns.reduce((a, t) => a + t.text.length, 0);
  while (total > MAX_CHARS && turns.length > 1) total -= turns.shift().text.length;
  chats.set(chat, { at: Date.now(), turns });
};

/* بنحوّل الذاكرة لنص واحد: geminiText بياخد system + user، فالتاريخ بيدخل جوّه الرسالة */
const compose = (turns, q) => {
  if (!turns.length) return q;
  const lines = turns.map((t) => (t.role === 'user' ? 'المستخدم: ' : 'أنت: ') + t.text);
  return ['سياق المحادثة السابقة (قصير):', ...lines, '', 'رسالة المستخدم الجديدة:', q].join('\n');
};

export const askGeminiChat = async (chat, q) => {
  const t0 = Date.now();
  const turns = histOf(chat);
  const r = await geminiText({
    system: SYS,
    user: compose(turns, q),
    maxTokens: 700,
    temperature: 0.7,
    timeout: BUDGET_MS,
  });
  const text = clean(r?.text);
  if (!text) throw new Error('empty answer');
  pushTurn(chat, 'user', q);
  pushTurn(chat, 'assistant', text);
  return { text, via: r?.model || '?', key: r?.key || '?', ms: Date.now() - t0 };
};

const handler = async (m, { conn, text }) => {
  const chat = m.chat;
  const q = String(text || '').trim();

  if (/^(مسح|امسح|تصفير|reset|clear)$/i.test(q)) {
    chats.delete(chat);
    return m.reply('🧹 مسحت ذاكرة المحادثة هنا.');
  }

  if (!q) {
    return m.reply('*اكتب سؤالك جنب الأمر، مثال:*\n.جيمناي اشرحلي الفرق بين TCP و UDP في سطرين');
  }
  if (q.length > MAX_Q) return m.reply('*السؤال طويل قوي، اختصره شوية*');

  if (!geminiReady()) {
    return m.reply('⚠️ مفيش مفتاح جيميني متظبط على السيرفر، فالأمر مش شغال دلوقتي.');
  }

  const key = chat + '';
  if (busy.has(key) && Date.now() - busy.get(key) < 30000) {
    return m.reply('*استنى لما أخلص الرد اللي قبله*');
  }
  busy.set(key, Date.now());
  try { m.react('⏳'); } catch {}

  let ans = null;
  try {
    ans = await Promise.race([
      askGeminiChat(chat, q),
      new Promise((_, rej) => setTimeout(() => rej(new Error('budget exceeded')), BUDGET_MS + 2000)),
    ]);
  } catch (e) {
    const msg = String(e?.message || e);
    console.log('[ERIN-GPT] fail', msg.slice(0, 120));
    if (msg === AI_DOWN_LINE) {
      try { m.react('❌'); } catch {}
      return m.reply(AI_DOWN_LINE);
    }
    try { m.react('❌'); } catch {}
    return m.reply('⏳ الرد أخد وقت أطول من المسموح. جرّب سؤال أقصر أو ابعت تاني.');
  } finally {
    busy.delete(key);
  }

  console.log('[ERIN-GPT] ok', `via=${ans.via} key=${ans.key} ms=${ans.ms} chars=${ans.text.length} turns=${histOf(chat).length}`);
  for (const part of chunks(ans.text)) await conn.sendMessage(chat, { text: part }, { quoted: m });
  try { m.react('✅'); } catch {}
};

handler.usage = ['جيمناي'];
handler.category = 'ai';
handler.command = ['جيمناي', 'جيميناي', 'جيميني', 'gemini'];
export default handler;
