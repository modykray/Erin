/* ============================================================
   كشف السباب المتخفّي (.سب_اكتشاف)
   خطوات رخيصة الأول (من غير AI):
     1) تنضيف: حروف مفصولة بمسافات/نقط/شرط/إيموجي بتتجمّع (ف ك ي و → فكيو)
     2) الحروف اللاتينية والأرقام بتتحوّل لعربي (kosomak → كسمك، 5wl → خول)
   القرار:
     - جمع حروف عربي طابق قايمة الكلمات/الجمل المضافة → مسح مباشر بدون AI
     - أي حاجة تانية مشبوهة (رموز فصل، لاتيني+أرقام، تحويل لاتيني طابق القايمة) → AI يحسم
     - رسالة عادية مفيهاش أي مؤشر → مفيش AI خالص
   ============================================================ */


const LAT = { a: 'ا', b: 'ب', c: 'س', d: 'د', e: 'ي', f: 'ف', g: 'ج', h: 'ه', i: 'ي', j: 'ج', k: 'ك', l: 'ل', m: 'م', n: 'ن', o: 'و', p: 'ب', q: 'ق', r: 'ر', s: 'س', t: 'ت', u: 'و', v: 'ف', w: 'و', x: 'كس', y: 'ي', z: 'ز' };
const LEET = { 3: 'ع', 7: 'ح', 5: 'خ', 2: 'ء', 8: 'ق', 9: 'ق', 6: 'ط', 4: 'ا', 0: 'و', 1: 'ا' };
const VOWELS = /[aeiou]/g;
const SEP = /[\s._\-*~|/\\'"`·•،,;:+=^<>()\[\]{}!؟?#@%&$\u200B-\u200F\u2060\uFEFF\p{Extended_Pictographic}\uFE0F]+/gu;
const AR_LETTER = /^[\u0621-\u064A\u066E-\u06D3\u0750-\u077F]$/;
const isLatinish = (t) => /[a-z]/i.test(t) || /\d/.test(t);

const stats = { checked: 0, suspicious: 0, localHit: 0, aiCalls: 0, aiHit: 0, aiClear: 0, aiFail: 0, startedAt: Date.now() };
export const getStats = () => ({ ...stats });

const cache = new Map(); /* نص منضّف → { insult, at } */
const win = []; /* وقت كل نداء AI، سقف في الدقيقة */
const AI_PER_MIN = Number(process.env.SWEAR_AI_PER_MIN || 6);
const CONF = Number(process.env.SWEAR_AI_CONF || 0.8);

/* بيرجّع كل المرشحين من الرسالة: { merged: [توكن مجمّع], translit: [توكن عربي من لاتيني] , signals: [] } */
export const analyze = (raw, normAr) => {
  const signals = [];
  const base = String(raw || '').normalize('NFKC').slice(0, 400);
  const parts = base.split(/\s+/).filter(Boolean);

  /* حروف مفصولة بمسافات: ٣ توكنات فردية ورا بعض أو أكتر */
  const merged = [];
  let run = [];
  const flush = () => {
    if (run.length >= 3) { merged.push(run.join('')); signals.push('spaced'); }
    run = [];
  };
  for (const p of parts) {
    const core = p.replace(SEP, '');
    const one = [...core].length === 1 && (AR_LETTER.test(normAr(core)) || /[a-z0-9]/i.test(core));
    if (one) run.push(core); else flush();
  }
  flush();

  /* حروف مفصولة جوه التوكن نفسه: ف.ك.ي.و / ف_ك_ي_و / ف😀ك😀ي😀و */
  for (const p of parts) {
    const stripped = p.replace(SEP, '');
    if (stripped.length >= 3 && stripped.length < p.length && p.split(SEP).filter(Boolean).every((x) => [...x].length <= 2) && p.split(SEP).filter(Boolean).length >= 3) {
      merged.push(stripped); signals.push('separators');
    }
  }

  /* لاتيني/أرقام → عربي */
  const translit = [];
  for (const p of parts) {
    const low = p.toLowerCase().replace(/[^a-z0-9\u0621-\u064A]/g, '');
    if (low.length < 2 || !isLatinish(low)) continue;
    const hasAr = /[\u0621-\u064A]/.test(low);
    const hasDigit = /\d/.test(low);
    const hasLat = /[a-z]/.test(low);
    if (!(hasLat || hasDigit)) continue;
    if (/^\d+$/.test(low)) continue;
    if (hasAr || hasDigit) signals.push(hasAr ? 'mixed-script' : 'leet');
    const conv = (s) => [...s].map((c) => LAT[c] ?? (/\d/.test(c) ? (LEET[c] ?? '') : c)).join('');
    translit.push(conv(low), conv(low.replace(VOWELS, '')));
  }
  return { merged, translit, signals: [...new Set(signals)] };
};

const askAI = async (text) => {
  const now = Date.now();
  while (win.length && now - win[0] > 60000) win.shift();
  if (win.length >= AI_PER_MIN) return null;
  win.push(now);
  stats.aiCalls += 1;
  const { geminiText } = await import('./gemini.js');
  const r = await geminiText({
    system: 'أنت مدقّق محتوى لجروب واتساب مصري. هتاخد رسالة، وممكن حد يكون كاتب سباب أو شتيمة بشكل مموّه (حروف مفصولة، نقط، أرقام بدل حروف، حروف لاتينية). قرّر هل الرسالة فيها سباب أو شتيمة أو إهانة جنسية/عائلية صريحة، حتى لو مموّهة. الحروف المتفرقة العادية والاختصارات والكلمات الإنجليزية العادية والأسماء مش سباب. رد JSON بس: {"insult":true|false,"confidence":0..1}',
    user: JSON.stringify({ message: text.slice(0, 300) }),
    json: true, maxTokens: 60, temperature: 0, timeout: 12000,
  });
  const m = String(r?.text || '').match(/\{[\s\S]*\}/);
  if (!m) return null;
  const j = JSON.parse(m[0]);
  return { insult: j.insult === true, conf: Number(j.confidence ?? 0) };
};

/* يرجّع: { hit, via } — hit=true يعني امسح */
export const detect = async (raw, { normAr, hasSwear, phrases = () => [] }) => {
  stats.checked += 1;
  const a = analyze(raw, normAr);

  /* مسح مباشر: التجميع العربي طابق كلمة/جملة في القايمة */
  const compactPhrases = phrases().filter((p) => p.includes(' ')).map((p) => p.replace(/ /g, ''));
  for (const tok of a.merged) {
    const n = normAr(tok).replace(SEP, '');
    if (!n) continue;
    if (hasSwear(n) || compactPhrases.includes(n) || (n.length > 2 && /^[وف]/.test(n) && compactPhrases.includes(n.slice(1)))) {
      stats.localHit += 1;
      return { hit: true, via: 'local-merged' };
    }
  }

  /* تحويل لاتيني طابق القايمة: مش كفاية للمسح (kiss → كس)، بيروح للـAI */
  let suspicious = a.signals.length > 0;
  let translitHit = false;
  for (const t of a.translit) {
    if (t && hasSwear(normAr(t))) { translitHit = true; break; }
  }
  if (translitHit) { suspicious = true; a.signals.push('translit-match'); }
  if (!suspicious) return { hit: false, via: 'clean' };
  stats.suspicious += 1;

  if (!process.env.GEMINI_API_KEY) return { hit: false, via: 'ai-off' };
  const key = normAr(String(raw)).replace(SEP, '').slice(0, 200);
  const c = cache.get(key);
  if (c && Date.now() - c.at < 30 * 60 * 1000) return { hit: c.insult, via: 'ai-cache' };
  try {
    const r = await askAI(String(raw));
    if (!r) { stats.aiFail += 1; return { hit: false, via: 'ai-skip' }; }
    const insult = r.insult && r.conf >= CONF;
    cache.set(key, { insult, at: Date.now() });
    if (cache.size > 500) cache.clear();
    if (insult) stats.aiHit += 1; else stats.aiClear += 1;
    return { hit: insult, via: 'ai', signals: a.signals, conf: r.conf };
  } catch (e) {
    stats.aiFail += 1;
    return { hit: false, via: 'ai-error' };
  }
};
