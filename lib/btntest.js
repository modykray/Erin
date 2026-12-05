/* تجربة مؤقتة: /btntest — بتبعت رسالة صغيرة بزرارين quick_reply لشات صاحب البوت نفسه (DM بس).
   بتستخدم sendButtonNormal بتاع الفريمورك نفسه (اللي القائمة الأصلية كانت بتستخدمه). */
const OWNER_LID = '168659775398062@lid';
const IMG = 'https://i.pinimg.com/originals/e2/21/20/e221203f319df949ee65585a657501a2.jpg';
let busy = false;

const handler = async (req, res, url) => {
  const send = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
  if (busy) return send(429, { ok: false, error: 'busy' });
  busy = true;
  try {
    const sock = globalThis.erinSock;
    if (!sock?.user?.id) return send(503, { ok: false, error: 'socket not ready' });
    if (typeof sock.sendButtonNormal !== 'function') return send(500, { ok: false, error: 'sendButtonNormal missing' });
    const sent = await sock.sendButtonNormal(OWNER_LID, {
      media: { url: IMG },
      mediaType: 'image',
      caption: 'تجربة أزرار: دوس على واحد من الزرارين تحت 👇',
      buttons: [
        { name: 'quick_reply', params: { display_text: 'زر واحد', id: '.اوامر' } },
        { name: 'quick_reply', params: { display_text: 'زر اتنين', id: '.اوامر 6' } },
      ],
    }, undefined);
    console.log('[BTN-TEST] sent', JSON.stringify({ id: sent?.key?.id || null }));
    return send(200, { ok: true, messageId: sent?.key?.id || null });
  } catch (e) {
    console.error('[ERIN-ERR] btntest', e?.message);
    return send(500, { ok: false, error: e?.message || 'failed' });
  } finally { busy = false; }
};

global.webRoutes ??= [];
global.webRoutes.push({ prefix: '/btntest', handler });
