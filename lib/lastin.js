/* تشخيص للقراءة فقط: آخر رسالة داخلة، آخر دروب، آخر إرسال.
   مفيش محتوى رسائل ولا أرقام ولا أسرار — عدّادات ووقت ونوع الشات وبس. */
import { reconnectInfo } from './reconnect.js';
import { disconnectToday } from './connlog.js';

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
    /* المكتبة مش بتبعت connection='open' دايماً؛ بعد إعادة الاتصال بتبعت isOnline=true بس،
       وكان conn يفضل 'close' من الحدث القديم فـ/health يقول closed وهو شغال. */
    if (!u.connection && u.isOnline === true) diag.conn = 'open';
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

/* ===== فحص حي للسوكت =====
   عدّادات connection.update مش بتتحدث لما الاتصال يجي من مسار تاني (بوت فرعي/ريلينك)،
   فالصحة كانت بتقول "واقف" والبوت بيرد عادي. الـprobe بيسأل السوكت نفسه: فيه user؟
   يبقى متصل — والرقم بيظهر في الرد عشان محدش يتلخبط في رقم البوت. */
let liveProbe = null;
export const setLiveProbe = (fn) => { liveProbe = typeof fn === 'function' ? fn : null; };
export const probeLive = () => { try { return liveProbe ? (liveProbe() || null) : null; } catch { return null; } };

/* ===== /health: حالة السوكت نفسها مش HTTP =====
   /cmds بيرجع 200 طول ما العملية عايشة، حتى لو واتساب رافض كل اتصال (405) ومفيش رسالة
   واحدة بتوصل. الراوت ده بيقرأ حالة الاتصال الحقيقية + وضع الهدوء، فالفحص الدوري يقدر
   يشوف العطل بدل ما يشوف حاوية ميتة بس. ok=false معناه: البوت مش موصول. */
export const installHealthRoute = () => {
  if (globalThis.__health) return false;
  globalThis.__health = true;
  global.webRoutes ??= [];
  global.webRoutes.push({
    prefix: '/health',
    handler: (req, res) => {
      const iso = (t) => (t ? new Date(t).toISOString() : null);
      const rc = reconnectInfo();
      const now = Date.now();
      /* state=quiet لازم تعني الهدوء الحقيقي (30/60/90)، مش أي انتظار عادي.
         الانتظار العادي بيتعرف من refusalStreak وnextAttemptInSec. */
      const quiet = !!(rc.quietMs && rc.quietUntil && rc.quietUntil > now);
      /* المكتبة مش دايماً بتبعت connection='open'؛ أحياناً أول حدث بيبقى isOnline=true بس.
         فالحكم على الاتصال: isOnline=true وآخر حدث مش close. */
      const live = probeLive() || {};
      const liveOnline = live.connected === true;
      const online = liveOnline || (diag.conn !== 'close' && diag.connIsOnline === true);
      const state = quiet ? 'quiet' : (online ? 'online' : (rc.running ? 'reconnecting' : (Number(diag.lastCloseCode) === 405 ? 'refused' : (diag.conn === 'close' ? 'closed' : 'unknown'))));
      const body = JSON.stringify({
        now: iso(now),
        ok: state === 'online',
        state,
        bootAt: iso(diag.bootAt),
        uptimeSec: Math.round((now - diag.bootAt) / 1000),
        conn: diag.conn,
        connIsOnline: diag.connIsOnline,
        live: { connected: liveOnline, number: live.number || null, source: live.source || null },
        subs: typeof live.subs === 'number' ? live.subs : null,
        subBots: Array.isArray(live.subBots) ? live.subBots : null,
        botNumber: live.number || null,
        closes: diag.closes,
        lastCloseCode: diag.lastCloseCode,
        lastCloseAgoSec: diag.lastCloseAt ? Math.round((now - diag.lastCloseAt) / 1000) : null,
        inbound: diag.inbound,
        sends: diag.sends,
        lastInboundAgoSec: diag.lastInboundAt ? Math.round((now - diag.lastInboundAt) / 1000) : null,
        /* حالة حارس البوتات الفرعية: النبضة وآخر دورة — «ساكت» مايبقاش شكله زي «تمام» */
        watch: live.watch || null,
        /* الرقم الأساسي لوحده: mainOk=false معناه الرقم الأساسي مش سامع، حتى لو باقي البوتات تمام */
        main: live.main || null,
        /* خدمة الأرقام (child process): حالتها لوحدها عشان موتها يبان */
        numsvc: (() => { try { return globalThis.erinNumbersSvc?.info?.() || null; } catch { return null; } })(),
        mainOk: typeof live.mainOk === 'boolean' ? live.mainOk : null,
        /* 401 terminal: الريستارت مش هينفع، لازم link جديد */
        terminal: rc.terminal || 0,
        /* عدد الانقطاعات النهاردة بكود كل واحد */
        disc: disconnectToday(),
        reconnect: { running: rc.running, attempts: rc.attempts, refusalStreak: rc.refusalStreak, quietMs: rc.quietMs, quietLeftSec: rc.quietMs ? rc.quietLeftSec : 0, nextAttemptInSec: rc.quietLeftSec, terminal: rc.terminal || 0 }
      });
      res.writeHead(state === 'online' ? 200 : 503, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      res.end(body);
    }
  });
  return true;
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
        live: probeLive(),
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

/* حالة الاتصال للحظتها: بيستخدمها طابور الإرسال (يعيد بعد رجوع الاتصال) والأذان. */
export const isOnlineNow = () => {
  try { return diag.conn === 'open' || (diag.conn !== 'close' && diag.connIsOnline === true); } catch { return false; }
};
