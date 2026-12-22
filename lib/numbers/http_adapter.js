/* محوّل الأرقام عبر خدمة الأرقام المحلية (child process جوه نفس الكونتينر).
   الهدف اللي اتفق عليه: عميل تيليجرام واحد بس على حساب مودي — بتاع الخدمة.
   البوت مبيفتحش أي عميل تيليجرام للأرقام، وكل حاجة .رقم محتاجها بتيجي من هنا.
   لو الخدمة واقعة أو مش بترد: مفيش أي fallback لعميل تاني — بنقول مش متاحة. */

/* في وضع الحسابين البوت ليه child على بورته (NUMBERS_BOT_PORT)، وطلبات البوت
   بتروح على طول للحساب بتاعه — مش على حساب الموقع. */
const BASE = String(process.env.NUMBERS_BASE || `http://127.0.0.1:${process.env.NUMBERS_BOT_PORT || process.env.NUMBERS_PORT || 8791}`).replace(/\/+$/, '');
/* توكن البوت مشتق من توكن الخدمة: الخدمة بتعرف بيه إن الطلب جاي من البوت
   (site ولا bot)، فسحب البوت وأكواده ونسبه ميتلخبطوش مع بتوع الموقع. */
const SECRET = String(process.env.NUMBERS_LOST_TOKEN || '');
const TOKEN = SECRET ? createHash('sha256').update(SECRET + '|caller|bot').digest('hex').slice(0, 32) : '';
const PROBE_MS = Math.max(2000, Number(process.env.NUMBERS_PROBE_MS || 8000));
const CODE_POLL_MS = Math.max(2000, Number(process.env.NUMBERS_CODE_POLL_MS || 4000));

import { createHash } from 'node:crypto';

const log = (t, o) => console.log('[ERIN-NUMSRC] ' + t, o ? JSON.stringify(o) : '');
const err = (t, o) => console.error('[ERIN-ERR] numsrc ' + t, o ? JSON.stringify(o) : '');

let up = false;
let lastProbeAt = 0;
let lastError = null;
let probeTimer = null;
let codeTimer = null;
let codeSince = Date.now();
const handlers = new Set();
const seen = new Set();

const call = async (path, { method = 'GET', body = null, timeoutMs = 15000 } = {}) => {
  const ctl = new AbortController();
  const t = setTimeout(() => { try { ctl.abort(); } catch {} }, timeoutMs);
  try {
    const r = await fetch(BASE + path, {
      method,
      headers: Object.assign({ 'x-lost-token': TOKEN }, body ? { 'content-type': 'application/json' } : {}),
      body: body ? JSON.stringify(body) : undefined,
      signal: ctl.signal,
    });
    const text = await r.text();
    let j = null;
    try { j = JSON.parse(text); } catch {}
    return { status: r.status, json: j, text };
  } finally { clearTimeout(t); }
};

const probe = async () => {
  lastProbeAt = Date.now();
  if (!TOKEN) {
    if (up) log('state', { up: false, why: 'no-NUMBERS_LOST_TOKEN' });
    up = false;
    lastError = 'no-token';
    return false;
  }
  try {
    const r = await call('/health', { timeoutMs: 5000 });
    let ok = r.status === 200 && !!r.json && r.json.ok === true && r.json.connected === true;
    /* الصحة مش محتاجة توكن، فلو التوكن غلط الخدمة هترفض السحب بعدين والبوت يفضل
       «جاهز» وهو مش قادر. بنسأل مسار محمي كمان ونتأكد إنه شايفنا ناحية bot. */
    let who = null;
    if (ok) {
      try {
        const c = await call('/callers', { timeoutMs: 5000 });
        who = c.json && c.json.you ? String(c.json.you) : null;
        if (c.status !== 200 || who !== 'bot') { ok = false; lastError = c.status === 401 ? 'token-rejected' : 'caller-mismatch'; }
      } catch (e) { ok = false; lastError = 'callers-unreachable'; }
    }
    if (ok !== up) log('state', { up: ok, caller: who, connected: !!(r.json && r.json.connected), configured: !!(r.json && r.json.configured) });
    const cameUp = ok && !up;
    up = ok;
    /* أول ما الخدمة تبقى جاهزة بنوصّل المستمعين اللي اتسجلوا قبل كده */
    if (cameUp) import('./adapter.js').then((m) => { try { m.rewire && m.rewire(); } catch {} }).catch(() => {});
    lastError = ok ? null : (r.json && (r.json.error || (r.json.connected === false ? 'not-connected' : 'not-ready'))) || ('http-' + r.status);
  } catch (e) {
    if (up) log('down', { why: String(e?.message || e).slice(0, 80) });
    up = false;
    lastError = String(e?.message || e).slice(0, 80);
  }
  return up;
};

