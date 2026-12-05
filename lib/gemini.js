/* Gemini helper + بدائل مجانية.
   المفتاح المجاني ليه حد للطلبات في الدقيقة، فالطلبات الكتير ورا بعض بترجع 429.
   هنا بنهدّي الطلبات (rate limit)، وبنفتكر الـ 429 شوية (cooldown) بدل ما نضرب الباب،
   ولو جيميني وقع بنكمل على مزودين مجانيين تانيين (Pollinations ثم ZeroAI).
   ولو كلهم وقعوا، بنرمي رسالة عربي قصيرة بدل نص الخطأ الخام. */
import { Scrapy } from 'meowsab';

const MODELS = () => [process.env.GEMINI_MODEL_FAST || 'gemini-flash-lite-latest', process.env.GEMINI_MODEL || 'gemini-3-flash-preview'];
const RPM = Math.max(1, Number(process.env.GEMINI_RPM || 10));
const COOLDOWN_MS = 45 * 1000;
const DOWN_LINE = 'معلش، الذكاء الاصطناعي مش متاح دلوقتي 🙏 جرب تاني بعد شوية';

const state = { downUntil: 0, quotaLogged: 0, win: [], polliBadUntil: 0, zeroBadUntil: 0 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const geminiReady = () => !!process.env.GEMINI_API_KEY;

/* نافذة دقيقة واحدة: مانبعتش أكتر من RPM طلب، ولو الانتظار طويل نسيب المكان ونروح للبديل */
const throttle = async () => {
  const now = Date.now();
  state.win = state.win.filter((t) => now - t < 60000);
  if (state.win.length < RPM) { state.win.push(now); return true; }
  const waitMs = 60000 - (now - state.win[0]) + 50;
  if (waitMs > 8000) return false;
  await sleep(waitMs);
  state.win = state.win.filter((t) => Date.now() - t < 60000);
  state.win.push(Date.now());
  return true;
};

const quotaOf = (d) => {
  const det = d?.error?.details || [];
  const v = det.find((x) => x && x.violations);
  const q = v?.violations?.[0] || {};
  const r = det.find((x) => x && x.retryDelay);
  return { id: q.quotaId || q.quotaMetric || '', delay: r?.retryDelay || '' };
};

const askGemini = async (key, model, { system, user, json, maxTokens, temperature, timeout }) => {
  const body = {
    contents: [{ role: 'user', parts: [{ text: String(user || '') }] }],
    generationConfig: { temperature, maxOutputTokens: maxTokens, ...(json ? { responseMimeType: 'application/json' } : {}) },
  };
  if (system) body.systemInstruction = { parts: [{ text: String(system) }] };
  const t0 = Date.now();
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(timeout),
  });
  const d = await r.json().catch(() => null);
  const text = (d?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
  if (r.ok && text) return { text, model, ms: Date.now() - t0 };
  const err = new Error(`gemini ${model} ${r.status}`);
  err.status = r.status;
  err.detail = (d?.error?.message || '').slice(0, 160);
  err.quota = quotaOf(d);
  throw err;
};

const askPollinations = async ({ system, user, json, maxTokens, temperature }) => {
  if (Date.now() < state.polliBadUntil) return null;
  try {
    const r = await fetch('https://text.pollinations.ai/openai', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'openai',
        messages: [...(system ? [{ role: 'system', content: String(system) }] : []), { role: 'user', content: String(user || '') }],
        max_tokens: maxTokens, temperature,
        ...(json ? { response_format: { type: 'json_object' } } : {}),
      }),
      signal: AbortSignal.timeout(45000),
    });
    const d = await r.json().catch(() => null);
    const text = d?.choices?.[0]?.message?.content?.trim();
    if (r.ok && text) { console.log('[ERIN-AI] pollinations ok'); return text; }
    console.log('[ERIN-AI] pollinations bad', r.status);
  } catch (e) { console.log('[ERIN-AI] pollinations err', e?.name || '', e?.message || ''); }
  state.polliBadUntil = Date.now() + 60000;
  return null;
};

const askZero = async ({ system, user }) => {
  if (Date.now() < state.zeroBadUntil) return null;
  try {
    const { data } = await Scrapy.ZeroAI(String(user || ''), `${system || ''}\nالطلب:\n${user || ''}`);
    const text = String(data?.answer || '').trim();
    if (text) { console.log('[ERIN-AI] zeroai ok'); return text; }
  } catch (e) { console.log('[ERIN-AI] zeroai err', e?.message || ''); }
  state.zeroBadUntil = Date.now() + 90000;
  return null;
};

export const geminiText = async (opts = {}) => {
  const { system, user, json = false, maxTokens = 400, temperature = 0.7, timeout = 30000 } = opts;
  const key = process.env.GEMINI_API_KEY;

  if (key && Date.now() >= state.downUntil) {
    for (const model of MODELS()) {
      try {
        if (!(await throttle())) { console.log('[ERIN-AI] throttle full, skipping gemini'); break; }
        return await askGemini(key, model, { system, user, json, maxTokens, temperature, timeout });
      } catch (e) {
        if (e?.status === 429) {
          state.downUntil = Date.now() + COOLDOWN_MS;
          if (Date.now() - state.quotaLogged > 5 * 60 * 1000) {
            state.quotaLogged = Date.now();
            console.log('[ERIN-AI] quota', JSON.stringify({ model, quotaId: e.quota?.id || '', retry: e.quota?.delay || '', note: e.detail }));
          }
        } else {
          console.log('[ERIN-GEMINI]', `${model} ${e?.status || e?.name || ''} ${e?.message || ''}`.slice(0, 160));
        }
      }
    }
  }

  const p = await askPollinations({ system, user, json, maxTokens, temperature });
  if (p) return { text: p, model: 'pollinations', ms: 0 };
  const z = await askZero({ system, user });
  if (z) return { text: z, model: 'zeroai', ms: 0 };
  throw new Error(DOWN_LINE);
};

export const AI_DOWN_LINE = DOWN_LINE;
