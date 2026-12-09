/* Gemini helper + بدائل مجانية.
   المفتاح المجاني ليه حد للطلبات في الدقيقة، فالطلبات الكتير ورا بعض بترجع 429.
   هنا بنهدّي الطلبات (rate limit)، وبنفتكر الـ 429 شوية (cooldown) بدل ما نضرب الباب،
   ولو جيميني وقع بنكمل على مزودين مجانيين تانيين (Pollinations ثم ZeroAI).
   ولو كلهم وقعوا، بنرمي رسالة عربي قصيرة بدل نص الخطأ الخام. */
import { Scrapy } from 'meowsab';

const MODELS = () => [process.env.GEMINI_MODEL_FAST || 'gemini-flash-lite-latest', process.env.GEMINI_MODEL || 'gemini-3-flash-preview'];
const RPM = Math.max(1, Number(process.env.GEMINI_RPM || 10));
const DOWN_LINE = 'معلش، الذكاء الاصطناعي مش متاح دلوقتي 🙏 جرب تاني بعد شوية';

const state = { modelDown: {}, quotaLogged: 0, busyLogged: 0, win: {}, polliBadUntil: 0, zeroBadUntil: 0 };

/* كل مفتاح ليه نافذته وكولداونه لوحده: مفتاح .سوال المنفصل مايتحسبش على مفتاح البوت */
const winOf = (tag) => (state.win[tag] ||= []);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const geminiReady = () => !!process.env.GEMINI_API_KEY;

/* نافذة دقيقة واحدة: مانبعتش أكتر من RPM طلب، ولو الانتظار طويل نسيب المكان ونروح للبديل */
const throttle = async (tag = 'main') => {
  const now = Date.now();
  const w = winOf(tag).filter((t) => now - t < 60000);
  state.win[tag] = w;
  if (w.length < RPM) { w.push(now); return true; }
  const waitMs = 60000 - (now - w[0]) + 50;
  if (waitMs > 8000) return false;
  await sleep(waitMs);
  const w2 = winOf(tag).filter((t) => Date.now() - t < 60000);
  state.win[tag] = w2;
  w2.push(Date.now());
  return true;
};

/* كل موديل ليه حده لوحده: حد يومي بيرجع بعد ساعة نعيد نحاول، وحد بالدقيقة بعد دقيقة */
const cooldownFor = (quota = {}) => {
  const m = /^(\d+)s$/.exec(String(quota.delay || ''));
  const retryMs = m ? Number(m[1]) * 1000 : 0;
  const daily = /PerDay/i.test(String(quota.id || ''));
  if (daily) return Math.min(retryMs || 3600000, 3600000);
  return 60000;
};

const quotaOf = (d) => {
  const det = d?.error?.details || [];
  const v = det.find((x) => x && x.violations);
  const q = v?.violations?.[0] || {};
  const r = det.find((x) => x && x.retryDelay);
  return { id: q.quotaId || q.quotaMetric || '', delay: r?.retryDelay || '' };
};

const askGemini = async (key, model, { system, user, json, maxTokens, temperature, timeout, audio }) => {
  const parts = [];
  /* لو فيه صوت مرفق بنبعته inline قبل النص عشان الموديل يسمعه */
  if (audio && audio.data) parts.push({ inline_data: { mime_type: audio.mime || 'audio/mp3', data: String(audio.data) } });
  parts.push({ text: String(user || '') });
  const body = {
    contents: [{ role: 'user', parts }],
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
    const wait = Number((/retry after (\d+)/i.exec(String(d?.error?.message || '')) || [])[1] || 0);
    state.polliBadUntil = Date.now() + (wait ? Math.min(wait * 1000 + 2000, 120000) : 60000);
    console.log('[ERIN-AI] pollinations bad', r.status, wait ? `retry ${wait}s` : '');
  } catch (e) { console.log('[ERIN-AI] pollinations err', e?.name || '', e?.message || ''); state.polliBadUntil = Date.now() + 60000; }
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

/* مفاتيح جيميني بالترتيب: المفتاح الخاص بالأمر (لو موجود) وبعده مفتاح البوت المشترك */
const keysFor = (opts = {}) => {
  const out = [];
  const own = String(opts.apiKey || '').trim();
  const main = String(process.env.GEMINI_API_KEY || '').trim();
  if (own) out.push({ key: own, tag: opts.keyTag || 'own' });
  if (main && main !== own) out.push({ key: main, tag: 'main' });
  return out;
};

export const geminiText = async (opts = {}) => {
  const { system, user, json = false, maxTokens = 400, temperature = 0.7, timeout = 30000, audio, force = false } = opts;
  const keys = keysFor(opts);
  /* ترتيب الموديلات الافتراضي هو العام، وأي أمر يقدر يبعت ترتيبه هو (opts.models) */
  const models = Array.isArray(opts.models) && opts.models.length ? opts.models.filter(Boolean) : MODELS();

  for (const { key, tag } of keys) {
    for (const model of models) {
      const slot = `${tag}:${model}`;
      /* force: بنحاول برضه حتى لو الموديل في كولداون (طلبات الصوت بتحتاج المحاولة) */
      if (!force && Date.now() < (state.modelDown[slot] || 0)) continue;
      try {
        if (!(await throttle(tag))) { console.log('[ERIN-AI] throttle full, skipping gemini', tag); break; }
        const r = await askGemini(key, model, { system, user, json, maxTokens, temperature, timeout, audio });
        return { ...r, key: tag };
      } catch (e) {
        if (e?.status === 429) {
          const cd = cooldownFor(e.quota);
          state.modelDown[slot] = Date.now() + cd;
          if (Date.now() - state.quotaLogged > 5 * 60 * 1000) {
            state.quotaLogged = Date.now();
            console.log('[ERIN-AI] quota', JSON.stringify({ model, key: tag, quotaId: e.quota?.id || '', retry: e.quota?.delay || '', pauseMin: Math.round(cd / 60000), note: e.detail }));
          }
        } else {
          /* 503 (الموديل مشغول) أو أي عطل 5xx: كولداون قصير لنفس المفتاح+الموديل،
             فالطلب اللي بعده يروح على الموديل التاني على طول بدل ما يحرق الوقت ويرجع لبنك ثابت */
          if (e?.status >= 500) {
            state.modelDown[slot] = Date.now() + 60000;
            if (Date.now() - state.busyLogged > 60000) {
              state.busyLogged = Date.now();
              console.log('[ERIN-AI] busy', JSON.stringify({ model, key: tag, status: e.status, pauseMin: 1 }));
            }
          }
          console.log('[ERIN-GEMINI]', `${model} ${tag} ${e?.status || e?.name || ''} ${e?.message || ''}`.slice(0, 160));
        }
      }
    }
  }

  /* المزوّدين التانيين نص بس: مفيش صوت، فلو الطلب فيه صوت مانروحلهمش */
  if (opts.geminiOnly || (audio && audio.data)) throw new Error('gemini-only: unavailable');
  const p = await askPollinations({ system, user, json, maxTokens, temperature });
  if (p) return { text: p, model: 'pollinations', key: 'none', ms: 0 };
  const z = await askZero({ system, user });
  if (z) return { text: z, model: 'zeroai', key: 'none', ms: 0 };
  throw new Error(DOWN_LINE);
};

export const AI_DOWN_LINE = DOWN_LINE;
