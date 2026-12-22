/* إعادة اتصال واتساب جوه نفس العملية، بدل ما نخرج ونستنى Railway يقوم الـcontainer.
   السبب: العملية مش واتساب بس — تليجرام شغال على نفس الـcontainer وبيفضل سليم
   لما سوكت واتساب يموت. الخروج عشان واتساب بيقتل قناة كانت شغالة.

   السلوك:
   - محاولة واحدة شغالة في أي وقت (single-flight).
   - تباعد متزايد: 2s، 5s، 10s، 20s، 30s، 45s، وبعدها 60s لكل محاولة (سقف).
   - مفيش خروج خالص: بيفضل يحاول للأبد ويسجل كل محاولة، عشان الانقطاع الطويل
     يبان في اللوج كسلسلة محاولات مش كـcontainer ميت.
   - كل المحاولات async وبتستخدم timers، فمابتوقفش معالجة تليجرام ولا أي event loop تاني. */

/* ملاحظة مهمة: String('') بيدي Number 0، و0 بيعدي الفلتر، فـparseList كانت بترجع [0]
   لما الـenv مش متظبط — يعني DELAYS_MS=[0] وسلّم الهدوء [0]، فالانتظار كان صفر
   والمحاولات بتتكرر فوراً من غير أي لوج. بنشيل الفراغات قبل التحويل. */
const parseList = (v, d) => {
  const a = String(v ?? '').split(',').map((x) => x.trim()).filter((x) => x !== '').map(Number)
    .filter((n) => Number.isFinite(n) && n >= 0);
  return a.length ? a : d;
};
const DELAYS_MS = parseList(process.env.RECONNECT_DELAYS_MS, [2000, 5000, 10000, 20000, 30000, 45000]);
const CAP_MS = Number(process.env.RECONNECT_CAP_MS) || 60000;
const CONNECT_WAIT_MS = Number(process.env.RECONNECT_CONNECT_WAIT_MS) || 20000;
/* أقل مدة بين أي محاولتين، حتى لو الاتصال قفل تاني بعد ثانية.
   من غيرها كل close بيبدأ حلقة جديدة من n=1 فالتباعد مايتطبقش أبداً. */
const MIN_GAP_MS = process.env.RECONNECT_MIN_GAP_MS === undefined ? 60000 : Number(process.env.RECONNECT_MIN_GAP_MS);
let lastAttemptAt = 0;
/* لو الاتصال الجديد عمره ثواني وواتساب قفله (405)، فإعادة المحاولة كل 60 ثانية بتخلّي
   واتساب يرفض كل محاولة (نفس اللي حصل 08:16). كل فشل متكرر بيضاعف الفاصل لحد 10 دقايق
   عشان واتساب يفضّي الجلسة القديمة. */
const SHORT_LIVED_MS = process.env.RECONNECT_SHORT_LIVED_MS === undefined ? 90000 : Number(process.env.RECONNECT_SHORT_LIVED_MS);
const MAX_BACKOFF_MS = Number(process.env.RECONNECT_MAX_BACKOFF_MS) || 600000;
/* 405 = واتساب رافض الاتصال. أول محاولة بعد 5 دقايق مش 60 ثانية، عشان الحلقة ماتبدأش من الأصل. */
const BACKOFF_405_MS = Number(process.env.RECONNECT_405_BASE_MS) || 300000;
/* الهدوء: كل ما واتساب يرفض (405) بنخبط تاني بعد 5 دقايق، فبيفضل يرفض (شوف 09:21→09:53:
   12 رفض في 33 دقيقة ومفيش رسالة واحدة دخلت). كل نجاح عندنا قبل كده جه بعد سكوت طويل
   (24 و89 دقيقة). فبعد 3 رفضات متتالية البوت يسكت 30 دقيقة، وبعدها 60، وبعدها 90،
   محاولة واحدة في كل مرة، والعداد يرجع صفر لما الاتصال يثبت. */
