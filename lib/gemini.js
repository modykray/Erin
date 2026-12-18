/* Gemini helper + بدائل مجانية.
   المفتاح المجاني ليه حد للطلبات في الدقيقة، فالطلبات الكتير ورا بعض بترجع 429.
   هنا بنهدّي الطلبات (rate limit)، وبنفتكر الـ 429 شوية (cooldown) بدل ما نضرب الباب،
   ولو جيميني وقع بنكمل على مزودين مجانيين تانيين (Pollinations ثم ZeroAI).
   ولو كلهم وقعوا، بنرمي رسالة عربي قصيرة بدل نص الخطأ الخام. */
import { Scrapy } from 'meowsab';

const MODELS = () => [process.env.GEMINI_MODEL_FAST || 'gemini-flash-lite-latest', process.env.GEMINI_MODEL || 'gemini-3-flash-preview'];
/* أرخص موديل متاح: بيتضاف آخر قائمة أي أمر قبل ما ننزل على المزودين الخارجيين */
const CHEAP_MODEL = () => process.env.GEMINI_MODEL_CHEAP || 'gemini-flash-lite-latest';
const RPM = Math.max(1, Number(process.env.GEMINI_RPM || 10));
/* المعدل الآمن: بنبعت أقل من الحد بشوية عشان مانلمسش 429 أصلًا */
const SAFE_RPM = Math.max(1, Math.min(RPM, Number(process.env.GEMINI_SAFE_RPM || 8)));
/* إعادة المحاولة على 429/503: عدد المحاولات وتأخير متزايد */
const MAX_RETRIES = Math.max(1, Number(process.env.GEMINI_RETRIES || 3));
const BACKOFF_MS = String(process.env.GEMINI_BACKOFF_MS || '800,2000,4500').split(',').map((x) => Math.max(100, Number(x) || 1000));
/* أقصى انتظار في الطابور لمكان فاضي، وبعده نروح على المفتاح اللي بعده */
const QUEUE_WAIT_MS = Math.max(500, Number(process.env.GEMINI_QUEUE_WAIT_MS || 15000));
const DOWN_LINE = 'معلش، الذكاء الاصطناعي مش متاح دلوقتي 🙏 جرب تاني بعد شوية';

const state = { modelDown: {}, keyDead: {}, keyBad: {}, quotaLogged: 0, busyLogged: 0, win: {}, polliBadUntil: 0, zeroBadUntil: 0, downUntil: 0, busyStreak: 0 };

/* كل مفاتيح جوجل المجانية الموجودة في حساب المستخدم، بترتيب الأولوية.
   الحصة اليومية بتتحسب لكل مفتاح ولكل موديل لوحده، فالتنويع بينهم بيدي مساحة أكبر قبل ما نقع.
   مفيش أي حساب جديد ولا أي مفتاح مدفوع: دي نفس المفاتيح اللي في الإعدادات. */
const KEY_VARS = ['GEMINI_API_KEY', 'IQ_GEMINI_KEY', 'SUAL_GEMINI_KEY', 'SUMMARY_GEMINI_KEY', 'GEMINI_API_KEY_2', 'GEMINI_API_KEY_3'];
const TAG_OF = { GEMINI_API_KEY: 'main', IQ_GEMINI_KEY: 'iq', SUAL_GEMINI_KEY: 'sual', SUMMARY_GEMINI_KEY: 'summary', GEMINI_API_KEY_2: 'main2', GEMINI_API_KEY_3: 'main3' };

const pool = () => {
  const seen = new Set();
  const out = [];
  for (const v of KEY_VARS) {
    const k = String(process.env[v] || '').trim();
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push({ key: k, tag: TAG_OF[v] || v.toLowerCase() });
  }
  return out;
};

const CHAIN = pool();
console.log('[ERIN-AI] chain', JSON.stringify({ keys: CHAIN.map((x) => x.tag), models: [...new Set([...MODELS(), CHEAP_MODEL()])], rpm: RPM, safeRpm: SAFE_RPM, retries: MAX_RETRIES }));

/* كل مفتاح ليه نافذته وكولداونه لوحده: مفتاح .سوال المنفصل مايتحسبش على مفتاح البوت */
const winOf = (tag) => (state.win[tag] ||= []);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const geminiReady = () => pool().length > 0;

/* كام مللي ثانية فاضلة قبل ما يبقى فيه مكان في النافذة (دقيقة واحدة) على المعدل الآمن */
export const msUntilSlot = (times = [], now = Date.now(), rpm = SAFE_RPM) => {
  const w = times.filter((t) => now - t < 60000).sort((a, b) => a - b);
  if (w.length < rpm) return 0;
  return Math.max(0, 60000 - (now - w[w.length - rpm]) + 50);
};

