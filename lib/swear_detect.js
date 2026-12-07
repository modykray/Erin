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

const stats = { checked: 0, localHit: 0, queued: 0, cached: 0, aiCalls: 0, aiMsgs: 0, aiSwear: 0, aiHarass: 0, aiClear: 0, aiFail: 0, overflow: 0, stale: 0, startedAt: Date.now() };
export const getStats = () => ({ ...stats });

/* ===== مفتاح الـAI الخارجي =====
   SWEAR_AI_ENABLED لازم يكون 1/on عشان أي نص رسالة يطلع لجوجل.
   الافتراضي مقفول: الفلتر المحلي بس هو اللي بيشتغل، ومفيش نص بيسيب السيرفر. */
export const aiOn = () => /^(1|true|on|yes)$/i.test(String(process.env.SWEAR_AI_ENABLED || ''));

const cache = new Map(); /* نص منضّف → { cat, conf, at } */
const win = []; /* وقت كل نداء AI، سقف في الدقيقة */
export const LIMITS = {
  perMin: Number(process.env.SWEAR_AI_PER_MIN || 8),   /* نداءات Gemini في الدقيقة */
  batch: Number(process.env.SWEAR_AI_BATCH || 10),      /* رسايل في النداء الواحد */
  windowMs: Number(process.env.SWEAR_AI_WINDOW_MS || 2000), /* تجميع الرسايل قبل النداء */
  maxQueue: Number(process.env.SWEAR_AI_QUEUE || 80),
  staleMs: Number(process.env.SWEAR_AI_STALE_MS || 120000), /* رسالة مستنية أكتر من كده بتتسيب */
  swearConf: Number(process.env.SWEAR_AI_CONF || 0.8),
  harassConf: Number(process.env.HARASS_AI_CONF || 0.75),
};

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


/* مسح محلي: حروف مفصولة اتجمعت وطابقت القايمة. بيرجّع التوكن المجمّع أو null */
export const localMerged = (raw, { normAr, hasSwear, phrases = () => [] }) => {
  const a = analyze(raw, normAr);
  const compact = phrases().filter((p) => p.includes(' ')).map((p) => p.replace(/ /g, ''));
  for (const tok of a.merged) {
    const n = normAr(tok).replace(SEP, '');
    if (!n) continue;
    if (hasSwear(n) || compact.includes(n) || (n.length > 2 && /^[وف]/.test(n) && compact.includes(n.slice(1)))) {
      stats.localHit += 1;
      return n;
    }
  }
  return null;
};

const ACK = new Set(['تمام', 'ok', 'okay', 'اه', 'ايوه', 'لا', 'اها', 'ماشي', 'حاضر', 'شكرا', 'تسلم', 'ايه', 'مين', 'ليه', 'هههه', 'ههه', 'يلا', 'طيب', 'اوك', 'اوكي', 'بالظبط', 'صح', 'تمم']);
/* يستاهل نسأل الـAI؟ مش نص/رموز بس/لينك بس/أرقام بس/رد قصير بريء → لأ */
export const worthChecking = (raw, normAr) => {
  const t = String(raw || '').trim();
  if (!t) return false;
  if (/^(?:https?:\/\/|www\.)\S+$/i.test(t)) return false;
  const letters = t.replace(/[^\p{L}\p{N}]/gu, '');
  if ([...letters].length < 3) return false;
  if (/^\d+$/.test(letters)) return false;
  if (ACK.has(normAr(t).replace(SEP, '')) ) return false;
  return true;
};

/* ===== طابور AI: دفعات، سقف نداءات في الدقيقة، كاش ===== */
const queue = []; /* { key, text, cb, at } */
let timer = null;
let busy = false;

const SYSTEM = 'أنت مدقّق محتوى لجروب واتساب مصري. هتاخد قايمة رسايل، ولكل رسالة قرّر تصنيفها بالظبط: "swear" = سباب أو شتيمة أو إهانة شخصية أو عائلية صريحة (حتى لو مموّهة بحروف مفصولة أو أرقام أو لاتيني أو تغيير حروف)، "harass" = كلام جنسي أو إيحاءات أو تحرش بجسم حد أو بنات (زي الإشارة لأجزاء الجسم بشكل مبتذل)، "none" = أي حاجة تانية. الهزار العادي والاختصارات والأسماء والكلام الديني والطبي والأخبار مش مخالفة. لو مش متأكد اختار none. رد JSON بس بالشكل: {"r":[{"i":رقم,"c":"swear|harass|none","p":الثقة من 0 لـ 1}]}';

