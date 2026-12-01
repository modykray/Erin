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
  lastSendAt: null,
  upserts: 0,
  upsertMessages: 0,
  lastUpsertAt: null,
  connUpdates: 0,
  conn: null,            // 'open' | 'connecting' | 'close'
  connAt: null,
  closes: 0,
  lastCloseCode: null,
  lastCloseAt: null,
  connKeys: null,        // مفاتيح آخر connection.update
  connIsOnline: null,
  connHadQr: false,
  connHadDisconnect: false,
  upsertsByType: {},     // notify / append / غيرها
  historySyncs: 0,
  historyMessages: 0,
  lastHistoryAt: null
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

export const noteUpsert = (n = 0, type = 'unknown') => {
  try {
    diag.upserts++;
    diag.upsertMessages += Number(n) || 0;
    diag.lastUpsertAt = Date.now();
    const t = String(type || 'unknown').slice(0, 12);
    diag.upsertsByType[t] = (diag.upsertsByType[t] || 0) + 1;
  } catch {}
};

export const noteHistory = (n = 0) => {
  try { diag.historySyncs++; diag.historyMessages += Number(n) || 0; diag.lastHistoryAt = Date.now(); } catch {}
};

export const noteConnection = (u = {}) => {
  try {
    diag.connUpdates++;
    diag.conn = String(u.connection || diag.conn || 'unknown');
    diag.connAt = Date.now();
    diag.connKeys = Object.keys(u || {}).slice(0, 8);
    if (typeof u.isOnline !== 'undefined') diag.connIsOnline = !!u.isOnline;
    if (u.qr) diag.connHadQr = true;
    if (u.lastDisconnect) diag.connHadDisconnect = true;
    if (u.connection === 'close') {
      diag.closes++;
      diag.lastCloseAt = Date.now();
      const d = u.lastDisconnect || {};
      diag.lastCloseCode = d.error?.output?.statusCode ?? d.error?.statusCode ?? d.statusCode ?? null;
    }
  } catch {}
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
        lastSendAt: iso(diag.lastSendAt),
        upserts: diag.upserts,
        upsertMessages: diag.upsertMessages,
        lastUpsertAt: iso(diag.lastUpsertAt),
        connUpdates: diag.connUpdates,
        conn: diag.conn,
        connAt: iso(diag.connAt),
        closes: diag.closes,
        lastCloseCode: diag.lastCloseCode,
        lastCloseAt: iso(diag.lastCloseAt),
        connKeys: diag.connKeys,
        connIsOnline: diag.connIsOnline,
        connHadQr: diag.connHadQr,
        connHadDisconnect: diag.connHadDisconnect,
        upsertsByType: diag.upsertsByType,
        historySyncs: diag.historySyncs,
        historyMessages: diag.historyMessages,
        lastHistoryAt: iso(diag.lastHistoryAt)
      });
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      res.end(body);
    }
  });
  return true;
};
