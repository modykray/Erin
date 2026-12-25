import fs from 'fs';

/* الأذان: بيبعت الأذان + سطر "حان موعد صلاة …" في ميعاد كل صلاة (الإسكندرية، طريقة 5) */
/* الأهداف: الجروبات اللي البوت فيها فعلًا + أي جروب متحدد صريح في البيئة (ADHAN_CHAT / ADHAN_CHATS).
   مفيش أي جروب افتراضي مكتوب في الكود — الجروب القديم كان بيسبب forbidden كل صلاة. */
const CONFIGURED = [process.env.ADHAN_CHAT, ...String(process.env.ADHAN_CHATS || '').split(',')]
  .map((x) => String(x || '').trim())
  .filter((x) => /@g\.us$/.test(x));
const CHAT = CONFIGURED[0] || '';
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
   الفتح المعلّق لكل جروب بيتحفظ في ملف عشان لو البوت وقع/اتعمله restart الجروب مايفضلش مقفول. */
const LOCK_MS = Number(process.env.ADHAN_LOCK_MS) || 10 * 60 * 1000;
const LOCK_FILE = DATA_DIR + '/erin_adhan_lock.json';
const numOf = (j) => String(j || '').split(':')[0].split('@')[0];
let PENDING = {}; // { [chat]: { closedAt, reopenAt } }
try {
  const raw = JSON.parse(fs.readFileSync(LOCK_FILE, 'utf8')) || {};
  if (raw.pending && raw.pending.chat) PENDING = { [raw.pending.chat]: { closedAt: raw.pending.closedAt, reopenAt: raw.pending.reopenAt } }; // صيغة قديمة
  else if (raw.pending && typeof raw.pending === 'object') PENDING = raw.pending;
} catch { PENDING = {}; }
const savePending = () => {
  try { fs.writeFileSync(LOCK_FILE, JSON.stringify({ pending: PENDING })); } catch (e) { console.error('[ERIN-ERR] adhan lock save', e?.message); }
};
const reopenTimers = {};
let LIVE_CONN = null;
const SPACING_MS = Number(process.env.ADHAN_SPACING_MS) || 10000; // مسافة بين الجروبات عشان واتساب مايعتبرهاش سبام

const reopenNow = async (chat, attempt = 1) => {
  if (!PENDING[chat]) return;
  const conn = liveSock(LIVE_CONN);
  try {
    if (!conn) throw new Error('no socket');
    await conn.groupSettingUpdate(chat, 'not_announcement');
    console.log('[ERIN-ADHAN] group reopened', chat);
    delete PENDING[chat];
    savePending();
  } catch (e) {
    console.error('[ERIN-ERR] adhan reopen failed', chat, attempt, e?.message);
    // مانمسحش الـ pending: هنحاول تاني كل 30 ثانية (وكل ساعة من الـ tick وعند أي restart)
    if (reopenTimers[chat]) clearTimeout(reopenTimers[chat]);
    reopenTimers[chat] = setTimeout(() => { reopenNow(chat, attempt + 1).catch(() => {}); }, 30000);
    try { reopenTimers[chat].unref?.(); } catch {}
  }
};

const scheduleReopen = (chat) => {
  if (!PENDING[chat]) return;
  if (reopenTimers[chat]) clearTimeout(reopenTimers[chat]);
  const wait = Math.max(500, PENDING[chat].reopenAt - Date.now());
  reopenTimers[chat] = setTimeout(() => { reopenNow(chat).catch(() => {}); }, wait);
  try { reopenTimers[chat].unref?.(); } catch {}
};

/* يقفل الجروب لو البوت أدمن. أي مشكلة = يتخطى بهدوء بدون ما يوقف الأذان. */
export const closeForAdhan = async (conn, chat = CHAT) => {
  if (!chat) return 'no-chat';
  if (process.env.ADHAN_LOCK !== '1') return 'lock-disabled';
  try {
    if (PENDING[chat]) { console.log('[ERIN-ADHAN] lock skipped (reopen already pending)', chat); return 'pending'; }
    const meta = await conn.groupMetadata(chat);
    const me = [conn.user?.id, conn.user?.lid].filter(Boolean).map(numOf);
    const mine = (meta?.participants || []).find((x) => [x.id, x.lid, x.jid, x.phoneNumber].filter(Boolean).some((v) => me.includes(numOf(v))));
    if (!mine || !mine.admin) { console.log('[ERIN-ADHAN] lock skipped (bot not admin)', chat); return 'not-admin'; }
    if (meta.announce) { console.log('[ERIN-ADHAN] lock skipped (group already closed)', chat); return 'already-closed'; }
    // نكتب الفتح المعلّق قبل القفل: لو وقعنا في النص، الـ restart يفتح
    PENDING[chat] = { closedAt: Date.now(), reopenAt: Date.now() + LOCK_MS };
    savePending();
    try {
      await conn.groupSettingUpdate(chat, 'announcement');
    } catch (e) {
      delete PENDING[chat]; savePending();
      console.error('[ERIN-ERR] adhan close failed', chat, e?.message);
      return 'close-failed';
    }
    console.log('[ERIN-ADHAN] group closed', chat, 'reopen at', new Date(PENDING[chat].reopenAt).toISOString());
    scheduleReopen(chat);
    return 'closed';
  } catch (e) {
    console.error('[ERIN-ERR] adhan lock skipped', chat, e?.message);
    return 'error';
  }
};

