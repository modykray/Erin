/* Lost numbers service: token-protected HTTP API over its own Telegram session.
   خدمة واحدة بيستخدمها اتنين: موقع Lost والبوت. الفصل بينهم بالتوكن مش بالاسم:
   توكن الموقع = LOST_TOKEN، وتوكن البوت = مشتق منه (SHA-256) ومحدش بيحفظه في
   مكان تالت. كل طلب بيتحول لناحية (site/bot)، والوظايف والأكواد والترافيك
   بتتسجل باسم الناحية دي — فمفيش سحب أو كود أو نسبة بيتلخبط بينهم. */
import http from 'node:http';
import { createHash, timingSafeEqual } from 'node:crypto';
import * as tg from './tg.js';
import * as owners from './owners.js';

const PORT = Number(process.env.PORT || 8791);
const TOKEN = String(process.env.LOST_TOKEN || '');
const BOT_TOKEN = TOKEN ? createHash('sha256').update(TOKEN + '|caller|bot').digest('hex').slice(0, 32) : '';
const log = tg.log;

const jobs = new Map();          // id -> { id, caller, service, country, at, numbers, code, error }
const breaker = { fails: 0, until: 0, lastErr: '' };

const json = (res, code, obj) => {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
};
const readBody = (req, limit = 1e6) => new Promise((resolve) => {
  let b = '';
  req.on('data', (c) => { b += c; if (b.length > limit) req.destroy(); });
  req.on('end', () => { try { resolve(JSON.parse(b || '{}')); } catch (e) { resolve({}); } });
});
const same = (a, b) => {
  const x = Buffer.from(String(a || ''));
  const y = Buffer.from(String(b || ''));
  return x.length === y.length && timingSafeEqual(x, y);
};
/* في وضع الحسابين كل child بيخدم ناحية واحدة بس: NUMBERS_CALLER بيقول هو مين،
   وأي توكن صالح بيتقبل (التوكن بيأكد إن الطلب من جوه البوت، مش بيحدد الناحية). */
const FIXED_CALLER = ['site', 'bot'].includes(String(process.env.NUMBERS_CALLER || '')) ? String(process.env.NUMBERS_CALLER) : null;
const tokenOk = (t) => !!t && ((TOKEN && same(t, TOKEN)) || (BOT_TOKEN && same(t, BOT_TOKEN)));
/* مين اللي بيكلم: توكن البوت المشتق ولا توكن الموقع. مفيش تخمين ومفيش افتراضي. */
const callerOf = (req) => {
  const t = String(req.headers['x-lost-token'] || '');
  if (!t) return null;
  if (FIXED_CALLER) return tokenOk(t) ? FIXED_CALLER : null;
  if (BOT_TOKEN && same(t, BOT_TOKEN)) return 'bot';
  if (TOKEN && same(t, TOKEN)) return 'site';
  return null;
};
/* حساب تسجيل الدخول: bot ولا site (من غير target = الحساب القديم) */
const loginTarget = (url) => {
  const t = String(url.searchParams.get('target') || '').toLowerCase();
  return ['bot', 'site'].includes(t) ? t : null;
};
const apiBuckets = new Map();     // مسار -> أوقات النداءات (حد ٦٠/دقيقة)
const apiReqLog = new Map();      // مسار -> أوقات طلبات الأرقام (سقف بالساعة)
const API_TTL_MS = Number(process.env.ERIN_SITE_REQUEST_TTL_MS || 20 * 60 * 1000);
const newId = () => Math.random().toString(36).slice(2, 12) + Date.now().toString(36).slice(-4);

/* الكود بييجي من البانل بعد ما الرقم يتسلم: بنربطه بالطلب اللي فيه نفس الرقم،
   والطلب ده نفسه مسجل باسم ناحية واحدة بس. */
const digits = (v) => String(v || '').replace(/\D/g, '');
try {
  tg.onCode(({ number, code, caller }) => {
    const key = digits(number);
    if (!key) return;
    for (const [, j] of jobs) {
      if (!j || !Array.isArray(j.numbers)) continue;
      if (!j.numbers.some((n) => digits(n && n.number) === key)) continue;
      if (caller && j.caller && caller !== j.caller) continue; /* كود ناحية تانية */
      j.code = String(code || '');
    }
  });
} catch (e) { log('on-code', String(e && e.message || e).slice(0, 80)); }