/* أكواد جديدة من الخدمة: الخدمة بتسجّل اللي وصلها، والبوت بيسحب الفرق كل شوية */
const pollCodes = async () => {
  if (!up) return;
  try {
    const r = await call(`/codes?since=${codeSince}`, { timeoutMs: 8000 });
    if (r.status !== 200 || !r.json || !Array.isArray(r.json.codes)) return;
    for (const c of r.json.codes) {
      const key = `${c.number}:${c.code}:${c.at}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (seen.size > 800) seen.clear();
      codeSince = Math.max(codeSince, Number(c.at) || codeSince);
      for (const h of handlers) { try { h({ number: c.number, code: c.code, serviceId: c.serviceId || null, at: c.at }); } catch (e) { err('handler', { msg: String(e?.message || e).slice(0, 80) }); } }
    }
  } catch {}
};

export const start = () => {
  if (probeTimer) return false;
  probeTimer = setInterval(() => { probe().catch(() => {}); }, PROBE_MS);
  probeTimer.unref?.();
  codeTimer = setInterval(() => { pollCodes().catch(() => {}); }, CODE_POLL_MS);
  codeTimer.unref?.();
  probe().catch(() => {});
  log('start', { base: BASE, caller: 'bot', hasToken: !!TOKEN });
  return true;
};

export const stop = () => {
  try { clearInterval(probeTimer); } catch {}
  try { clearInterval(codeTimer); } catch {}
  probeTimer = null; codeTimer = null;
};

export const status = () => ({ up, caller: 'bot', lastProbeAgoSec: lastProbeAt ? Math.round((Date.now() - lastProbeAt) / 1000) : null, lastError });

const need = () => {
  if (!up) {
    const e = new Error('NUMBERS_SERVICE_DOWN');
    e.code = 'NUMBERS_SERVICE_DOWN';
    e.detail = lastError;
    throw e;
  }
};

export const httpAdapter = {
  name: 'numbers-service',
  /* متزامن عن قصد: العقد في adapter.js بينادي isReady() من غير await */
  isReady: () => up,

  async listServices() {
    need();
    const r = await call('/services', { timeoutMs: 40000 });
    if (r.status !== 200 || !r.json || !r.json.ok) throw new Error('services-failed');
    return (r.json.services || []).map((s) => ({ id: s.id, label: s.label }));
  },

  async listCountries(serviceId) {
    need();
    const q = serviceId ? `?service=${encodeURIComponent(serviceId)}` : '';
    const r = await call('/countries' + q, { timeoutMs: 45000 });
    if (r.status !== 200 || !r.json || !r.json.ok) return [];
    return (r.json.countries || []).map((c) => ({ id: c.id, label: c.label, count: c.count }));
  },

  /* البلاد الشغالة من ترافيك قنوات الأوتو-بوت: الدولة والنسبة من تكرار الأحداث
     الحقيقية، مش من مخزون البانل. الخدمات اللي بتتصل بتقرأ أحداث المكالمات،
     وخدمات الرسايل بتقرأ أحداث الأكواد. */
  async workingCountries(serviceId) {
    need();
    const q = serviceId ? `?service=${encodeURIComponent(serviceId)}` : '';
    const r = await call('/working-countries' + q, { timeoutMs: 30000 });
    if (r.status !== 200 || !r.json || !r.json.ok) return null;
    return r.json;
  },

  async fetchNumbers({ serviceId, countryId }) {
    need();
    const start = await call('/number', { method: 'POST', body: { service: serviceId, country: countryId }, timeoutMs: 20000 });
    if (start.status !== 200 || !start.json || !start.json.ok) {
      const e = new Error(start.json && start.json.error ? String(start.json.error) : 'number-failed');
      e.code = e.message;
      throw e;
    }
    const id = start.json.id;
    /* سقف الانتظار أقل من دقيقة: اللي بعد كده مش بطء، ده عطل — نقول بسرعة
       ونعرض زرار المحاولة بدل دقيقة صامتة. */
    const until = Date.now() + Math.max(20000, Number(process.env.NUMBERS_PULL_MS || 45000));
    while (Date.now() < until) {
      await new Promise((r) => setTimeout(r, 2000));
      const r = await call(`/number/result?id=${encodeURIComponent(id)}`, { timeoutMs: 15000 });
      const j = r.json || {};
      if (j.ok === true && Array.isArray(j.numbers) && j.numbers.length) return { numbers: j.numbers, note: null };
      if (j.ok === false && j.error) {
        const e = new Error(String(j.error));
        e.code = String(j.error);
        throw e;
      }
    }
    throw new Error('pull-timeout');
  },

  async confirmCode({ number }) {
    need();
    const r = await call(`/code?number=${encodeURIComponent(number)}`, { timeoutMs: 10000 });
    if (r.status === 200 && r.json && r.json.ok && r.json.code) return { code: r.json.code, note: null };
    return { code: null, note: null };
  },

  onCode(handler) {
    if (typeof handler !== 'function') return () => {};
    handlers.add(handler);
    return () => { handlers.delete(handler); };
  },

  stop,
};
