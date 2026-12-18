/* مسار مؤقت (بمفتاح TG_LOGIN_KEY، وبيتشال بعد ما يخلص): بيبعت /start لـ@smslybot
   بس — من غير أي طلب رقم — عشان الـpeer يتسجل ونتأكد إن الإرسال شغال. */
import { tgProbe } from './telegram.js';

const KEY = () => String(process.env.TG_LOGIN_KEY || '').trim();
const same = (a, b) => {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
};

const json = (res, code, obj) => {
  res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(obj));
};

export const tgStartRoute = async (req, res) => {
  if (!KEY() || !same(String(req.headers['x-tg-key'] || '').trim(), KEY())) {
    res.writeHead(404, { 'content-type': 'text/plain' });
    return res.end('not found');
  }
  const t0 = Date.now();
  try {
    const out = await tgProbe({ bot: 'smslybot', text: '/start', waitMs: 20000, download: false });
    const msgs = (out?.messages || out?.got || out?.replies || []);
    const first = Array.isArray(msgs) ? msgs[0] : null;
    console.log('[ERIN-NUM] tg start-probe', JSON.stringify({ ok: true, ms: Date.now() - t0, replies: Array.isArray(msgs) ? msgs.length : 0 }));
    return json(res, 200, {
      ok: true,
      ms: Date.now() - t0,
      replies: Array.isArray(msgs) ? msgs.length : 0,
      first_text: String(first?.text || '').slice(0, 160),
      first_buttons: Array.isArray(first?.buttons) ? first.buttons.slice(0, 8) : [],
    });
  } catch (e) {
    console.log('[ERIN-NUM] tg start-probe-fail', String(e?.message || e).slice(0, 120));
    return json(res, 500, { ok: false, error: String(e?.message || e).slice(0, 120) });
  }
};
