/* حارس البوتات الفرعية: «متصل» مش دليل حياة.
   اللي حصل 20/12: التلات بوتات الفرعية قفلوا بكود 500 (Stream Errored (ack))، ومسار
   إعادة المحاولة ساب الجلسة وبعدها مفيش أي محاولة تانية ولا لوج — السوكت فضل ميت
   ساعتين والناس مش عارفة. الحارس ده بيفحص حاجة حقيقية (round trip للسيرفر) ويرجّع
   البوت بنفس الجلسة، من غير أي لمس للكريدنشالز ومن غير ربط جديد.

   القواعد:
   - لو في رسائل داخلة أو خارجة في آخر FLOW_OK_MS، ده دليل حياة أقوى من أي probe — منعملش حاجة.
   - غير كده: probe كل PROBE_MS. فشل مرة = شك، فشل FAILS_BEFORE_RECOVER مرة ورا بعض = نعيد الاتصال.
   - إعادة الاتصال: restart(true) وبعدها تحقق فعلي (سوكت + رد probe) لحد VERIFY_MS.
   - أقل مدة بين محاولتين لنفس البوت RECOVER_GAP_MS، وبعد MAX_RECOVER محاولات بنسلّم لـreload (لو موجود).
   - كل حاجة بتتسجل بـ[ERIN-WATCH] عشان يبان في اللوج إمتى وقف وإمتى رجع. */

const num = (v, d) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d);

const PROBE_MS = num(process.env.SUB_PROBE_MS, 60000);
const PROBE_TIMEOUT_MS = num(process.env.SUB_PROBE_TIMEOUT_MS, 15000);
const FLOW_OK_MS = num(process.env.SUB_FLOW_OK_MS, 240000);
const FAILS_BEFORE_RECOVER = num(process.env.SUB_PROBE_FAILS, 2);
const VERIFY_MS = num(process.env.SUB_VERIFY_MS, 25000);
const RECOVER_GAP_MS = num(process.env.SUB_RECOVER_GAP_MS, 90000);
const MAX_RECOVER = num(process.env.SUB_RECOVER_MAX, 5);
/* سوكت بيردّ على ping بس مش بيوصل له أي رسالة = نص-ميت. الـping بيثبت إن قناة
   القراءة شغالة، مش إن واتساب بيبعتله. فبنقارن السوكتات ببعض: لو سوكت ساكت
   SILENT_MS وفي نفس الوقت سوكت تاني بيشتغل، ده دليل إنه مش مجرد هدوء. */
const SILENT_MS = num(process.env.SUB_SILENT_MS, 900000);
const SILENT_ROUNDS = num(process.env.SUB_SILENT_ROUNDS, 2);
/* إعادة الاتصال المتكررة على رقم حقيقي هي أخطر حاجة هنا: واتساب بيحظر الرقم.
   فالفاصل بيتضاعف مع كل محاولة فاشلة، وبيتقفل خالص بعد سقف المحاولات. */
const MAX_RECOVER_GAP_MS = num(process.env.SUB_RECOVER_GAP_MAX_MS, 12 * 60 * 1000);
const RECOVER_ATTEMPTS_CAP = num(process.env.SUB_RECOVER_CAP, 6);
/* بعد استنفاد المحاولات مفيش «استسلام للأبد»: الجلسة ممكن ترجع لوحدها (واتساب
   بيرجّع الجهاز بعد شوية)، فبنعيد كل GIVEUP_RETRY_MS بمجموعة محاولات جديدة،
   وبنسجّل سطر واحد وقت الاستسلام بدل dead-socket كل دقيقة. */
const GIVEUP_RETRY_MS = num(process.env.SUB_GIVEUP_RETRY_MS, 30 * 60 * 1000);
/* بوت ما اتصلش ولا مرة (مفيش جلسة أصلًا، زي محاولة تنصيب مكملتش): كل محاولة اقتران
   على رقم حقيقي بتعرّضه للحظر. فبدل سلم المحاولات: محاولة كل 30 دقيقة، 3 محاولات
   وبعدها وقوف نهائي (طلب main 25/12). */
