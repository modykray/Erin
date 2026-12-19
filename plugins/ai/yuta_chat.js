/* أوامر AI من لستة Bot Yuta — الدفعة الأولى: اللي بيتخدم بموديلاتنا المجانية فعلًا.

   المبدأ: مفيش أمر بيدّعي إنه موديل إحنا مش شغالينه. اللي هنا كله على سلسلة
   lib/gemini.js (جيميني + بدائلها المجانية) أو على واجهة عامة مجانية (ويكيبيديا).
   الأوامر اللي اسمها موديل مدفوع (GPT-4o, Claude, Grok, Manus, …) مش موجودة هنا خالص.

   كل أمر ليه: كول داون لكل شات، حجز واحد في نفس الوقت، ميزانية وقت، وسقف حروف.
*/
import { geminiText, geminiReady, AI_DOWN_LINE } from '../../lib/gemini.js';

const BASE = 'ردّك بالعربي المصري، مختصر ومباشر من غير مقدمات ولا حشو، وبحد أقصى ٨ أسطر إلا لو المستخدم طلب تفصيل. '
  + 'متستخدمش markdown غير نجمة واحدة للعنوان الغامق (*هكذا*)، ومفيش جداول ولا LaTeX. '
  + 'لو مش عارف حاجة قول مش عارف. متديش تشخيص طبي ولا نصيحة قانونية ولا كلام سياسي.';

const MAX_Q = 1500;
const BUDGET_MS = 45000;
const COOLDOWN_MS = 6000;

const SPECS = [
  {
    key: 'asal', cmds: ['اسأل'],
    sys: BASE + ' جاوب على السؤال نفسه في أول سطر، وبعدين تفصيل قصير لو محتاج.',
    hint: '*.اسأل* اكتب سؤالك بعده، مثال: .اسأل يعني إيه DNS',
  },
  {
    key: 'shatai', cmds: ['شاتai'],
    sys: BASE + ' اتكلم مع المستخدم كأنك صاحبه، خفيف الدم، وخلي الرد على قد الرسالة.',
    hint: '*.شاتai* اكتب رسالتك بعده',
  },
  {
    key: 'siyagha', cmds: ['صياغة'],
    sys: BASE + ' مهمتك تعيد صياغة النص اللي هيوصلك: نفس المعنى، أسلوب أنضف وأوضح، من غير زيادة ولا حشو. '
      + 'رجّع النص بس من غير تعليق. لو النص إنجليزي رجّعه إنجليزي.',
    hint: '*.صياغة* اكتب النص بعده',
  },
  {
    key: 'eslah', cmds: ['اصلاح'],
    sys: BASE + ' مهمتك تصلّح كود أو خطأ برمجي: قول السبب في سطر، وبعدين الكود المصلّح كامل في بلوك واحد. '
      + 'لو مش واضح اطلب السطر الناقص بدل ما تخمّن.',
    hint: '*.اصلاح* اكتب الكود أو رسالة الخطأ بعده',
  },
  {
    key: 'riyadiyat', cmds: ['رياضيات'],
    sys: BASE + ' مهمتك تحل مسائل رياضية: اكتب الخطوات باختصار، وحدد الناتج النهائي في سطر لوحده. '
      + 'لو المسألة ناقصة معطيات قول الناقص.',
    hint: '*.رياضيات* اكتب المسألة، مثال: .رياضيات 2س + 5 = 13',
  },
  {
    key: 'fadfada', cmds: ['فضفضة'],
    sys: BASE + ' مهمتك تسمع من غير حكم: اعترف بإحساس اللي بيكلمك في سطر، وبعدين سؤال أو اقتراح عملي صغير. '
      + 'ممنوع تشخيص نفسي أو دواء، ولو فيه خطر على النفس وجّهه إنه يكلم حد قريب منه أو جهة مختصة.',
    hint: '*.فضفضة* اكتب اللي في نفسك',
  },
  {
    key: 'muslim', cmds: ['مسلم'],
    sys: BASE + ' بتجاوب على أسئلة دينية إسلامية بسيطة (عبادات، أذكار، معاني) بالمصري وبأدب. '
      + 'لو السؤال فتوى أو خلاف بين مذاهب: اذكر إن ده يرجع لشيخ موثوق، ومتفتيش من نفسك. '
      + 'ممنوع تكفير حد أو التحريض أو الخوض في الطوائف.',
    hint: '*.مسلم* اكتب سؤالك الديني',
  },
];

const last = new Map();
const busy = new Set();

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