function prune() {
  const cut = Date.now() - 30 * 60 * 1000;
  for (const [k, v] of jobs) if (v.at < cut) jobs.delete(k);
}

function breakerOpen() { return breaker.until > Date.now(); }
function noteFail(msg) {
  breaker.fails += 1;
  breaker.lastErr = String(msg || '').slice(0, 120);
  if (breaker.fails >= 3) { breaker.until = Date.now() + 3 * 60 * 1000; breaker.fails = 0; log('breaker-open', breaker.lastErr); }
}
function noteOk() { breaker.fails = 0; }

/* البانل بيتكلم محادثة واحدة: سحبين في نفس الوقت بيلخبطوا بعض. بنصطف عليهم
   بالترتيب، وكل سحب بيفضل باسم صاحبه. */
let pullChain = Promise.resolve();
const queuePull = (fn) => { const p = pullChain.then(fn, fn); pullChain = p.catch(() => {}); return p; };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;

  if (p === '/health') {
    return json(res, 200, {
      ok: true,
      ...tg.status(),
      caller: FIXED_CALLER || null,
      dual: !!FIXED_CALLER,
      callers: { site: !!TOKEN, bot: !!BOT_TOKEN },
      jobs: { site: [...jobs.values()].filter((j) => j.caller === 'site').length, bot: [...jobs.values()].filter((j) => j.caller === 'bot').length },
      breaker: { open: breakerOpen(), until: breaker.until, lastErr: breaker.lastErr },
    });
  }

  /* /api/v1 بيتحقق بنفسه من التوكن (Bearer + بصمة SHA-256)، فالبوابة القديمة
     (x-lost-token) متطبّقش عليه — وإلا أي نداء من الموقع بيترفض قبل ما يوصل. */
  const isSiteApi = String(p).startsWith('/api/v1/');
  const caller = isSiteApi ? 'site' : callerOf(req);
  if (!caller) return json(res, 401, { ok: false, error: 'unauthorized' });

  try {
    if (p === '/callers') {
      prune();
      const per = { site: 0, bot: 0 };
      for (const j of jobs.values()) per[j.caller] = (per[j.caller] || 0) + 1;
      return json(res, 200, { ok: true, you: caller, owners: owners.stats(), jobs: per });
    }
    if (p === '/login/start' && req.method === 'POST') {
      /* تسجيل الدخول بيتسمح للناحية اللي الـchild بيخدمها، وبيتقبل من توكن الأدمن */
      if (!FIXED_CALLER && caller !== 'bot') return json(res, 403, { ok: false, error: 'bot-only' });
      const b = await readBody(req);
      const target = loginTarget(url);
      const out = await tg.loginStart(String(b.phone || '').trim(), target);
      log('login-start', `caller=${caller} target=${target || 'legacy'} phone=…${String(b.phone || '').slice(-3)}`);
      return json(res, 200, { ok: true, pending: true, target: target || 'legacy', ...(out && out.note ? { note: out.note } : {}) });
    }
    if (p === '/login/code' && req.method === 'POST') {
      if (!FIXED_CALLER && caller !== 'bot') return json(res, 403, { ok: false, error: 'bot-only' });
      const b = await readBody(req);
      const ok = tg.loginCode(b.code, loginTarget(url));
      return json(res, ok ? 200 : 409, { ok, accepted: ok });
    }
    if (p === '/login/password' && req.method === 'POST') {
      if (!FIXED_CALLER && caller !== 'bot') return json(res, 403, { ok: false, error: 'bot-only' });
      const b = await readBody(req);
      const ok = tg.loginPassword(b.password, loginTarget(url));
      return json(res, ok ? 200 : 409, { ok, accepted: ok });
    }
    if (p === '/countries') {
      const svc = String(url.searchParams.get('service') || '');
      if (url.searchParams.get('fresh') === '1') tg.forgetCountries(svc);
      const countries = await tg.countriesFor(svc);
      return json(res, 200, { ok: true, countries });
    }
    if (p === '/codes') {
      const since = Number(url.searchParams.get('since') || 0) || 0;
      return json(res, 200, { ok: true, caller, codes: tg.recentCodes(since, caller) });
    }
    if (p === '/code') {
      const number = String(url.searchParams.get('number') || '');
      const code = tg.codeFor(number, caller);
      if (code) return json(res, 200, { ok: true, code });
      const owner = owners.ownerOf(number);
      if (owner && owner !== caller) return json(res, 200, { ok: false, error: 'not-yours' });
      return json(res, 200, { ok: true, pending: true });
    }
    if (p === '/traffic-events') {
      const asked = String(url.searchParams.get('caller') || '').trim();
      const scope = caller === 'bot' && asked === 'all' ? 'all' : caller;
      return json(res, 200, tg.trafficSnapshot(scope));
    }
    if (p === '/working-countries') {
      const svc = String(url.searchParams.get('service') || '').trim();
      if (svc) {
        const fresh = url.searchParams.get('fresh') === '1';
        return json(res, 200, await tg.channelTraffic({ service: svc, fresh }));
      }
      const asked = String(url.searchParams.get('caller') || '').trim();
      /* الإجمالي بتاع الاتنين للبوت بس (تشخيص)، والموقع بيشوف نفسه دايمًا */
      const scope = caller === 'bot' && asked === 'all' ? 'all' : caller;
      return json(res, 200, tg.workingCountries(scope));
    }
    if (p === '/separate' && req.method === 'POST') {
      /* .عزل: الملف بيوصل base64 (سقف ٣٠ ميجا بايت ≈ ٢٢ ميجا ملف) والناتج ملفين
         غنا/موسيقى base64. الشغل كله على جلسة الخدمة — البوت مش بيفتح عميل. */
      const b = await readBody(req, 30 * 1024 * 1024);
      const data = String(b.data || '');
      if (!data) return json(res, 400, { ok: false, error: 'file-required' });
      let buffer = null;
      try { buffer = Buffer.from(data, 'base64'); } catch (e) { buffer = null; }
      if (!buffer || !buffer.length) return json(res, 400, { ok: false, error: 'bad-file' });
      const out = await tg.separate({
        bot: String(b.bot || process.env.ERIN_SEP_BOT || 'ddddddcdS79970ke_bot').slice(0, 60),
        buffer,
        filename: String(b.filename || 'audio.wav').slice(0, 120),
        mime: String(b.mime || 'audio/wav').slice(0, 80),
        timeoutMs: Math.min(300000, Math.max(30000, Number(b.timeoutMs || 240000))),
      });
      log('separate', `caller=${caller} ok=${out.ok} reason=${out.reason} files=${(out.files || []).length} ${Math.round((out.tookMs || 0) / 1000)}s`);
      return json(res, 200, {
        ok: out.ok,
        reason: out.reason,
        caller,
        tookMs: out.tookMs,
        texts: out.texts || [],
        files: (out.files || []).map((f) => ({ name: f.name || '', type: f.type || '', mime: f.mime || '', size: f.size || 0, bytes: f.bytes || 0, data: f.buffer ? f.buffer.toString('base64') : null, error: f.error || null })),
      });
    }
    if (p === '/audit') {
      const target = loginTarget(url);
      if (!target) return json(res, 400, { ok: false, error: 'target-required' });
      const out = await tg.auditAccount(target);
      return json(res, 200, out);
    }
    if (p === '/cleanup' && req.method === 'POST') {
      const target = loginTarget(url);
      if (!target) return json(res, 400, { ok: false, error: 'target-required' });
      const b = await readBody(req);
      const out = await tg.cleanupAccount(target, { dry: b.dry !== false, confirm: String(b.confirm || '') });
      return json(res, 200, out);
    }
    if (p === '/panel-map') {
      /* خريطة خدمات البانل (service:<n> → خدمة). GET بيقرا، POST بيشغّل
         الاكتشاف، و POST {set:{...}} بيحط الخريطة بإيد لما الاكتشاف ميعرفش. */
      if (req.method === 'POST') {
        const b = await readBody(req);
        if (b && b.set) return json(res, 200, { ok: true, map: tg.setPanelMap(b.set) });
        return json(res, 200, { ok: true, ...(await tg.discoverPanelMap({ force: b.force === true })) });
      }
      return json(res, 200, { ok: true, ...tg.panelMapState() });
    }
    if (p === '/panel-dm') {
      const n = Number(url.searchParams.get('n') || 15) || 15;
      const chat = String(url.searchParams.get('chat') || '').trim() || null;
      return json(res, 200, { ok: true, chat, msgs: await tg.panelMessages(n, chat) });
    }
    if (p === '/dialogs') {
      const n = Number(url.searchParams.get('n') || 40) || 40;
      return json(res, 200, { ok: true, dialogs: await tg.dialogs(n) });
    }
    if (p === '/channel-discover') {
      /* اكتشاف قنوات الأكواد: GET بيشغّله دلوقتي، والباقي بيتشغّل لوحده كل ساعة. */
      const out = await tg.discoverCodeChannels({
        limit: Number(url.searchParams.get('limit') || 0) || undefined,
        minHits: Number(url.searchParams.get('minHits') || 0) || undefined,
      });
      return json(res, 200, out);
    }
    if (p === '/panel-probe' && req.method === 'POST') {
      const b = await readBody(req);
      const ids = Array.isArray(b && b.ids) ? b.ids.map(String) : [];
      return json(res, 200, { ok: true, ...(await tg.probePanelDeep({ ids, historyLimit: Number(b && b.historyLimit) || 20 })) });
    }
    if (p === '/panel-check' && req.method === 'POST') {
      const target = loginTarget(url);
      if (!target) return json(res, 400, { ok: false, error: 'target-required' });
      const b = await readBody(req);
      const out = await tg.panelCheck(target, { join: b.join === true });
      return json(res, 200, out);
    }
    if (p === '/whoami') {
      const target = loginTarget(url);
      if (!target) return json(res, 400, { ok: false, error: 'target-required' });
      return json(res, 200, await tg.whoami(target));
    }
    if (p === '/phone-check') {
      const target = loginTarget(url);
      if (!target) return json(res, 400, { ok: false, error: 'target-required' });
      const b = await readBody(req);
      return json(res, 200, await tg.phoneCheck(target, b.phone || url.searchParams.get('phone') || ''));
    }
    if (p === '/services') {
      const data = await tg.listPanel();
      noteOk();
      return json(res, 200, { ok: true, ...data });
    }
    if (p === '/number' && req.method === 'POST') {
      if (breakerOpen()) return json(res, 200, { ok: false, error: 'panel-paused' });
      const b = await readBody(req);
      const service = String(b.service || '').slice(0, 40);
      const country = String(b.country || '').slice(0, 40);
      if (!service || !country) return json(res, 400, { ok: false, error: 'service-and-country-required' });
      const id = newId();
      jobs.set(id, { id, caller, service, country, at: Date.now(), numbers: null, error: null });
      queuePull(() => pullInto(id)).catch(() => {});
      return json(res, 200, { ok: true, id, caller, pending: true, retryAfterSec: 3 });
    }
    if (p === '/number/result') {
      prune();
      const id = String(url.searchParams.get('id') || '');
      const j = jobs.get(id);
      if (!j) return json(res, 200, { ok: false, error: 'unknown-id', id });
      if (j.caller !== caller) return json(res, 200, { ok: false, error: 'not-yours', id });
      if (j.error) return json(res, 200, { ok: false, error: j.error, id });
      if (j.numbers) return json(res, 200, { ok: true, id, numbers: j.numbers });
      return json(res, 200, { ok: true, pending: true, id, retryAfterSec: 3 });
    }
    if (p === '/number/code') {
      const id = String(url.searchParams.get('id') || '');
      const j = jobs.get(id);
      if (!j) return json(res, 200, { ok: false, error: 'unknown-id', id });
      if (j.caller !== caller) return json(res, 200, { ok: false, error: 'not-yours', id });
      if (!j.code && Array.isArray(j.numbers) && j.numbers.length) {
        const hit = await tg.pullCode(j.numbers[0].number, caller);
        if (hit && hit.code) j.code = String(hit.code);
      }
      if (j.code) return json(res, 200, { ok: true, id, code: j.code });
      return json(res, 200, { ok: true, pending: true, id });
    }
    /* تشخيص مقارنة التوكن: بنطلّع بصمة اللي جاي جنب بصمة الـenv.
       بصمة مش سر — التوكن نفسه مبيتطبعش ولا بيترجع. */
    if (p === '/api-debug') {
      const raw = String(url.searchParams.get('token') || '');
      const want = String(process.env.ERIN_SITE_TOKEN_SHA256 || '');
      const got = raw ? createHash('sha256').update(raw).digest('hex') : '';
      return json(res, 200, {
        ok: true,
        envName: 'ERIN_SITE_TOKEN_SHA256',
        envPresent: !!want,
        envLen: want.length,
        envValue: want,
        gotLen: got.length,
        gotValue: got,
        match: !!want && !!got && same(got, want.trim().toLowerCase()),
        sanitySha256OfAbc: createHash('sha256').update('abc').digest('hex'),
        build: String(process.env.REV || '').slice(0, 12),
      });
    }
    /* ===== نفس قراءات /api/v1 بس بتوكن الأدمن =====
       للتشخيص: بنقرا الخمس خدمات بالظبط زي ما الموقع بيقرا، من غير ما نلمس
       توكن الموقع نفسه. الرد بنفس شكل /api/v1. */
    if (p === '/site-check') {
      const API_SERVICES = ['whatsapp_call', 'telegram_call', 'whatsapp', 'telegram', 'facebook'];
      const mapCountries = (list) => (Array.isArray(list) ? list : []).map((c) => ({
        name: String(c.name || c.label || c.title || c.id || '').trim(),
        code: String(c.code || c.id || c.iso || '').trim(),
        available: c.available !== false && c.disabled !== true,
      })).filter((c) => c.name && c.code);
      const out = { at: new Date().toISOString(), countries: {}, working: {} };
      for (const svc of API_SERVICES) {
        try { out.countries[svc] = mapCountries(await tg.countriesFor(svc)); }
        catch (e) { out.countries[svc] = { error: String(e?.message || e).slice(0, 60) }; }
        try {
          const t = await tg.channelTraffic({ service: svc, fresh: true });
          out.working[svc] = {
            kind: (t && t.kind) || 'code',
            window_sec: (t && t.windowSec) || 0,
            countries: (t && Array.isArray(t.countries) ? t.countries : []).map((c) => ({
              name: String(c.label || c.id || ''), code: String(c.id || ''),
              events: Number(c.total) || 0, last_ago_sec: Number(c.lastAgoSec) || 0,
            })),
          };
        } catch (e) { out.working[svc] = { error: String(e?.message || e).slice(0, 60) }; }
      }
      log('site-check', JSON.stringify({ at: out.at }));
      return json(res, 200, { ok: true, ...out });
    }
    /* ===== واجهة موقع LOST (v1) =====
       توكن Bearer من ERIN_SITE_API_TOKEN، حد أقصى للطلبات، وكل نداء بيتسجل
       (وقت، خدمة، نتيجة، وهل رجع رقم). مفيش مفاتيح ولا تخمين في الردود. */
    if (p.startsWith('/api/v1/')) {
      const apiTok = String(process.env.ERIN_SITE_API_TOKEN || '');
      const auth = String(req.headers.authorization || '');
      const bearer = auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : '';
      const apiLog = (extra) => log('lostapi', JSON.stringify({ at: new Date().toISOString(), path: p, ...extra }));
      /* التوكن: الموقع بيولّد توكنه بنفسه ويبعت لنا بصمته بس (SHA-256 hex) في
         ERIN_SITE_TOKEN_SHA256 — فمفيش سر بيمشي بين الأطراف. المقارنة على البصمة
         (مش على التوكن) وبتوقيت ثابت. ومسار LOST_TOKEN القديم شغال كـfallback. */
      const wantHash = String(process.env.ERIN_SITE_TOKEN_SHA256 || '').trim().toLowerCase();
      const gotHash = bearer ? createHash('sha256').update(bearer).digest('hex') : '';
      const hashOk = !!(wantHash && gotHash && same(gotHash, wantHash));
      const apiOk = !!bearer && (hashOk || (apiTok && same(bearer, apiTok)) || (TOKEN && same(bearer, TOKEN)));
      if (!apiOk) {
        /* بنسجل بصمة اللي جاي جنب بصمة الـenv — البصمة مش سر، والتوكن نفسه
           عمره ما بيتسجل ولا بيترجع في أي رد. */
        apiLog({ denied: true, gotHash, wantHash, bearerLen: bearer.length, authHeaderLen: auth.length });
        /* بنرجّع بصمة اللي وصلت (مش التوكن) عشان اللي بيبعت يقدر يقارنها ببصمته
           بنفسه من غير ما يحتاج حد. */
        return json(res, 401, { ok: false, error: 'unauthorized', got_sha256: gotHash, bearer_len: bearer.length, auth_header_len: auth.length });
      }
      const now = Date.now();
      const bucket = apiBuckets.get('api') || [];
      const hits = bucket.filter((t) => now - t < 60000);
      if (hits.length >= 60) { apiLog({ limited: true }); return json(res, 429, { ok: false, error: 'rate-limited', retryAfterSec: 60 }); }
      hits.push(now); apiBuckets.set('api', hits);

      /* الخدمات الخمسة بس — أي مفتاح تاني بيترفض صريح بدل ما يرجع ليستة فاضية
         أو (أسوأ) كل الترافيك. */
      const API_SERVICES = ['whatsapp_call', 'telegram_call', 'whatsapp', 'telegram', 'facebook'];
      const svcKey = (v) => String(v || '').trim().toLowerCase();
      if (p === '/api/v1/countries' && req.method === 'GET') {
        const service = svcKey(url.searchParams.get('service'));
        if (!service) return json(res, 400, { ok: false, error: 'service-required' });
        if (!API_SERVICES.includes(service)) return json(res, 400, { ok: false, error: 'unknown-service', accepted: API_SERVICES });
        const list = await tg.countriesFor(service);
        const rows = (Array.isArray(list) ? list : []).map((c) => ({
          name: String(c.name || c.label || c.title || c.id || '').trim(),
          code: String(c.code || c.id || c.iso || '').trim(),
          available: c.available !== false && c.disabled !== true,
        })).filter((c) => c.name && c.code);
        apiLog({ service, result: 'countries', count: rows.length });
        return json(res, 200, { ok: true, service, countries: rows });
      }
      if (p === '/api/v1/working' && req.method === 'GET') {
        const service = svcKey(url.searchParams.get('service'));
        if (!service) return json(res, 400, { ok: false, error: 'service-required' });
        if (!API_SERVICES.includes(service)) return json(res, 400, { ok: false, error: 'unknown-service', accepted: API_SERVICES });
        const t = await tg.channelTraffic({ service, fresh: true });
        const rows = (t && Array.isArray(t.countries) ? t.countries : []).map((c) => ({
          name: String(c.label || c.id || ''),
          code: String(c.id || ''),
          events: Number(c.total) || 0,
          last_ago_sec: Number(c.lastAgoSec) || 0,
        }));
        apiLog({ service, result: 'working', count: rows.length });
        return json(res, 200, { ok: true, service, kind: (t && t.kind) || 'code', window_sec: (t && t.windowSec) || 0, countries: rows });
      }
      if (p === '/api/v1/request' && req.method === 'POST') {
        if (breakerOpen()) { apiLog({ result: 'panel-paused' }); return json(res, 200, { ok: false, error: 'panel-paused' }); }
        const hourAgo = Date.now() - 3600000;
        const reqs = (apiReqLog.get('api') || []).filter((t) => t > hourAgo);
        const cap = Number(process.env.ERIN_SITE_REQ_PER_HOUR || 100) || 100;
        if (reqs.length >= cap) { apiLog({ result: 'request-cap' }); return json(res, 429, { ok: false, error: 'request-cap', cap_per_hour: cap }); }
        const b = await readBody(req);
        const service = svcKey(b.service);
        const country = String(b.country || '').trim().toLowerCase().slice(0, 60);
        if (!service || !country) return json(res, 400, { ok: false, error: 'service-and-country-required' });
        if (!API_SERVICES.includes(service)) return json(res, 400, { ok: false, error: 'unknown-service', accepted: API_SERVICES });
        const id = newId();
        jobs.set(id, { id, caller: 'site', service, country, at: Date.now(), numbers: null, error: null });
        queuePull(() => pullInto(id)).catch(() => {});
        reqs.push(Date.now()); apiReqLog.set('api', reqs);
        apiLog({ service, country, result: 'queued', id });
        return json(res, 200, { ok: true, request_id: id, retry_after_sec: 3, expires_at: new Date(Date.now() + API_TTL_MS).toISOString() });
      }
      if (p === '/api/v1/status' && req.method === 'GET') {
        const id = String(url.searchParams.get('request_id') || '');
        const j = jobs.get(id);
        if (!j || j.caller !== 'site') { apiLog({ id, result: 'unknown-id' }); return json(res, 200, { ok: false, error: 'unknown-id' }); }
        /* البانل بيرجّع ٣ أرقام في الطلب الواحد، والكود بيوصل على واحد منهم بالظبط.
           فبنرجّع التلاتة، ولكل رقم كوده (أو null) — مش رقم واحد وكود معلّق. */
        const nums = Array.isArray(j.numbers) ? j.numbers.map((n) => String((n && n.number) || '')).filter(Boolean) : [];
        const entries = [];
        for (const num of nums) {
          let code = null;
          try { const hit = await tg.pullCode(num, 'site'); if (hit && hit.code) code = String(hit.code); } catch {}
          entries.push({ number: num, code });
        }
        const withCode = entries.find((e) => e.code) || null;
        if (withCode) j.code = withCode.code;
        const state = j.error ? 'failed' : (withCode ? 'code' : (entries.length ? 'number' : 'pending'));
        const body = {
          ok: true,
          request_id: id,
          state,
          numbers: entries,
          number: entries[0] ? entries[0].number : null,
          code: withCode ? withCode.code : null,
          code_number: withCode ? withCode.number : null,
          error: j.error || null,
          expires_at: new Date(Number(j.at) + API_TTL_MS).toISOString(),
        };
        apiLog({ id, service: j.service, country: j.country, result: state, numbers: entries.length, withCode: withCode ? 'yes' : 'no' });
        return json(res, 200, body);
      }
      return json(res, 404, { ok: false, error: 'not-found' });
    }
    return json(res, 404, { ok: false, error: 'not-found' });
  } catch (e) {
    const msg = String((e && e.message) || e);
    log('error', msg);
    if (msg === 'no-session') return json(res, 503, { ok: false, error: 'login-needed' });
    if (msg === 'missing TG_API_ID / TG_API_HASH') return json(res, 503, { ok: false, error: 'not-configured' });
    if (msg === 'panel-not-ported') return json(res, 501, { ok: false, error: 'panel-not-ported' });
    if (msg === 'caller-required') return json(res, 400, { ok: false, error: 'caller-required' });
    noteFail(msg);
    return json(res, 500, { ok: false, error: 'service-error' });
  }
});