/* عند بداية التشغيل وكل ساعة: أي فتح معلّق يتنفذ أو يتجدول */
const resumePending = () => {
  for (const chat of Object.keys(PENDING)) {
    if (PENDING[chat].reopenAt <= Date.now()) reopenNow(chat).catch(() => {});
    else scheduleReopen(chat);
  }
};

/* كل الجروبات اللي البوت فيها + أي حاجة متحددة في البيئة. مفيش أي fallback مكتوب في الكود. */
const targetChats = async (conn) => {
  const set = new Set(CONFIGURED);
  try {
    const all = await conn.groupFetchAllParticipating();
    for (const id of Object.keys(all || {})) if (id.endsWith('@g.us')) set.add(id);
  } catch (e) { console.error('[ERIN-ERR] adhan group list', e?.message); }
  return [...set];
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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

/* 24 ساعة -> 12 ساعة بالعربي: 14:36 -> 2:36 م، 04:55 -> 4:55 ص */
export const to12 = (hhmm) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(hhmm || ''));
  if (!m) return String(hhmm || '');
  const h = Number(m[1]);
  return `${h % 12 || 12}:${m[2]} ${h >= 12 ? 'م' : 'ص'}`;
};

const cityLines = (p) => CITIES.map(([city, ar]) => {
  const t = state.timings?.[city]?.[p.key];
  return t ? `${ar}: *${to12(t)}*` : null;
}).filter(Boolean).join(' — ');

/* نص الأذان: سطر الصلاة + المواقيت + "الصلاة اثابكم الله" + ملاحظة */
export const buildText = (p, lines, note) => `🕌 *حان موعد صلاة ${p.ar}*\n${lines ? lines + '\n' : ''}الصلاة اثابكم الله\n> ${note}`;

/* منشن للكل (مخفي زي أمر "مخفي": الكل يوصله إشعار من غير قايمة @ طويلة) */
const everyoneIn = async (conn, chat) => {
  try {
    const meta = await conn.groupMetadata(chat);
    const me = [conn.user?.id, conn.user?.lid].filter(Boolean).map(numOf);
    return (meta?.participants || []).map((x) => x.id).filter((id) => id && !me.includes(numOf(id)));
  } catch (e) {
    console.error('[ERIN-ERR] adhan mentions', chat, e?.message);
    return [];
  }
};