const NEVER_PAIRED_GAP_MS = num(process.env.SUB_NEVER_GAP_MS, 30 * 60 * 1000);
const NEVER_PAIRED_CAP = num(process.env.SUB_NEVER_CAP, 3);
/* مهلة بعد القطع العابر: المكتبة تعيد بنفسها في ٥ ثواني، فمنلمسش السوكت قبل كده */
const TRANSIENT_COOLDOWN_MS = num(process.env.SUB_TRANSIENT_COOLDOWN_MS, 90000);
/* إعادة توصيل رقمين في نفس الثانية من نفس السيرفر هي الشكل اللي واتساب بيعاقبه.
   فبنسلسل الإعادات: واحدة كل ٢٠ ثانية على الأقل. */
const RECOVER_STAGGER_MS = num(process.env.SUB_RECOVER_STAGGER_MS, 20000);
/* سوكت أخد ٥٠٠ ومفيش عليه رسالة داخلة خلال المدة دي = ميت، حتى لو الـping بيرد.
   الـping بيثبت إن القناة شغالة، مش إن واتساب بيبعتله. */
const AFTER500_GRACE_MS = num(process.env.SUB_AFTER500_GRACE_MS, 5 * 60 * 1000);

const log = (t, o) => console.log('[ERIN-WATCH] ' + t, JSON.stringify(o || {}));
/* مش unref: الانتظار ده جزء من عملية مستنية (لو اتعمل unref العملية تقدر تخلص وهى مستنية) */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const short = (uid) => String(uid || '').slice(0, 8);
/* الرقم الأساسي (رقم صاحب البوت): سقوطه مش زي سقوط بوت فرعي، فلازم يبان في لوج
   لوحده ببادئة [ERIN-MAIN] عشان يتشاف من غير ما نفتش في سطور البوتات الفرعية. */
const MAIN_PHONE = () => String(process.env.ERIN_MAIN_NUMBER || '201554302724').replace(/\D/g, '');
const digitsOf = (v) => String(v || '').split(':')[0].split('@')[0].replace(/\D/g, '');
const logMain = (t, o) => console.log('[ERIN-MAIN] ' + t, JSON.stringify(o || {}));

/* promise بمهلة، والمهلة بتتشال لما الأصل يخلص (مفيش timers متعلقة) */
const withTimeout = (p, ms, why) => new Promise((resolve, reject) => {
  let done = false;
  const t = setTimeout(() => { if (!done) { done = true; reject(new Error(why)); } }, ms);
  Promise.resolve(p).then((v) => { if (!done) { done = true; clearTimeout(t); resolve(v); } },
    (e) => { if (!done) { done = true; clearTimeout(t); reject(e); } });
});

/* فحص حياة حقيقي: iq ping بيرجع رد من سيرفر واتساب. السوكت اللي ميت شكليًا
   (half-open) بيعدي من فحص user/ws، لكن مش بيرد على ping. */
export const probeSock = async (sock, ms = PROBE_TIMEOUT_MS) => {
  if (!sock) return { ok: false, why: 'no-sock' };
  if (!sock.user) return { ok: false, why: 'no-user' };
  try { if (sock.ws && sock.ws.isClosed) return { ok: false, why: 'ws-closed' }; } catch {}
  try {
    if (typeof sock.query === 'function') {
      const r = await withTimeout(sock.query({ tag: 'iq', attrs: { type: 'get', to: '@s.whatsapp.net', xmlns: 'w:p' } }), ms, 'probe-timeout');
      return { ok: true, why: 'pong', id: r?.attrs?.id || '' };
    }
    await withTimeout(sock.sendPresenceUpdate('available'), ms, 'probe-timeout');
    return { ok: true, why: 'presence' };
  } catch (e) {
    return { ok: false, why: String(e?.message || e).slice(0, 60) };
  }
};

