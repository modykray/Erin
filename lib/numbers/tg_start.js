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
    const got = await tgProbe({ bot: 'smslybot', text: '/start', waitMs: 20000, download: false });
    const items = Array.isArray(got) ? got : [];
    const peer = items.find((x) => x.t === 'peer');
    const send = items.find((x) => x.t === 'send');
    const replies = items.filter((x) => x.t !== 'peer' && x.t !== 'send');
    const summary = { ok: true, ms: Date.now() - t0, peer: peer?.text || '', send: send?.text || 'sent', replies: replies.length };
    console.log('[ERIN-NUM] tg start-probe', JSON.stringify(summary));
    return json(res, 200, { ...summary, first_text: String(replies[0]?.text || '').slice(0, 160), first_buttons: replies[0]?.buttons || [] });
  } catch (e) {
    console.log('[ERIN-NUM] tg start-probe-fail', String(e?.message || e).slice(0, 120));
    return json(res, 500, { ok: false, error: String(e?.message || e).slice(0, 120) });
  }
};