async function pullInto(id) {
  const j = jobs.get(id);
  if (!j) return;
  try {
    const out = await tg.pullNumber(j.service, j.country, j.caller);
    if (out && out.numbers && out.numbers.length) { j.numbers = out.numbers; j.panelId = out.id || ''; noteOk(); }
    else { j.error = (out && out.error) || 'no-numbers'; noteFail(j.error); }
  } catch (e) {
    j.error = String((e && e.message) === 'no-session' ? 'login-needed' : 'fetch-failed');
    noteFail(e && e.message);
  }
  log('pull', `${id} caller=${j.caller} ` + (j.error || 'ok ' + (j.numbers || []).length));
}

server.listen(PORT, () => log('listen', String(PORT)));

/* خريطة خدمات البانل في الخلفية بعد الإقلاع: أول ضغطة على خدمة متستناش
   اكتشاف ٥ أزرار. الفشل هنا مش قاتل — الاكتشاف بيحصل وقت الطلب برضه. */
setTimeout(() => { tg.discoverPanelMap().catch(() => {}); }, 8000);

/* اتصال مبكر: لو فيه سيشن محفوظة بنوصلها فورًا، ولو مفيش بنسكت لحد أول طلب
   (أول طلب هو اللي بيرجّع login-needed). الهوست المجاني بينام، فالفشل هنا مش قاتل. */
tg.connect().then(() => log('boot', 'connected')).catch((e) => log('boot', 'no-session: ' + String(e && e.message || e).slice(0, 60)));
