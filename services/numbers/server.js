/* Lost numbers service: token-protected HTTP API over its own Telegram session. */
import http from 'node:http';
import * as tg from './tg.js';

const PORT = Number(process.env.PORT || 8791);
const TOKEN = String(process.env.LOST_TOKEN || '');
const log = tg.log;

const jobs = new Map();          // id -> { id, service, country, at, numbers, code, error }
const breaker = { fails: 0, until: 0, lastErr: '' };

const json = (res, code, obj) => {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
};
const readBody = (req) => new Promise((resolve) => {
  let b = '';
  req.on('data', (c) => { b += c; if (b.length > 1e6) req.destroy(); });
  req.on('end', () => { try { resolve(JSON.parse(b || '{}')); } catch (e) { resolve({}); } });
});
const auth = (req) => TOKEN && req.headers['x-lost-token'] === TOKEN;
const newId = () => Math.random().toString(36).slice(2, 12) + Date.now().toString(36).slice(-4);

/* الكود بييجي من البانل بعد ما الرقم يتسلم: بنربطه بالطلب اللي فيه نفس الرقم */
const digits = (v) => String(v || '').replace(/\D/g, '');
try {
  tg.onCode(({ number, code }) => {
    const key = digits(number);
    if (!key) return;
    for (const [, j] of jobs) {
      if (!j || !Array.isArray(j.numbers)) continue;
      if (j.numbers.some((n) => digits(n && n.number) === key)) j.code = String(code || '');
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

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;

  if (p === '/health') return json(res, 200, { ok: true, ...tg.status(), breaker: { open: breakerOpen(), until: breaker.until, lastErr: breaker.lastErr } });

  if (!auth(req)) return json(res, 401, { ok: false, error: 'unauthorized' });

  try {
    if (p === '/login/start' && req.method === 'POST') {
      const b = await readBody(req);
      await tg.loginStart(String(b.phone || '').trim());
      return json(res, 200, { ok: true, pending: true });
    }
    if (p === '/login/code' && req.method === 'POST') {
      const b = await readBody(req);
      const ok = tg.loginCode(b.code);
      return json(res, ok ? 200 : 409, { ok, accepted: ok });
    }
    if (p === '/login/password' && req.method === 'POST') {
      const b = await readBody(req);
      const ok = tg.loginPassword(b.password);
      return json(res, ok ? 200 : 409, { ok, accepted: ok });
    }
    if (p === '/countries') {
      const countries = await tg.countriesFor(String(url.searchParams.get('service') || ''));
      return json(res, 200, { ok: true, countries });
    }
    if (p === '/codes') {
      const since = Number(url.searchParams.get('since') || 0) || 0;
      return json(res, 200, { ok: true, codes: tg.recentCodes(since) });
    }
    if (p === '/code') {
      const number = String(url.searchParams.get('number') || '');
      const code = tg.codeFor(number);
      return json(res, 200, code ? { ok: true, code } : { ok: true, pending: true });
    }
    if (p === '/working-countries') {
      return json(res, 200, tg.workingCountries());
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
      jobs.set(id, { id, service, country, at: Date.now(), numbers: null, error: null });
      pullInto(id).catch(() => {});
      return json(res, 200, { ok: true, id, pending: true, retryAfterSec: 3 });
    }
    if (p === '/number/result') {
      prune();
      const id = String(url.searchParams.get('id') || '');
      const j = jobs.get(id);
      if (!j) return json(res, 200, { ok: false, error: 'unknown-id', id });
      if (j.error) return json(res, 200, { ok: false, error: j.error, id });
      if (j.numbers) return json(res, 200, { ok: true, id, numbers: j.numbers });
      return json(res, 200, { ok: true, pending: true, id, retryAfterSec: 3 });
    }
    if (p === '/number/code') {
      const id = String(url.searchParams.get('id') || '');
      const j = jobs.get(id);
      if (!j) return json(res, 200, { ok: false, error: 'unknown-id', id });
      if (!j.code && Array.isArray(j.numbers) && j.numbers.length) {
        const hit = await tg.pullCode(j.numbers[0].number);
        if (hit && hit.code) j.code = String(hit.code);
      }
      if (j.code) return json(res, 200, { ok: true, id, code: j.code });
      return json(res, 200, { ok: true, pending: true, id });
    }
    return json(res, 404, { ok: false, error: 'not-found' });
  } catch (e) {
    const msg = String((e && e.message) || e);
    log('error', msg);
    if (msg === 'no-session') return json(res, 503, { ok: false, error: 'login-needed' });
    if (msg === 'missing TG_API_ID / TG_API_HASH') return json(res, 503, { ok: false, error: 'not-configured' });
    if (msg === 'panel-not-ported') return json(res, 501, { ok: false, error: 'panel-not-ported' });
    noteFail(msg);
    return json(res, 500, { ok: false, error: 'service-error' });
  }
});

async function pullInto(id) {
  const j = jobs.get(id);
  if (!j) return;
  try {
    const out = await tg.pullNumber(j.service, j.country);
    if (out && out.numbers && out.numbers.length) { j.numbers = out.numbers; j.panelId = out.id || ''; noteOk(); }
    else { j.error = (out && out.error) || 'no-numbers'; noteFail(j.error); }
  } catch (e) {
    j.error = String((e && e.message) === 'no-session' ? 'login-needed' : 'fetch-failed');
    noteFail(e && e.message);
  }
  log('pull', id + ' ' + (j.error || 'ok ' + (j.numbers || []).length));
}

server.listen(PORT, () => log('listen', String(PORT)));

/* اتصال مبكر: لو فيه سيشن محفوظة بنوصلها فورًا، ولو مفيش بنسكت لحد أول طلب
   (أول طلب هو اللي بيرجّع login-needed). الهوست المجاني بينام، فالفشل هنا مش قاتل. */
tg.connect().then(() => log('boot', 'connected')).catch((e) => log('boot', 'no-session: ' + String(e && e.message || e).slice(0, 60)));
