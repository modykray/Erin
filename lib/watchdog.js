/* حارس السوكيت الميت بصمت: ساعات الاتصال بيموت من غير أي close event، والعملية تفضل عايشة
   والـ HTTP يرد، بس مفيش رسايل داخلة ولا لوجات. الحارس بيعمل probe على السيرفر كل 10 دقايق،
   ولو فشل مرتين ورا بعض بيطلع من العملية عشان Railway يقوم البوت من جديد (بحد أقصى 3 في الساعة). */
import fs from 'fs';
import path from 'path';

const DATA_DIR = process.env.DATA_DIR || '/data';
const FILE = DATA_DIR + '/erin_watchdog.json';
const PROBE_MS = Number(process.env.WATCHDOG_PROBE_MS) || 10 * 60 * 1000;
const PROBE_TIMEOUT_MS = Number(process.env.WATCHDOG_TIMEOUT_MS) || 25000;
const RETRY_DELAY_MS = Number(process.env.WATCHDOG_RETRY_MS) || 15000;
const WARMUP_MS = Number(process.env.WATCHDOG_WARMUP_MS) || 60 * 1000;
const MAX_RESTARTS = Number(process.env.WATCHDOG_MAX_RESTARTS) || 3;
const WINDOW_MS = 60 * 60 * 1000;

/* أي رد من السيرفر (حتى لو خطأ زي rate-overlimit) معناه إن الاتصال لسه شغال، فمش بنحسبه موت */
const SERVER_ANSWERED = /rate-overlimit|rate overlimit|too many|forbidden|not-authorized|item-not-found|bad-request|conflict|service-unavailable|internal-server-error|not-acceptable/i;
const DEAD = /timed? ?out|connection closed|connection failure|stream errored|no-sock|ws-closed|socket closed|econnreset|epipe|probe-timeout/i;

const withTimeout = (p, ms) =>
  new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('probe-timeout')), ms);
    Promise.resolve(p).then(
      (v) => { clearTimeout(t); resolve(v); },
      (e) => { clearTimeout(t); reject(e); },
    );
  });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const classify = (e) => {
  const msg = e?.message || String(e);
  if (SERVER_ANSWERED.test(msg)) return { ok: true, note: 'server answered: ' + msg };
  if (DEAD.test(msg)) return { ok: false, error: msg };
  if (e?.output?.statusCode || e?.isBoom) return { ok: true, note: 'server answered: ' + msg };
  return { ok: false, error: msg };
};

/* probe حقيقي: لازم سؤال محتاج رد من واتساب (iq) — مش داتا متخزنة في الميموري.
   groupFetchAllParticipating مش كفاية لأن ميتاداتا الجروبات بتتخزن كاش، فبترد حتى لو السوكيت ميت. */
export const probe = async (conn, timeoutMs = PROBE_TIMEOUT_MS) => {
  const t0 = Date.now();
  if (!conn || !conn.user) return { ok: false, error: 'no-sock' };
  if (conn.ws && conn.ws.isClosed) return { ok: false, error: 'ws-closed' };
  const jid = conn.user.id || conn.user.lid;
  try {
    if (typeof conn.fetchStatus === 'function' && jid) {
      await withTimeout(conn.fetchStatus(jid), timeoutMs);
      return { ok: true, via: 'fetchStatus', ms: Date.now() - t0 };
    }
    if (typeof conn.fetchBlocklist === 'function') {
      await withTimeout(conn.fetchBlocklist(), timeoutMs);
      return { ok: true, via: 'fetchBlocklist', ms: Date.now() - t0 };
    }
    if (typeof conn.onWhatsApp === 'function' && jid) {
      const num = String(jid).split('@')[0].split(':')[0];
      if (num) { await withTimeout(conn.onWhatsApp(num), timeoutMs); return { ok: true, via: 'onWhatsApp', ms: Date.now() - t0 }; }
    }
    return { ok: false, error: 'no-probe-method' };
  } catch (e) {
    return { ...classify(e), ms: Date.now() - t0 };
  }
};

export const budgetOk = (now = Date.now()) => {
  let st = { times: [] };
  try { st = JSON.parse(fs.readFileSync(FILE, 'utf8')) || st; } catch {}
  const times = (Array.isArray(st.times) ? st.times : []).filter((t) => typeof t === 'number' && now - t < WINDOW_MS);
  if (times.length >= MAX_RESTARTS) { console.log('[ERIN-WD] restart budget used', JSON.stringify({ inHour: times.length })); return false; }
  times.push(now);
  try { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE, JSON.stringify({ times })); }
  catch (e) { console.error('[ERIN-ERR] watchdog save', e?.message); }
  return true;
};

/* فحص واحد: لو أول probe فشل بنستنى شوية ونجرب تاني قبل ما نحكم */
export const checkOnce = async (getConn, opts = {}) => {
  const conn = typeof getConn === 'function' ? getConn() : getConn;
  const retryDelay = opts.retryDelayMs ?? RETRY_DELAY_MS;
  const p1 = await probe(conn, opts.timeoutMs);
  console.log('[ERIN-WD] probe', JSON.stringify(p1));
  if (p1.ok) return { healthy: true };
  console.log('[ERIN-WD] probe failed, retrying', JSON.stringify(p1));
  await sleep(retryDelay);
  const conn2 = typeof getConn === 'function' ? getConn() : conn;
  const p2 = await probe(conn2, opts.timeoutMs);
  console.log('[ERIN-WD] probe retry', JSON.stringify(p2));
  if (p2.ok) { console.log('[ERIN-WD] probe recovered on retry'); return { healthy: true }; }
  return { healthy: false, errors: [p1.error, p2.error] };
};

export const startWatchdog = (getConn, opts = {}) => {
  const everyMs = opts.everyMs ?? PROBE_MS;
  const onDead = opts.onDead || (() => {
    if (!budgetOk()) return false;
    console.log('[ERIN-WD] socket looks dead -> exiting so Railway restarts the container');
    const t = setTimeout(() => { try { process.exit(1); } catch {} }, 5000);
    try { t.unref?.(); } catch {}
    return true;
  });
  let running = false;
  const tick = async () => {
    if (running) return;
    if (globalThis.erinWatchdogPaused) return;
    const conn = typeof getConn === 'function' ? getConn() : getConn;
    if (!conn || !conn.user) return; // لسه مش متصل، مفيش حاجة نفحصها
    running = true;
    try {
      const r = await checkOnce(getConn, opts);
      if (!r.healthy) onDead(r);
    } catch (e) { console.error('[ERIN-ERR] watchdog tick', e?.message); }
    finally { running = false; }
  };
  const start = setTimeout(tick, opts.warmupMs ?? WARMUP_MS);
  try { start.unref?.(); } catch {}
  const iv = setInterval(tick, everyMs);
  try { iv.unref?.(); } catch {}
  console.log('[ERIN-WD] watchdog started', JSON.stringify({ everyMin: Math.round(everyMs / 60000), warmupSec: Math.round((opts.warmupMs ?? WARMUP_MS) / 1000), probe: 'fetchStatus' }));
  return { tick, stop: () => clearInterval(iv) };
};
