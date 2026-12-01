import fs from 'fs';

/* الأذان: بيبعت الأذان + سطر "حان موعد صلاة …" في ميعاد كل صلاة (الإسكندرية، طريقة 5) */
const CHAT = process.env.ADHAN_CHAT || '120363410643139097@g.us';
const CITIES = [
  ['Alexandria', 'الإسكندرية'],
  ['Cairo', 'القاهرة'],
  ['Aswan', 'أسوان'],
];
const MAIN_CITY = 'Cairo';
const COUNTRY = 'Egypt';
const METHOD = 5;
const TZ = 'Africa/Cairo';
const PRAYERS = [
  ['Fajr', 'الفجر'],
  ['Dhuhr', 'الظهر'],
  ['Asr', 'العصر'],
  ['Maghrib', 'المغرب'],
  ['Isha', 'العشاء'],
];

let BUF = null;
try { BUF = fs.readFileSync(new URL('../assets/adhan.mp3', import.meta.url)); } catch (e) { console.error('[ERIN-ERR] adhan audio load', e?.message); }

let state = { day: '', timings: null, next: null, timer: null };

/* علامة "اتبعت" عشان مايبعتش نفس الصلاة مرتين لو البوت عمل restart */
const DATA_DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '/data';
const SENT_FILE = DATA_DIR + '/erin_adhan.json';
let SENT = { sent: {} };
try { SENT = JSON.parse(fs.readFileSync(SENT_FILE, 'utf8')) || { sent: {} }; } catch { SENT = { sent: {} }; }
if (!SENT.sent) SENT.sent = {};
const saveSent = () => {
  try {
    const keys = Object.keys(SENT.sent).sort();
    while (keys.length > 30) delete SENT.sent[keys.shift()];
    fs.writeFileSync(SENT_FILE, JSON.stringify(SENT));
  } catch (e) { console.error('[ERIN-ERR] adhan sent save', e?.message); }
};
const GRACE_MS = 120000;

/* قفل الجروب وقت الأذان: الجروب بيتقفل (الأدمن بس يكتبوا) 10 دقايق وبعدين بيتفتح لوحده.
   الفتح المعلّق بيتحفظ في ملف عشان لو البوت وقع/اتعمله restart الجروب مايفضلش مقفول. */
const LOCK_MS = Number(process.env.ADHAN_LOCK_MS) || 10 * 60 * 1000;
const LOCK_FILE = DATA_DIR + '/erin_adhan_lock.json';
const numOf = (j) => String(j || '').split(':')[0].split('@')[0];
let PENDING = null; // { chat, reopenAt, closedAt }
try { PENDING = JSON.parse(fs.readFileSync(LOCK_FILE, 'utf8'))?.pending || null; } catch { PENDING = null; }
const savePending = () => {
  try { fs.writeFileSync(LOCK_FILE, JSON.stringify({ pending: PENDING })); } catch (e) { console.error('[ERIN-ERR] adhan lock save', e?.message); }
};
let reopenTimer = null;
let LIVE_CONN = null;

const reopenNow = async (attempt = 1) => {
  if (!PENDING) return;
  const conn = LIVE_CONN;
  try {
    if (!conn) throw new Error('no socket');
    await conn.groupSettingUpdate(PENDING.chat, 'not_announcement');
    console.log('[ERIN-ADHAN] group reopened', PENDING.chat);
    PENDING = null;
    savePending();
  } catch (e) {
    console.error('[ERIN-ERR] adhan reopen failed', attempt, e?.message);
    // مانمسحش الـ pending: هنحاول تاني كل 30 ثانية (وكل ساعة من الـ tick وعند أي restart)
    if (reopenTimer) clearTimeout(reopenTimer);
    reopenTimer = setTimeout(() => { reopenNow(attempt + 1).catch(() => {}); }, 30000);
    try { reopenTimer.unref?.(); } catch {}
  }
};

const scheduleReopen = () => {
  if (!PENDING) return;
  if (reopenTimer) clearTimeout(reopenTimer);
  const wait = Math.max(500, PENDING.reopenAt - Date.now());
  reopenTimer = setTimeout(() => { reopenNow().catch(() => {}); }, wait);
  try { reopenTimer.unref?.(); } catch {}
};

