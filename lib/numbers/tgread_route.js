/* راوت مؤقت بمفتاح (TG_LOGIN_KEY): قراءة بوت تلجرام تاني من حساب المستخدم —
   بيتشال بعد ما يخلص الفحص. من غير المفتاح بيرجع 404 زي أي مسار مش موجود. */
import { tgBotRead, tgBotClick, tgSeparate } from './telegram.js';

const KEY = () => String(process.env.TG_LOGIN_KEY || '').trim();
const same = (a, b) => { if (!a || !b || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
const json = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };

/* نغمة اختبار: WAV 8kHz أحادي ١٦ بت، ٥ ثواني، تونين مخلوطين.
   ملف م synthetic مش من عند المستخدم — بيتشال بعد الفحص مع الراوت. */
const toneWav = (seconds = 5, rate = 8000) => {
  const n = Math.floor(seconds * rate);
  const data = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i += 1) {
    const t = i / rate;
    const v = 0.35 * Math.sin(2 * Math.PI * 220 * t) + 0.2 * Math.sin(2 * Math.PI * 440 * t);
    const fade = Math.min(1, t / 0.2, (seconds - t) / 0.2);
    data.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(v * fade * 32767))), i * 2);
  }
  const head = Buffer.alloc(44);
  head.write('RIFF', 0); head.writeUInt32LE(36 + data.length, 4); head.write('WAVE', 8);
  head.write('fmt ', 12); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
  head.writeUInt32LE(rate, 24); head.writeUInt32LE(rate * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34);
  head.write('data', 36); head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
};

export const tgReadRoute = async (req, res) => {
  if (!KEY() || !same(String(req.headers['x-tg-key'] || '').trim(), KEY())) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('not found'); }
  let body = {};
  try {
    const chunks = [];
    await new Promise((resolve) => { let n = 0; req.on('data', (c) => { n += c.length; if (n > 2048) { req.destroy(); resolve(); return; } chunks.push(c); }); req.on('end', resolve); req.on('error', resolve); });
    body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
  } catch {}
  try {
    if (body.separate) {
      const r = await tgSeparate({
        bot: String(body.bot || 's7_E7_Eqxen_bot'),
        buffer: toneWav(Number(body.seconds || 5)),
        filename: 'erin-tone.wav',
        mime: 'audio/wav',
        timeoutMs: Number(body.waitMs || 240000),
      });
      console.log('[ERIN-NUM] tg separate-probe', JSON.stringify({ files: (r.files || []).length, took: Math.round((r.tookMs || 0) / 1000) }));
      return json(res, 200, { ok: true, ...r, files: (r.files || []).map((f) => ({ id: f.id, type: f.type, name: f.name, size: f.size, mime: f.mime, bytes: f.bytes, error: f.error })) });
    }
    const msgs = body.click
      ? await tgBotClick({ bot: String(body.bot || ''), label: String(body.click), waitMs: Number(body.waitMs || 8000) })
      : await tgBotRead({ bot: String(body.bot || ''), text: String(body.text == null ? '/start' : body.text), waitMs: Number(body.waitMs || 8000) });
    console.log('[ERIN-NUM] tg bot-read', JSON.stringify({ n: msgs.length }));
    return json(res, 200, { ok: true, count: msgs.length, messages: msgs });
  } catch (e) {
    console.log('[ERIN-NUM] tg bot-read-fail', String(e?.message || e).slice(0, 100));
    return json(res, 500, { ok: false, error: String(e?.message || e).slice(0, 120), detail: e?.detail || null });
  }
};
