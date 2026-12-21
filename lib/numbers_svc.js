/* خدمة الأرقام كـprocess ابن جوه نفس الكونتينر.
   الهدف: أي سحب أرقام أو انهيار فيها مايلمسش سوكتات واتساب. بروسيس لوحده،
   ذاكرة لوحدها، ولو مات السوبرفايزر بيرجّعه — والبوت بيفضل زي ما هو.
   البوت بيعرّضها على /lost/<path> بنفس توكنها (x-lost-token)، فالعقد اللي
   Lost بيتكلمه مايتغيرش. */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const PORT = Number(process.env.NUMBERS_PORT || 8791);
const ENTRY = path.join(process.cwd(), 'services', 'numbers', 'server.js');
const log = (t, o) => console.log('[ERIN-NUMSVC] ' + t, o ? JSON.stringify(o) : '');
const err = (t, o) => console.error('[ERIN-ERR] numsvc ' + t, o ? JSON.stringify(o) : '');

const st = {
  child: null, pid: null, startedAt: 0, restarts: 0, lastExit: null,
  lastErr: null, backoffMs: 2000, stopping: false, ready: false,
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

export const info = () => ({
  up: !!st.child && st.child.exitCode === null,
  pid: st.pid,
  restarts: st.restarts,
  upSec: st.startedAt ? Math.round((Date.now() - st.startedAt) / 1000) : null,
  lastExit: st.lastExit,
  lastErr: st.lastErr,
});

function spawnChild() {
  const { apiId, apiHash } = creds();
  const env = {
    ...process.env,
    PORT: String(PORT),
    HOST: '127.0.0.1',
    TG_API_ID: apiId,
    TG_API_HASH: apiHash,
    SESSION_FILE: process.env.NUMBERS_SESSION_FILE || '/data/numbers/tg.session',
    TGSTORE_TOKEN: process.env.NUMBERS_STORE_TOKEN || process.env.TGSTORE_TOKEN || '',
    LOST_TOKEN: process.env.NUMBERS_LOST_TOKEN || '',
    NODE_ENV: 'production',
  };
  let c;
  try {
    c = spawn(process.execPath, [ENTRY], { env, cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    err('spawn-failed', { msg: String(e?.message || e).slice(0, 100) });
    return;
  }
  st.child = c;
  st.pid = c.pid;
  st.startedAt = Date.now();
  log('start', { pid: c.pid, port: PORT, configured: !!(apiId && apiHash), hasToken: !!(process.env.NUMBERS_LOST_TOKEN || '') });

  const pipe = (stream, tag) => {
    let buf = '';
    stream.on('data', (d) => {
      buf += d.toString();
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (line) console.log('[ERIN-NUMSVC:' + tag + '] ' + line.slice(0, 400));
      }
      if (buf.length > 4000) buf = '';
    });
  };
  pipe(c.stdout, 'out');
  pipe(c.stderr, 'err');

  c.on('exit', (code, signal) => {
    st.lastExit = { code, signal, at: Date.now(), upSec: Math.round((Date.now() - st.startedAt) / 1000) };
    st.child = null; st.pid = null; st.ready = false;
    log('exit', st.lastExit);
    if (st.stopping) return;
    st.restarts++;
    const wait = Math.min(st.backoffMs, 60000);
    st.backoffMs = Math.min(st.backoffMs * 2, 60000);
    log('restart-in', { sec: Math.round(wait / 1000), restarts: st.restarts });
    setTimeout(() => { if (!st.stopping) spawnChild(); }, wait).unref?.();
  });
  c.on('error', (e) => { st.lastErr = String(e?.message || e).slice(0, 120); err('child-error', { msg: st.lastErr }); });

  /* علامة الحياة: أول رد /health معناه إن العملية قايمة ومستقبلة */
  const t0 = Date.now();
  const ping = () => {
    if (st.ready || !st.child) return;
    const req = http.request({ host: '127.0.0.1', port: PORT, path: '/health', method: 'GET', timeout: 2000 }, (res) => {
      res.resume();
      st.ready = true;
      st.backoffMs = 2000;
      log('up', { pid: st.pid, ms: Date.now() - t0 });
    });
    req.on('error', () => { if (Date.now() - t0 < 20000 && st.child) setTimeout(ping, 1000).unref?.(); });
    req.on('timeout', () => { try { req.destroy(); } catch {} });
    req.end();
  };
  setTimeout(ping, 800).unref?.();
}

export function start() {
  if (st.child) return false;
  if (!fs.existsSync(ENTRY)) { err('missing-entry', { entry: ENTRY }); return false; }
  try { fs.mkdirSync(path.dirname(process.env.NUMBERS_SESSION_FILE || '/data/numbers/tg.session'), { recursive: true }); } catch {}
  spawnChild();
  return true;
}

export function stop() {
  st.stopping = true;
  try { st.child?.kill('SIGTERM'); } catch {}
}

/* بروكسي: البوت بيبعت الطلب زي ما هو للابن، والتوكن بيتحقق عند الابن نفسه */
export const route = {
  prefix: '/lost',
  handler: async (req, res) => {
    const up = !!st.child && st.child.exitCode === null;
    if (!up) {
      res.writeHead(503, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      return res.end(JSON.stringify({ ok: false, error: 'numbers-service-down' }));
    }
    const chunks = [];
    let size = 0;
    req.on('data', (c) => { size += c.length; if (size <= 2e6) chunks.push(c); });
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
      /* العزل بياخد دقايق (رفع + معالجة + تنزيل)، فبندّي المسار ده وقت أطول */
      const slow = childPath.startsWith('/separate');
      const p = http.request({ host: '127.0.0.1', port: PORT, path: childPath, method: req.method, headers, timeout: slow ? 330000 : 120000 }, (r) => {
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