const QUIET_LADDER_MS = parseList(process.env.RECONNECT_QUIET_LADDER_MS, [1800000, 3600000, 5400000]);
const QUIET_AFTER = process.env.RECONNECT_QUIET_AFTER === undefined ? 3 : Number(process.env.RECONNECT_QUIET_AFTER);
/* الاتصال بيثبت لما يفضل مفتوح المدة دي. أقل من كده = واتساب لسه بيرفض، مش نجاح. */
const STABLE_MS = process.env.RECONNECT_STABLE_MS === undefined ? 180000 : Number(process.env.RECONNECT_STABLE_MS);
let lastCloseCode = 0;
/* حالة نهائية: كود زي 401 loggedOut مفيش محاولة بتصلّحه. لما تتحط، كل مسارات
   إعادة الاتصال بتسكت (الحارس، watchdog، حارس السوكت الميت) لحد ما اتصال ينجح
   أو حد يطلب اقتران جديد (clearTerminal). */
let terminalCode = 0;
let shortLived = 0;
let openedAt = 0;
let refusalStreak = 0;
let quietUntil = 0;
let quietMs = 0;

let state = null; /* { running, attempts, startedAt, timer, reason, code } */

export const isReconnecting = () => !!state?.running;

/* بيتفتح بس عند استيراد جلسة جاهزة أو بأمر صريح — الافتراضي مقفول. */
export const setReconnectPaused = (v) => { pauseReconnect = !!v; };

export const setTerminal = (c) => { terminalCode = Number(c) || 0; };
export const isTerminal = () => !!terminalCode;
export const clearTerminal = () => { terminalCode = 0; };
export const terminalCode_ = () => terminalCode;

/* index.js بينده ده على كل connection.update من نوع close، فأي مسار reconnect
   (الحارس، الـwatchdog، حارس السوكت الميت) بيعرف كود الإغلاق الأخير ويستخدم التهدئة الصح. */
export const noteCloseCode = (code) => {
  const n = Number(code);
  if (n) lastCloseCode = n;
};

export const reconnectInfo = () => ({
  running: !!state?.running,
  attempts: state?.attempts ?? 0,
  sinceStartSec: state ? Math.round((Date.now() - state.startedAt) / 1000) : 0,
  reason: state?.reason ?? '',
  code: state?.code ?? '',
  terminal: terminalCode,
  refusalStreak,
  quietMs,
  quietUntil: quietUntil || null,
  quietLeftSec: quietUntil ? Math.max(0, Math.round((quietUntil - Date.now()) / 1000)) : 0,
});

const log = (...a) => console.log('[ERIN-RC]', ...a);

const sleep = (ms) => new Promise((r) => {
  const t = setTimeout(r, ms);
  try { t.unref?.(); } catch {}
});

/* بنستنى لحد ما المكتبة تحط user على السوكيت الجديد (الاتصال بقى فعلي) */
const waitForConnect = async (client, ms) => {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    if (client?.sock?.user) return true;
    await sleep(250);
  }
  return !!client?.sock?.user;
};

const finish = (why) => {
  const s = state;
  state = null;
  if (!s) return;
  log('reconnected', JSON.stringify({
    why,
    attempts: s.attempts,
    tookSec: Math.round((Date.now() - s.startedAt) / 1000),
  }));
};

/* بينداه index.js لما يوصل connection: open — أسرع من انتظار دورة المحاولات */
export const markOpen = () => {
  openedAt = Date.now();
  if (state?.running) finish('open-event');
};

/* إيقاف مؤقت لكل محاولات إعادة الاتصال — بأمر main وقت تجهيز الاقتران، عشان مفيش
   محاولة تفوت في نص الطريق وتحرق الكود. الرجوع لـfalse = "المحاولة النضيفة":
   أي deploy بيعيد تشغيل العملية، وأول اتصال بعد البوت هو اللي بيطلب الكود. */