/* أولوية: بنسجل الطلب في النافذة وبنعديه على طول من غير انتظار */
const throttleBypass = (tag = 'main') => {
  const now = Date.now();
  state.win[tag] = winOf(tag).filter((t) => now - t < 60000);
  state.win[tag].push(now);
  return true;
};

/* طابور بمعدل آمن: الطلب الزيادة بيستنى دوره بدل ما يفشل، وبعد سقف الانتظار بس بيسيب المكان */
const throttle = async (tag = 'main') => {
  const deadline = Date.now() + QUEUE_WAIT_MS;
  let waited = 0;
  for (;;) {
    const now = Date.now();
    state.win[tag] = winOf(tag).filter((t) => now - t < 60000);
    const waitMs = msUntilSlot(state.win[tag], now, SAFE_RPM);
    if (!waitMs) {
      state.win[tag].push(now);
      /* انتظار طابور المعدل مش كان بيتسجل: لو الرد بطيء بسبب الطابور مش الموديل، ده يبان */
      if (waited > 400) console.log('[ERIN-AI] queue', JSON.stringify({ tag, wait: waited }));
      return true;
    }
    if (now + waitMs > deadline) return false;
    waited += waitMs;
    await sleep(waitMs);
  }
};

/* كل موديل ليه حده لوحده: حد يومي بيرجع بعد ساعة نعيد نحاول، وحد بالدقيقة بعد دقيقة */
/* بنحترم المدة اللي جوجل بيقولها في retryDelay بدل حظر دقيقة ثابتة على كل حاجة.
   حد أدنى 5 ثواني عشان ما نلفّش على الفاضي، وحد أقصى 6 ساعات للحصة اليومية
   (لو قال 23 ساعة معناها الحصة خلصانة فعلاً، ومش هنفضل نطرق الباب كل ساعة). */
const cooldownFor = (quota = {}) => {
  const m = /^(\d+(?:\.\d+)?)s$/.exec(String(quota.delay || ''));
  const retryMs = m ? Math.round(Number(m[1]) * 1000) : 0;
  const daily = /PerDay/i.test(String(quota.id || ''));
  if (daily) return Math.min(Math.max(retryMs || 3600000, 60000), 6 * 3600000);
  return Math.min(Math.max(retryMs || 60000, 5000), 300000);
};

const quotaOf = (d) => {
  const det = d?.error?.details || [];
  const v = det.find((x) => x && x.violations);
  const q = v?.violations?.[0] || {};
  const r = det.find((x) => x && x.retryDelay);
  return { id: q.quotaId || q.quotaMetric || '', delay: r?.retryDelay || '' };
};

const askGemini = async (key, model, { system, user, json, maxTokens, temperature, timeout, audio, image, prefill }) => {
  const parts = [];
  /* لو فيه صورة أو صوت مرفق بنبعته inline قبل النص عشان الموديل يشوفه/يسمعه */
  if (image && image.data) parts.push({ inline_data: { mime_type: image.mime || 'image/jpeg', data: String(image.data) } });
  if (audio && audio.data) parts.push({ inline_data: { mime_type: audio.mime || 'audio/mp3', data: String(audio.data) } });
  parts.push({ text: String(user || '') });
  /* موديلات جيميني 3 بتفكر قبل ما ترد، والتفكير بيتحسب من نفس سقف maxOutputTokens.
     مع سقف صغير (توليد الأسئلة 400 توكن) التفكير بياكل السقف كله والرد يرجع مقطوع أو فاضي:
     اتأكدنا من الـAPI نفسه — MAX_TOKENS وthoughts 380 من أصل 400، والرد 8 حروف بس.
     فبنقفل التفكير في الطلبات القصيرة أو الـJSON، ولو الموديل رفض الإعداد بنعيد من غيره. */
  const noThink = /^gemini-3/i.test(String(model)) && (json || maxTokens <= 600);
  const send = async (withNoThink) => {
    const generationConfig = { temperature, maxOutputTokens: maxTokens, ...(json ? { responseMimeType: 'application/json' } : {}) };
    if (withNoThink) generationConfig.thinkingConfig = { thinkingBudget: 0 };
    /* prefill: بنحط بداية رد للموديل (role=model) فيكمّل عليها — بيقلل الرفض بشكل واضح */
    const contents = [{ role: 'user', parts }];
    if (prefill) contents.push({ role: 'model', parts: [{ text: String(prefill) }] });
    const body = { contents, generationConfig };
    if (system) body.systemInstruction = { parts: [{ text: String(system) }] };
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(timeout),
    });
    const d = await r.json().catch(() => null);
    const text = (d?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
    return { r, d, text };
  };
  const t0 = Date.now();
  let { r, d, text } = await send(noThink);
  if (!r.ok && noThink && /thinking/i.test(JSON.stringify(d?.error || {}))) {
    ({ r, d, text } = await send(false));
  }
  if (r.ok && text) return { text: prefill ? String(prefill) + ' ' + text : text, model, ms: Date.now() - t0 };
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
    /* 401/402: المزوّد بقى مدفوع أو قافل الحساب، مش زحمة. مش بنضرب الباب كل دقيقة عليه. */
    if (r.status === 401 || r.status === 402) {
      state.polliBadUntil = Date.now() + 6 * 3600 * 1000;
      console.log('[ERIN-AI] pollinations paid-only', r.status, '-> paused 6h');
      return null;
    }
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