export const startSubWatch = ({
  list = () => [],
  getBot = () => null,
  probe = probeSock,
  intervalMs = PROBE_MS,
  now = () => Date.now(),
  reload = null,
  verifyMs = VERIFY_MS,
  recoverGapMs = RECOVER_GAP_MS,
  neverPairedGapMs = NEVER_PAIRED_GAP_MS,
  neverPairedCap = NEVER_PAIRED_CAP,
  failsBefore = FAILS_BEFORE_RECOVER,
  flowOkMs = FLOW_OK_MS,
  maxRecover = MAX_RECOVER,
  silentMs = SILENT_MS,
  silentRounds = SILENT_ROUNDS,
  maxRecoverGapMs = MAX_RECOVER_GAP_MS,
  recoverCap = RECOVER_ATTEMPTS_CAP,
  giveUpRetryMs = GIVEUP_RETRY_MS,
  reasonOf = null,
  cooldownMs = TRANSIENT_COOLDOWN_MS,
  reconnect = null,
  staggerMs = RECOVER_STAGGER_MS,
  after500GraceMs = AFTER500_GRACE_MS,
  /* بينادي نسخة أمان من المخزن قبل أي إعادة تشغيل للعملية (اختياري) */
  beforeRestart = null,
} = {}) => {
  const st = new Map();
  let lastRecoverAny = 0;
  const row = (uid) => {
    const id = String(uid);
    let s = st.get(id);
    if (!s) { s = { fails: 0, inbound: 0, outbound: 0, silent: 0, since: now(), lastSilentLog: 0, recovering: false, lastRecover: 0, recovers: 0, streak: 0, gaveUp: false, gaveUpAt: 0, quietLogged: false, holdUntil: 0, took500At: 0, misses: 0, ack500: 0, ack500At: 0, everUp: false, neverAttempts: 0, stopped: false }; st.set(id, s); }
    return s;
  };

  /* أي رسالة داخلة أو خارجة = دليل حياة، بنسجل وقتها */
  const touch = (uid, kind) => {
    const s = row(uid);
    if (kind === 'out') s.outbound = now(); else s.inbound = now();
  };

  const isMain = (uid) => {
    try {
      const b = getBot(uid);
      const phone = digitsOf(b?.sock?.user?.id || b?.sock?.user?.lid || b?.phone);
      return !!phone && phone === MAIN_PHONE();
    } catch { return false; }
  };

  /* إعادة تشغيل ذاتية بعد ٣ محاولات رجوع فاشلة ورا بعض (بحد أقصى مرة كل ١٠ دقايق) */
  const escalateAfter = Number(process.env.WATCH_ESCALATE_AFTER || 3);
  const escalateCooldownMs = Number(process.env.WATCH_ESCALATE_COOLDOWN_MS || 10 * 60 * 1000);
  let lastEscalate = 0;
  /* سقف الإعادات الذاتية: لو الحارس بقى بيعيد تشغيل العملية أكتر من مرتين في الساعة،
     المشكلة مش سوكت عالق — دي حلقة إعادة تشغيل. بوت بيقع كل ١٠ دقايق أسوأ من
     إعادة ربط بطيئة، فبنقف ونعمل hold ونسجّل سطر واضح بدل ما نكرّر الريستارت. */
  const escalatePerHour = Number(process.env.WATCH_ESCALATE_PER_HOUR || 2);
  const escalateWindowMs = 60 * 60 * 1000;
  const escalateTimes = [];      /* أوقات الريستارت الذاتي في آخر ساعة */
  let escalateCapped = null;     /* آخر مرة السقف منع ريستارت: { firstAt, ts, inHour, why, closes, lastAt } */
  const escalatesInHour = () => {
    const t = now();
    while (escalateTimes.length && t - escalateTimes[0] >= escalateWindowMs) escalateTimes.shift();
    /* بعد ساعة من غير أي ريستارت السقف مش واقف على حاجة — بنفضّي السطر من /health */
    if (escalateCapped && t - escalateCapped.ts >= escalateWindowMs) escalateCapped = null;
    return escalateTimes.length;
  };
  const canEscalate = () => escalatesInHour() < escalatePerHour;
  /* منع التكرار: السقف بيتسجّل مرة كل ١٠ دقايق بالكتير، عشان اللوج ما يغرقش */
  const capEscalate = (uid, why, closes) => {
    const t = now();
    const inHour = escalatesInHour();
    const lastAt = escalateTimes.length ? new Date(escalateTimes[escalateTimes.length - 1]).toISOString() : null;
    const first = escalateCapped ? escalateCapped.firstAt : new Date(t).toISOString();
    const lastLog = escalateCapped ? escalateCapped.ts : 0;
    escalateCapped = { firstAt: first, ts: t, inHour, cap: escalatePerHour, why, closes: closes ?? null, lastAt, times: escalateTimes.map((x) => new Date(x).toISOString()) };
    if (lastLog && t - lastLog < 10 * 60 * 1000) return;
    log('escalate-capped', { uid: short(uid), why, inHour, cap: escalatePerHour, closes: closes ?? null, lastAt });
    if (isMain(uid)) logMain('escalate-capped', { uid: short(uid), why, inHour, cap: escalatePerHour, closes: closes ?? null, lastAt });
  };

  const recover = async (uid, why) => {
    const s = row(uid);
    if (s.recovering) return false;
    /* وقوف نهائي لبوت ما اتصلش ولا مرة: استنفد الـ3 محاولات بتوعه */
    if (s.stopped) return false;
    const neverUp = !s.everUp;
    /* السقف: بعد كذا محاولة فاشلة ورا بعض بنقف ونستنى تدخل بشري — إعادة المحاولة
       كل دقيقة على رقم حقيقي بتحرقه. */
    /* استسلام مؤقت: بعد GIVEUP_RETRY_MS بنفتح مجموعة محاولات جديدة (الرقم ممكن
       يرجع لوحده، والحارس مش المفروض يبطّل للأبد). */
    if (s.gaveUp) {
      const since = s.gaveUpAt || 0;
      if (now() - since < giveUpRetryMs) return false;
      s.gaveUp = false;
      s.streak = 0;
      s.quietLogged = false;
      s.gaveUpAt = 0;
      log('give-up-retry', { uid: short(uid), afterMin: Math.round((now() - since) / 60000), why });
      if (isMain(uid)) logMain('give-up-retry', { uid: short(uid), afterMin: Math.round((now() - since) / 60000), why });
    }
    if (neverUp && s.neverAttempts >= neverPairedCap) {
      s.stopped = true;
      log('never-paired-stop', { uid: short(uid), attempts: s.neverAttempts, why });
      if (isMain(uid)) logMain('never-paired-stop', { uid: short(uid), attempts: s.neverAttempts, why });
      return false;
    }
    if (!neverUp && s.streak >= recoverCap) {
      s.gaveUp = true;
      s.gaveUpAt = now();
      log('gave-up', { uid: short(uid), attempts: s.streak, why, retryMin: Math.round(giveUpRetryMs / 60000) });
      if (isMain(uid)) logMain('gave-up', { uid: short(uid), attempts: s.streak, why, retryMin: Math.round(giveUpRetryMs / 60000) });
      return false;
    }
    /* الفاصل بيتضاعف: 90ث، 3د، 6د، 12د… بسقف */
    const gap = neverUp ? neverPairedGapMs : Math.min(recoverGapMs * Math.pow(2, Math.max(0, s.streak)), maxRecoverGapMs);
    if (s.lastRecover && now() - s.lastRecover < gap) return false;
    if (lastRecoverAny && now() - lastRecoverAny < staggerMs) return false;
    s.recovering = true;
    s.lastRecover = now();
    lastRecoverAny = now();
    s.recovers++;
    s.streak++;
    if (neverUp) s.neverAttempts++;
    const t0 = now();
    const bot0 = getBot(uid);
    const sock0 = bot0?.sock || null;
    let last = null;
    try { last = typeof reasonOf === 'function' ? reasonOf(uid) : null; } catch {}
    /* السبب قبل أي إغلاق قسري: قبل كده كنا بنقفل ونسجّل «recover» بس، فاللوج
       مكانش فيه ليه وقع. */
    log('pre-recover', {
      uid: short(uid), why, attempt: s.streak, gapSec: Math.round(gap / 1000),
      lib: bot0 ? bot0.connected === true : null,
      ws: (() => { try { return sock0?.ws?.readyState ?? null; } catch { return null; } })(),
      user: !!sock0?.user, lastClose: last,
    });
    log('recover', { uid: short(uid), why, fails: s.fails, n: s.recovers, attempt: s.streak });
    if (isMain(uid)) logMain('recovering', { uid: short(uid), why, attempt: s.streak });
    let ok = false;
    try {
      const bot = bot0;
      /* المكتبة بتعتبر نفسها متصلة فـrestart بيرجع من غير ما يعمل حاجة، والسوكت
         الميت بيفضل مكانه. فبنقفل السوكت الأول (close على الوصلة) عشان restart
         يبقى مضطر يفتح واحد جديد — من غير أي لمس للكريدنشالز. */
      try {
        const dead = bot?.sock;
        if (dead?.ws && typeof dead.ws.close === 'function') { dead.ws.close(); log('forced-close', { uid: short(uid) }); }
        else if (typeof dead?.end === 'function') { dead.end(new Error('watchdog-dead')); log('forced-end', { uid: short(uid) }); }
      } catch (e) { log('force-close-failed', { uid: short(uid), err: String(e?.message || e).slice(0, 60) }); }
      if (typeof reconnect === 'function') {
        try { await reconnect(uid); } catch (e) { log('reconnect-threw', { uid: short(uid), err: String(e?.message || e).slice(0, 100) }); }
      } else if (bot && typeof bot.restart === 'function') {
        try { await bot.restart(true); } catch (e) { log('restart-threw', { uid: short(uid), err: String(e?.message || e).slice(0, 80) }); }
      } else {
        log('no-bot', { uid: short(uid) });
      }
      /* التحقق: السوكت قام فعلًا ورد على probe — مش مجرد إن restart خلص */
      while (now() - t0 < verifyMs) {
        const b = getBot(uid);
        if (b?.sock?.user) {
          const r = await probe(b.sock);
          if (r.ok) { ok = true; break; }
        }
        await sleep(1500);
      }
    } catch (e) {
      log('recover-error', { uid: short(uid), err: String(e?.message || e).slice(0, 80) });
    }
    s.recovering = false;
    s.since = now();
    if (ok) {
      s.fails = 0;
      s.recovers = 0;
      s.streak = 0;
      s.misses = 0;
      s.gaveUp = false;
      s.gaveUpAt = 0;
      s.quietLogged = false;
      s.holdUntil = 0;
      s.took500At = 0;
      log('recovered', { uid: short(uid), why, sec: Math.round((now() - t0) / 1000) });
      if (isMain(uid)) logMain('recovered', { uid: short(uid), why, sec: Math.round((now() - t0) / 1000) });
      return true;
    }
    s.misses = (s.misses || 0) + 1;
    log('recover-missed', { uid: short(uid), why, sec: Math.round((now() - t0) / 1000), n: s.recovers, misses: s.misses });
    /* بعد ٣ محاولات فاشلة ورا بعض على نفس السوكت، اللف على نفسه مش بيحل حاجة
       (حصل: ٨ محاولات و٣١ دقيقة). بنعمل إعادة تشغيل واحدة للعملية — الحاوية
       بتقوم نضيفة وكل السوكيتات بتتفتح من جديد — ومرة واحدة كل ١٠ دقايق بالكتير
       عشان ما نبقاش في لوب إعادة تشغيل. */
    if (s.misses >= escalateAfter && now() - lastEscalate > escalateCooldownMs) {
      /* بوت فرعي مش قادر يقوم: إعادة تشغيل الحاوية مش بتحل حاجته (جلسته ممكن تكون
         متشالة أصلاً)، وبتقطع البوت الأساسي معاها — كان بيحصل ريستارت كل ~١٠ دقايق.
         بنسيب البوت الفرعي على مساره الخاص ونستنى ٣٠ دقيقة قبل الفحص، والتصعيد
         بالريستارت بقى للرقم الأساسي بس. */
      if (!isMain(uid)) {
        s.holdUntil = now() + 30 * 60 * 1000;
        log('no-escalate-sub', { uid: short(uid), misses: s.misses, why, holdMin: 30 });
        return false;
      }
      if (!canEscalate()) {
        capEscalate(uid, why, null);
        s.holdUntil = now() + cooldownMs;
        return false;
      }
      escalateTimes.push(now());
      lastEscalate = now();
      try { beforeRestart?.(why); } catch (e) { log('snapshot-fail', { uid: short(uid), err: String(e?.message || e).slice(0, 80) }); }
      log('escalate-restart', { uid: short(uid), misses: s.misses, why });
      if (isMain(uid)) logMain('escalate-restart', { uid: short(uid), misses: s.misses, why });
      setTimeout(() => { try { process.exit(1); } catch {} }, 2000);
      return false;
    }
    if (s.recovers >= maxRecover && typeof reload === 'function') {
      try { await reload(uid); } catch (e) { log('reload-failed', { uid: short(uid), err: String(e?.message || e).slice(0, 80) }); }
    }
    return false;
  };

  const tickOne = async (uid, ctx = {}) => {
    const s = row(uid);
    if (s.recovering) return { uid, action: 'busy' };
    const bot = getBot(uid);
    const sock = bot?.sock || null;
    /* المكتبة نفسها بتقول مش متصل (connected=false) → السوكت مش صالح، حتى لو فيه user */
    const libDead = bot && bot.connected === false;
    const dead = !sock || !sock.user || libDead;
    /* البوت ده اتصل قبل كده في عمر العملية؟ (سوكت + user = جلسة حقيقية)
       بيفرّق بين «جلسة وقعت» و«لسه ما اتصلش ولا مرة» في سياسة إعادة المحاولة. */
    if (!dead) s.everUp = true;
    const why = (() => { try { return typeof reasonOf === 'function' ? reasonOf(uid) : null; } catch { return null; } })();
    const code = Number(why?.code || 0);
    if (code === 500 && !s.took500At) s.took500At = now();
    /* ٥٠٠ Stream Errored و٤٢٨ مش خروج حقيقي: المكتبة بتعيد بنفسها بعد ٥ ثواني
       (keep-session). الإغلاق القسري في نفس اللحظة كان بيقتل الإعادة ويحوّل
       القطع العابر لموت دائم — فبنسيبها لوحدها لمهلة كاملة الأول. */
    /* ٥٠٠ «Stream Errored (ack)» المتكرر مش بيتحل بإعادة ربط: واتساب بيرجّع نفس
       الكود للسوكت الجديد كمان، والحارس بيرجّع «recovered» كل مرة فالشرط بتاع
       ٣ محاولات فاشلة مبيوصلش أبدًا. اللي بيحلها فعليًا إعادة تشغيل العملية —
       فبنعد الإغلاقات دي: ٣ إغلاقات ٥٠٠ في ١٠ دقايق = إعادة تشغيل واحدة. */
    if (dead && code === 500) {
      const t500 = now();
      if (!s.ack500At || t500 - s.ack500At > 10 * 60 * 1000) { s.ack500 = 1; }
      else { s.ack500 = (s.ack500 || 0) + 1; }
      s.ack500At = t500;
      if (s.ack500 >= 3 && t500 - lastEscalate > escalateCooldownMs) {
        /* بوت فرعي في لوب 500 مش بيرجّع نفسه، وإعادة تشغيل الحاوية بتقطع البوت
           الأساسي على كل الناس عشان رقم واحد واقع (حصل مرتين 25/12: 8:01 و11:07).
           فبقى يتقفل هو لوحده: نسدّ سوكته، نوقف أي محاولة لمدة GIVEUP_RETRY_MS،
           ونسجّل سطر واضح + إشعار لصاحبه في تليجرام. الريستارت الكامل للرقم
           الأساسي بس. */
        if (!isMain(uid)) {
          const b = getBot(uid);
          try { b?.sock?.end?.(new Error('sub-500-quarantine')); } catch {}
          log('sub-500-quarantine', { uid: short(uid), closes500: s.ack500, holdMin: Math.round(GIVEUP_RETRY_MS / 60000) });
          try { globalThis.erinTgInstall?.notifyClose?.(uid, 'quarantine'); } catch {}
          s.ack500 = 0;
          s.gaveUp = true;
          s.gaveUpAt = t500;
          s.holdUntil = t500 + GIVEUP_RETRY_MS;
          return { uid, action: 'quarantine' };
        }
        if (!canEscalate()) {
          capEscalate(uid, 'repeated-500-ack', s.ack500);
          /* نصفّر العدّاد: السقف اتمنع، فمش هنفضل نسجّل نفس القرار كل دقيقة */
          s.ack500 = 0;
          s.holdUntil = now() + cooldownMs;
          return { uid, action: 'escalate-capped' };
        }
        escalateTimes.push(t500);
        lastEscalate = t500;
        try { beforeRestart?.('repeated-500-ack'); } catch (e) { log('snapshot-fail', { uid: short(uid), err: String(e?.message || e).slice(0, 80) }); }
        log('escalate-restart', { uid: short(uid), closes500: s.ack500, why: 'repeated-500-ack' });
        if (isMain(uid)) logMain('escalate-restart', { uid: short(uid), closes500: s.ack500, why: 'repeated-500-ack' });
        setTimeout(() => { try { process.exit(1); } catch {} }, 2000);
        return { uid, action: 'escalate' };
      }
    }
    if (dead && (code === 500 || code === 428)) {
      if (!s.holdUntil) {
        s.holdUntil = now() + cooldownMs;
        log('hold', { uid: short(uid), code, sec: Math.round(cooldownMs / 1000) });
      }
      if (now() < s.holdUntil) return { uid, action: 'hold' };
    }
    if (dead) {
      s.holdUntil = 0;
      const deadWhy = !sock ? 'no-sock' : (!sock.user ? 'no-user' : 'lib-disconnected');
      /* بعد الاستسلام مفيش dead-socket كل دقيقة: سطر واحد وقت ما بيسكت، وبعده
         هدوء لحد ما نافذة إعادة المحاولة تفتح. */
      if (!s.gaveUp) {
        log('dead-socket', { uid: short(uid), why: deadWhy });
        if (isMain(uid)) logMain('down', { uid: short(uid), why: deadWhy });
      } else if (!s.quietLogged) {
        s.quietLogged = true;
        log('gave-up-quiet', { uid: short(uid), why: deadWhy, retryMin: Math.round(giveUpRetryMs / 60000) });
      }
      return { uid, action: await recover(uid, 'dead-socket') ? 'recovered' : 'recover-tried' };
    }
    /* سوكت أخد ٥٠٠ ومفيش رسالة داخلة بعده خلال المهلة → ميت فعليًا حتى لو ping بيرد */
    if (s.took500At && now() - s.took500At >= after500GraceMs && (s.inbound || 0) < s.took500At) {
      log('after-500-deaf', { uid: short(uid), sinceSec: Math.round((now() - s.took500At) / 1000), lastInbound: s.inbound || null });
      s.holdUntil = 0;
      return { uid, action: await recover(uid, 'after-500-no-inbound') ? 'recovered' : 'recover-tried' };
    }
    /* سوكت حي: مش بنقيسه بالسكوت (ده كان غلط — قفلنا سوكتات سليمة لمجرد إنها هادية).
       المقياس الوحيد هو ping حقيقي بيرجع. */
    const lastFlow = Math.max(s.inbound || 0, s.outbound || 0);
    if (lastFlow && now() - lastFlow < flowOkMs) { s.fails = 0; return { uid, action: 'flowing' }; }
    const r = await probe(sock);
    if (r.ok) { s.fails = 0; s.holdUntil = 0; return { uid, action: 'pong' }; }
    s.fails++;
    log('probe-fail', { uid: short(uid), why: r.why, fails: s.fails });
    if (s.fails >= failsBefore) return { uid, action: await recover(uid, 'probe-fail') ? 'recovered' : 'recover-tried' };
    return { uid, action: 'probe-fail' };
  };

  let ticks = 0;
  let lastTickAt = 0;
  const tick = async () => {
    ticks++;
    lastTickAt = now();
    const out = [];
    const ids = (list() || []);
    /* نبضة كل دورة: من غيرها «مفيش لوج» كان ممكن يبقى معناه إما كله تمام أو الحارس واقف */
    log('tick', { n: ticks, bots: ids.length, ids: ids.map(short).join(',') });
    /* مين فيهم بيتحرك دلوقتي؟ المقارنة دي هي اللي بتفرّق «ساكت» عن «ميت». */
    const anyFlowing = ids.find((u) => {
      const s = st.get(String(u));
      const lf = s ? Math.max(s.inbound || 0, s.outbound || 0) : 0;
      return lf && now() - lf < flowOkMs;
    }) || null;
    for (const uid of ids) {
      try { out.push(await tickOne(uid, { anyFlowing })); } catch (e) { log('tick-error', { uid: short(uid), err: String(e?.message || e).slice(0, 80) }); }
    }
    return out;
  };

  const iv = setInterval(() => {
    /* أي خطأ في الدورة نفسها لازم يبان — مش يت swallowed ونسكت عنه */
    tick().catch((e) => log('tick-threw', { err: String(e?.message || e).slice(0, 120) }));
  }, intervalMs);
  try { iv.unref?.(); } catch {}
  log('started', { pollSec: Math.round(intervalMs / 1000), probeTimeoutSec: Math.round(PROBE_TIMEOUT_MS / 1000), flowOkSec: Math.round(flowOkMs / 1000) });

  /* طلب اقتران جديد لنفس البوت = محاولة جديدة: بنصفّر عدّاد «ما اتصلش ولا مرة»
     عشان مايفضلش موقوف بعد 3 محاولات لو صاحبه عاد وحاول تاني (طلب main 25/12). */
  const resetNever = (uid) => {
    const s = row(uid);
    s.stopped = false; s.neverAttempts = 0; s.streak = 0;
    s.gaveUp = false; s.gaveUpAt = 0; s.quietLogged = false; s.lastRecover = 0;
    log('never-reset', { uid: short(uid), why: 'new-pair-request' });
  };
  try { globalThis.__erinWatchResetNever = resetNever; } catch {}

  return {
    tick, touch, recover, probe, resetNever, stop: () => clearInterval(iv), state: st,
    get ticks() { return ticks; },
    info: () => ({ __ticks: ticks, __tickAgoSec: lastTickAt ? Math.round((now() - lastTickAt) / 1000) : null,
      escalatesInHour: escalatesInHour(),
      escalateCap: escalatePerHour,
      escalateCapped: escalateCapped ? { firstAt: escalateCapped.firstAt, at: new Date(escalateCapped.ts).toISOString(), inHour: escalateCapped.inHour, why: escalateCapped.why, closes: escalateCapped.closes, lastAt: escalateCapped.lastAt, times: escalateCapped.times } : null,
      bots: Object.fromEntries([...st].map(([k, v]) => [short(k), {
      fails: v.fails, recovers: v.recovers, silent: v.silent, streak: v.streak, gaveUp: v.gaveUp, gaveUpAgoSec: v.gaveUpAt ? Math.round((now() - v.gaveUpAt) / 1000) : null, recovering: v.recovering,
      inAgoSec: v.inbound ? Math.round((now() - v.inbound) / 1000) : null,
      outAgoSec: v.outbound ? Math.round((now() - v.outbound) / 1000) : null,
    }])) }),
  };
};