let pauseReconnect = false;
export const startReconnect = ({ client, reason = '', code = '' } = {}) => {
  if (terminalCode) { log('terminal: not retrying', JSON.stringify({ reason, code, terminal: terminalCode })); return false; }
  if (pauseReconnect) { log('paused', JSON.stringify({ reason, code })); return false; }
  if (!client || typeof client.restart !== 'function') {
    log('cannot reconnect: client.restart missing', JSON.stringify({ reason, code }));
    return false;
  }
  if (state?.running) {
    log('already reconnecting', JSON.stringify(reconnectInfo()));
    return false;
  }
  if (Number(code)) lastCloseCode = Number(code);
  state = { running: true, attempts: 0, startedAt: Date.now(), timer: null, reason, code };
  log('start', JSON.stringify({ reason, code }));

  const step = async () => {
    if (!state?.running) return;
    state.attempts++;
    const n = state.attempts;
    const t0 = Date.now();
    lastAttemptAt = t0;
    log('attempt', JSON.stringify({ n, sinceStartSec: Math.round((Date.now() - state.startedAt) / 1000) }));
    try {
      /* restart(true) = cleanup + start(true) في مكتبة MeowSub 1.0.2 */
      try {
        await client.restart(true);
      } catch (eR) {
        log('restart failed, trying start', JSON.stringify({ err: String(eR?.message || eR).slice(0, 120) }));
        try { await client.start(); } catch (eS) { log('start failed', JSON.stringify({ err: String(eS?.message || eS).slice(0, 120) })); }
      }
      const ok = await waitForConnect(client, CONNECT_WAIT_MS);
      if (ok) {
        /* الاتصال بقى فعلي: نسجل وقته هنا كمان، عشان لو event الـopen متأخر أو مش وصل
           مايتحسبش "اتصال قديم" ويصفّر عدّاد الرفض غلط. */
        if (!openedAt) openedAt = Date.now();
        finish('restart');
        return;
      }
      log('attempt ended without a socket', JSON.stringify({ n, ms: Date.now() - t0 }));
    } catch (e) {
      log('attempt failed', JSON.stringify({ n, ms: Date.now() - t0, err: String(e?.message || e).slice(0, 160) }));
    }
    if (!state?.running) return;
    const wait = Math.min(DELAYS_MS[Math.min(n - 1, DELAYS_MS.length - 1)], CAP_MS);
    log('next attempt in', Math.round(wait / 1000) + 's');
    state.timer = setTimeout(() => { step().catch(() => {}); }, wait);
    try { state.timer.unref?.(); } catch {}
  };

  /* اتصال قصير العمر = واتساب لسه رافض. نضاعف الفاصل بدل ما نضرب كل دقيقة. */
  const hadOpen = !!openedAt;
  const livedMs = hadOpen ? Date.now() - openedAt : Infinity;
  /* وقت الفتح بيتقرأ مرة واحدة ويترجع صفر، وإلا بعد أول فتح في عمر العملية كل إغلاق
     هيتحسب "اتصال قديم" وعدّاد الرفض يتصفّر كل مرة والهدوء مايشتغلش أبداً. */
  openedAt = 0;
  if (livedMs < SHORT_LIVED_MS) shortLived++; else shortLived = 0;
  const closeCode = Number(lastCloseCode) || 0;
  /* الرفض مش دايماً بييجي كـconnection.update بكود 405: في اللوج 10:01:40 و10:02:54
     المكتبة طبعت 405 من غير أي حدث close (closes فضل 0)، فالاعتماد على الكود وحده
     بيخلّي الهدوء مايشتغلش. فكل اتصال بيفتح ويموت في ثواني (أقل من SHORT_LIVED_MS)
     بيتحسب رفض كمان، وهو بالظبط شكل 405. */
  /* اتصال قصير العمر واحد ممكن يكون نت بيقطع، مش رفض — ده يفضل على تباعد MIN_GAP القديم.
     من تاني اتصال قصير ورا بعضه بقى نفس شكل 405: بيفتح وبيموت في ثواني. */
  const shortNow = hadOpen && livedMs < SHORT_LIVED_MS;
  const refused = closeCode === 405 || (shortNow && shortLived >= 2);
  const grow = (base, n) => Math.min(MAX_BACKOFF_MS, base * Math.pow(2, Math.max(0, n - 1)));
  let backoff;
  if (refused) {
    /* مش كل فتحة اتصال تتحسب نجاح: النجاح هو اللي يفضل مفتوح STABLE_MS، ساعتها
       الرفض الجديد يبدأ عدّاد جديد. */
    if (hadOpen && livedMs >= STABLE_MS) refusalStreak = 0;
    refusalStreak++;
    if (QUIET_AFTER > 0 && refusalStreak >= QUIET_AFTER) {
      const idx = Math.min(refusalStreak - QUIET_AFTER, QUIET_LADDER_MS.length - 1);
      backoff = QUIET_LADDER_MS[idx];
    } else if (closeCode === 405) {
      backoff = grow(BACKOFF_405_MS, refusalStreak);
    } else {
      backoff = grow(MIN_GAP_MS, shortLived);
    }
  } else {
    /* مش رفض = عطل تاني، عدّاد الرفض يبدأ من الأول */
    refusalStreak = 0;
    backoff = grow(MIN_GAP_MS, shortLived);
  }
  quietMs = refused && QUIET_AFTER > 0 && refusalStreak >= QUIET_AFTER ? backoff : 0;
  /* أول محاولة بعد tick، وبعد ما نستوفي الفاصل.
     أول محاولة في عمر العملية: صفر للكود العادي، والفاصل الكامل لو 405 (واتساب رافض). */
  const gapWait = lastAttemptAt
    ? Math.max(0, backoff - (Date.now() - lastAttemptAt))
    : (closeCode === 405 ? backoff : 0);
  quietUntil = gapWait > 0 ? Date.now() + gapWait : 0;
  log('decide', JSON.stringify({
    refused, refusalStreak, closeCode, shortLived, hadOpen,
    livedSec: Number.isFinite(livedMs) ? Math.round(livedMs / 1000) : null,
    backoffSec: Math.round(backoff / 1000), holdSec: Math.round(gapWait / 1000),
    quiet: quietMs > 0,
  }));
  if (quietMs) log('quiet', JSON.stringify({ refusalStreak, closeCode, holdSec: Math.round(gapWait / 1000), nextSec: Math.round(backoff / 1000) }));
  else if (gapWait > 0) log('holding', Math.round(gapWait / 1000) + 's before the next attempt', JSON.stringify({ shortLived, refusalStreak, closeCode }));
  const first = setTimeout(() => { step().catch(() => {}); }, gapWait);
  try { first.unref?.(); } catch {}
  return true;
};

