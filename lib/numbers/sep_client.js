/* .عزل من غير ما البوت يفتح عميل تيليجرام:
   الملف بيروح لخدمة الأرقام (اللي عندها الجلسة)، والخدمة بتبعت لبوت الفصل
   وبترجّع الملفين. العقد هنا نفس عقد tgSeparate القديم بالظبط عشان الأمر
   مايتغيرش، الفرق إن مفيش جلسة تيليجرام في عملية البوت خالص. */
import { createHash } from 'node:crypto';

const BASE = String(process.env.NUMBERS_BASE || `http://127.0.0.1:${process.env.NUMBERS_PORT || 8791}`).replace(/\/+$/, '');
const SECRET = String(process.env.NUMBERS_LOST_TOKEN || '');
/* نفس اشتقاق توكن البوت اللي في http_adapter.js — الخدمة بتعرف من التوكن
   إن الطلب جاي من ناحية البوت (والحساب اللي بيتكلم منه). */
const TOKEN = SECRET ? createHash('sha256').update(SECRET + '|caller|bot').digest('hex').slice(0, 32) : '';

const LOG = (t, m) => console.log('[ERIN-SEP]', t, String(m || '').slice(0, 200));

export const tgSeparate = async ({ bot = 's7_E7_Eqxen_bot', buffer, filename = 'audio.wav', mime = 'audio/wav', timeoutMs = 240000, download = true } = {}) => {
  const t0 = Date.now();
  if (!TOKEN) throw new Error('numbers-service-not-configured');
  if (!buffer || !buffer.length) throw new Error('no-file');
  let res;
  try {
    res = await fetch(BASE + '/separate', {
      method: 'POST',
      headers: { 'x-lost-token': TOKEN, 'content-type': 'application/json' },
      body: JSON.stringify({ bot, filename, mime, timeoutMs, data: Buffer.from(buffer).toString('base64') }),
      signal: AbortSignal.timeout(Math.min(330000, Math.max(60000, Number(timeoutMs) + 30000))),
    });
  } catch (e) {
    const err = new Error(String((e && e.message) || e).includes('timeout') ? 'numbers-service-timeout' : 'numbers-service-down');
    err.code = err.message;
    throw err;
  }
  const text = await res.text();
  let j = null;
  try { j = JSON.parse(text); } catch {}
  if (!res.ok || !j) {
    const err = new Error('numbers-service-' + res.status);
    err.code = err.message;
    throw err;
  }
  const files = (j.files || []).map((f) => ({
    id: null,
    type: f.type || '',
    name: f.name || '',
    size: f.size || 0,
    mime: f.mime || '',
    bytes: f.bytes || 0,
    buffer: download && f.data ? Buffer.from(String(f.data), 'base64') : undefined,
    error: f.error || undefined,
  }));
  LOG('done', `${bot} ok=${j.ok} files=${files.length} ${Math.round((Date.now() - t0) / 1000)}s`);
  return {
    ok: !!j.ok,
    reason: j.reason || (j.ok ? 'ok' : 'no-match'),
    bot: String(bot || ''),
    token: null,
    tookMs: Number(j.tookMs || (Date.now() - t0)),
    texts: Array.isArray(j.texts) ? j.texts : [],
    cards: [],
    files,
  };
};

export default tgSeparate;
