/* .غنيلي — كلمات أغنية من موضوع بيكتبه المستخدم (نص من سلسلة lib/gemini.js المجانية).
   مفيش صوت هنا: الصوت على .سونو / .الحان. الأمر ده بيكتب الكلمات بس.

   الحدود: كلمات عربي/مصري، مفيش إساءة لأشخاص ولا محتوى جنسي ولا تحريض،
   وسقف طول وميزانية وقت وكول داون لكل شات. */
import { geminiText, geminiReady, AI_DOWN_LINE } from '../../lib/gemini.js';

const SYS = 'أنت كاتب أغاني مصري. بتاخد موضوع وتكتب كلمات أغنية بالعربي المصري في مقاطع واضحة: '
  + '[المقطع الأول] و[الكورس] و[المقطع التاني] و[الكورس]، كل مقطع ٤ سطور قصيرة تترنم. '
  + 'خلي الكلام طبيعي وبسيط ومن غير حشو، ومفيش أسماء أشخاص حقيقيين ولا إساءة ولا كلام جنسي ولا تحريض. '
  + 'لو الموضوع مش واضح اسأل سؤال واحد قصير بدل ما تألّف. رجّع الكلمات بس من غير أي شرح.';

const MAX_Q = 300;
const BUDGET_MS = 45000;
const COOLDOWN_MS = 10000;

const last = new Map();
const busy = new Set();

const chunks = (t, n = 3500) => {
  const out = []; let cur = '';
  for (const p of String(t).split('\n')) {
    if ((cur + '\n' + p).length > n && cur) { out.push(cur); cur = p; } else cur = cur ? cur + '\n' + p : p;
  }
  if (cur) out.push(cur);
  return out;
};

const handler = async (m, { conn, text }) => {
  const chat = String(m.chat || '');
  const q = String(text || '').trim();
  if (!q) return m.reply('*🎤 .غنيلي* اكتب موضوع الأغنية، مثال: .غنيلي أغنية عن القهوة الصبح');
  if (q.length > MAX_Q) return m.reply('*الموضوع طويل قوي، اختصره في سطر*');
  if (!geminiReady()) return m.reply('⚠️ مفيش مفتاح ذكاء اصطناعي متظبط على السيرفر، فالأمر مش شغال دلوقتي.');

  const now = Date.now();
  const prev = last.get(chat) || 0;
  if (now - prev < COOLDOWN_MS) return m.reply(`⏳ استنى ${Math.ceil((COOLDOWN_MS - (now - prev)) / 1000)} ثانية`);
  if (busy.has(chat)) return m.reply('*استنى لحظة، فيه أغنية بتتكتب*');
  last.set(chat, now);
  busy.add(chat);
  try { m.react('✍️'); } catch {}

  try {
    const r = await geminiText({ system: SYS, user: q, maxTokens: 700, temperature: 0.85, timeout: BUDGET_MS });
    const out = String(r?.text || '').trim();
    if (!out) throw new Error('empty answer');
    console.log('[ERIN-LYR] ok', JSON.stringify({ chars: out.length, via: r?.model || '?' }));
    const body = `🎤 *كلمات أغنية — ${q.slice(0, 60)}*\n\n${out}\n\n> عايز تسمعها؟ ابعت الكلمات لـ*.سونو*`;
    for (const part of chunks(body)) await conn.sendMessage(chat, { text: part }, { quoted: m });
    try { m.react('✅'); } catch {}
  } catch (e) {
    const msg = String(e?.message || e);
    console.log('[ERIN-LYR] fail', msg.slice(0, 100));
    try { m.react('❌'); } catch {}
    if (msg === AI_DOWN_LINE) return m.reply(AI_DOWN_LINE);
    return m.reply('⏳ مش قادر أكتب دلوقتي. جرّب تاني بعد شوية.');
  } finally {
    busy.delete(chat);
  }
};

handler.usage = ['غنيلي'];
handler.category = 'ai';
handler.command = ['غنيلي'];
handler.help = '*.غنيلي <موضوع>* — كلمات أغنية بالعربي المصري';
export default handler;
