/* تسجيل دخول جديد لحساب تيليجرام (بدل الجلسة القديمة اللي بقت ماسكة عند عميل تاني).
   المسار مؤقت ومحمي بمفتاح في env (TG_LOGIN_KEY)، وبيرجع 404 من غيره.
   مفيش أي لوج فيه رقم أو كود أو باسورد — الخطوات بس.
   الخطوات: start(phone) → code(code) → [password(pw)] → بيكتب /data/tg_creds.json ويعيد التوصيل. */
import fs from 'node:fs';
import path from 'node:path';
import { TelegramClient } from '@mtcute/node';
import { MemoryStorage } from '@mtcute/core';

const KEY = () => String(process.env.TG_LOGIN_KEY || '').trim();
const same = (a, b) => {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
};

const credsFile = () => path.join(process.env.ERIN_DATA_DIR || '/data', 'tg_creds.json');
const backupFile = () => path.join(process.env.ERIN_DATA_DIR || '/data', 'tg_creds.old.json');

const LOG = (t, m) => console.log('[ERIN-TGLOGIN]', t, String(m || '').slice(0, 120));

let st = { client: null, phone: '', phoneCodeHash: '', stage: 'idle', startedAt: 0 };

const readCreds = () => {
  try { return JSON.parse(fs.readFileSync(credsFile(), 'utf8')); } catch { return null; }
};

const json = (res, code, obj) => {
  res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(obj));
};

const readBody = (req, limit = 4096) => new Promise((resolve) => {
  let n = 0; const chunks = [];
  req.on('data', (c) => { n += c.length; if (n > limit) { req.destroy(); resolve(''); return; } chunks.push(c); });
  req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
  req.on('error', () => resolve(''));
});

const finish = async () => {
  const session = await st.client.exportSession();
  const prev = readCreds() || {};
  /* الجلسة القديمة بتتحفظ كنسخة احتياطية، ومش بنستخدمها */
  if (prev.session) {
    try { fs.writeFileSync(backupFile(), JSON.stringify({ ...prev, saved_at: new Date().toISOString() }), { mode: 0o600 }); } catch {}
  }
  const next = { api_id: prev.api_id || Number(process.env.TG_API_ID || 0), api_hash: prev.api_hash || String(process.env.TG_API_HASH || ''), session, updated_at: new Date().toISOString() };
  fs.mkdirSync(path.dirname(credsFile()), { recursive: true });
  fs.writeFileSync(credsFile(), JSON.stringify(next), { mode: 0o600 });
  st = { client: null, phone: '', phoneCodeHash: '', stage: 'done', startedAt: st.startedAt };
  LOG('done', JSON.stringify({ sessionLen: session.length, backup: !!prev.session }));
  /* إعادة توصيل محوّل الأرقام بالجلسة الجديدة */
  try {
    const mod = await import('./telegram.js');
    await mod.reconnectTelegramNumbers?.();
  } catch (e) { LOG('reconnect-fail', e?.message); }
  return { ok: true, stage: 'done', session_len: session.length };
};

export const tgLoginRoute = async (req, res) => {
  if (!KEY() || !same(String(req.headers['x-tg-key'] || '').trim(), KEY())) {
    res.writeHead(404, { 'content-type': 'text/plain' });
    return res.end('not found');
  }
  if (String(req.method || '').toUpperCase() !== 'POST') return json(res, 405, { ok: false, error: 'POST only' });
  let body = {};
  try { body = JSON.parse((await readBody(req)) || '{}'); } catch { return json(res, 400, { ok: false, error: 'bad json' }); }
  const action = String(body.action || '').trim();

  try {
    if (action === 'status') return json(res, 200, { ok: true, stage: st.stage, phone_set: !!st.phone, age_s: st.startedAt ? Math.round((Date.now() - st.startedAt) / 1000) : 0 });

    if (action === 'start') {
      const phone = String(body.phone || '').replace(/[^\d+]/g, '');
      if (!/^\+?\d{10,15}$/.test(phone)) return json(res, 400, { ok: false, error: 'bad phone' });
      const creds = readCreds() || {};
      const apiId = Number(process.env.TG_API_ID || creds.api_id || 0);
      const apiHash = String(process.env.TG_API_HASH || creds.api_hash || '');
      if (!apiId || !apiHash) return json(res, 400, { ok: false, error: 'no api id/hash' });
      const c = new TelegramClient({ apiId, apiHash, storage: new MemoryStorage() });
      const sent = await c.sendCode({ phone });
      if (sent && sent.phoneCodeHash) {
        st = { client: c, phone, phoneCodeHash: sent.phoneCodeHash, stage: 'code', startedAt: Date.now() };
        LOG('code-requested', JSON.stringify({ type: sent.type || 'app' }));
        return json(res, 200, { ok: true, stage: 'code', code_type: String(sent.type || 'app') });
      }
      /* رجّع يوزر = الحساب داخل بالفعل على الجلسة دي */
      st = { client: c, phone, phoneCodeHash: '', stage: 'authorized', startedAt: Date.now() };
      return json(res, 200, { ok: true, stage: 'already-authorized' });
    }

    if (action === 'code') {
      if (st.stage !== 'code' || !st.client) return json(res, 409, { ok: false, error: 'no pending code', stage: st.stage });
      const code = String(body.code || '').replace(/\D/g, '');
      if (!code) return json(res, 400, { ok: false, error: 'bad code' });
      try {
        await st.client.signIn({ phone: st.phone, phoneCodeHash: st.phoneCodeHash, phoneCode: code });
      } catch (e) {
        const name = String(e?.name || e?._ || '');
        if (/PASSWORD/i.test(name) || /SESSION_PASSWORD_NEEDED/i.test(String(e?.message || ''))) {
          st.stage = 'password';
          LOG('password-needed', name || 'session-password-needed');
          return json(res, 200, { ok: false, need_password: true, stage: 'password' });
        }
        LOG('code-fail', name || String(e?.message || '').slice(0, 60));
        return json(res, 400, { ok: false, error: name || 'signin failed', stage: st.stage });
      }
      const out = await finish();
      return json(res, 200, out);
    }

    if (action === 'password') {
      if (st.stage !== 'password' || !st.client) return json(res, 409, { ok: false, error: 'no pending password', stage: st.stage });
      const pw = String(body.password || '');
      if (!pw) return json(res, 400, { ok: false, error: 'bad password' });
      try { await st.client.checkPassword({ password: pw }); }
      catch (e) { LOG('password-fail', String(e?.name || e?.message || '').slice(0, 60)); return json(res, 400, { ok: false, error: 'password rejected', stage: st.stage }); }
      const out = await finish();
      return json(res, 200, out);
    }

    return json(res, 400, { ok: false, error: 'unknown action' });
  } catch (e) {
    LOG('fail', String(e?.name || e?.message || '').slice(0, 80));
    return json(res, 500, { ok: false, error: String(e?.name || e?.message || 'error').slice(0, 80) });
  }
};