/* ترتيب المفاتيح: مفتاح الأمر نفسه الأول، بعده مفتاح البوت، وبعدين باقي المفاتيح المجانية كاحتياطي.
   كده لو مفتاح خلصت حصته اليومية بنكمل على مفتاح تاني بدل ما الأمر يسكت. */
const keysFor = (opts = {}) => {
  const out = [];
  const push = (key, tag) => { if (key && !out.some((x) => x.key === key)) out.push({ key, tag }); };
  push(String(opts.apiKey || '').trim(), opts.keyTag || 'own');
  const all = pool();
  /* المفتاح اللي رجّع 5xx قريب بيتأخر واللي شغال بيتقدم: أول مفتاح دايمًا هو الأصح حاليًا */
  const bad = (t) => state.keyBad[t] || 0;
  for (const x of [...all].sort((a, b) => bad(a.tag) - bad(b.tag))) push(x.key, x.tag);
  return out;
};

/* الموديلات: اللي الأمر طلبه، وبعدهم الأرخص كخطوة أخيرة قبل المزودين الخارجيين */
const modelsFor = (opts = {}) => {
  const base = Array.isArray(opts.models) && opts.models.length ? opts.models.filter(Boolean) : MODELS();
  const out = [];
  for (const m of [...base, CHEAP_MODEL()]) if (m && !out.includes(m)) out.push(m);
  return out;
};

