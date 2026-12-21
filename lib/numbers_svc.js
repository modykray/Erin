/* خدمة الأرقام كـprocess ابن جوه نفس الكونتينر.
   الهدف: أي سحب أرقام أو انهيار فيها مايلمسش سوكتات واتساب. بروسيس لوحده،
   ذاكرة لوحدها، ولو مات السوبرفايزر بيرجّعه — والبوت بيفضل زي ما هو.
   البوت بيعرّضها على /lost/<path> بنفس توكنها (x-lost-token)، فالعقد اللي
   Lost بيتكلمه مايتغيرش.

   وضع الحسابين (NUMBERS_DUAL_ACCOUNT=1): كل ناحية (site/bot) ليها process لوحده
   وجلسة تيليجرام لوحدها — عميل واحد لكل حساب، ومفيش حساب عليه عميلين.
   التوجيه بالناحية: طلبات البوت (هيدر x-erin-caller: bot أو ?target=bot) بتروح
   لحساب البوت، وأي حاجة تانية بتروح لحساب الموقع. */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const PORT = Number(process.env.NUMBERS_PORT || 8791);
const BOT_PORT = Number(process.env.NUMBERS_BOT_PORT || PORT + 1);
const ENTRY = path.join(process.cwd(), 'services', 'numbers', 'server.js');
const DUAL = String(process.env.NUMBERS_DUAL_ACCOUNT || '') === '1';
const LEGACY_SESSION = process.env.SESSION_FILE || '/data/numbers/tg.session';
const log = (t, o) => console.log('[ERIN-NUMSVC] ' + t, o ? JSON.stringify(o) : '');
const err = (t, o) => console.error('[ERIN-ERR] numsvc ' + t, o ? JSON.stringify(o) : '');

const accountList = () => {
  if (!DUAL) return [{ id: 'single', port: PORT, session: LEGACY_SESSION, caller: '' }];
  return [
    { id: 'site', port: PORT, session: String(process.env.NUMBERS_SESSION_SITE || LEGACY_SESSION), caller: 'site' },
    { id: 'bot', port: BOT_PORT, session: String(process.env.NUMBERS_SESSION_BOT || '/data/numbers/bot.session'), caller: 'bot' },
  ];
};

/* حالة كل حساب لوحده */
const states = new Map();
const stateOf = (id) => {
  if (!states.has(id)) states.set(id, { id, child: null, pid: null, startedAt: 0, restarts: 0, lastExit: null, lastErr: null, backoffMs: 2000, stopping: false, ready: false });
  return states.get(id);
};

/* الكريدنشالز: env الأول، وبعدها ملف الكريدنشالز اللي البوت نفسه بيستخدمه */
function creds() {
  let apiId = String(process.env.TG_API_ID || '').trim();
  let apiHash = String(process.env.TG_API_HASH || '').trim();
  if ((!apiId || !apiHash) && fs.existsSync('/data/tg_creds.json')) {
    try {
      const j = JSON.parse(fs.readFileSync('/data/tg_creds.json', 'utf8'));
      apiId = apiId || String(j.api_id || '');
      apiHash = apiHash || String(j.api_hash || '');
    } catch (e) { err('creds-file', String(e?.message || e).slice(0, 80)); }
  }
  return { apiId, apiHash };
}

const accountInfo = (st) => ({
  up: !!st.child && st.child.exitCode === null,
  pid: st.pid,
  restarts: st.restarts,
  upSec: st.startedAt ? Math.round((Date.now() - st.startedAt) / 1000) : null,
  lastExit: st.lastExit,
  lastErr: st.lastErr,
});

export const info = () => {
  const per = {};
  for (const a of accountList()) per[a.id] = accountInfo(stateOf(a.id));
  const list = Object.values(per);
  const first = per.site || per.single || list[0] || {};
  return {
    ...first,
    up: list.length > 0 && list.every((x) => x.up),
    dual: DUAL,
    accounts: per,
  };
};