const runBatch = async (items) => {
  if (!aiOn()) throw new Error('ai-disabled (SWEAR_AI_ENABLED off)');
  const { geminiText } = await import('./gemini.js');
  stats.aiCalls += 1; stats.aiMsgs += items.length;
  const r = await geminiText({
    system: SYSTEM,
    user: JSON.stringify(items.map((x, i) => ({ i, t: x.text.slice(0, 300) }))),
    json: true, maxTokens: 40 + items.length * 40, temperature: 0, timeout: 20000,
  });
  const m = String(r?.text || '').match(/\{[\s\S]*\}/);
  if (!m) throw new Error('bad json');
  const j = JSON.parse(m[0]);
  stats.lastModel = r?.model || '?';
  const out = new Map();
  for (const x of j.r || []) out.set(Number(x.i), { c: String(x.c || 'none').toLowerCase(), p: Number(x.p ?? 0) });
  return out;
};

const pump = async () => {
  if (busy || !queue.length) return;
  const now = Date.now();
  while (win.length && now - win[0] > 60000) win.shift();
  if (win.length >= LIMITS.perMin) {
    clearTimeout(timer);
    timer = setTimeout(pump, Math.max(500, 60000 - (now - win[0]) + 50));
    return;
  }
  /* الرسايل القديمة أوي بتتسيب (قايمة الكلمات عدّت عليها أصلاً) */
  for (let i = queue.length - 1; i >= 0; i--) {
    if (now - queue[i].at > LIMITS.staleMs) { queue.splice(i, 1); stats.stale += 1; }
  }
  const items = queue.splice(0, LIMITS.batch);
  if (!items.length) return;
  busy = true; win.push(now);
  try {
    const res = await runBatch(items);
    items.forEach((it, i) => {
      const v = res.get(i) || { c: 'none', p: 0 };
      const cat = v.c === 'swear' ? 'SWEAR' : v.c === 'harass' ? 'HARASS' : null;
      const need = cat === 'HARASS' ? LIMITS.harassConf : LIMITS.swearConf;
      const hit = cat && v.p >= need ? cat : null;
      if (hit) { if (hit === 'SWEAR') stats.aiSwear += 1; else stats.aiHarass += 1; } else stats.aiClear += 1;
      if (cat && !hit) console.log('[ERIN-SWEAR] ai near-miss', cat, 'conf=' + v.p, 'need=' + need);
      cache.set(it.key, { cat: hit, conf: v.p, at: Date.now() });
      if (cache.size > 800) cache.clear();
      for (const cb of it.cbs) { try { cb({ cat: hit, conf: v.p, via: 'ai' }); } catch {} }
    });
    const cnt = { swear: 0, harass: 0, none: 0 };
    items.forEach((it, i) => {
      const v = res.get(i) || { c: 'none', p: 0 };
      const cat = v.c === 'swear' ? 'swear' : v.c === 'harass' ? 'harass' : 'none';
      cnt[cat] += 1;
    });
    console.log('[ERIN-SWEAR] ai', `n=${items.length} swear=${cnt.swear} harass=${cnt.harass} none=${cnt.none} via=${stats.lastModel || '?'}`);
  } catch (e) {
    /* فشل المزوّد: قايمة الكلمات اشتغلت قبل كده، فمفيش حاجة تتفلت أكتر من الأول */
    stats.aiFail += 1;
    console.log('[ERIN-SWEAR] ai fail fallback=list', String(e?.message || e).slice(0, 80), 'dropped=' + items.length);
  } finally {
    busy = false;
    if (queue.length) { clearTimeout(timer); timer = setTimeout(pump, 300); }
  }
};

/* cb({cat, conf, via}) بيتنادى لما الحكم يخلص (cat=null يعني سليمة) */
export const judge = (raw, cb, normAr = (x) => String(x)) => {
  stats.checked += 1;
  const text = String(raw || '');
  const key = text.normalize('NFKC').toLowerCase().replace(SEP, '').slice(0, 200);
  const c = cache.get(key);
  if (c && Date.now() - c.at < 30 * 60 * 1000) { stats.cached += 1; if (c.cat) cb({ cat: c.cat, conf: c.conf, via: 'ai-cache' }); return 'cache'; }
  if (!aiOn() || !process.env.GEMINI_API_KEY) return 'ai-off';
  const dup = queue.find((x) => x.key === key);
  if (dup) { dup.cbs.push(cb); return 'dup'; }
  if (queue.length >= LIMITS.maxQueue) { stats.overflow += 1; console.log('[ERIN-SWEAR] ai queue full, list-only'); return 'overflow'; }
  stats.queued += 1;
  queue.push({ key, text, cbs: [cb], at: Date.now() });
  clearTimeout(timer);
  timer = setTimeout(pump, queue.length >= LIMITS.batch ? 0 : LIMITS.windowMs);
  return 'queued';
};
export const queueSize = () => queue.length;
