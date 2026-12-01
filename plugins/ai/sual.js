/* سوال: حل مسائل (كيمياء، فيزياء، رياضة...) خطوة بخطوة. باك إند مجاني: pollinations، ولو وقع يجرب Gemini لو فيه مفتاح */
const SYS = 'أنت مدرس علوم ورياضيات مصري شاطر. اكتب الحل بالعربي المصري المبسط وبالتفصيل خطوة بخطوة: المعطيات، المطلوب، القانون أو القاعدة، التعويض والحساب في كل خطوة، وبعدين الناتج النهائي بوحدته. لو السؤال مش واضح أو ناقص بيانات قول إيه الناقص. متحطش جداول معقدة. استخدم نجمة واحدة للعناوين الغامقة بس (*هكذا*) ومتستخدمش markdown تاني أو LaTeX، اكتب المعادلات نص عادي.';
const busy = new Map();

let pq = Promise.resolve();
const viaPollinations = (q) => { const run = pq.then(() => polli(q, 0)); pq = run.catch(() => {}); return run; };
const polli = async (q, n) => {
  const r = await fetch('https://text.pollinations.ai/openai', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'openai', messages: [{ role: 'system', content: SYS }, { role: 'user', content: q }] }),
    signal: AbortSignal.timeout(60000),
  });
  const d = await r.json().catch(() => null);
  const t = d?.choices?.[0]?.message?.content?.trim();
  if (r.status === 402 && n < 1) { await new Promise((ok) => setTimeout(ok, 46000)); return polli(q, n + 1); }
  if (!r.ok || !t) throw new Error('pollinations ' + r.status);
  return t;
};
const viaGemini = async (q) => {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('no gemini key');
  const model = process.env.GEMINI_MODEL || 'gemini-3-flash-preview';
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: SYS }] }, contents: [{ role: 'user', parts: [{ text: q }] }], generationConfig: { temperature: 0.3, maxOutputTokens: 2000 } }),
    signal: AbortSignal.timeout(45000),
  });
  const d = await r.json().catch(() => null);
  const t = (d?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
  if (!r.ok || !t) throw new Error('gemini ' + r.status);
  return t;
};
const clean = (t) => t.replace(/\*\*(.+?)\*\*/g, '*$1*').replace(/^#{1,6}\s*/gm, '').replace(/\\\(|\\\)|\\\[|\\\]/g, '').trim();
const chunks = (t, n = 3500) => {
  const out = []; let cur = '';
  for (const p of t.split('\n')) {
    if ((cur + '\n' + p).length > n && cur) { out.push(cur); cur = p; } else cur = cur ? cur + '\n' + p : p;
  }
  if (cur) out.push(cur);
  return out;
};

const handler = async (m, { conn, text }) => {
  const q = (text || '').trim();
  if (!q) throw '*اكتب السؤال جنب الأمر، مثال:*\n.سوال احسب عدد مولات 5.6 لتر أكسجين في الظروف القياسية 🐦';
  if (q.length > 1500) throw '*السؤال طويل قوي، اختصره شوية*';
  const key = (m.sender || m.chat) + '';
  if (busy.has(key) && Date.now() - busy.get(key) < 90000) throw '*استنى لما أخلص السؤال اللي قبله*';
  busy.set(key, Date.now());
  try { m.react('⏳'); } catch {}
  let ans = null;
  for (const [name, fn] of [['gemini', viaGemini], ['gemini', viaGemini], ['pollinations', viaPollinations]]) {
    try { ans = await fn(q); break; } catch (e) { console.error('[ERIN-ERR] sual', name, e?.message); }
  }
  busy.delete(key);
  if (!ans) { try { m.react('❌'); } catch {} throw '*معرفتش أحل دلوقتي، جرب تاني كمان شوية*'; }
  for (const part of chunks(clean(ans))) await conn.sendMessage(m.chat, { text: part }, { quoted: m });
  try { m.react('✅'); } catch {}
};
handler.usage = ['سوال'];
handler.category = 'ai';
handler.command = ['سوال', 'سؤال', 'حل'];
export default handler;