export const geminiText = async (opts = {}) => {
  const { system, user, json = false, maxTokens = 400, temperature = 0.7, timeout = 30000, audio, image, force = false } = opts;
  const keys = keysFor(opts);
  /* ترتيب الموديلات الافتراضي هو العام، وأي أمر يقدر يبعت ترتيبه هو (opts.models) */
  const models = modelsFor(opts);

  /* skipGemini: نروح على المزوّدين المجانيين على طول (بيستخدموه الأوامر اللي محتاجة JSON لما جيميني يرجّع رد مكسور)
     الترتيب: موديل-بعد-موديل، وجوه كل موديل بنجرب كل المفاتيح. كده لو أقوى موديل خلصت حصته اليومية
     على مفتاح واحد، بنجيبه من مفتاح تاني بدل ما ننزل على الموديل الأرخص على طول. */
  const throttleLogged = new Set();
  /* السيرفر واقع (سلسلة 5xx متكررة): بنسيب جيميني شوية بدل ما نضرب الباب
     بأربع مفاتيح × موديلين لكل طلب، وبنروح على البدائل أو الرسالة العربية. */
  const paused = !force && Date.now() < state.downUntil;
  if (paused && Date.now() - (state.downLogged || 0) > 60000) {
    state.downLogged = Date.now();
    console.log('[ERIN-AI] gemini paused, provider down');
  }
  /* عدادات الإعادة: ميزانية صغيرة لكل طلب عشان ما ناكلش وقت الرد كله في المحاولات */
  let retriesLeft = MAX_RETRIES;
  let attempts = 0;
  let lastStatus = 0;
  const startedAt = Date.now();
  const RETRYABLE = (st) => st === 429 || st === 503 || st === 500 || st === 502 || st === 504;
  for (const model of (paused || opts.skipGemini ? [] : models)) {
    for (const { key, tag } of keys) {
      if (Date.now() < (state.keyDead[tag] || 0)) continue;
      const slot = `${tag}:${model}`;
      /* force: بنحاول برضه حتى لو الموديل في كولداون (طلبات الصوت بتحتاج المحاولة) */
      if (!force && Date.now() < (state.modelDown[slot] || 0)) continue;
      for (let attempt = 1; ; attempt++) {
      try {
        if (!(opts.priority ? throttleBypass(tag) : await throttle(tag))) {
          if (!throttleLogged.has(tag)) { throttleLogged.add(tag); console.log('[ERIN-AI] throttle full, skipping gemini', tag); }
          break;
        }
        attempts++;
        const r = await askGemini(key, model, { system, user, json, maxTokens, temperature, timeout, audio, image, prefill: opts.prefill });
        state.busyStreak = 0;
        return { ...r, key: tag };
      } catch (e) {
        lastStatus = Number(e?.status || 0) || lastStatus;
        /* 429/5xx: نعيد نفس المفتاح والموديل بعد تأخير متزايد قبل ما نغيّرهم */
        if (RETRYABLE(e?.status) && retriesLeft > 0) {
          retriesLeft--;
          const waitMs = (BACKOFF_MS[Math.min(attempt - 1, BACKOFF_MS.length - 1)] || 1500) + Math.floor(Math.random() * 300);
          console.log('[ERIN-LLM] retry', JSON.stringify({ model, key: tag, status: e?.status, attempt, retriesLeft, waitMs }));
          await sleep(waitMs);
          continue;
        }
        if (e?.status === 429) {
          const cd = cooldownFor(e.quota);
          state.modelDown[slot] = Date.now() + cd;
          if (Date.now() - state.quotaLogged > 5 * 60 * 1000) {
            state.quotaLogged = Date.now();
            console.log('[ERIN-AI] quota', JSON.stringify({ model, key: tag, quotaId: e.quota?.id || '', retry: e.quota?.delay || '', pauseMin: Math.round(cd / 60000), note: e.detail }));
          }
        } else if (e?.status === 401 || e?.status === 403) {
          /* مفتاح مرفوض أو مش متاح: نسيبه ساعة ونكمل على اللي بعده */
          state.keyDead[tag] = Date.now() + 3600000;
          console.log('[ERIN-AI] key-dead', JSON.stringify({ key: tag, status: e.status }));
        } else {
          /* 503 (الموديل مشغول) أو أي عطل 5xx: كولداون قصير لنفس المفتاح+الموديل،
             فالطلب اللي بعده يروح على الموديل التاني على طول بدل ما يحرق الوقت ويرجع لبنك ثابت */
          if (e?.status >= 500) {
            state.modelDown[slot] = Date.now() + 60000;
            state.keyBad[tag] = Date.now();   /* المفتاح ده يتأخر في الترتيب للطلب الجاي */
            state.busyStreak = (state.busyStreak || 0) + 1;
            /* أربع 5xx ورا بعض = السيرفر واقع مش موديل واحد مزنوق: نهدّي دقيقتين */
            if (state.busyStreak >= 4 && Date.now() >= state.downUntil) {
              state.busyStreak = 0;
              state.downUntil = Date.now() + 120000;
              console.log('[ERIN-AI] provider busy streak -> pausing gemini 2min');
            }
            if (Date.now() - state.busyLogged > 60000) {
              state.busyLogged = Date.now();
              console.log('[ERIN-AI] busy', JSON.stringify({ model, key: tag, status: e.status, pauseMin: 1 }));
            }
          }
          console.log('[ERIN-GEMINI]', `${model} ${tag} ${e?.status || e?.name || ''} ${e?.message || ''}`.slice(0, 160));
        }
        break;
      }
      }
    }
  }
  if (attempts) console.log('[ERIN-LLM] giveup', JSON.stringify({ attempts, retries: MAX_RETRIES - retriesLeft, status: lastStatus, ms: Date.now() - startedAt }));

  /* المزوّدين التانيين نص بس: مفيش صوت ولا صورة، فلو الطلب فيهم مانروحلهمش */
  if (opts.geminiOnly || (audio && audio.data) || (image && image.data)) throw new Error('gemini-only: unavailable');
  const p = await askPollinations({ system, user, json, maxTokens, temperature });
  if (p) return { text: p, model: 'pollinations', key: 'none', ms: 0 };
  const z = await askZero({ system, user });
  if (z) return { text: z, model: 'zeroai', key: 'none', ms: 0 };
  throw new Error(DOWN_LINE);
};

export const AI_DOWN_LINE = DOWN_LINE;
export const LLM_LIMITS = { rpm: RPM, safeRpm: SAFE_RPM, retries: MAX_RETRIES, backoffMs: BACKOFF_MS, queueWaitMs: QUEUE_WAIT_MS };