/* يقفل الجروب لو البوت أدمن. أي مشكلة = يتخطى بهدوء بدون ما يوقف الأذان. */
export const closeForAdhan = async (conn, chat = CHAT) => {
  try {
    if (PENDING) { console.log('[ERIN-ADHAN] lock skipped (reopen already pending)'); return 'pending'; }
    const meta = await conn.groupMetadata(chat);
    const me = [conn.user?.id, conn.user?.lid].filter(Boolean).map(numOf);
    const mine = (meta?.participants || []).find((x) => [x.id, x.lid, x.jid, x.phoneNumber].filter(Boolean).some((v) => me.includes(numOf(v))));
    if (!mine || !mine.admin) { console.log('[ERIN-ADHAN] lock skipped (bot not admin)'); return 'not-admin'; }
    if (meta.announce) { console.log('[ERIN-ADHAN] lock skipped (group already closed)'); return 'already-closed'; }
    // نكتب الفتح المعلّق قبل القفل: لو وقعنا في النص، الـ restart يفتح
    PENDING = { chat, closedAt: Date.now(), reopenAt: Date.now() + LOCK_MS };
    savePending();
    try {
      await conn.groupSettingUpdate(chat, 'announcement');
    } catch (e) {
      PENDING = null; savePending();
      console.error('[ERIN-ERR] adhan close failed', e?.message);
      return 'close-failed';
    }
    console.log('[ERIN-ADHAN] group closed, reopen at', new Date(PENDING.reopenAt).toISOString());
    scheduleReopen();
    return 'closed';
  } catch (e) {
    console.error('[ERIN-ERR] adhan lock skipped', e?.message);
    return 'error';
  }
};

/* عند بداية التشغيل وكل ساعة: لو فيه فتح معلّق يتنفذ أو يتجدول */
const resumePending = () => {
  if (!PENDING) return;
  if (PENDING.reopenAt <= Date.now()) { reopenNow().catch(() => {}); }
  else scheduleReopen();
};

const tzOffsetMs = (utcMs) => {
  const dtf = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const map = {};
  for (const p of dtf.formatToParts(new Date(utcMs))) map[p.type] = p.value;
  const asUTC = Date.UTC(+map.year, +map.month - 1, +map.day, +map.hour % 24, +map.minute, +map.second);
  return asUTC - utcMs;
};
const zonedToEpoch = (y, mo, d, h, mi) => {
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  let t = guess - tzOffsetMs(guess);
  t = guess - tzOffsetMs(t);
  return t;
};
const cairoParts = (ms) => {
  const dtf = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, hour12: false, year: 'numeric', month: '2-digit', day: '2-digit' });
  const map = {};
  for (const p of dtf.formatToParts(new Date(ms))) map[p.type] = p.value;
  return { y: +map.year, mo: +map.month, d: +map.day };
};
const dayKey = (ms) => {
  const p = cairoParts(ms);
  return `${p.y}-${String(p.mo).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
};

const fetchCity = async (city) => {
  const url = `https://api.aladhan.com/v1/timingsByCity?city=${encodeURIComponent(city)}&country=${encodeURIComponent(COUNTRY)}&method=${METHOD}`;
  const r = await fetch(url, { redirect: 'follow' });
  if (!r.ok) throw new Error('aladhan ' + city + ' ' + r.status);
  const j = await r.json();
  const t = j?.data?.timings;
  if (!t) throw new Error('aladhan bad payload ' + city);
  return t;
};

/* كل المدن مرة واحدة: { Alexandria: timings, Cairo: timings, Aswan: timings } */
export const fetchTimings = async () => {
  const out = {};
  for (const [city] of CITIES) {
    try { out[city] = await fetchCity(city); } catch (e) { console.error('[ERIN-ERR] adhan city', city, e?.message); }
  }
  if (!out[MAIN_CITY]) throw new Error('aladhan main city failed');
  return out;
};

const scheduleFor = async (conn, day, timings) => {
  const main = timings[MAIN_CITY] || {};
  const now = Date.now();
  const list = PRAYERS.map(([key, ar]) => {
    const [h, mi] = String(main[key] || '00:00').split(':').map(Number);
    return { key, ar, hhmm: String(main[key] || '').slice(0, 5), at: zonedToEpoch(day.y, day.mo, day.d, h || 0, mi || 0) };
  }).filter((p) => p.at > now - GRACE_MS && !SENT.sent[`${dayKey(p.at)}:${p.key}`]);
  if (!list.length) return null;
  const next = list[0];
  const wait = Math.max(800, next.at - now);
  if (state.timer) clearTimeout(state.timer);
  state.next = next;
  state.timer = setTimeout(async () => {
    try { await fire(conn, next); } catch (e) { console.error('[ERIN-ERR] adhan fire', e?.message); }
    try { await tick(conn); } catch (e) { console.error('[ERIN-ERR] adhan tick', e?.message); }
  }, wait);
  try { if (state.timer.unref) state.timer.unref(); } catch {}
  console.log('[ERIN-ADHAN] next', JSON.stringify({ prayer: next.key, at: new Date(next.at).toISOString(), waitMin: Math.round(wait / 60000) }));
  return next;
};

const cityLines = (p) => CITIES.map(([city, ar]) => {
  const t = state.timings?.[city]?.[p.key];
  return t ? `${ar}: *${String(t).slice(0, 5)}*` : null;
}).filter(Boolean).join(' — ');