function spawnAccount(cfg) {
  const st = stateOf(cfg.id);
  const { apiId, apiHash } = creds();
  const env = {
    ...process.env,
    PORT: String(cfg.port),
    HOST: '127.0.0.1',
    TG_API_ID: apiId,
    TG_API_HASH: apiHash,
    SESSION_FILE: cfg.session,
    TGSTORE_TOKEN: process.env.NUMBERS_STORE_TOKEN || process.env.TGSTORE_TOKEN || '',
    LOST_TOKEN: process.env.NUMBERS_LOST_TOKEN || '',
    NODE_ENV: 'production',
  };
  if (cfg.caller) env.NUMBERS_CALLER = cfg.caller;
  else delete env.NUMBERS_CALLER;
  let c;
  try {
    c = spawn(process.execPath, [ENTRY], { env, cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    err('spawn-failed', { account: cfg.id, msg: String(e?.message || e).slice(0, 100) });
    return;
  }
  st.child = c;
  st.pid = c.pid;
  st.startedAt = Date.now();
  log('start', { account: cfg.id, pid: c.pid, port: cfg.port, session: cfg.session, configured: !!(apiId && apiHash), hasToken: !!(process.env.NUMBERS_LOST_TOKEN || '') });

  const pipe = (stream, tag) => {
    let buf = '';
    stream.on('data', (d) => {
      buf += d.toString();
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (line) console.log('[ERIN-NUMSVC:' + cfg.id + ':' + tag + '] ' + line.slice(0, 400));
      }
      if (buf.length > 4000) buf = '';
    });
  };
  pipe(c.stdout, 'out');
  pipe(c.stderr, 'err');

  c.on('exit', (code, signal) => {
    st.lastExit = { code, signal, at: Date.now(), upSec: Math.round((Date.now() - st.startedAt) / 1000) };
    st.child = null; st.pid = null; st.ready = false;
    log('exit', { account: cfg.id, ...st.lastExit });
    if (st.stopping) return;
    st.restarts++;
    const wait = Math.min(st.backoffMs, 60000);
    st.backoffMs = Math.min(st.backoffMs * 2, 60000);
    log('restart-in', { account: cfg.id, sec: Math.round(wait / 1000), restarts: st.restarts });
    setTimeout(() => { if (!st.stopping) spawnAccount(cfg); }, wait).unref?.();
  });
  c.on('error', (e) => { st.lastErr = String(e?.message || e).slice(0, 120); err('child-error', { account: cfg.id, msg: st.lastErr }); });

  /* علامة الحياة: أول رد /health معناه إن العملية قايمة ومستقبلة */
  const t0 = Date.now();
  const ping = () => {
    if (st.ready || !st.child) return;
    const req = http.request({ host: '127.0.0.1', port: cfg.port, path: '/health', method: 'GET', timeout: 2000 }, (res) => {
      res.resume();
      st.ready = true;
      st.backoffMs = 2000;
      log('up', { account: cfg.id, pid: st.pid, ms: Date.now() - t0 });
    });
    req.on('error', () => { if (Date.now() - t0 < 20000 && st.child) setTimeout(ping, 1000).unref?.(); });
    req.on('timeout', () => { try { req.destroy(); } catch {} });
    req.end();
  };
  setTimeout(ping, 800).unref?.();
}

export function start() {
  if (!fs.existsSync(ENTRY)) { err('missing-entry', { entry: ENTRY }); return false; }
  let started = false;
  for (const cfg of accountList()) {
    const st = stateOf(cfg.id);
    if (st.child) continue;
    try { fs.mkdirSync(path.dirname(cfg.session), { recursive: true }); } catch {}
    spawnAccount(cfg);
    started = true;
  }
  return started;
}

export function stop() {
  for (const st of states.values()) {
    st.stopping = true;
    try { st.child?.kill('SIGTERM'); } catch {}
  }
}

/* بروكسي: البوت بيبعت الطلب زي ما هو للابن، والتوكن بيتحقق عند الابن نفسه.
   في وضع الحسابين بنختار الابن حسب الناحية. */
const wantsBot = (req) => {
  const h = String(req.headers['x-erin-caller'] || '').toLowerCase();
  if (h === 'bot') return true;
  if (h === 'site') return false;
  try {
    const u = new URL(req.url || '/', 'http://x');
    const t = String(u.searchParams.get('target') || u.searchParams.get('caller') || '').toLowerCase();
    return t === 'bot';
  } catch { return false; }
};

export const route = {
  prefix: '/lost',
  handler: async (req, res) => {
    const list = accountList();
    const target = DUAL ? (wantsBot(req) ? list.find((a) => a.id === 'bot') : list.find((a) => a.id === 'site')) : list[0];
    const st = stateOf(target ? target.id : 'single');
    const port = target ? target.port : PORT;
    const up = !!st.child && st.child.exitCode === null;
    if (!up) {
      res.writeHead(503, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      return res.end(JSON.stringify({ ok: false, error: 'numbers-service-down', account: target ? target.id : 'single' }));
    }
    const chunks = [];
    let size = 0;
    req.on('data', (c) => { size += c.length; if (size <= 40 * 1024 * 1024) chunks.push(c); });
    req.on('end', () => {
      const body = Buffer.concat(chunks);
      const headers = {};
      for (const [k, v] of Object.entries(req.headers)) {
        if (['host', 'connection', 'content-length', 'transfer-encoding'].includes(k.toLowerCase())) continue;
        headers[k] = v;
      }
      /* توكن الأدمن بتاع البوت يعدّي كمان: بيتحوّل لتوكن الخدمة عند التمرير،
         فالتوكن بتاع اللوست مايظهرش في أي مكان بره الخدمة. */
      const adminTok = String(process.env.ERIN_ADMIN_TOKEN || '');
      if (adminTok && String(req.headers['x-erin-token'] || '') === adminTok) {
        const secret = String(process.env.NUMBERS_LOST_TOKEN || '');
        /* افتراضيًا طلبات الأدمن بتعدّي بناحية الموقع (Lost)، ولو حدد
           x-erin-caller: bot بنعدّي بتوكن البوت المشتق عشان نقدر نجرّب مسار
           البوت من بره من غير ما نفتح عميل تيليجرام تاني. */
        const wantBot = String(req.headers['x-erin-caller'] || '').toLowerCase() === 'bot';
        headers['x-lost-token'] = wantBot && secret
          ? createHash('sha256').update(secret + '|caller|bot').digest('hex').slice(0, 32)
          : secret;
        delete headers['x-erin-caller'];
      }
      if (body.length) headers['content-length'] = String(body.length);
      /* البادئة بتتشال قبل ما الطلب يوصل للابن: الابن شايف /health مش /lost/health */
      const childPath = String(req.url || '/').replace(/^\/lost(?=\/|$)/, '') || '/';
      const slow = childPath.startsWith('/separate');
      const p = http.request({ host: '127.0.0.1', port, path: childPath, method: req.method, headers, timeout: slow ? 330000 : 120000 }, (r) => {
        const out = {};
        for (const [k, v] of Object.entries(r.headers)) if (!['connection', 'transfer-encoding'].includes(k.toLowerCase())) out[k] = v;
        res.writeHead(r.statusCode || 502, out);
        r.pipe(res);
      });
      p.on('error', (e) => {
        err('proxy', { msg: String(e?.message || e).slice(0, 80) });
        try { res.writeHead(502, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify({ ok: false, error: 'numbers-service-unreachable' })); } catch {}
      });
      p.on('timeout', () => { try { p.destroy(new Error('proxy-timeout')); } catch {} });
      if (body.length) p.write(body);
      p.end();
    });
    req.on('error', () => { try { res.writeHead(400); res.end(); } catch {} });
  },
};
