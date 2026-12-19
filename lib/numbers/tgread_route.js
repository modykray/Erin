/* راوت مؤقت بمفتاح (TG_LOGIN_KEY) لفحص شاشات مصدر الأرقام على تلجرام —
   بيتشال في نفس النشرة اللي فيها زرار «اونلاين». من غير المفتاح: 404. */
import { tgBotRead, tgBotClick } from './telegram.js';

const KEY = () => String(process.env.TG_LOGIN_KEY || '').trim();
const same = (a, b) => { if (!a || !b || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
const json = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };

export const tgReadRoute = async (req, res) => {
  if (!KEY() || !same(String(req.headers['x-tg-key'] || '').trim(), KEY())) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('not found'); }
  let body = {};
  try {
    const chunks = [];
    await new Promise((resolve) => { let n = 0; req.on('data', (c) => { n += c.length; if (n > 2048) { req.destroy(); resolve(); return; } chunks.push(c); }); req.on('end', resolve); req.on('error', resolve); });
    body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
  } catch {}
  try {
    const msgs = body.click
      ? await tgBotClick({ bot: String(body.bot || 'smslybot'), label: String(body.click), waitMs: Number(body.waitMs || 8000) })
      : await tgBotRead({ bot: String(body.bot || 'smslybot'), text: String(body.text == null ? '/start' : body.text), waitMs: Number(body.waitMs || 8000) });
    console.log('[ERIN-NUM] tg bot-read', JSON.stringify({ n: msgs.length }));
    return json(res, 200, { ok: true, count: msgs.length, messages: msgs });
  } catch (e) {
    console.log('[ERIN-NUM] tg bot-read-fail', String(e?.message || e).slice(0, 100));
    return json(res, 500, { ok: false, error: String(e?.message || e).slice(0, 120), detail: e?.detail || null });
  }
};
