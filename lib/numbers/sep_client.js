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

export const tgSeparate = async ({ bot = String(process.env.ERIN_SEP_BOT || 'ddddddcdS79970ke_bot').trim() || 'ddddddcdS79970ke_bot', buffer, filename = 'audio.wav', mime = 'audio/wav', timeoutMs = 240000, download = true } = {}) => {
  const t0 = Date.now();
  if (!TOKEN) throw new Error('numbers-service-not-configured');
  if (!buffer || !buffer.length) throw new Error('no-file');
  const body = JSON.stringify({ bot, filename, mime, timeoutMs, data: Buffer.from(buffer).toString('base64') });
  const attempt = async () => {
    let res;
    try {
      res = await fetch(BASE + '/separate', {
        method: 'POST',
        headers: { 'x-lost-token': TOKEN, 'content-type': 'application/json' },
        body,
        signal: AbortSignal.timeout(Math.min(330000, Math.max(60000, Number(timeoutMs) + 30000))),
      });
    } catch (e) {
      const err = new Error(String((e && e.message) || e).includes('timeout') ? 'numbers-service-timeout' : 'numbers-service-down');
      err.code = err.message;
      throw err;
    }
    const text = await res.text();
    let jj = null;
    try { jj = JSON.parse(text); } catch {}
    if (!res.ok || !jj) {
      /* الخدمة نفسها شغالة لكن جلسة تليجرام بتاعتها موقوفة/مقفولة: ده مش «الخدمة مش بترد»،
         ورسالة المستخدم لازم تفرّق بين الحالتين. */
      const tgDead = /INPUT_USER_DEACTIVATED|USER_DEACTIVATED|AUTH_KEY_UNREGISTERED|SESSION_REVOKED|PHONE_NUMBER_BANNED/i.test(text + ' ' + JSON.stringify(jj || {}));
      const err = new Error(tgDead ? 'tg-session-dead' : 'numbers-service-' + res.status);
      err.code = err.message;
      err.status = res.status;
      err.tgDead = tgDead;
      throw err;
    }
    return jj;
  };
  /* الخدمة بترجع 500 أحيانًا وهي بتترجّع/بتتحدّث (حصل وقت نشر). محاولة تانية
     واحدة بعد ٣ ثواني بتوفّر على المستخدم رسالة فشل مش حقيقية. */
  let j = null;
  try {
    j = await attempt();
  } catch (e) {
    const code = String((e && (e.code || e.message)) || '');
    const transient = /numbers-service-5\d\d/.test(code) || code === 'numbers-service-down';
    if (!transient || e?.tgDead) throw e;
    LOG('retry', code);
    await new Promise((r) => setTimeout(r, 3000));
    j = await attempt();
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
