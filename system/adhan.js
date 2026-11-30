import fs from 'fs';

/* الأذان: بيبعت الأذان + سطر "حان موعد صلاة …" في ميعاد كل صلاة (الإسكندرية، طريقة 5) */
const CHAT = process.env.ADHAN_CHAT || '120363410643139097@g.us';
const CITY = 'Alexandria';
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

export const fetchTimings = async () => {
  const url = `https://api.aladhan.com/v1/timingsByCity?city=${encodeURIComponent(CITY)}&country=${encodeURIComponent(COUNTRY)}&method=${METHOD}`;
  const r = await fetch(url, { redirect: 'follow' });
  if (!r.ok) throw new Error('aladhan ' + r.status);
  const j = await r.json();
  const t = j?.data?.timings;
  if (!t) throw new Error('aladhan bad payload');
  return t;
};

const scheduleFor = async (conn, day, timings) => {
  const now = Date.now();
  const list = PRAYERS.map(([key, ar]) => {
    const [h, mi] = String(timings[key] || '00:00').split(':').map(Number);
    return { key, ar, hhmm: String(timings[key] || '').slice(0, 5), at: zonedToEpoch(day.y, day.mo, day.d, h || 0, mi || 0) };
  }).filter((p) => p.at > now + 2000);
  if (!list.length) return null;
  const next = list[0];
  const wait = Math.max(1000, next.at - now);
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

const fire = async (conn, p) => {
  if (globalThis.erinOff) { console.log('[ERIN-ADHAN] skipped (bot off)', p.key); return; }
  if (!BUF) { console.error('[ERIN-ERR] adhan audio missing'); return; }
  await conn.sendMessage(CHAT, { text: `🕌 *حان موعد صلاة ${p.ar}*\n> ${p.hhmm} بتوقيت الإسكندرية` });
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
    const iv = setInterval(() => tick(conn).catch((e) => console.error('[ERIN-ERR] adhan hourly', e?.message)), 60 * 60 * 1000);
    try { if (iv.unref) iv.unref(); } catch {}
    console.log('[ERIN-ADHAN] started', JSON.stringify({ chat: CHAT, city: CITY, method: METHOD, audioBytes: BUF?.length || 0 }));
  } catch (e) {
    console.error('[ERIN-ERR] adhan start', e?.message);
  }
};

export const todayTimes = () => {
  const p = cairoParts(Date.now());
  const t = state.timings;
  if (!t) return null;
  return PRAYERS.map(([key, ar]) => ({ key, ar, hhmm: String(t[key] || '').slice(0, 5), at: zonedToEpoch(p.y, p.mo, p.d, ...String(t[key] || '00:00').split(':').map(Number)) }));
};

export const sendTest = async (conn, chat) => {
  if (!BUF) throw new Error('audio missing');
  await conn.sendMessage(chat, { text: '🕌 *حان موعد صلاة الفجر*\n> تجربة' });
  await conn.sendMessage(chat, { audio: BUF, mimetype: 'audio/mpeg', ptt: false, fileName: 'adhan-test.mp3' });
  return { bytes: BUF.length };
};

export const nextPrayer = () => state.next;
export const ADHAN_CHAT = CHAT;