/* للاختبارات فقط: نوقف الحلقة من غير لوج */
export const _stop = () => {
  if (state?.timer) clearTimeout(state.timer);
  state = null;
};

/* للاختبارات فقط: نصفّر عدّاد الرفض ووقت الفتح */
export const _reset405 = () => {
  refusalStreak = 0;
  quietUntil = 0;
  quietMs = 0;
  openedAt = 0;
  lastAttemptAt = 0;
  lastCloseCode = 0;
  shortLived = 0;
};

/* حارس السوكت الميت لأي سبب: أي close بكود مش 401/500 (زي 405) مش بيعدي على session_guard،
   فالسوكت بيفضل مقفول لحد دورة الـwatchdog. الحارس ده بيفحص كل 30 ثانية، ولو السوكت مقفول
   أكتر من 60 ثانية وبنقدر نعيد الاتصال، بيعمل reconnect بنفس فاصل الـ60 ثانية. */
const DEAD_POLL_MS = Number(process.env.RECONNECT_DEAD_POLL_MS) || 30000;
const DEAD_AFTER_MS = Number(process.env.RECONNECT_DEAD_AFTER_MS) || 60000;

const sockIsDead = (client) => {
  const s = client?.sock;
  if (!s) return true;
  if (!s.user) return true;
  try { if (s.ws && s.ws.isClosed) return true; } catch {}
  return false;
};

export const startDeadSocketWatch = ({ client, canReconnect = () => true } = {}) => {
  let deadSince = null;
  const tick = () => {
    try {
      if (terminalCode) return;
      if (isReconnecting()) { deadSince = null; return; }
      if (!sockIsDead(client)) { deadSince = null; return; }
      if (!canReconnect()) { deadSince = null; return; }
      if (deadSince === null) { deadSince = Date.now(); return; }
      const deadSec = Math.round((Date.now() - deadSince) / 1000);
      if (Date.now() - deadSince < DEAD_AFTER_MS) return;
      log('socket dead, reconnecting', JSON.stringify({ deadSec, reason: 'dead-socket' }));
      deadSince = null;
      startReconnect({ client, reason: 'dead-socket' });
    } catch (e) { log('dead-socket watch error', String(e?.message || e).slice(0, 120)); }
  };
  const iv = setInterval(tick, DEAD_POLL_MS);
  try { iv.unref?.(); } catch {}
  log('dead-socket watch started', JSON.stringify({ pollSec: Math.round(DEAD_POLL_MS / 1000), deadAfterSec: Math.round(DEAD_AFTER_MS / 1000) }));
  return { tick, stop: () => clearInterval(iv) };
};
