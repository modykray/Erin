/* تشخيص للقراءة فقط: آخر رسالة داخلة، آخر دروب، آخر إرسال.
   مفيش محتوى رسائل ولا أرقام ولا أسرار — عدّادات ووقت ونوع الشات وبس. */
export const diag = {
  bootAt: Date.now(),
  inbound: 0,
  lastInboundAt: null,
  lastInboundChat: null,     // 'group' | 'dm' | 'other'
  lastInboundFromMe: null,
  drops: 0,
  lastDropAt: null,
  lastDropHook: null,
  sends: 0,
  lastSendAt: null
};

export const noteInbound = (o = {}) => {
  try {
    diag.inbound++;
    diag.lastInboundAt = Date.now();
    const chat = String(o.chat || '');
    diag.lastInboundChat = chat.endsWith('@g.us') ? 'group' : (chat.endsWith('@s.whatsapp.net') || chat.endsWith('@lid') ? 'dm' : 'other');
    diag.lastInboundFromMe = !!o.fromMe;
  } catch {}
};

export const noteDrop = (hook) => {
  try { diag.drops++; diag.lastDropAt = Date.now(); diag.lastDropHook = String(hook || 'anon').slice(0, 24); } catch {}
};

export const noteSend = () => {
  try { diag.sends++; diag.lastSendAt = Date.now(); } catch {}
};

export const installLastInRoute = () => {
  if (globalThis.__lastin) return false;
  globalThis.__lastin = true;
  global.webRoutes ??= [];
  global.webRoutes.push({
    prefix: '/lastin',
    handler: (req, res) => {
      const iso = (t) => (t ? new Date(t).toISOString() : null);
      const body = JSON.stringify({
        now: iso(Date.now()),
        bootAt: iso(diag.bootAt),
        uptimeSec: Math.round((Date.now() - diag.bootAt) / 1000),
        inbound: diag.inbound,
        lastInboundAt: iso(diag.lastInboundAt),
        lastInboundChat: diag.lastInboundChat,
        lastInboundFromMe: diag.lastInboundFromMe,
        drops: diag.drops,
        lastDropAt: iso(diag.lastDropAt),
        lastDropHook: diag.lastDropHook,
        sends: diag.sends,
        lastSendAt: iso(diag.lastSendAt)
      });
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      res.end(body);
    }
  });
  return true;
};