const liveSock = (c) => { try { const s = globalThis.__erinLiveSock?.(); return s && typeof s.sendMessage === 'function' ? s : c; } catch { return c; } };
const fire = async (conn0, p) => {
  let conn = liveSock(conn0);
  const marker = `${dayKey(p.at)}:${p.key}`;
  if (SENT.sent[marker]) { console.log('[ERIN-ADHAN] already sent, skip', marker); return; }
  SENT.sent[marker] = Date.now();
  saveSent();
  if (globalThis.erinOff) { console.log('[ERIN-ADHAN] skipped (bot off)', p.key); return; }
  if (!BUF) { console.error('[ERIN-ERR] adhan audio missing'); return; }
  const lines = cityLines(p);
  const text = buildText(p, lines, 'الأذان بيأذن على ميعاد القاهرة');
  const chats = await targetChats(conn);
  if (!chats.length) { console.log('[ERIN-ADHAN] round done', p.key, JSON.stringify({ groups: 0, ok: 0, note: 'no-targets' })); return; }
  // الجروب المتحدد في البيئة (لو موجود) الأول، وبعده الباقي بمسافة بينهم
  if (CHAT) chats.sort((x, y) => (x === CHAT ? -1 : y === CHAT ? 1 : 0));
  /* الاتصال بيقفل من ناحية واتساب كل ~50 دقيقة؛ لو الدورة وقعت في اللحظة دي كل إرسال
     بيرجع Connection Closed (حصل 25/12 مع الظهر: 7 جروبات من 8). بنستنى رجوع الاتصال
     (سقف 90 ثانية) قبل ما نبدأ، وبعدها بنعيد محاولة الجروبات اللي فشلت مرة واحدة بس. */
  const isOnline = () => { try { return globalThis.__erinIsOnline ? !!globalThis.__erinIsOnline() : true; } catch { return true; } };
  const waitOnline = async (ms) => {
    const until = Date.now() + ms;
    while (Date.now() < until) { if (isOnline()) return true; await sleep(500); }
    return isOnline();
  };
  if (!isOnline()) {
    console.log('[ERIN-ADHAN] waiting for connection', JSON.stringify({ key: p.key }));
    await waitOnline(90000);
    conn = liveSock(conn0);
  }
  const sendOne = async (chat) => {
    await closeForAdhan(conn, chat);
    const mentions = await everyoneIn(conn, chat);
    await conn.sendMessage(chat, mentions.length ? { text, mentions } : { text });
    await sleep(1500);
    await conn.sendMessage(chat, { audio: BUF, mimetype: 'audio/mpeg', ptt: false, fileName: `adhan-${p.key}.mp3` });
  };
  let ok = 0;
  const failed = [];
  for (let i = 0; i < chats.length; i++) {
    const chat = chats[i];
    try {
      await sendOne(chat);
      ok++;
      console.log('[ERIN-ADHAN] sent', p.key, chat);
    } catch (e) {
      failed.push(chat);
      console.error('[ERIN-ERR] adhan send failed', chat, e?.message);
    }
    if (i < chats.length - 1) await sleep(SPACING_MS);
  }
  if (failed.length) {
    const ready = await waitOnline(90000);
    let ok2 = 0;
    if (ready) {
      conn = liveSock(conn0);
      for (let i = 0; i < failed.length; i++) {
        try {
          await sendOne(failed[i]);
          ok++; ok2++;
          console.log('[ERIN-ADHAN] retry sent', p.key, failed[i]);
        } catch (e) {
          console.error('[ERIN-ERR] adhan retry failed', failed[i], e?.message);
        }
        if (i < failed.length - 1) await sleep(SPACING_MS);
      }
    }
    console.log('[ERIN-ADHAN] retry', JSON.stringify({ groups: failed.length, ok: ok2, ready }));
  }
  console.log('[ERIN-ADHAN] round done', p.key, JSON.stringify({ groups: chats.length, ok }));
};

const tick = async (conn0) => {
  let conn = liveSock(conn0);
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
  /* مرة واحدة: بعد إلغاء قفل الأذان، أي جروب أذان لسه مقفول (announce) البوت يفتحه */
  setTimeout(async () => {
    try {
      const mk = DATA_DIR + '/erin_adhan_unlock_once.txt';
      let done = ''; try { done = fs.readFileSync(mk, 'utf8').trim(); } catch {}
      if (done === 'u1') return;
      const c = liveSock(conn);
      const chats = await targetChats(c);
      let ok = 0;
      for (const chat of chats) {
        try {
          const meta = await c.groupMetadata(chat);
          if (!meta?.announce) { console.log('[ERIN-ADHAN] unlock-once: already open', chat); continue; }
          await c.groupSettingUpdate(chat, 'not_announcement');
          delete PENDING[chat]; savePending();
          console.log('[ERIN-ADHAN] unlock-once: opened', chat); ok++;
        } catch (e) { console.error('[ERIN-ERR] unlock-once', chat, e?.message); }
        await new Promise((r) => setTimeout(r, 3000));
      }
      fs.writeFileSync(mk, 'u1');
    } catch (e) { console.error('[ERIN-ERR] unlock-once outer', e?.message); }
  }, 25000);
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
    console.log('[ERIN-ADHAN] started', JSON.stringify({ configured: CONFIGURED, cities: CITIES.map((c) => c[0]), fires: MAIN_CITY, method: METHOD, audioBytes: BUF?.length || 0 }));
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
  await conn.sendMessage(chat, { text: buildText(p, lines, 'تجربة') });
  await conn.sendMessage(chat, { audio: BUF, mimetype: 'audio/mpeg', ptt: false, fileName: `adhan-${p.key}.mp3` });
  return { bytes: BUF.length, prayer: p.key, label: p.ar, cities: lines };
};

export const nextPrayer = () => state.next;
export const ADHAN_CHAT = CHAT;
export const __fireForTest = (conn, p) => fire(conn, p);