const fire = async (conn, p) => {
  const marker = `${dayKey(p.at)}:${p.key}`;
  if (SENT.sent[marker]) { console.log('[ERIN-ADHAN] already sent, skip', marker); return; }
  SENT.sent[marker] = Date.now();
  saveSent();
  if (globalThis.erinOff) { console.log('[ERIN-ADHAN] skipped (bot off)', p.key); return; }
  if (!BUF) { console.error('[ERIN-ERR] adhan audio missing'); return; }
  const lines = cityLines(p);
  await closeForAdhan(conn, CHAT);
  await conn.sendMessage(CHAT, { text: `🕌 *حان موعد صلاة ${p.ar}*\n${lines ? lines + '\n' : ''}> الأذان بيأذن على ميعاد القاهرة` });
  await conn.sendMessage(CHAT, { audio: BUF, mimetype: 'audio/mpeg', ptt: false, fileName: `adhan-${p.key}.mp3` });
  console.log('[ERIN-ADHAN] sent', p.key, CHAT);
};

const tick = async (conn) => {
  const now = Date.now();
  const today = dayKey(now);
  if (state.day !== today || !state.timings) {
    state.timings = await fetchTimings();
    state.day = today;
    console.log('[ERIN-ADHAN] timings loaded', JSON.stringify(PRAYERS.reduce((a, [k]) => ((a[k] = state.timings[k]), a), {})));
  }
  const p = cairoParts(now);
  let next = await scheduleFor(conn, p, state.timings);
  if (!next) {
    // كل صلوات اليوم عدّت: نجيب بكرة
    const tomorrow = new Date(Date.UTC(p.y, p.mo - 1, p.d + 1));
    state.timings = await fetchTimings();
    state.day = today;
    next = await scheduleFor(conn, { y: tomorrow.getUTCFullYear(), mo: tomorrow.getUTCMonth() + 1, d: tomorrow.getUTCDate() }, state.timings);
  }
  return next;
};

export const startAdhan = async (conn) => {
  LIVE_CONN = conn;
  try { resumePending(); } catch (e) { console.error('[ERIN-ERR] adhan resume', e?.message); }
  try {
    const t = await fetchTimings();
    state.timings = t;
    state.day = dayKey(Date.now());
    const p = cairoParts(Date.now());
    const next = await scheduleFor(conn, p, t);
    if (!next) {
      const tomorrow = new Date(Date.UTC(p.y, p.mo - 1, p.d + 1));
      const t2 = await fetchTimings();
      state.timings = t2;
      await scheduleFor(conn, { y: tomorrow.getUTCFullYear(), mo: tomorrow.getUTCMonth() + 1, d: tomorrow.getUTCDate() }, t2);
    }
    // مراجعة كل ساعة: تعيد الجدولة وتجيب مواقيت اليوم الجديد
    const iv = setInterval(() => { try { resumePending(); } catch {} tick(conn).catch((e) => console.error('[ERIN-ERR] adhan hourly', e?.message)); }, 60 * 60 * 1000);
    try { if (iv.unref) iv.unref(); } catch {}
    console.log('[ERIN-ADHAN] started', JSON.stringify({ chat: CHAT, cities: CITIES.map((c) => c[0]), fires: MAIN_CITY, method: METHOD, audioBytes: BUF?.length || 0 }));
  } catch (e) {
    console.error('[ERIN-ERR] adhan start', e?.message);
  }
};

export const todayTimes = () => {
  const p = cairoParts(Date.now());
  const t = state.timings;
  if (!t) return null;
  return CITIES.map(([city, ar]) => {
    const ct = t[city];
    if (!ct) return null;
    return {
      city,
      ar,
      times: PRAYERS.map(([key, par]) => ({
        key,
        ar: par,
        hhmm: String(ct[key] || '').slice(0, 5),
        at: zonedToEpoch(p.y, p.mo, p.d, ...String(ct[key] || '00:00').split(':').map(Number)),
      })),
    };
  }).filter(Boolean);
};

export const sendTest = async (conn, chat, prayerKey) => {
  if (!BUF) throw new Error('audio missing');
  const found = PRAYERS.find(([k]) => k.toLowerCase() === String(prayerKey || 'fajr').toLowerCase()) || PRAYERS[0];
  const p = { key: found[0], ar: found[1] };
  const lines = cityLines(p);
  await conn.sendMessage(chat, { text: `🕌 *حان موعد صلاة ${p.ar}*\n${lines ? lines + '\n' : ''}> تجربة` });
  await conn.sendMessage(chat, { audio: BUF, mimetype: 'audio/mpeg', ptt: false, fileName: `adhan-${p.key}.mp3` });
  return { bytes: BUF.length, prayer: p.key, label: p.ar, cities: lines };
};

export const nextPrayer = () => state.next;
export const ADHAN_CHAT = CHAT;
