/* فحص بوابة الكابتشا عند سونو من غير أي توليد ومن غير أي كريدت:
   GET /suno-gate بهيدر x-erin-token (ERIN_ADMIN_TOKEN). من غيره 404 زي مسار مش موجود.
   بيرجّع required/captcha_version للحساب الأحدث توكنًا — نفس اللي /api/c/check بيقوله،
   عشان نعرف البوابة مفتوحة ولا مقفولة من غير سكربت ولا ssh. */
import { listAccounts } from './suno_store.js';

const KEY = () => String(process.env.ERIN_ADMIN_TOKEN || '').trim();

const headersFor = (acc) => {
  const tok = String(acc.token || '');
  let did = String(acc.deviceId || '');
  try {
    const p = JSON.parse(Buffer.from(tok.split('.')[1] || '', 'base64').toString('utf8'));
    if (p['suno/did']) did = String(p['suno/did']);
  } catch {}
  const btok = JSON.stringify({ token: Buffer.from(JSON.stringify({ timestamp: Date.now() }), 'utf8').toString('base64') });
  const h = {
    'Content-Type': 'application/json',
    authorization: 'Bearer ' + tok,
    'browser-token': btok,
    'accept-language': 'en-US',
    accept: '*/*',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    Origin: 'https://suno.com',
    Referer: 'https://suno.com/',
    Cookie: '__session=' + tok + (did ? '; suno_device_id=' + did : ''),
  };
  if (did) h['device-id'] = did;
  return h;
};

export const sunoGateProbe = async ({ fetchImpl = fetch } = {}) => {
  const accs = listAccounts();
  if (!accs.length) return { ok: false, why: 'no-accounts' };
  const acc = accs.slice().sort((a, b) => (b.at || 0) - (a.at || 0))[0];
  const base = String(process.env.SUNO_API_BASE || 'https://studio-api.prod.suno.com').replace(/\/+$/, '');
  try {
    const r = await fetchImpl(base + '/api/c/check', {
      method: 'POST',
      headers: headersFor(acc),
      body: JSON.stringify({ ctype: 'generation' }),
      signal: AbortSignal.timeout(15000),
    });
    const t = await r.text().catch(() => '');
    let j = null;
    try { j = JSON.parse(t); } catch {}
    return {
      ok: r.ok,
      status: r.status,
      acc: String(acc.id || ''),
      required: j?.required ?? null,
      captcha_version: j?.captcha_version ?? null,
      tokenAgeMin: acc.at ? Math.round((Date.now() - acc.at) / 60000) : null,
      why: r.ok ? null : String(t).replace(/\s+/g, ' ').slice(0, 120),
    };
  } catch (e) {
    return { ok: false, why: String(e?.message || e).slice(0, 100) };
  }
};

export const installSunoGateRoute = () => {
  if (globalThis.__sunoGate) return false;
  globalThis.__sunoGate = true;
  global.webRoutes ??= [];
  global.webRoutes.push({
    prefix: '/suno-gate',
    handler: async (req, res) => {
      const out = (code, obj) => {
        res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
        res.end(JSON.stringify(obj));
      };
      const want = KEY();
      const got = String((req.headers && req.headers['x-erin-token']) || '').trim();
      if (!want || !got || got !== want) return out(404, { ok: false });
      const r = await sunoGateProbe();
      return out(200, r);
    },
  });
  console.log('[ERIN-SUNOGATE] route on /suno-gate');
  return true;
};