const makeHandler = (spec) => {
  const handler = async (m, { conn, text }) => {
    const chat = String(m.chat || '');
    const q = String(text || '').trim();
    if (!q) return m.reply(spec.hint);
    if (q.length > MAX_Q) return m.reply('*النص طويل قوي، اختصره شوية*');
    if (!geminiReady()) return m.reply('⚠️ مفيش مفتاح ذكاء اصطناعي متظبط على السيرفر، فالأمر مش شغال دلوقتي.');

    const now = Date.now();
    const prev = last.get(chat + '|' + spec.key) || 0;
    if (now - prev < COOLDOWN_MS) return m.reply(`⏳ استنى ${Math.ceil((COOLDOWN_MS - (now - prev)) / 1000)} ثانية`);
    if (busy.has(chat)) return m.reply('*استنى لما أخلص الرد اللي قبله*');
    last.set(chat + '|' + spec.key, now);
    busy.add(chat);
    try { m.react('⏳'); } catch {}

    try {
      const r = await geminiText({ system: spec.sys, user: q, maxTokens: 800, temperature: 0.6, timeout: BUDGET_MS });
      const out = clean(r?.text);
      if (!out) throw new Error('empty answer');
      console.log('[ERIN-YUTA] ok', JSON.stringify({ cmd: spec.key, via: r?.model || '?', ms: 0, chars: out.length }));
      for (const part of chunks(out)) await conn.sendMessage(chat, { text: part }, { quoted: m });
      try { m.react('✅'); } catch {}
    } catch (e) {
      const msg = String(e?.message || e);
      console.log('[ERIN-YUTA] fail', spec.key, msg.slice(0, 100));
      try { m.react('❌'); } catch {}
      if (msg === AI_DOWN_LINE) return m.reply(AI_DOWN_LINE);
      return m.reply('⏳ الرد أخد وقت أطول من المسموح. جرّب تاني أو ابعت أقصر.');
    } finally {
      busy.delete(chat);
    }
  };
  handler.usage = [spec.cmds[0]];
  handler.category = 'ai';
  handler.command = spec.cmds;
  return handler;
};

/* ===== .ويكي — بحث في ويكيبيديا العربية (واجهة عامة مجانية، مفيش مفتاح) ===== */
const WIKI = 'https://ar.wikipedia.org/w/api.php';
const wikiHandler = async (m, { conn, text }) => {
  const q = String(text || '').trim();
  if (!q) return m.reply('*.ويكي* اكتب كلمة البحث، مثال: .ويكي الخوارزمية');
  const chat = String(m.chat || '');
  if (busy.has('wiki|' + chat)) return m.reply('*استنى لحظة، فيه بحث شغال*');
  busy.add('wiki|' + chat);
  try {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), 15000);
    let js = null;
    try {
      const u = `${WIKI}?action=query&list=search&srsearch=${encodeURIComponent(q)}&srlimit=1&format=json&utf8=1`;
      const r = await fetch(u, { signal: ac.signal, headers: { 'user-agent': 'ErinBot/1.0' } });
      js = await r.json();
    } finally { clearTimeout(t); }
    const hit = js?.query?.search?.[0];
    if (!hit) return m.reply('🔎 مفيش نتيجة في ويكيبيديا للكلمة دي.');
    const title = String(hit.title || '').trim();
    const ac2 = new AbortController();
    const t2 = setTimeout(() => ac2.abort(), 15000);
    let ex = '';
    try {
      const u2 = `${WIKI}?action=query&prop=extracts&exintro=1&explaintext=1&redirects=1&format=json&utf8=1&titles=${encodeURIComponent(title)}`;
      const r2 = await fetch(u2, { signal: ac2.signal, headers: { 'user-agent': 'ErinBot/1.0' } });
      const j2 = await r2.json();
      const pages = j2?.query?.pages || {};
      ex = String(Object.values(pages)[0]?.extract || '').replace(/\s+/g, ' ').trim().slice(0, 900);
    } finally { clearTimeout(t2); }
    const body = `📚 *${title}*\n\n${ex || 'الصفحة موجودة بس مفيش ملخص جاهز.'}\n\n> من ويكيبيديا العربية`;
    console.log('[ERIN-YUTA] wiki', JSON.stringify({ hit: !!title, chars: ex.length }));
    return conn.sendMessage(chat, { text: body }, { quoted: m });
  } catch (e) {
    console.log('[ERIN-YUTA] wiki fail', String(e?.message || e).slice(0, 80));
    return m.reply('⚠️ مش قادر أوصل ويكيبيديا دلوقتي. جرّب تاني بعد شوية.');
  } finally {
    busy.delete('wiki|' + chat);
  }
};
wikiHandler.usage = ['ويكي'];
wikiHandler.category = 'ai';
wikiHandler.command = ['ويكي', 'wiki'];

export default [...SPECS.map(makeHandler), wikiHandler];
