/* Lost numbers service — its own Telegram session, nothing shared with the bot.
   Panel flow ported from the bot's numbers code (lib/numbers/telegram.js), same
   button/copy-button shapes, but this process has its own session and never
   touches the bot.

   المصدر الوحيد للأرقام هو @smslybot (PANEL_BOT، افتراضي smslybot). مفيش بوت
   أرقام تاني في أي مسار: القوايم والأكواد والأرقام كلها من نفس البوت. */
import fs from 'node:fs';
import path from 'node:path';
import { TelegramClient, InputMedia } from '@mtcute/node';
import * as owners from './owners.js';
import { matchSepFiles, decideSepFiles, sepInflight } from '../../lib/numbers/sep_match.js';
import { MemoryStorage } from '@mtcute/core';

/* الكريدنشالز ممكن تيجي منفصلة (TG_API_ID + TG_API_HASH) أو كقيمة واحدة
   بالشكل "api_id:api_hash" في TG_APP — ده الشكل اللي مخزّن في الڤولت. */
const APP_RAW = String(process.env.TG_APP || '').trim();
const APP_SPLIT = APP_RAW.includes(':') ? APP_RAW.split(':') : null;
const API_ID = Number(process.env.TG_API_ID || (APP_SPLIT ? APP_SPLIT[0] : 0) || 0);
const API_HASH = String(process.env.TG_API_HASH || (APP_SPLIT ? APP_SPLIT.slice(1).join(':') : '') || '');
const SESSION_FILE = process.env.SESSION_FILE || '/data/numbers/tg.session';
const PANEL = String(process.env.PANEL_BOT || 'smslybot').replace(/^@/, '');
const DEFAULT_SERVICE = String(process.env.PANEL_SERVICE || 'whatsapp').toLowerCase();
/* مخزن السيشن على Lost worker: PUT يخزّن، GET بيرجّع أو 404، DELETE بيمسح */
const STORE_URL = String(process.env.TGSTORE_URL || 'https://lost-ai.mymoka236.workers.dev/api/tgsess').replace(/\/+$/, '');
const STORE_TOKEN = String(process.env.TGSTORE_TOKEN || '');

export const log = (tag, msg) => console.log(new Date().toISOString(), '[nums]', tag, String(msg || '').slice(0, 200));
export const maskCode = (c) => { const d = String(c || '').replace(/\D/g, ''); return d ? '\u2022\u2022\u2022\u2022' + d.slice(-2) : ''; };

let client = null;
let ready = false;
let sessionStr = null;
let loginState = null;

/* ===== حسابات تيليجرام: واحد للبوت وواحد للموقع =====
   كل حساب ليه ملف سيشن لوحده على /data. الحساب القديم (legacy) لسه شغال زي ما هو،
   وده اللي بيستخدمه الوضع الحالي لحد ما الحسابين الجداد يدخلوا. */
/* مسارات ملفات الجلسات ثابتة ومقصودة: كل حساب جديد بيتحفظ في ملفه، ومش بنقرا
   NUMBERS_SESSION_* هنا لأن السوبرفايزر بيستخدمهم لتوجيه الحسابات (وحساب الموقع
   دلوقتي شغال على جلسة حسابه الشخصي — مش عايزين تسجيل دخول يكتب فوقيها). */
const loginTargets = () => ({
  bot: { key: 'bot', sessionFile: String(process.env.NUMBERS_LOGIN_SESSION_BOT || '/data/numbers/bot.session'), storeToken: String(process.env.NUMBERS_STORE_TOKEN_BOT || '') },
  site: { key: 'site', sessionFile: String(process.env.NUMBERS_LOGIN_SESSION_SITE || '/data/numbers/site.session'), storeToken: String(process.env.NUMBERS_STORE_TOKEN_SITE || '') },
});
export const loginTargetFor = (target) => (target && loginTargets()[String(target).toLowerCase()]) || null;
const targetSessions = new Map();   /* key → session string */
const targetLogins = new Map();     /* key → { startedAt, resolveCode, resolvePass, phone } */

export const status = () => ({
  configured: !!(API_ID && API_HASH),
  hasSession: !!(sessionStr || fs.existsSync(SESSION_FILE)),
  connected: ready,
  panel: PANEL,
  loginPending: !!(loginState && Date.now() - loginState.startedAt < 10 * 60 * 1000),
});

/* ---------- session: file + Lost KV store ---------- */

function readSessionFile() {
  try { const s = fs.readFileSync(SESSION_FILE, 'utf8').trim(); return s || null; } catch { return null; }
}

async function readSessionStore() {
  if (!STORE_TOKEN) return null;
  try {
    const r = await fetch(STORE_URL, { headers: { 'x-store-token': STORE_TOKEN } });
    if (r.status === 404) return null;
    if (!r.ok) { log('store-get', 'status ' + r.status); return null; }
    const j = await r.json();
    const s = String((j && (j.session || j.value)) || '').trim();
    return s || null;
  } catch (e) { log('store-get', String(e && e.message || e).slice(0, 80)); return null; }
}

async function writeSessionStore(str) {
  if (!STORE_TOKEN) { log('store-put', 'no-token'); return; }
  try {
    const r = await fetch(STORE_URL, { method: 'PUT', headers: { 'x-store-token': STORE_TOKEN, 'content-type': 'application/json' }, body: JSON.stringify({ session: str }) });
    log('store-put', 'status ' + r.status);
  } catch (e) { log('store-put', String(e && e.message || e).slice(0, 80)); }
}

async function loadSession() {
  if (sessionStr) return sessionStr;
  sessionStr = readSessionFile();
  if (!sessionStr) sessionStr = await readSessionStore();
  return sessionStr;
}

async function saveSession(str) {
  sessionStr = str;
  try { fs.mkdirSync(path.dirname(SESSION_FILE), { recursive: true }); fs.writeFileSync(SESSION_FILE, str, { mode: 0o600 }); } catch (e) { log('session-save', e.message); }
  await writeSessionStore(str);
}

/* ---------- client ---------- */

async function makeClient() {
  if (!API_ID || !API_HASH) throw new Error('missing TG_API_ID / TG_API_HASH');
  /* catch-up بعد الغياب: مبنطلبش catch-up كامل (catchUp:false) عشان ما نسحبش
     تاريخ كامل عند كل قيام، وحد القنوات صغّرناه: القناة اللي وراها أكتر من
     الحد بترجع «differenceTooLong» فبتتخطى للحالة الحالية بدل ما تتنزّل كلها.
     ده بيخلّي طابور التحديثات يتصرّف أسرع من غير أي لمس لحساب مودي نفسه —
     مفيش شات بيتقفل ولا جروب بيتساب. رسايل البانل جاية من بوت (شات عادي)،
     فمش متأثرة بحد القنوات. */
  return new TelegramClient({
    apiId: API_ID, apiHash: API_HASH, storage: new MemoryStorage(),
    updates: {
      catchUp: false,
      channelPtsLimit: Math.max(1, Number(process.env.TG_CHANNEL_PTS_LIMIT || 20)),
    },
  });
}

/* الهوست المجاني بينام، فالاتصال لازم يتأمن قبل أي شغل مش بس عند البوت:
   لو مش متصل بنحاول نتصل بالسيشن المحفوظة، ولو مفيش سيشن بنقول login-needed. */
async function ensure() {
  if (ready && client) return client;
  return connect();
}

/* Connect with the stored session, or say plainly that a login is needed. */
export async function connect() {
  if (ready && client) return client;
  const s = await loadSession();
  if (!s) throw new Error('no-session');
  const c = await makeClient();
  await c.start({ session: s });
  client = c;
  ready = true;
  installListeners(c);
  log('connect', 'ok');
  /* تعبئة أولية من آخر رسايل البانل، عشان شاشة «اونلاين» تبقى صادقة من أول
     دقيقة مش بعد أول كود جديد. */
  setTimeout(() => { backfillPanelTraffic().catch(() => {}); }, 6000);
  startCodesWatch();
  startChannelDiscovery();
  return client;
}

/* ---------- login ---------- */

export async function loginStart(phone, target = null) {
  if (!API_ID || !API_HASH) throw new Error('missing TG_API_ID / TG_API_HASH');
  const cfg = loginTargetFor(target);
  const slot = cfg ? cfg.key : 'legacy';
  if (!cfg && loginState) throw new Error('login-already-pending');
  if (cfg && targetLogins.has(slot)) throw new Error('login-already-pending');
  const c = await makeClient();
  const st = { phone, startedAt: Date.now(), resolveCode: null, resolvePass: null, target: slot };
  if (cfg) targetLogins.set(slot, st); else loginState = st;
  const codePromise = new Promise((res) => { st.resolveCode = res; });
  const passPromise = new Promise((res) => { st.resolvePass = res; });
  (async () => {
    try {
      await c.start({
        phone,
        code: () => codePromise,
        password: () => passPromise,
        onCodeSent: () => log('login', `code-sent target=${slot}`),
      });
      const str = await c.exportSession();
      if (cfg) {
        /* حساب جديد: بنحفظ السيشن في ملفه الخاص (والمخزن لو ليه توكن)، وبعدين
           بنقفل العميل — الحساب ده هيبقى ليه child لوحده بعد كده. */
        targetSessions.set(slot, str);
        try { fs.mkdirSync(path.dirname(cfg.sessionFile), { recursive: true }); fs.writeFileSync(cfg.sessionFile, str, { mode: 0o600 }); } catch (e) { log('session-save', String(e && e.message || e).slice(0, 80)); }
        if (cfg.storeToken) { try { await fetch(STORE_URL, { method: 'PUT', headers: { 'x-store-token': cfg.storeToken, 'content-type': 'application/json' }, body: JSON.stringify({ session: str }) }); } catch (e) { log('store-put', String(e && e.message || e).slice(0, 80)); } }
        log('login', `ok target=${slot} saved ${cfg.sessionFile}`);
        try { await c.destroy(); } catch {}
      } else {
        await saveSession(str);
        client = c; ready = true;
        installListeners(c);
        log('login', 'ok session saved');
      }
    } catch (e) {
      log('login-fail', `${slot} ${String(e && e.message || e).slice(0, 120)}`);
      try { await c.destroy(); } catch (_) {}
    } finally {
      if (cfg) targetLogins.delete(slot); else loginState = null;
    }
  })();
  return { ok: true, target: slot, note: cfg ? `session=${cfg.sessionFile}` : 'legacy' };
}

export function loginCode(code, target = null) {
  const st = loginTargetFor(target) ? targetLogins.get(String(target).toLowerCase()) : loginState;
  if (!st || !st.resolveCode) return false;
  st.resolveCode(String(code || '').trim());
  st.resolveCode = null;
  return true;
}

export function loginPassword(pwd, target = null) {
  const st = loginTargetFor(target) ? targetLogins.get(String(target).toLowerCase()) : loginState;
  if (!st || !st.resolvePass) return false;
  st.resolvePass(String(pwd || ''));
  st.resolvePass = null;
  return true;
}

/* ============================================================
   panel flow — ported from the bot's numbers code
   ============================================================ */

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const norm = (n) => String(n || '').replace(/\D/g, '');
const PHONE = /\+?\d{10,15}/g;
const MONEY_BTN = /withdraw|deposit|top ?up|شحن|سحب|رصيد|pay/i;

const bytesToStr = (d) => {
  if (!d) return null;
  if (typeof d === 'string') return d;
  try { return Buffer.from(Object.values(d)).toString('utf8'); } catch { return null; }
};

const flat = (t) => {
  if (!t) return '';
  if (typeof t === 'string') return t;
  switch (t._) {
    case 'textPlain': return t.text || '';
    case 'textCustomEmoji': return t.alt || '';
    case 'textConcat': return (t.texts || []).map(flat).join('');
    case 'textBold': case 'textItalic': case 'textUnderline': case 'textStrike':
    case 'textCode': case 'textMarked': case 'textSub': case 'textSup':
    case 'textUrl': case 'textAnchor': case 'textMath': case 'textFixed': case 'textAutoUrl': case 'textAutoEmail': case 'textAutoPhone': return flat(t.text);
    case 'textEmail': return t.email || '';
    case 'textPhone': return t.phone || '';
    case 'textEmpty': return '';
    default: return '';
  }
};

const normBtn = (b) => {
  const raw = b?.data ?? b?.callbackData ?? b?.type?.data ?? null;
  const data = raw && typeof raw === 'object' && !Buffer.isBuffer(raw) ? Buffer.from(Object.values(raw)) : raw;
  return { text: String(b?.text || '').trim(), data: bytesToStr(data), url: b?.url || b?.type?.url || null };
};

const normalize = (msg) => {
  const rm = msg?.raw?.richMessage;
  const out = { id: Number(String(msg?.id ?? 0)), at: Number(new Date(msg?.date || msg?.raw?.date || 0)) || null, text: '', buttons: [], numbers: [], copies: [] };
  if (!rm) {
    out.text = msg?.text || '';
    if (msg?.markup?.buttons) out.buttons = [].concat(...msg.markup.buttons).map(normBtn).filter((b) => b.text);
    return out;
  }
  const lines = [];
  const table = (b) => {
    for (const row of b.rows || []) {
      for (const cell of row.cells || []) {
        const tx = cell.text || {};
        if (tx._ === 'textButton') {
          const copy = tx.type?.copyText ? String(tx.type.copyText) : null;
          if (copy) out.copies.push(copy);
          const label = flat(tx.text);
          if (copy && /^\+?\d{10,15}$/.test(copy.trim())) out.numbers.push({ number: copy.trim(), label: null });
          else if (label) lines.push(label);
        } else {
          const s = flat(tx); if (s) lines.push(s);
        }
      }
    }
  };
  const walk = (blocks) => {
    for (const b of blocks || []) {
      const k = b._ || '';
      if (k === 'pageBlockParagraph' || k.startsWith('pageBlockHeading')) { const s = flat(b.text); if (s) lines.push(s); }
      else if (k === 'pageBlockTable') table(b);
      else if (k === 'pageBlockBlockquoteBlocks') walk(b.blocks || []);
      else if (k === 'pageBlockButtonRow') {
        for (const btn of b.buttons || []) out.buttons.push({ text: flat(btn.text).trim(), data: bytesToStr(btn.type?.data), url: btn.type?.url || null });
      }
    }
  };
  walk(rm.blocks);
  out.text = lines.join('\n');
  if (!out.buttons.length && msg?.markup?.buttons) out.buttons = [].concat(...msg.markup.buttons).map(normBtn).filter((b) => b.text);
  return out;
};

/* البانل بيتكلم باليوزر زي ما كان. الحل بالكائن اللي جاي من قائمة الشاتات
   بيرجّع PEER_ID_INVALID على الحساب الجديد، فبنستخدم اليوزر وبنعيد المحاولة
   مرة واحدة لو أول نداء اترفض (بيحصل مع الجلسات الطازة). */
const warmPanel = async () => {
  try {
    for await (const d of client.iterDialogs({ limit: 300 })) {
      const pr = d && d.peer;
      if (String((pr && pr.username) || '').toLowerCase() === PANEL.toLowerCase()) {
        log('panel-warm', String(pr.id));
        return true;
      }
    }
  } catch (e) { log('panel-warm-err', String((e && e.message) || e).slice(0, 90)); }
  return false;
};

const withRetry = async (fn) => {
  try { return await fn(); }
  catch (e) {
    log('panel-retry', String((e && e.message) || e).slice(0, 90));
    await warmPanel();
    await new Promise((r) => setTimeout(r, 800));
    return await fn();
  }
};

const history = async (limit = 6) => {
  const peer = await panelPeer();
  const h = await withRetry(() => client.getHistory(peer, { limit }));
  return (h || []).map(normalize);
};

const waitReply = async (afterId, timeoutMs = 45000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const h = await history(5);
    const hit = h.filter((m) => m.id > afterId).sort((a, b) => a.id - b.id).pop();
    if (hit) return hit;
    await sleep(2500);
  }
  return null;
};

const waitForMsg = async (pred, timeoutMs = 25000) => {
  const t0 = Date.now();
  let last = null;
  while (Date.now() - t0 < timeoutMs) {
    const h = await history(6);
    const hit = h.find((m) => { try { return pred(m); } catch { return false; } });
    if (hit) return hit;
    last = h[0] || last;
    await sleep(2000);
  }
  return last;
};

const waitEdit = async (msgId, pred, timeoutMs = 40000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const h = await history(8);
    const same = h.find((x) => x.id === msgId && pred(x));
    if (same) return same;
    const fresh = h.filter((x) => x.id > msgId).sort((a, b) => a.id - b.id).pop();
    if (fresh && pred(fresh)) return fresh;
    await sleep(2000);
  }
  return null;
};

/* عنوان البانل: الحساب الجديد مش بيعرف يحل اليوزر (resolveUsername بيرجع
   not found)، والكائن اللي في قائمة الشاتات بيكون min user فبيرجع
   PEER_ID_INVALID. بنجيب اليوزر الكامل بـ users.getUsers بالـ inputPeer
   اللي في الشات، وبنستخدمه في القراءة والإرسال. */
let panelPeerCache = null;
const panelPeer = async () => {
  if (panelPeerCache) return panelPeerCache;
  try {
    const p = await client.resolvePeer(PANEL);
    if (p) { panelPeerCache = p; return p; }
  } catch (e) { log('panel-resolve', String((e && e.message) || e).slice(0, 90)); }
  try {
    for await (const d of client.iterDialogs({ limit: 300 })) {
      const pr = d && d.peer;
      if (String((pr && pr.username) || '').toLowerCase() !== PANEL.toLowerCase()) continue;
      try {
        const raw = await client.call({ _: 'users.getUsers', id: [pr.inputPeer] });
        const u = (raw || []).find((x) => x && x._ === 'user' && x.accessHash && !x.min);
        if (u) { panelPeerCache = u; log('panel-full', String(u.id)); return u; }
      } catch (e) { log('panel-full-err', String((e && e.message) || e).slice(0, 90)); }
      panelPeerCache = pr;
      return pr;
    }
  } catch (e) { log('panel-scan', String((e && e.message) || e).slice(0, 90)); }
  return PANEL;
};

const press = async (msgId, data) => {
  const peer = await panelPeer();
  await client.getCallbackAnswer({ chatId: peer, message: msgId, data, timeout: 4000, fireAndForget: true });
};

const sendText = async (text) => {
  const before = (await history(3))[0]?.id || 0;
  const peer = await panelPeer();
  const sent = await withRetry(() => client.sendText(peer, text));
  return await waitReply(Number(String(sent?.id)) || before);
};

/* services + countries of @smslybot: "Get Number" → "Select a service below:"
   (inline buttons, data = service:<n>) → press the service → the same message is
   edited into the country list (name + stock count) → press the country → numbers. */
const SMSLY_LABELS = [
  { id: 'whatsapp_call', re: /^\s*calling whatsapp\s*$/i, ar: 'واتساب كول' },
  { id: 'telegram_call', re: /^\s*calling telegram\s*$/i, ar: 'تليجرام كول' },
  { id: 'whatsapp', re: /^\s*whatsapp\s*$/i, ar: 'واتساب' },
  { id: 'telegram', re: /^\s*telegram\s*$/i, ar: 'تيليجرام' },
  { id: 'facebook', re: /^\s*facebook\s*$/i, ar: 'فيسبوك' },
  { id: 'instagram', re: /^\s*instagram\s*$/i, ar: 'انستا' },
  { id: 'imo', re: /^\s*imo\s*$/i, ar: 'ايمو' },
];
const SMSLY_SERVICE = {
  whatsapp_call: /^\s*calling whatsapp\s*$/i,
  telegram_call: /^\s*calling telegram\s*$/i,
  whatsapp: /^\s*whatsapp\s*$/i,
  telegram: /^\s*telegram\s*$/i,
  facebook: /^\s*facebook\s*$/i,
  instagram: /^\s*instagram\s*$/i,
  imo: /^\s*imo\s*$/i,
};
const SMSLY_AR = {
  'egypt': 'مصر', 'israel': 'إسرائيل', 'djibouti': 'جيبوتي', 'el salvador': 'السلفادور',
  'guatemala': 'جواتيمالا', 'macedonia': 'مقدونيا', 'serbia': 'صربيا', 'saudi arabia': 'السعودية',
  'cook islands': 'جزر كوك', 'kiribati': 'كيريباتي', 'montenegro': 'الجبل الأسود',
  'saint pierre and miquelon': 'سان بيير وميكلون', 'taiwan': 'تايوان', 'vietnam': 'فيتنام',
  'yemen': 'اليمن', 'united arab emirates': 'الإمارات', 'jordan': 'الأردن', 'iraq': 'العراق',
  'syria': 'سوريا', 'sudan': 'السودان', 'morocco': 'المغرب', 'algeria': 'الجزائر', 'tunisia': 'تونس',
  'kuwait': 'الكويت', 'qatar': 'قطر', 'bahrain': 'البحرين', 'oman': 'عمان', 'lebanon': 'لبنان',
  'libya': 'ليبيا', 'turkey': 'تركيا', 'india': 'الهند', 'indonesia': 'إندونيسيا', 'pakistan': 'باكستان',
  'philippines': 'الفلبين', 'nigeria': 'نيجيريا', 'kenya': 'كينيا', 'ghana': 'غانا', 'usa': 'أمريكا',
  'united states': 'أمريكا', 'united kingdom': 'بريطانيا', 'germany': 'ألمانيا', 'france': 'فرنسا',
  'spain': 'إسبانيا', 'italy': 'إيطاليا', 'netherlands': 'هولندا', 'poland': 'بولندا', 'romania': 'رومانيا',
  'ukraine': 'أوكرانيا', 'russia': 'روسيا', 'thailand': 'تايلاند', 'malaysia': 'ماليزيا',
  'bangladesh': 'بنغلاديش', 'sri lanka': 'سريلانكا', 'nepal': 'نيبال', 'cambodia': 'كمبوديا',
};

/* "Mali 33,927 · $0.0009" → { name:'mali', key:'mali', count:33927 }
   (السعر في الآخر مايتقراش كعدد، ده اللي كان بيكسر الطلب قبل كده) */
const parseCountryBtn = (text) => {
  const raw = String(text || '').trim();
  const m = raw.match(/^(.*?)[\s\u00a0]*([\d,]{1,9})(?:\s*[·•|]\s*\$[\d.,]+)?$/);
  if (!m) return null;
  const name = m[1].replace(/[\s\u00a0]+/g, ' ').trim();
  const count = Number(m[2].replace(/,/g, '')) || 0;
  if (!name) return null;
  if (/back|رجوع/i.test(name)) return null;
  return { name, key: name.toLowerCase(), count };
};
export const _parseCountryBtn = parseCountryBtn;

const arName = (id, name) => {
  if (SMSLY_AR[id]) return SMSLY_AR[id];
  const m = String(id).match(/^(.*?)\s+(\d+)$/);
  if (m && SMSLY_AR[m[1].trim()]) return SMSLY_AR[m[1].trim()] + ' ' + m[2];
  return name;
};

const cache = { services: null, servicesAt: 0, svcMsgs: new Map(), svcWarm: new Map(), countries: new Map(), panelAt: 0, panel: null };

const hasSvc = (m, re) => !!m && (m.buttons || []).some((b) => re.test(b.text) && !MONEY_BTN.test(b.text));

/* ===== خريطة خدمات البانل =====
   smslybot بقى يعرض أزرار أيقونات من غير أسماء (Calling / فاضي)، فالمطابقة
   بالاسم باظت. المطابقة بقت على الكولباك service:<n>، والخريطة (أنهي id =
   أنهي خدمة) بتتكتشف مرة واحدة بالضغط وبتتحفظ على الديسك. */
const MAP_DIR = path.join(process.env.RAILWAY_VOLUME_MOUNT_PATH || '/data', 'numbers');
const MAP_FILE = path.join(MAP_DIR, 'panel-map.json');
let panelMapCache = null;
const loadMap = () => {
  if (panelMapCache) return panelMapCache;
  try { panelMapCache = JSON.parse(fs.readFileSync(MAP_FILE, 'utf8')) || {}; } catch { panelMapCache = {}; }
  return panelMapCache;
};
const saveMap = () => {
  try { fs.mkdirSync(MAP_DIR, { recursive: true }); fs.writeFileSync(MAP_FILE, JSON.stringify(panelMapCache || {})); } catch {}
};
const SVC_DATA = /^service:(\d+)$/i;
const serviceButtons = (m) => ((m && m.buttons) || []).filter((b) => SVC_DATA.test(String(b.data || '')));
const arFor = (key) => (SMSLY_LABELS.find((l) => l.id === key) || {}).ar || key;
/* «calling» قبل «whatsapp» عشان واتساب كول ميتحسبش واتساب */
const classifyService = (text, btnText) => {
  const t = String(text || '') + ' ' + String(btnText || '');
  if (/whatsapp/i.test(t) && /call/i.test(t)) return 'whatsapp_call';
  if (/whatsapp/i.test(t)) return 'whatsapp';
  if (/telegram/i.test(t)) return 'telegram';
  if (/facebook/i.test(t)) return 'facebook';
  if (/instagram/i.test(t)) return 'instagram';
  if (/\bimo\b/i.test(t)) return 'imo';
  return null;
};
/* زرار الخدمة: بالخريطة الأول، وبالاسم كاحتياطي لو البانل رجّع أسماء */
const btnForService = (host, key) => {
  if (!host) return null;
  const map = loadMap();
  const data = Object.keys(map).find((d) => map[d] && map[d].key === key);
  if (data) { const hit = serviceButtons(host).find((b) => String(b.data) === data); if (hit) return hit; }
  const re = SMSLY_SERVICE[key];
  if (!re) return null;
  return (host.buttons || []).find((b) => re.test(b.text) && !MONEY_BTN.test(b.text)) || null;
};
/* اكتشاف الخريطة: نضغط كل خدمة مرة، نقرا شاشة الدول، ونعرف الخدمة من نصها. */
let discovering = null;
export const discoverPanelMap = async ({ force = false } = {}) => {
  if (discovering) return discovering;
  discovering = (async () => {
    const map = loadMap();
    const menu = await sendText('Get Number');
    const host = serviceButtons(menu).length ? menu : await waitForMsg((m) => serviceButtons(m).length >= 2, 15000);
    const btns = serviceButtons(host || menu || {});
    if (!btns.length) { log('map-fail', 'no-service-buttons'); return { ok: false, why: 'no-service-buttons' }; }
    const seen = [];
    /* كل ضغطة بتعدّل رسالة المنيو نفسها، فالرسالة القديمة بتبقى بلا زراير
       صالحة — بنجيب منيو جديد بعد كل ضغطة ونضغط منه. */
    let cur = host;
    for (const b of btns) {
      const data = String(b.data);
      if (!force && map[data] && map[data].key) { seen.push({ data, key: map[data].key, cached: true }); continue; }
      try {
        await press(cur.id, data);
        const ctry = await waitForMsg((m) => (m.buttons || []).some((x) => parseCountryBtn(x.text)), 25000);
        const text = String((ctry && ctry.text) || '');
        const key = classifyService(text, b.text);
        if (key) map[data] = { key, label: arFor(key), screen: text.slice(0, 60), at: Date.now() };
        seen.push({ data, key: key || null, screen: text.slice(0, 100), n: ((ctry && ctry.buttons) || []).length });
        cur = (await sendText('Get Number')) || cur;
      } catch (e) {
        seen.push({ data, error: String((e && (e.message || e)) || e).slice(0, 80) });
      }
      await sleep(700);
    }
    saveMap();
    log('map', seen.map((x) => x.data + '=' + (x.key || '?')).join(' '));
    return { ok: true, map: loadMap(), seen };
  })().finally(() => { discovering = null; });
  return discovering;
};
/* فحص عميق: بنضغط الخدمة، وبعدها أول دولة جواها، وبنسجّل كل نص رجع —
   الغرض إننا نعرف اسم الخدمة من الدليل مش من التخمين. */
export const probePanelDeep = async ({ ids = [], historyLimit = 20 } = {}) => {
  await ensure();
  const out = { history: [], services: [] };
  try {
    const h = await history(historyLimit);
    out.history = h.map((m) => ({
      id: m.id,
      text: String(m.text || '').slice(0, 300),
      buttons: ((m.buttons || []).map((b) => ({ text: String(b.text || '').slice(0, 60), data: String(b.data || '').slice(0, 60) }))).slice(0, 8),
    }));
  } catch (e) { out.historyError = String((e && e.message) || e).slice(0, 90); }
  const menu = await sendText('Get Number');
  const host0 = serviceButtons(menu).length ? menu : await waitForMsg((m) => serviceButtons(m).length >= 2, 15000);
  let cur = host0;
  const btns = serviceButtons(host0 || {});
  for (const b of btns) {
    const data = String(b.data);
    if (ids.length && !ids.includes(data)) continue;
    const rec = { data, btnText: String(b.text || '') };
    try {
      await press(cur.id, data);
      const ctry = await waitForMsg((m) => (m.buttons || []).some((x) => parseCountryBtn(x.text)), 25000);
      rec.countriesScreen = {
        text: String((ctry && ctry.text) || '').slice(0, 300),
        buttons: (((ctry && ctry.buttons) || []).slice(0, 4)).map((x) => ({ text: String(x.text || '').slice(0, 60), data: String(x.data || '').slice(0, 60) })),
      };
      const cBtn = ((ctry && ctry.buttons) || []).find((x) => parseCountryBtn(x.text) && String(x.data || ''));
      if (cBtn) {
        await press(ctry.id, cBtn.data);
        const numMsg = await waitForMsg((m) => m.id > ctry.id && String(m.text || '').length > 0, 30000);
        rec.country = String(cBtn.text || '').slice(0, 60);
        rec.numberScreen = {
          text: String((numMsg && numMsg.text) || '').slice(0, 400),
          buttons: (((numMsg && numMsg.buttons) || []).slice(0, 4)).map((x) => ({ text: String(x.text || '').slice(0, 60), data: String(x.data || '').slice(0, 60) })),
        };
      }
      cur = (await sendText('Get Number')) || cur;
    } catch (e) { rec.error = String((e && (e.message || e)) || e).slice(0, 90); }
    out.services.push(rec);
    await sleep(800);
  }
  log('probe-deep', out.services.map((x) => x.data + ':' + (x.numberScreen ? x.numberScreen.text.slice(0, 24).replace(/\s+/g, ' ') : (x.error || '?'))).join(' | '));
  return out;
};

export const panelMapState = () => ({ map: loadMap(), file: MAP_FILE });
export const setPanelMap = (obj) => {
  const map = loadMap();
  for (const [d, key] of Object.entries(obj || {})) if (SVC_DATA.test(d) && key) map[d] = { key, label: arFor(key), at: Date.now(), manual: true };
  saveMap();
  return loadMap();
};

const MENU_TTL = 4 * 60 * 1000;
/* رسالة Get Number بتتحول لقايمة دول اول ما تتضغط خدمة، فمينفعش رسالة واحدة
   تتشارك بين خدمتين — ولا ينفع نفتح واحدة جديدة كل طلب. الحل: رسالة متكاشة
   لكل خدمة لوحدها، وبنسبق نجهزها في الخلفية بعد اي سحب ناجح. */
const menuFresh = (key) => {
  const e = cache.svcMsgs.get(key);
  return e && Date.now() - e.at < MENU_TTL && !!btnForService(e, key) ? e : null;
};
const serviceMenu = async (serviceId, t = null) => {
  const key = String(serviceId || '').toLowerCase();
  if (!SMSLY_SERVICE[key]) throw new Error('unknown-service');
  const hit = menuFresh(key);
  if (hit) { if (t) t.menuMs = 0; return hit; }
  const t0 = Date.now();
  let menu = await sendText('Get Number');
  let msg = btnForService(menu, key) ? menu : await waitForMsg((m) => !!btnForService(m, key), 10000);
  /* مفيش زرار للخدمة دي؟ الخريطة ناقصة — نكتشفها مرة ونحاول تاني */
  if (!msg) {
    await discoverPanelMap().catch(() => {});
    menu = await sendText('Get Number');
    msg = btnForService(menu, key) ? menu : await waitForMsg((m) => !!btnForService(m, key), 10000);
  }
  if (!msg) return null;
  cache.svcMsgs.set(key, { id: msg.id, svc: key, at: Date.now(), buttons: msg.buttons || [] });
  if (t) t.menuMs = Date.now() - t0;
  return msg;
};
const warmMenu = (serviceId) => {
  const key = String(serviceId || '').toLowerCase();
  if (!SMSLY_SERVICE[key]) return;
  if (menuFresh(key)) return;
  const last = cache.svcWarm.get(key) || 0;
  if (Date.now() - last < 2 * 60 * 1000) return;
  cache.svcWarm.set(key, Date.now());
  const t = setTimeout(() => { serviceMenu(key).catch(() => {}); }, 50);
  try { t.unref?.(); } catch {}
};

const botServices = async () => {
  if (cache.services && Date.now() - cache.servicesAt < 15 * 60 * 1000) return cache.services;
  let menu = await sendText('Get Number');
  let host = serviceButtons(menu).length ? menu : await waitForMsg((m) => serviceButtons(m).length >= 2, 15000);
  if (!host || !serviceButtons(host).length) {
    log('services-empty', `${((host && host.buttons) || []).map((b) => b.text).join('|').slice(0, 80)}`);
    return [];
  }
  const build = () => serviceButtons(host).map((b) => {
    const hit = loadMap()[String(b.data)];
    if (hit && hit.key) return { id: hit.key, label: arFor(hit.key) };
    const byName = SMSLY_LABELS.find((l) => l.re.test(String(b.text || '').trim()));
    return byName ? { id: byName.id, label: byName.ar } : null;
  }).filter(Boolean);
  let list = build();
  if (!list.length) {
    /* منيو أيقونات من غير خريطة: نكتشف مرة ونجيب المنيو تاني */
    await discoverPanelMap().catch(() => {});
    menu = await sendText('Get Number');
    host = serviceButtons(menu).length ? menu : await waitForMsg((m) => serviceButtons(m).length >= 2, 15000);
    list = host ? build() : [];
  }
  if (!list.length) { log('services-empty', `unknown-buttons=${serviceButtons(host || {}).length}`); return []; }
  cache.services = list; cache.servicesAt = Date.now();
  /* المنيو المقروء هنا صالح كمرجع، بس مش بنكاشه كرسالة خدمة: الضغط عليه بيحوّله لقايمة دول خدمة واحدة. */
  return list;
};

/* تسخين قايمة الدول في الخلفية: أول ضغطة على خدمة كانت بتستنى البانل لحد ٦٥ ثانية
   قبل ما تبعت أي حاجة، فالمستخدم كان بيشوف «مفيش رد» خالص. */
export const warmCountries = (serviceId) => {
  const key = String(serviceId || '');
  const c = cache.countries.get(key);
  if (c && Date.now() - c.at < 10 * 60 * 1000) return Promise.resolve(c.list);
  cache.ctryBusy = cache.ctryBusy || new Map();
  if (cache.ctryBusy.has(key)) return cache.ctryBusy.get(key);
  const p = Promise.resolve()
    .then(() => botCountries(key))
    .catch(() => null)
    .finally(() => { try { cache.ctryBusy.delete(key); } catch {} });
  cache.ctryBusy.set(key, p);
  return p;
};

/* آخر قايمة ناجحة لكل خدمة على الديسك: لو البانل وقع لحظة، بنعرض آخر قايمة
   حقيقية جاية منه (معلّمة إنها من كاش) بدل أي قايمة من عندنا. */
const CTRY_DIR = path.join(process.env.RAILWAY_VOLUME_MOUNT_PATH || '/data', 'numbers');
const ctryFile = (key) => path.join(CTRY_DIR, 'ctry-' + String(key || '').replace(/[^a-z0-9_]/gi, '') + '.json');
const saveCountries = (key, list) => {
  try { fs.mkdirSync(CTRY_DIR, { recursive: true }); fs.writeFileSync(ctryFile(key), JSON.stringify({ at: Date.now(), list })); } catch {}
};
const loadCountries = (key) => {
  try {
    const j = JSON.parse(fs.readFileSync(ctryFile(key), 'utf8'));
    if (j && Array.isArray(j.list) && j.list.length) return { list: j.list, at: Number(j.at) || 0 };
  } catch {}
  return null;
};
/* FLOOD_WAIT: تيليجرام بيقول استنى كام ثانية — بنستنى لو الرقم صغير ونحاول
   تاني، بدل ما الطلب يفشل ويبان كأن البانل مردش. */
const floodSec = (e) => { const m = String((e && (e.message || e)) || '').match(/FLOOD_WAIT_(\d+)/i); return m ? Number(m[1]) : 0; };

const botCountries = async (serviceId) => {
  const key = String(serviceId || '');
  const cached = cache.countries.get(key);
  if (cached && Date.now() - cached.at < 10 * 60 * 1000) return cached.list;
  const re = SMSLY_SERVICE[key.toLowerCase()];
  if (!re) return [];
  /* نفس سبب السحب: الرسالة المحفوظة ممكن تكون واقفة على شاشة الأرقام،
     وقتها بنقرا الأرقام كأنها دول. قايمة الدول بتتبني من منيو جديد. */
  cache.svcMsgs.delete(key);
  cache.svcWarm.delete(key);
  const looksCountries = (m) => !!m && (m.buttons || []).some((b) => parseCountryBtn(b.text));
  let ctryMsg = null;
  let stage = 'menu';
  for (let attempt = 1; attempt <= 2 && !ctryMsg; attempt++) {
    try {
      stage = 'menu';
      const svcMsg = attempt === 1 ? await serviceMenu(key).catch(() => null) : null;
      const host = svcMsg || await (async () => {
        const menu = await sendText('Get Number');
        return hasSvc(menu, re) ? menu : await waitForMsg((m) => hasSvc(m, re), 20000);
      })();
      if (!host) { stage = 'no-menu'; continue; }
      const btn = btnForService(host, key);
      if (!btn) { stage = 'no-service-btn'; continue; }
      stage = 'press';
      await press(host.id, btn.data);
      stage = 'wait-countries';
      ctryMsg = (await waitEdit(host.id, looksCountries, 40000)) || (await waitForMsg(looksCountries, 25000));
      if (!ctryMsg) stage = 'no-countries-screen';
    } catch (e) {
      const fs2 = floodSec(e);
      stage = fs2 ? 'flood-' + fs2 : 'err';
      log('countries-stage', `${key} ${stage} ${String((e && (e.message || e)) || e).slice(0, 80)}`);
      if (fs2 && fs2 <= 30) { await new Promise((r) => setTimeout(r, fs2 * 1000 + 500)); continue; }
      break;
    }
  }
  if (!ctryMsg) {
    /* مفيش قايمة حقيقية؟ آخر قايمة ناجحة من smslybot (لو موجودة) أفضل من
       إننا نخترع قايمة أو نرجّع فاضي من غير سبب واضح. */
    const last = loadCountries(key);
    if (last) {
      log('countries-stale', `${key} ageMin=${Math.round((Date.now() - last.at) / 60000)} stage=${stage} n=${last.list.length}`);
      cache.countries.set(key, { list: last.list, at: Date.now() - 9 * 60 * 1000 });
      return last.list;
    }
    log('countries-fail', `${key} stage=${stage}`);
    return [];
  }
  const all = (ctryMsg.buttons || []).map((b) => {
    const p = parseCountryBtn(b.text);
    return p ? { id: p.key, name: p.name, count: p.count } : null;
  }).filter(Boolean);
  /* الرقم اللي البانل بيحطه جنب الدولة هو مخزون الخدمة كلها، مش المتاح للسحب
     من الدولة دي — وعرضه كان بيوعد بحاجة مش حقيقية. بنعرض اسم الدولة بس. */
  const list = all.filter((c) => c.count > 0).map((c) => ({ id: c.id, label: arName(c.id, c.name), count: c.count }));
  log('countries', `${key} total=${all.length} usable=${list.length}`);
  if (!list.length) return [];
  cache.countries.set(key, { list, at: Date.now() });
  saveCountries(key, list);
  return list;
};

/* الأرقام: البوت بيعدّل رسالة الدولة وبيبعت الأرقام كأزرار ("🇮🇱 +972...")
   أو كخلايا نسخ، وأحيانًا زرار "Get Number" الأول. */
const pullNumber = async (serviceId, countryId, caller) => {
  const who = String(caller || '');
  if (who !== 'site' && who !== 'bot') throw new Error('caller-required');
  await ensure();
  const re = SMSLY_SERVICE[String(serviceId || '').toLowerCase()];
  if (!re) throw new Error('unknown-service');
  const T = { at: Date.now(), menuMs: null, pressMs: 0, countryMs: 0, numMs: 0 };
  /* منيو البانل رسالة واحدة بتتعدّل باستمرار: بعد سحب، الرسالة المحفوظة بتبقى
     على شاشة الأرقام مش على شاشة الخدمات، فالضغط عليها مش بيعمل حاجة ويرجع
     no-numbers. كل سحب بيبدأ من منيو جديد. */
  cache.svcMsgs.delete(String(serviceId || ''));
  cache.svcWarm.delete(String(serviceId || ''));
  const host = await serviceMenu(serviceId, T);
  if (!host) { log('slow', `${serviceId} menu-timeout`); return { error: 'fetch-failed', stage: 'menu' }; }
  const svcBtn = btnForService(host, String(serviceId || '').toLowerCase());
  if (!svcBtn) return { error: 'fetch-failed', stage: 'menu' };
  const p0 = Date.now();
  await press(host.id, svcBtn.data);
  T.pressMs = Date.now() - p0;
  const wanted = String(countryId || '').toLowerCase();
  const ctryRe = new RegExp('^\\s*' + wanted.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i');
  const hasCtry = (m) => !!m && (m.buttons || []).some((b) => ctryRe.test(b.text) && !MONEY_BTN.test(b.text));
  /* فشل سريع: البانل عادةً بيرد في ٢-٦ ثواني. الانتظار الطويل كان بيخلّي المستخدم
     يستنى دقيقة على رسالة «المصدر مردش في الوقت» — الأفضل نقول بسرعة ونجرّب تاني. */
  const c0 = Date.now();
  /* البانل بيعدل نفس الرسالة، فمفيش داعي نقبل اي رسالة جديدة: waitForMsg كان
     بيلقط رسالة سحب تاني ويقرا منها الارقام — ده اللي خلّى طلب
     whatsapp_call/greece يرجع ارقام مالي (+223). */
  const ctryMsg = (await waitEdit(host.id, hasCtry, Number(process.env.PANEL_COUNTRY_MS || 25000)))
    || (await waitForMsg(hasCtry, Number(process.env.PANEL_COUNTRY_MS2 || 15000)));
  T.countryMs = Date.now() - c0;
  if (!ctryMsg) { log('no-country', `${serviceId}/${countryId} ${T.countryMs}ms`); warmMenu(serviceId); return { error: 'slow', stage: 'country', ms: T.countryMs }; }
  const ctryBtn = (ctryMsg.buttons || []).find((b) => ctryRe.test(b.text) && !MONEY_BTN.test(b.text));
  if (!ctryBtn) return { error: 'no-numbers' };
  await press(ctryMsg.id, ctryBtn.data);
  const numsFromButtons = (m) => ((m?.buttons || [])
    .map((b) => (String(b.text || '').match(PHONE) || [''])[0])
    .filter(Boolean)
    .map((n) => ({ number: n.trim(), label: '' })));
  const hasNum = (m) => !!m && (
    (m.numbers || []).length > 0
    || numsFromButtons(m).length > 0
    || (m.copies || []).some((c) => /^\+?\d{10,15}$/.test(String(c).trim()))
    || /\+?\d{10,15}/.test(String(m.text || ''))
  );
  const n0 = Date.now();
  /* الارقام لازم تيجي من تعديل رسالة البلد اللي ضغطناها، مش من اي رسالة جديدة. */
  let numMsg = await waitEdit(ctryMsg.id, hasNum, Number(process.env.PANEL_NUM_MS || 20000));
  T.numMs = Date.now() - n0;
  const grab = (m) => (m?.buttons || []).find((b) => /get number|get a number|رقم جديد/i.test(b.text) && !MONEY_BTN.test(b.text));
  const g = grab(numMsg);
  if (g && !(numMsg?.numbers || []).length) {
    await press(numMsg.id, g.data);
    numMsg = await waitEdit(numMsg.id, hasNum, 20000);
  }
  if (!numMsg) return { error: 'no-numbers' };
  const numbers = (numMsg.numbers || []).map((n) => ({ number: n.number, label: n.label })).filter((n) => n.number);
  if (!numbers.length) numbers.push(...numsFromButtons(numMsg));
  if (!numbers.length) {
    for (const c of (numMsg.copies || [])) {
      const v = String(c).trim();
      if (/^\+?\d{10,15}$/.test(v)) numbers.push({ number: v, label: '' });
    }
  }
  if (!numbers.length) {
    for (const h of (String(numMsg.text || '').match(PHONE) || [])) numbers.push({ number: h.trim(), label: '' });
  }
  if (!numbers.length) { warmMenu(serviceId); return { error: 'no-numbers', stage: 'numbers', ms: T.numMs }; }
  T.totalMs = Date.now() - T.at;
  log('pull-timing', `${serviceId}/${countryId} menu=${T.menuMs} press=${T.pressMs} country=${T.countryMs} nums=${T.numMs} total=${T.totalMs}`);
  warmMenu(serviceId);
  const at = Date.now();
  for (const n of numbers) { pending.set(norm(n.number), { serviceId, at, caller: who }); }
  for (const [k, v] of pending) if (at - v.at > 30 * 60 * 1000) pending.delete(k);
  owners.claim(numbers, { caller: who, country: String(countryId || ''), serviceId });
  log('number', numbers.map((n) => n.number.slice(0, 6) + '..' + n.number.slice(-3)).join(','));
  return { numbers, id: String(ctryMsg.id) };
};

/* ===== الأكواد: رسايل خاصة من البانل نفسه =====
   "📞 Call detected + الرقم" الأول، وبعدها الرقم + 🔑 الكود. */
const pending = new Map();   /* number → { serviceId, at, caller } */
/* ===== ملكية الرقم والكود والترافيك =====
   كل رقم بيتسجل باسم اللي سحبه (site ولا bot) في owners.js، والكود والترافيك
   بيتبعوا نفس الاسم. الخدمة متشاركة بين الموقع والبوت، فالفصل هنا مش في الأسماء. */
const CALLER_ID = ['site', 'bot'].includes(String(process.env.NUMBERS_CALLER || '')) ? String(process.env.NUMBERS_CALLER) : 'bot';
const callerOf = () => CALLER_ID;
const countryOf = (number) => owners.countryOf(number);
const noteEvent = (caller, country, kind) => owners.noteEvent({ caller, country, kind });
const codeHandlers = new Set();
const seen = new Set();

export const onCode = (handler) => {
  if (typeof handler !== 'function') return () => {};
  codeHandlers.add(handler);
  return () => codeHandlers.delete(handler);
};

const parseCallCode = (text) => {
  const raw = String(text || '');
  const lines = raw.split(/\n/).map((l) => l.trim()).filter(Boolean);
  const numLine = lines.find((l) => /📞/.test(l) && /\d{10,15}/.test(l));
  const codeLine = lines.find((l) => /🔑/.test(l) && /\d{3,8}/.test(l));
  const number = numLine ? (numLine.match(/\+?\d{10,15}/) || [''])[0].replace(/\D/g, '') : '';
  const code = codeLine ? (codeLine.match(/\d{3,8}/) || [''])[0] : '';
  const detected = /call detected|⏳/i.test(raw);
  if (!number && !code && !detected) return null;
  return { number, code, detected };
};

/* smslybot بيبعت الكود في رسالة خاصة، وفورمات الرسالة مش ثابت (مش دايمًا
   سطور 📞/🔑). البارسير العام بيدوّر على رقم طويل (٩–١٥ رقم) وكود (٤–٨ أرقام)
   في نفس الرسالة. من غير رقم ومن غير كلمة تدل على كود، مش بنعتبرها كود. */
const parseLooseCode = (text) => {
  const raw = String(text || '');
  if (!raw) return null;
  const norm2 = raw.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));
  const nums = (norm2.match(/\+?\d[\d\s\-()]{8,17}\d/g) || [])
    .map((x) => x.replace(/\D/g, '')).filter((d) => d.length >= 9 && d.length <= 15);
  const number = nums.sort((a, b) => b.length - a.length)[0] || '';
  let rest = norm2;
  if (number) rest = rest.split(number).join(' ');
  const looksCode = /code|كود|رمز|otp|verification|تأكيد|confirm/i.test(norm2);
  const cands = (rest.match(/(?<!\d)\d{3,4}[\s\-]?\d{3,4}(?!\d)|(?<!\d)\d{4,8}(?!\d)/g) || [])
    .map((x) => x.replace(/\D/g, '')).filter((d) => d.length >= 4 && d.length <= 8);
  const code = cands[0] || '';
  if (!code) return null;
  if (!number && !looksCode) return null;
  return { number, code, loose: true };
};

/* كود الدولة من الرقم نفسه — النشاط الحقيقي بييجي من رسايل البانل في الشات،
   والأرقام اللي فيها مش دايمًا من سحبنا فمالهاش claim عندنا. كود الاتصال بيدينا
   الدولة من غير تخمين. */
const DIAL = {
  20: 'egypt', 27: 'south africa', 30: 'greece', 31: 'netherlands', 32: 'belgium', 33: 'france',
  34: 'spain', 36: 'hungary', 39: 'italy', 40: 'romania', 41: 'switzerland', 43: 'austria',
  44: 'united kingdom', 45: 'denmark', 46: 'sweden', 47: 'norway', 48: 'poland', 49: 'germany',
  51: 'peru', 52: 'mexico', 53: 'cuba', 54: 'argentina', 55: 'brazil', 56: 'chile', 57: 'colombia',
  58: 'venezuela', 60: 'malaysia', 61: 'australia', 62: 'indonesia', 63: 'philippines', 64: 'new zealand',
  65: 'singapore', 66: 'thailand', 81: 'japan', 82: 'south korea', 84: 'vietnam', 86: 'china',
  90: 'turkey', 91: 'india', 92: 'pakistan', 93: 'afghanistan', 94: 'sri lanka', 95: 'myanmar',
  98: 'iran', 212: 'morocco', 213: 'algeria', 216: 'tunisia', 218: 'libya', 220: 'gambia',
  221: 'senegal', 222: 'mauritania', 223: 'mali', 224: 'guinea', 225: 'cote d ivoire', 226: 'burkina faso',
  227: 'niger', 228: 'togo', 229: 'benin', 230: 'mauritius', 231: 'liberia', 232: 'sierra leone',
  233: 'ghana', 234: 'nigeria', 235: 'chad', 236: 'central african republic', 237: 'cameroon',
  238: 'cape verde', 239: 'sao tome and principe', 240: 'equatorial guinea', 241: 'gabon', 242: 'congo',
  243: 'democratic republic of the congo', 244: 'angola', 245: 'guinea-bissau', 249: 'sudan', 250: 'rwanda',
  251: 'ethiopia', 252: 'somalia', 253: 'djibouti', 254: 'kenya', 255: 'tanzania', 256: 'uganda',
  257: 'burundi', 258: 'mozambique', 260: 'zambia', 261: 'madagascar', 263: 'zimbabwe', 264: 'namibia',
  265: 'malawi', 266: 'lesotho', 267: 'botswana', 268: 'eswatini', 269: 'comoros', 350: 'gibraltar',
  351: 'portugal', 352: 'luxembourg', 353: 'ireland', 354: 'iceland', 355: 'albania', 356: 'malta',
  357: 'cyprus', 358: 'finland', 359: 'bulgaria', 370: 'lithuania', 371: 'latvia', 372: 'estonia',
  373: 'moldova', 374: 'armenia', 375: 'belarus', 376: 'andorra', 377: 'monaco', 380: 'ukraine',
  381: 'serbia', 382: 'montenegro', 383: 'kosovo', 385: 'croatia', 386: 'slovenia', 387: 'bosnia and herzegovina',
  389: 'macedonia', 420: 'czechia', 421: 'slovakia', 423: 'liechtenstein', 501: 'belize', 502: 'guatemala',
  503: 'el salvador', 504: 'honduras', 505: 'nicaragua', 506: 'costa rica', 507: 'panama', 509: 'haiti',
  591: 'bolivia', 592: 'guyana', 593: 'ecuador', 595: 'paraguay', 598: 'uruguay', 673: 'brunei',
  855: 'cambodia', 856: 'laos', 880: 'bangladesh', 886: 'taiwan', 960: 'maldives', 961: 'lebanon',
  962: 'jordan', 963: 'syria', 964: 'iraq', 965: 'kuwait', 966: 'saudi arabia', 967: 'yemen',
  968: 'oman', 970: 'palestine', 971: 'united arab emirates', 972: 'israel', 973: 'bahrain', 974: 'qatar',
  975: 'bhutan', 976: 'mongolia', 977: 'nepal', 992: 'tajikistan', 993: 'turkmenistan', 994: 'azerbaijan',
  995: 'georgia', 996: 'kyrgyzstan', 998: 'uzbekistan',
};
const countryFromMsisdn = (number) => {
  const d = String(number || '').replace(/\D/g, '');
  if (d.length < 8) return null;
  for (const len of [3, 2, 1]) {
    const hit = DIAL[d.slice(0, len)];
    if (hit) return hit;
  }
  return null;
};

const isFromPanel = (msg) => {
  const ids = [msg.chat?.id, msg.sender?.id, msg.chat?.username, msg.sender?.username]
    .filter((x) => x !== undefined && x !== null).map(String);
  return ids.some((x) => x.toLowerCase() === PANEL.toLowerCase());
};

const handleIncoming = (msg) => {
  try {
    if (!isFromPanel(msg)) return;
    const n = normalize(msg);
    const cc = parseCallCode(n.text) || parseLooseCode(n.text);
    if (!cc) return;
    /* «call detected» = الرقم بيتكلم دلوقتي: إشارة حياة للدولة قبل ما الكود يوصل */
    if (cc.detected && !cc.code) {
      const num = cc.number || latestPending();
      const ctry1 = countryOf(num) || countryFromMsisdn(num);
      noteEvent(owners.ownerOf(num) || CALLER_ID, ctry1, 'call');
      log('traffic-call', `${ctry1 || '?'} caller=${owners.ownerOf(num) || CALLER_ID}`);
      return;
    }
    if (!cc.code) return;
    const number = cc.number || latestPending();
    if (!number) { log('code-no-number', maskCode(cc.code)); return; }
    const key = `${number}:${cc.code}`;
    if (seen.has(key)) return;
    seen.add(key);
    if (seen.size > 500) seen.clear();
    const owner = owners.ownerOf(number);
    const serviceId = pending.get(norm(number))?.serviceId || null;
    const rec = owners.noteCode({ number, code: cc.code, caller: owner, serviceId });
    /* النشاط بيتحسب من الرسالة نفسها مهما كان الرقم بتاعنا أو لأ — ده المصدر
       الحقيقي اللي المستخدم شايفه في شات البانل. */
    const ctry = countryOf(number) || countryFromMsisdn(number);
    noteEvent(owner || CALLER_ID, ctry, 'code');
    log('traffic-code', `${ctry || '?'} caller=${owner || CALLER_ID}`);
    log('code', `${cc.loose ? 'loose ' : ''}${norm(number).slice(0, 6)}..${norm(number).slice(-3)} → ${maskCode(cc.code)} owner=${(rec && rec.caller) || 'unclaimed'}`);
    for (const h of codeHandlers) { try { h({ number: norm(number), code: cc.code, serviceId, caller: owner, at: Date.now() }); } catch (e) { log('handler', String(e && e.message || e).slice(0, 80)); } }
  } catch (e) { log('incoming', String(e && e.message || e).slice(0, 80)); }
};

/* قنوات الأكواد: الأكواد مش بتيجي في شات البانل، بتيجي في قنوات الخدمة. القناة
   الافتراضية دي بتاعة SMSly، وERIN_CODE_CHANNELS بيضيف غيرها. */
/* -1003727314790 (٢٥/١٢ ٠٦:٣٢Z) بقى CHANNEL_INVALID من تيليجرام نفسه — القناة اتشالت/اتقفلت،
   فشيلناها من الافتراضي عشان مفيش طلب بيروح عليها. لو رجعت بقناة جديدة، حط الـid الجديد
   في ERIN_CODE_CHANNELS. */
const CODE_CHANNELS = String(process.env.ERIN_CODE_CHANNELS || '-1003560932393,-1003967414388')
  .split(',').map((x) => x.trim()).filter(Boolean);

/* ===== سجل قنوات الأكواد: المكتشَفة والميتة =====
   القنوات بتموت من غير سابق إنذار (قناتين في يوم ٢٥/١٢)، والـid الثابت في الكود
   بيبقى ميت في نص يوم. السجل ده هو اللي بيتحرك: القنوات اللي الاكتشاف بيلاقيها
   بتتضاف هنا، والميتة بتتشال بعد ٣ قراءات فاشلة متتالية بس (مش مرة واحدة) عشان
   غلطة عابرة ما تضيّعش قناة شغالة، وبعد ٦ ساعات بنجربها تاني. الملف على /data
   عشان يفضل بعد الريستارت. */
const CHAN_STORE = String(process.env.ERIN_CHANNEL_STORE || '/data/erin_channels.json');
const CHAN_RETRY_MS = Number(process.env.ERIN_CHANNEL_RETRY_MIN || 360) * 60 * 1000;
const CHAN_STATE = { added: {}, dead: {} };
let chanStateLoaded = false;
const chanStateLoad = () => {
  if (chanStateLoaded) return CHAN_STATE;
  chanStateLoaded = true;
  try {
    const j = JSON.parse(fs.readFileSync(CHAN_STORE, 'utf8'));
    if (j && typeof j === 'object') {
      if (j.added && typeof j.added === 'object') CHAN_STATE.added = j.added;
      if (j.dead && typeof j.dead === 'object') CHAN_STATE.dead = j.dead;
    }
  } catch { /* أول مرة: مفيش ملف */ }
  return CHAN_STATE;
};
const chanStateSave = () => {
  try {
    fs.mkdirSync(path.dirname(CHAN_STORE), { recursive: true });
    const tmp = CHAN_STORE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify({ added: CHAN_STATE.added, dead: CHAN_STATE.dead }, null, 1));
    fs.renameSync(tmp, CHAN_STORE);
  } catch (e) { log('chdisc-save', String(e && e.message || e).slice(0, 60)); }
};
const discoveredIds = () => Object.keys(chanStateLoad().added);
const isDiscovered = (id) => !!chanStateLoad().added[String(id)];
const chanBlocked = (id) => {
  const d = chanStateLoad().dead[String(id)];
  if (!d || !d.fails || d.fails < 3) return false;
  return !(d.retryAt && Date.now() >= d.retryAt);
};
const chanFail = (id, why) => {
  const st = chanStateLoad();
  const k = String(id);
  const d = st.dead[k] || { fails: 0 };
  d.fails += 1;
  d.why = String(why || '').slice(0, 70);
  d.at = Date.now();
  if (d.fails >= 3) d.retryAt = Date.now() + CHAN_RETRY_MS;
  st.dead[k] = d;
  chanStateSave();
  return d;
};
const chanOk = (id) => {
  const st = chanStateLoad();
  const k = String(id);
  if (!st.dead[k]) return;
  const was = st.dead[k].fails || 0;
  delete st.dead[k];
  chanStateSave();
  if (was >= 3) log('chdisc-revived', k);
};
const chanAdd = (id, info) => {
  const st = chanStateLoad();
  const k = String(id);
  if (st.added[k]) return false;
  st.added[k] = {
    at: Date.now(),
    title: String((info && info.title) || '').slice(0, 60),
    hits: Number((info && info.hits) || 0),
  };
  chanStateSave();
  log('chdisc-added', `${k} ${st.added[k].title} hits=${st.added[k].hits}`);
  return true;
};
/* القنوات اللي بنقراها فعلاً = الثابتة + المكتشَفة − الميتة. */
const activeCodeChannels = () => {
  const out = [];
  for (const id of [...CODE_CHANNELS, ...discoveredIds()]) {
    const k = String(id);
    if (!k || out.includes(k) || chanBlocked(k)) continue;
    out.push(k);
  }
  return out;
};
const activeTrafficChannels = () => {
  const out = [];
  for (const id of [...TRAFFIC_CHANNELS, ...discoveredIds().map(Number)]) {
    const k = String(id);
    if (!k || out.includes(k) || chanBlocked(k)) continue;
    out.push(id);
  }
  return out;
};

const peerOfChat = async (chatId) => {
  const raw = String(chatId || '').trim();
  if (/^-?\d+$/.test(raw)) return Number(raw);
  try { return await client.resolvePeer(raw.replace(/^@/, '')); } catch { return raw.replace(/^@/, ''); }
};

async function scanCodesChannel(chatId, limit = 20) {
  const peer = await peerOfChat(chatId);
  const h = await client.getHistory(peer, { limit });
  let n = 0;
  for (const raw of (h || [])) {
    const m = normalize(raw);
    const cc = parseCallCode(m.text) || parseLooseCode(m.text);
    if (!cc || !cc.code) continue;
    const num = cc.number || '';
    const ctry = countryFromMsisdn(num) || countryOf(num);
    if (!ctry) continue;
    const key = 'ch:' + num + ':' + cc.code;
    if (seen.has(key)) continue;
    seen.add(key);
    noteEvent(owners.ownerOf(num) || CALLER_ID, ctry, 'code');
    n += 1;
  }
  return n;
}

async function backfillPanelTraffic() {
  let n = 0;
  try {
    const h = await history(25);
    for (const m of h) {
      const cc = parseCallCode(m.text) || parseLooseCode(m.text);
      if (!cc || !cc.code) continue;
      const num = cc.number || '';
      const ctry = countryFromMsisdn(num) || countryOf(num);
      if (!ctry) continue;
      noteEvent(owners.ownerOf(num) || CALLER_ID, ctry, 'code');
      n += 1;
    }
  } catch (e) { log('traffic-backfill-err', String(e && e.message || e).slice(0, 60)); }
  const chans = activeCodeChannels();
  for (const ch of chans) {
    try { n += await scanCodesChannel(ch, 20); }
    catch (e) { log('codes-chan-err', `${ch} ${String(e && e.message || e).slice(0, 60)}`); }
  }
  log('traffic-backfill', `n=${n} channels=${chans.length}`);
}

/* مسح دوري لقنوات الأكواد — النشاط بيتحدّث من غير ما حد يضغط حاجة. */
function startCodesWatch() {
  const every = Math.max(30000, Number(process.env.ERIN_CODE_SCAN_MS || 60000));
  const t = setInterval(() => {
    (async () => { for (const ch of activeCodeChannels()) { try { await scanCodesChannel(ch, 20); } catch {} } })().catch(() => {});
  }, every);
  try { t.unref?.(); } catch {}
}

function installListeners(c) {
  try { c.onNewMessage.add((msg) => handleIncoming(msg)); } catch (e) { log('listener', String(e && e.message || e).slice(0, 60)); }
  try { c.onEditMessage.add((msg) => handleIncoming(msg)); } catch (e) {}
}

/* رسالة من البانل من غير رقم: بنحتاج نعرف الرقم المقصود من آخر سحب.
   لو آخر سحبين لناحيتين مختلفين في نفس الدقايق، مش بنحسبها لحد (caller=null)
   بدل ما نرميها على الناحية الغلط. */
const latestPending = () => {
  const now = Date.now();
  const recent = [...pending.entries()].filter(([, v]) => now - v.at < 5 * 60 * 1000);
  if (!recent.length) return '';
  if (new Set(recent.map(([, v]) => v.caller)).size > 1) return '';
  return recent.sort((a, b) => b[1].at - a[1].at)[0][0];
};

/* آخر رسايل من شات البانل بأرقام مقنّعة — للتأكد من فورمات رسالة الكود
   من غير ما نطبع كود كامل في أي لوج أو رد. */
export const panelMessages = async (limit = 15, chatId = null) => {
  await ensure();
  let h;
  if (chatId) {
    const peer = await peerOfChat(chatId);
    h = ((await client.getHistory(peer, { limit: Math.min(300, Math.max(1, Number(limit) || 15)) })) || []).map(normalize);
  } else {
    h = await history(Math.min(50, Math.max(1, Number(limit) || 15)));
  }
  return h.map((m) => ({
    id: m.id,
    at: Number(new Date((m && m.date) || 0)) || null,
    at: m.at || null,
    text: String(m.text || '').replace(/\d{4,8}/g, '••••').slice(0, 300),
    buttons: ((m.buttons || []).length || 0),
  }));
};

/* قنوات/جروبات حساب البوت اللي وصل عليها كلام قريب — للتشخيص بس:
   بنشوف القناة اللي فيها أكواد الخدمة بدل ما نخمّن. */
export const dialogs = async (limit = 40) => {
  await ensure();
  const out = [];
  const seen = new Set();
  const list = [];
  /* الفولدر الرئيسي أول (من غير folder)، وبعده الأرشيف — لو الأرشيف رفض
     مش بنخسر الليستة الأساسية. */
  for (const folder of [null, 'archive']) {
    try {
      const params = { limit: Math.min(200, Math.max(1, Number(limit) || 40)) };
      if (folder) params.folder = folder;
      for await (const d of client.iterDialogs(params)) {
        const k = String((d && d.peer && d.peer.id) || '');
        if (!k || seen.has(k)) continue;
        seen.add(k); list.push(d);
      }
    } catch (e) { /* فولدر مش موجود */ }
  }
  for (const d of list) {
    const p = (d && d.peer) || {};
    const lm = (d && d.lastMessage) || null;
    const kind = String(p.type || '');
    const raw = p.id != null ? String(p.id) : '';
    const id = kind === 'channel' && raw ? `-100${raw}` : raw;
    out.push({
      id,
      title: String(p.title || p.displayName || p.username || '').slice(0, 60),
      kind,
      at: Number(new Date((lm && lm.date) || 0)) || null,
      preview: String((lm && lm.text) || '').replace(/\d{4,8}/g, '••••').slice(0, 120),
    });
  }
  return out;
};

/* ===== اكتشاف قنوات الأكواد =====
   البانل بيغيّر قنواته، والـid الثابت في الكود بيبقى ميت في نص يوم. هنا الحساب
   بيدوّر بنفسه على القنوات من الديالوجز اللي شايفها:
   - الترشيح الأول بالاسم/آخر رسالة (إشارة كود) عشان ما نقراش ٢٠٠ قناة كل ساعة.
   - التأكيد من الهيستوري نفسه: لازم رسالتين على الأقل في آخر ١٥ رسالة تطلع منهم
     أحداث كود فعلية بالخدمة (واتساب/تليجرام/فيسبوك) — الاسم لوحده مش دليل.
   - قناة واحدة على الأقل من الأحداث دي تكون في آخر ساعتين، عشان ما نضيفش قناة
     قديمة قافلة.
   - ما بنشيلش قناة غير بعد ٣ قراءات فاشلة متتالية (في trafficEvents). */
export const discoverCodeChannels = async (opts = {}) => {
  await ensure();
  const limit = Math.min(200, Math.max(20, Number(opts.limit || 120)));
  const minHits = Math.max(2, Number(opts.minHits || 2));
  const freshMs = Math.max(0, Number(opts.freshMin || 120)) * 60 * 1000;
  const known = new Set([...CODE_CHANNELS.map(String), ...discoveredIds()]);
  const seen = new Set();
  const list = [];
  for (const folder of [null, 'archive']) {
    try {
      const params = { limit };
      if (folder) params.folder = folder;
      for await (const d of client.iterDialogs(params)) {
        const k = String((d && d.peer && d.peer.id) || '');
        if (!k || seen.has(k)) continue;
        seen.add(k);
        list.push(d);
      }
    } catch { /* فولدر مش موجود */ }
  }
  const HINT = /whats ?app|telegram|facebook|otp|code|sms|كود|رمز/i;
  const SVC = new Set(['whatsapp', 'telegram', 'facebook']);
  let candidates = 0;
  const added = [];
  const skipped = [];
  for (const d of list) {
    const p = (d && d.peer) || {};
    const raw = p.id != null ? String(p.id) : '';
    /* القنوات بتيجي من المكتبة بنوع 'chat' والـid بيبدأ بـ-100 — النوع مش بيفرّق
       قناة عن جروب هنا، فالفلتر على شكل الـid نفسه (وبنسند 'channel' كمان لو
       النسخة بترجّعه). */
    const id = /^-100\d+$/.test(raw) ? raw
      : (String(p.type || '') === 'channel' && raw ? `-100${raw}` : '');
    if (!id) continue;
    if (known.has(id) || chanBlocked(id)) continue;
    const title = String(p.title || p.displayName || p.username || '');
    const preview = String((d && d.lastMessage && d.lastMessage.text) || '');
    if (!HINT.test(title) && !HINT.test(preview)) continue;
    candidates += 1;
    let hits = 0;
    let fresh = 0;
    let msgs = 0;
    try {
      const h = await client.getHistory(Number(id), { limit: 15 });
      for (const rawMsg of (h || [])) {
        msgs += 1;
        const m = normalize(rawMsg);
        const at = Number(new Date((m && m.date) || 0)) || 0;
        const evs = parseTrafficText(String(m.text || ''), at)
          .filter((e) => e && e.kind === 'code' && SVC.has(String(e.service || '')));
        if (!evs.length) continue;
        hits += 1;
        if (at && Date.now() - at <= freshMs) fresh += 1;
      }
    } catch (e) {
      skipped.push({ id, why: String((e && e.message) || e).slice(0, 50) });
      continue;
    }
    if (hits >= minHits && fresh >= 1) {
      if (chanAdd(id, { title, hits })) added.push({ id, title: title.slice(0, 40), hits, fresh, msgs });
      known.add(id);
    } else if (hits) {
      skipped.push({ id, why: `hits=${hits} fresh=${fresh}` });
    }
  }
  log('chdisc-scan', `dialogs=${list.length} candidates=${candidates} added=${added.length} active=${activeTrafficChannels().length}`);
  return {
    ok: true,
    dialogs: list.length,
    candidates,
    added,
    skipped: skipped.slice(0, 10),
    channels: activeTrafficChannels(),
    state: { added: discoveredIds(), dead: Object.keys(chanStateLoad().dead) },
  };
};

function startChannelDiscovery() {
  const every = Math.max(600000, Number(process.env.ERIN_CHDISC_MS || 3600000));
  const run = () => { discoverCodeChannels().catch((e) => log('chdisc-err', String((e && e.message) || e).slice(0, 70))); };
  setTimeout(run, Math.max(60000, Number(process.env.ERIN_CHDISC_FIRST_MS || 180000))).unref?.();
  const t = setInterval(run, every);
  try { t.unref?.(); } catch {}
}

/* لو الكود وصل قبل ما حد يسأل عنه — بس لصاحب الرقم */
export const pullCode = async (number, caller) => {
  const code = owners.codeFor(number, caller);
  return code ? { code } : null;
};

/* ===== العقد اللي Lost بيتكلمه ===== */
/* دول خدمة معيّنة — البوت محتاج القايمة لكل خدمة، مش لواتساب بس */
/* مسح كاش الدول لخدمة واحدة — للقراية الطازة (fresh) في التشخيص. */
export const forgetCountries = (serviceId) => {
  const key = String(serviceId || '');
  try { cache.countries.delete(key); } catch {}
  try { cache.svcMsgs.delete(key); } catch {}
  try { cache.svcWarm.delete(key); } catch {}
  return true;
};

export const countriesFor = async (serviceId) => {
  await ensure();
  return await botCountries(String(serviceId || DEFAULT_SERVICE));
};

/* الأكواد اللي وصلت بعد لحظة معيّنة — لكل ناحية أكوادها بس */
export const recentCodes = (sinceMs = 0, caller) => owners.recentCodes(sinceMs, caller);

export const codeFor = (number, caller) => owners.codeFor(number, caller);

/* إيه الدول اللي شغالة دلوقتي؟ من التدفق الحقيقي اللي الخدمة شافته في النافذة،
   لكل ناحية لوحدها. */
export const workingCountries = (caller) => owners.workingCountries(caller, (id) => (id === 'unknown' ? 'غير معروف' : arName(id, id)));

/* الخدمات الاربعة اللي المنيو بيعرضها — بنسخّن دولها كلها عشان أي ضغطة ترد فورًا */
const WARM_SERVICES = ['whatsapp_call', 'telegram_call', 'whatsapp', 'telegram', 'facebook'];
export const warmAll = async () => {
  try { await discoverPanelMap(); } catch (e) { log('map-warm-err', String(e && e.message || e).slice(0, 60)); }
  for (const svc of WARM_SERVICES) {
    try { await warmCountries(svc); } catch (e) { log('warm-ctry-err', `${svc} ${String(e && e.message || e).slice(0, 60)}`); }
  }
};

export async function listPanel() {
  await ensure();
  const services = await botServices();
  let countries = [];
  try { countries = await botCountries(DEFAULT_SERVICE); } catch (e) { log('countries-err', String(e && e.message || e).slice(0, 80)); }
  return { services, countries };
}

/* ===== العزل (فصل الغنا عن الموسيقى) عبر البوت @s7_E7_Eqxen_bot =====
   نفس منطق البوت القديم بالظبط (نفس التوكن والمطابقة)، بس من جلسة الخدمة —
   عشان البوت مايفتحش عميل تيليجرام خاص بيه لما حد يستخدم .عزل. */
export const separate = async ({ bot = String(process.env.ERIN_SEP_BOT || 'ddddddcdS79970ke_bot').trim() || 'ddddddcdS79970ke_bot', buffer, filename = 'audio.wav', mime = 'audio/wav', timeoutMs = 240000 } = {}) => {
  await ensure();
  const name = String(bot || '').trim().replace(/^https?:\/\/t\.me\//i, '').replace(/^@/, '').replace(/\/.*$/, '');
  if (!name) throw new Error('no-bot');
  if (!buffer || !buffer.length) throw new Error('no-file');
  let peer = null;
  try { peer = await client.resolvePeer(name); } catch (e) { peer = await client.getChat(name); }
  if (!peer) throw new Error('no-peer');
  const t0 = Date.now();
  const token = 'q' + t0.toString(36) + Math.random().toString(36).slice(2, 6);
  sepInflight.set(token, { t0, bot: name });
  const ext = String(filename || 'audio.mp3').split('.').pop() || 'mp3';
  const inName = `erin-${token}.${ext}`;
  await client.sendMedia(peer, InputMedia.document(Buffer.from(buffer), { fileName: inName, fileMimeType: mime, caption: '' }));
  log('separate-sent', `${name} ${inName} ${Math.round((buffer.length || 0) / 1024)}KB`);
  const texts = [];
  let found = [];
  const seenIds = new Set();
  let ambiguous = false;
  while (Date.now() - t0 < timeoutMs) {
    await sleep(3000);
    let h = [];
    try { h = await client.getHistory(peer, { limit: 12 }); } catch { continue; }
    const items = [];
    for (const raw of h || []) {
      const id = Number(String(raw && raw.id != null ? raw.id : 0));
      const txt = String((raw && raw.text) || '').trim();
      if (txt && !seenIds.has(id)) texts.push({ id, text: txt.slice(0, 400) });
      if (!seenIds.has(id)) seenIds.add(id);
      items.push({ id, date: Number(new Date((raw && raw.date) || 0)) || 0, isOutgoing: !!(raw && raw.isOutgoing), media: (raw && raw.media) || null, raw });
    }
    const { matched, fresh } = matchSepFiles({ items, t0, token });
    const hasNewer = [...sepInflight.values()].some((r) => Number(r && r.t0 || 0) > t0);
    const verdict = decideSepFiles({ matched, fresh, hasNewer, waitedMs: Date.now() - t0 });
    if (verdict.take.length) { found = verdict.take; if (found.length >= 2) break; }
    if (verdict.ambiguous) { ambiguous = true; break; }
    if (found.length >= 1 && Date.now() - t0 > 90000) break;
  }
  sepInflight.delete(token);
  const files = [];
  for (const f of found.slice(0, 3)) {
    const rec = { id: f.id, type: f.type, name: f.name, size: f.size, mime: f.mime, bytes: 0, buffer: null };
    try {
      const b = Buffer.from(await client.downloadAsBuffer(f.raw.media));
      rec.bytes = b.length;
      rec.buffer = b;
    } catch (e) { rec.error = String((e && e.message) || e).slice(0, 80); }
    files.push(rec);
  }
  log('separate', `${name} tok=${token} files=${files.map((f) => (f.name || f.type) + ':' + Math.round((f.bytes || 0) / 1024) + 'KB').join(',') || '-'} ${Math.round((Date.now() - t0) / 1000)}s`);
  return { ok: files.length > 0, reason: ambiguous ? 'ambiguous' : (files.length ? 'ok' : 'no-match'), bot: name, token, tookMs: Date.now() - t0, texts, files };
};

/* ===== قراءة وتنضيف حساب كامل (بوت أو موقع) =====
   القراءة مابتغيّرش أي حاجة. التنفيذ بيمشي بقواعد ثابتة ومحتاج تأكيد صريح:
   قناة/سوبر جروب → خروج. جروب → خروج. شات بوت → مسح. شات إنسان → مسح من ناحيته
   بس (من غير revoke، عشان مايمسحش نسخة الطرف التاني). البوتات اللي البوت محتاجها
   وقنواته بتتحفظ. */
const KEEP_BOT_USERNAMES = new Set(['smslybot', 's7_e7_eqxen_bot']);
const keepChannels = () => String(process.env.NUMBERS_KEEP_CHANNELS || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);

const openTargetClient = async (target) => {
  const cfg = loginTargetFor(target);
  if (!cfg) throw new Error('bad-target');
  let sess = targetSessions.get(cfg.key);
  if (!sess) { try { sess = fs.readFileSync(cfg.sessionFile, 'utf8').trim(); } catch (e) { sess = null; } }
  if (!sess) throw new Error('no-session');
  const c = await makeClient();
  await c.start({ session: sess });
  return { client: c, cfg };
};

/* نوع الـpeer في المكتبة بيرجع 'chat' لكل الشاتات (قنوات/سوبر جروب/جروب)،
   فبنفرّق بالمعرّف: -100… = قناة أو سوبر جروب، غير كده جروب عادي. */
const describeDialog = (d) => {
  const peer = d.peer || {};
  const rawType = String(peer.type || 'unknown');
  const id = String(peer.id != null ? peer.id : '');
  const isBot = !!peer.isBot;
  const type = rawType === 'user'
    ? (isBot ? 'bot' : 'user')
    : (id.startsWith('-100') ? 'channel' : (rawType === 'chat' ? 'group' : rawType));
  const username = String(peer.username || '').toLowerCase();
  const title = String(peer.title || peer.displayName || username || '').trim();
  return { id, type, title: title.slice(0, 80), username, unread: Number(d.unreadCount || 0), isBot };
};

const classify = (row) => {
  const t = row.type;
  const u = row.username;
  if (t === 'bot') return KEEP_BOT_USERNAMES.has(u) ? { action: 'keep', why: 'بوت البانل/الفصل' } : { action: 'delete', why: 'شات بوت' };
  if (t === 'channel' || t === 'supergroup') {
    if (keepChannels().includes(u)) return { action: 'keep', why: 'قناة البوت (باليوزر)' };
    if (row.owned) return { action: 'keep', why: 'قناة الحساب نفسه (creator/admin)' };
    return { action: 'leave', why: 'قناة/سوبر جروب' };
  }
  if (t === 'group') return { action: 'leave', why: 'جروب' };
  if (t === 'user') return { action: 'delete', why: 'شات شخصي (بقراره)' };
  return { action: 'keep', why: 'نوع غير معروف' };
};

/* قايمة الشاتات من عميل مفتوح (بنستخدم نفس العميل في التنضيف عشان الكاش
   يبقى دافي — من غيره المكتبة مش بتعرف تحل الشات بالمعرّف لوحده) */
const listDialogs = async (c) => {
  const items = [];
  for await (const d of c.iterDialogs({ limit: 2000 })) items.push(describeDialog(d));
  return items;
};

export const auditAccount = async (target) => {
  const { client: c } = await openTargetClient(target);
  try {
    const items = await listDialogs(c);
    /* القناة اللي الحساب نفسه عاملها (creator/admin) بتتحفظ: دي «قنوات البوت».
       غير كده بتتساب بالخروج منها. */
    for (const it of items) {
      if (it.type !== 'channel' && it.type !== 'group') continue;
      try {
        const me = await c.getChatMember(Number(it.id), 'me');
        const st = String((me && (me.status || me.memberType)) || '');
        if (/creator|admin|owner/i.test(st) || (me && me.isCreator) || (me && me.isAdmin)) { it.owned = true; }
      } catch {}
      await sleep(120);
    }
    const counts = {};
    for (const it of items) counts[it.type] = (counts[it.type] || 0) + 1;
    const plan = items.map((it) => ({ ...it, ...classify(it) }));
    const byAction = plan.reduce((m, x) => { m[x.action] = (m[x.action] || 0) + 1; return m; }, {});
    log('audit', `${target} total=${items.length} ${JSON.stringify(byAction)}`);
    return { ok: true, target, total: items.length, counts, byAction, items: plan };
  } finally { try { await c.destroy(); } catch {} }
};

export const cleanupAccount = async (target, { dry = true, confirm = '' } = {}) => {
  /* عميل واحد لكل العملية: نقرا، نصنّف، ننفّذ — عشان الكاش يفضل دافي والمكتبة
     تعرف تحل كل شات بمعرّفه. */
  const { client: c } = await openTargetClient(target);
  const items = await listDialogs(c);
  for (const it of items) {
    if (it.type !== 'channel' && it.type !== 'group') continue;
    try {
      const me = await c.getChatMember(Number(it.id), 'me');
      const st = String((me && (me.status || me.memberType)) || '');
      if (/creator|admin|owner/i.test(st) || (me && me.isCreator) || (me && me.isAdmin)) it.owned = true;
    } catch {}
    await sleep(120);
  }
  const counts = {};
  for (const it of items) counts[it.type] = (counts[it.type] || 0) + 1;
  const plan = items.map((it) => ({ ...it, ...classify(it) }));
  const byAction = plan.reduce((m, x) => { m[x.action] = (m[x.action] || 0) + 1; return m; }, {});
  const todo = plan.filter((x) => x.action === 'leave' || x.action === 'delete');
  const audit = { total: items.length, counts, byAction, items: plan };
  if (dry) { try { await c.destroy(); } catch {} }
  const summary = {
    ok: true,
    target,
    dry: !!dry,
    total: audit.total,
    counts: audit.counts,
    byAction: audit.byAction,
    kept: plan.filter((x) => x.action === 'keep').map((x) => ({ id: x.id, type: x.type, title: x.title, username: x.username, why: x.why })),
    willLeave: plan.filter((x) => x.action === 'leave').map((x) => ({ id: x.id, type: x.type, title: x.title, username: x.username })),
    willDelete: plan.filter((x) => x.action === 'delete').map((x) => ({ id: x.id, type: x.type, title: x.title, username: x.username })),
  };
  if (dry) return summary;
  if (String(confirm || '').toUpperCase() !== 'DELETE') { try { await c.destroy(); } catch {} throw new Error('confirm-required'); }
  const done = { left: 0, deleted: 0, failed: [] };
  try {
    for (const it of todo) {
      const peer = Number(it.id);
      try {
        if (it.action === 'leave') { await c.leaveChat(peer); done.left += 1; }
        else {
          /* شات إنسان: مسح من ناحيتنا بس (revoke=false) عشان ما نمسحش نسخة حد تاني */
          let target2 = peer;
          try { target2 = await c.resolvePeer(it.username || peer); } catch {}
          await c.deleteHistory(target2, { revoke: it.type !== 'user' });
          done.deleted += 1;
        }
      } catch (e) {
        done.failed.push({ id: it.id, type: it.type, action: it.action, error: String((e && e.message) || e).slice(0, 100) });
      }
      await sleep(350);
    }
  } finally { try { await c.destroy(); } catch {} }
  log('cleanup', `${target} left=${done.left} deleted=${done.deleted} failed=${done.failed.length}`);
  return { ...summary, dry: false, done };
};

/* ===== فحص بوت البانل على حساب معيّن =====
   بيفتح جلسة الحساب، يبعت «Get Number» لبوت البانل، ويقرا الرد.
   الغرض: نتأكد إن الحساب ده يقدر يشوف البانل ويكلّمه قبل ما نعتمد عليه. */
const readPanel = async (c, peer, rounds = 6) => {
  let msgs = [];
  for (let i = 0; i < rounds; i++) {
    await sleep(2500);
    const h = await c.getHistory(peer, { limit: 6 });
    msgs = (h || []).map((m) => ({
      id: Number(String(m.id != null ? m.id : 0)),
      text: String((m.text || '')).slice(0, 160),
      buttons: ((m.markup && m.markup.buttons) || []).flat().map((b) => {
        const bt = (b && b.type) || null;
        const url = (b && b.url) || (bt && bt.url) || (bt && bt.type && bt.type.url) || null;
        const data = (b && b.data) || (bt && bt.data) || (bt && bt.callbackData) || null;
        return { text: String((b && b.text) || ''), url: url || null, data: data ? bytesToStr(data) : null, hasData: !!data, kind: typeof bt === 'string' ? bt : (bt && (bt._ || bt.type)) || null };
      }).filter((b) => b.text).slice(0, 12),
    }));
    if (msgs.some((m) => m.buttons.length)) break;
  }
  return msgs;
};

/* join=true: لو البانل طالب الانضمام لقنواته، ننضم للقنوات (مش أي حاجة مدفوعة)
   وبعدها ندوس Verify ونعيد Get Number. */
export const panelCheck = async (target, { join = false } = {}) => {
  const { client: c } = await openTargetClient(target);
  try {
    let peer = null;
    try { peer = await c.resolvePeer(PANEL); } catch (e) { peer = await c.getChat(PANEL); }
    if (!peer) throw new Error('no-panel-peer');
    const sent = await c.sendText(peer, 'Get Number');
    let msgs = await readPanel(c, peer);
    const joined = [];
    const gate = msgs.find((m) => m.buttons.some((b) => /verify|تحقق/i.test(b.text)));
    if (gate && join) {
      for (const b of gate.buttons) {
        if (!/tg tech|support|number/i.test(b.text)) continue;  /* مش بنلمس أي حاجة مدفوعة */
        const url = String(b.url || '');
        if (!url) continue;
        /* لينك دعوة (t.me/+hash) بيتفتح كدعوة، واليوزر العادي باسمه */
        const isInvite = /\/\+/.test(url);
        const ref = isInvite ? url : url.replace(/^https?:\/\/t\.me\//i, '').replace(/^@/, '').split('/')[0].replace(/\?.*$/, '');
        if (!ref) continue;
        try { await c.joinChat(ref); joined.push(ref); } catch (e) { joined.push(ref + ':' + String((e && e.message) || e).slice(0, 60)); }
        await sleep(1200);
      }
      const vb = gate.buttons.find((b) => /verify|تحقق/i.test(b.text));
      if (vb && vb.data) {
        try { await c.getCallbackAnswer({ chatId: peer, message: gate.id, data: vb.data, timeout: 6000, fireAndForget: true }); } catch (e) { joined.push('verify:' + String((e && e.message) || e).slice(0, 40)); }
      }
      await sleep(1500);
      await c.sendText(peer, 'Get Number');
      msgs = await readPanel(c, peer, 8);
    }
    const answered = msgs.some((m) => m.buttons.length || /service|choose|اختار|select/i.test(m.text));
    const blocked = msgs.some((m) => /join our channels/i.test(m.text));
    log('panel-check', `${target} answered=${answered} blocked=${blocked} joined=${joined.length}`);
    return { ok: true, target, panel: PANEL, peer: String(peer.id != null ? peer.id : ''), sentId: String(sent && sent.id != null ? sent.id : ''), answered, blocked, joined, msgs };
  } finally { try { await c.destroy(); } catch {} }
};

/* ===== تشخيص الحسابات =====
   whoami: مين الحساب اللي الجلسة دي بتاعته (id/username/phone لو متاح).
   phoneCheck: هل فيه حساب تيليجرام على الرقم ده — من غير تسجيل ومن غير ما نبعت كود. */
/* ===== ترافيك قنوات الأوتو-بوت =====
   البانل بينشر كل حدث في قنواته: الدولة + الخدمة + الرقم، و🔑 لو الكود وصل.
   بنقرأ القنوات دي ونعد تكرار الدولة لكل خدمة، والنسبة بتطلع من التكرار نفسه. */
/* قناة واحدة بس: التانية (-1003690918154) بترجع CHANNEL_INVALID من ناحية تيليجرام،
   وقراءتها كل طلب كانت بتضيع وقت وترجّع صفر. اللي مش موجود مش بنقراه. */
const TRAFFIC_CHANNELS = String(process.env.NUMBERS_TRAFFIC_CHANNELS || '-1003646225906,-1003967414388')
  .split(',').map((x) => Number(String(x).trim())).filter((x) => Number.isFinite(x) && x !== 0);
const TRAFFIC_WINDOW_MS = Number(process.env.NUMBERS_TRAFFIC_WINDOW_MIN || 30) * 60 * 1000;
/* قنوات الأكواد بتشيل آخر ٣ ساعات: الكود نفسه بيوصل متفرق، ومحاولة «أونلاين»
   على نص ساعة بس بتخلي الدولة تختفي وهي لسه بتستقبل. */
const CODE_WINDOW_MS = Number(process.env.NUMBERS_CODE_WINDOW_MIN || 180) * 60 * 1000;
const CODE_WINDOW_CHANNELS = new Set(String(process.env.NUMBERS_CODE_WINDOW_CHANNELS || '-1003967414388')
  .split(',').map((x) => Number(String(x).trim())).filter((x) => Number.isFinite(x) && x !== 0));
/* ===== ربط القناة بالمصدر =====
   مصدران مختلفان: قنوات الأكواد (SMS) وقناة المكالمات. قبل كده كنا بنصنّف الحدث
   من نص الرسالة بس، فقناة المكالمات كانت بتمدّ خدمات النص (رسايل #GN/#CM اللي جواها)،
   وقناة النص كانت تمدّ خدمات المكالمات. الربط بقى على القناة نفسها:
   - facebook / telegram / whatsapp  → قنوات الأكواد فقط
   - whatsapp_call / telegram_call    → قناة المكالمات فقط
   ونوع الرسالة جوه القناة بيفضل فلتر تاني (كود جوه قناة مكالمات ميتحسبش لمكالمة). */
const CALL_SOURCE_CHANNELS = new Set(String(process.env.NUMBERS_CALL_CHANNELS || '-1003646225906')
  .split(',').map((x) => Number(String(x).trim())).filter((x) => Number.isFinite(x) && x !== 0));
const channelKind = (id) => (CALL_SOURCE_CHANNELS.has(Number(id)) ? 'call' : 'code');
const TRAFFIC_LIMIT = Number(process.env.NUMBERS_TRAFFIC_LIMIT || 800);
const slug = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const parseTrafficText = (text, at) => {
  const out = [];
  const parts = String(text || '').split(/(?=[\u{1F1E6}-\u{1F1FF}]{2})/u);
  for (const part of parts) {
    const m = part.match(/^([\u{1F1E6}-\u{1F1FF}]{2})\s*([A-Za-z][A-Za-z .'\-]{2,30}?)\s*\|/u);
    if (!m) continue;
    const country = m[2].trim();
    const label = part.match(/📱\s*([A-Za-z][A-Za-z /]{2,24}?)\s*📞/);
    const kind = part.includes('🔑') ? 'code' : (part.includes('📞') || /call/i.test(part) ? 'call' : null);
    if (!kind) continue;
    out.push({ country, id: slug(country), service: label ? slug(label[1]) : null, kind, at });
  }
  /* صيغة قناة الأكواد الحقيقية: «🏳️ #DZ ▪️ … Your WhatsApp code: …» —
     الدولة من كود ISO جوه الرسالة، والخدمة من نصها. */
  const regionNames = (() => { try { return new Intl.DisplayNames(['en'], { type: 'region' }); } catch (e) { return null; } })();
  for (const part of parts) {
    const m = part.match(/#([A-Z]{2})\b/);
    if (!m) continue;
    const iso = m[1];
    const country = regionNames ? (regionNames.of(iso) || iso) : iso;
    const svc = /whats ?app/i.test(part) ? 'whatsapp'
      : (/telegram/i.test(part) ? 'telegram'
        : (/facebook/i.test(part) ? 'facebook' : null));
    out.push({ country, iso, id: slug(country), service: svc, kind: 'code', at });
  }
  /* صيغة قناة الأكواد: «🇸🇩 Sudan 💬 WS» — علم + اسم الدولة + علامة الخدمة
     (WS=واتساب، TG=تليجرام، FB=فيسبوك، ومكالمة لو فيها 📞 أو call). */
  for (const part of parts) {
    if (part.includes('|')) continue;
    const m = part.match(/^([\u{1F1E6}-\u{1F1FF}]{2})\s*([A-Za-z][A-Za-z .'\-]{2,30}?)\s*(?=[\u{1F300}-\u{1FAFF}]|$)/u);
    if (!m) continue;
    const country = m[2].trim();
    const isCall = /📞|\bcall\b/i.test(part);
    const svc = /\bWS\b|\bWSB\b|whatsapp/i.test(part) ? 'whatsapp'
      : (/\bTG\b|telegram/i.test(part) ? 'telegram'
        : (/\bFB\b|facebook/i.test(part) ? 'facebook' : null));
    const kind = isCall ? 'call' : 'code';
    out.push({ country, id: slug(country), service: svc, kind, at });
  }
  return out;
};

let trafficCache = { at: 0, events: [], channels: [] };
const trafficEvents = async (fresh) => {
  if (!fresh && trafficCache.at && Date.now() - trafficCache.at < 60000) return trafficCache;
  const events = [];
  const used = [];
  for (const id of activeTrafficChannels()) {
    /* قناة عدّت ٣ قراءات فاشلة متتالية بنسيبها لآخر العملية بدل ما نعيد عليها كل
       طلب — القراءة الفاشلة مش بترجّع أرقام ولا بتنفع. الفشل الواحد مش كفاية:
       تيليجرام بيرفض قراءة عابرة، ومش عايزين نضيّع قناة شغالة بسببها. */
    if (chanBlocked(id)) { used.push({ id, skipped: true }); continue; }
    try {
      const h = await client.getHistory(id, { limit: TRAFFIC_LIMIT });
      let n = 0;
      for (const m of h || []) {
        const at = Number(new Date((m && m.date) || 0)) || 0;
        const win = (CODE_WINDOW_CHANNELS.has(id) || isDiscovered(id)) ? CODE_WINDOW_MS : TRAFFIC_WINDOW_MS;
        if (!at || Date.now() - at > win) continue;
        /* الرسايل الغنية (richMessage) نصها في الجدول مش في m.text — من غير
           normalize القناة بترجع صفر أحداث وهي شغالة. */
        const body = (m && m.text) || (m && m.raw && m.raw.richMessage ? normalize(m).text : '');
        const parsed = parseTrafficText(body, at);
        const chk = channelKind(id);
        /* علامة TGT في نص رسالة المكالمة = تليجرام (ظاهرة 14 مرة في قناة المكالمات
           وصفر في قنوات الأكواد). السطر اللي فيه TGT لتليجرام كول بس، واللي من غيرها
           لواتساب كول بس — مفيش سطر يتحسب في الاتنين. */
        const hasTgt = chk === 'call' && /TGT/i.test(String(body || ''));
        if (parsed.length) {
          for (const e of parsed) { e.chKind = chk; e.tgt = hasTgt; if (chk === 'call') e.kind = 'call'; }
          events.push(...parsed); n += parsed.length;
        }
      }
      chanOk(id);
      used.push({ id, events: n });
    } catch (e) {
      const why = String((e && e.message) || e).slice(0, 70);
      if (/CHANNEL_INVALID|CHANNEL_PRIVATE|400/i.test(why)) {
        const d = chanFail(id, why);
        if (d.fails >= 3) log('traffic-dead', `${id} ${why} — ${d.fails} قراءات فاشلة، متشالة لحد ${new Date(d.retryAt).toISOString()}`);
        else log('traffic-fail', `${id} ${why} — ${d.fails}/3`);
      }
      used.push({ id, error: why });
    }
  }
  trafficCache = { at: Date.now(), events, channels: used };
  log('traffic', used.map((u) => `${u.id}:${u.events != null ? u.events : 'err'}`).join(' ') + ` total=${events.length}`);
  return trafficCache;
};

const SERVICE_LABEL = { whatsapp: 'whatsapp', telegram: 'telegram', facebook: 'facebook' };
const CALLING_SERVICES = new Set(['whatsapp call', 'telegram call', 'whatsapp calling', 'telegram calling']);

/* آخر أحداث النشاط اللي اتسجلت من رسايل البانل — للأدمن فقط.
   (اسم مختلف عن trafficEvents الداخلية بتاعة القنوات.) */
export const trafficSnapshot = (caller) => {
  try {
    const out = owners.workingCountries(caller === 'all' ? 'all' : caller, (id) => arName(id, id));
    return { ok: true, ...out };
  } catch (e) { return { ok: false, error: String(e && e.message || e).slice(0, 80) }; }
};

/* الخدمة اللي قايمة بتاعتها فيها الدولة دي — من قوايم البانل المخزّنة، مش تخمين:
   الدولة موجودة في قايمة الخدمة يبقى النشاط ليها. لو في أكتر من واحدة بنرجّعهم
   كلهم (الحدث يظهر في الاتنين) بدل ما نختار واحدة بالغلط. */
const servicesListingCountry = (country, kind) => {
  const cands = kind === 'call' ? ['whatsapp_call', 'telegram_call'] : ['whatsapp', 'telegram', 'facebook'];
  const key = String(country || '').toLowerCase();
  const hits = [];
  for (const k of cands) {
    const c = cache.countries.get(k);
    if (!c || !Array.isArray(c.list)) continue;
    if (c.list.some((x) => String(x.id || '').toLowerCase() === key)) hits.push(k);
  }
  return hits;
};

export const channelTraffic = async ({ service = 'whatsapp', fresh = false } = {}) => {
  const snap = await trafficEvents(fresh);
  const svc = slug(service);
  const wantKind = CALLING_SERVICES.has(svc) ? 'call' : 'code';
  const wantLabel = SERVICE_LABEL[svc] || null;
  const scope = snap.events.filter((e) => {
    if (e.kind !== wantKind) return false;
    /* المصدر: خدمات النص من قنوات الأكواد، وخدمات المكالمات من قناة المكالمات */
    if (e.chKind && e.chKind !== wantKind) return false;
    /* تقسيم المكالمات: TGT = تليجرام كول، وغيره = واتساب كول (حصري) */
    /* svc هنا بعد slug (بمسافة) — فالمقارنة على كلمة telegram مش على الاسم بالشرطة */
    if (wantKind === 'call' && (!!e.tgt) !== /telegram/i.test(svc)) return false;
    if (!wantLabel) return true;
    return e.service ? e.service === wantLabel : false;
  });
  const by = new Map();
  /* أحداث شات البانل نفسه (كود/مكالمة) — المصدر اللي المستخدم شايفه، بتتنسب
     للخدمة عن طريق قايمة دول الخدمة. */
  try {
    /* أحداث الـDM ملهاش علامة TGT، فلو حسبناها لخدمات المكالمات هتتضاف للاتنين
       وتكسر التقسيم. المكالمات بتتحسب من قناة المكالمات بس. */
    if (wantKind === 'call') throw new Error('skip-dm-for-calls');
    const dm = owners.workingCountries(callerOf(), (id) => arName(id, id));
    for (const c of (dm.countries || [])) {
      const n = wantKind === 'call' ? Number(c.calls) || 0 : Number(c.codes) || 0;
      if (!n) continue;
      const hits = servicesListingCountry(c.id, wantKind);
      if (hits.length && wantLabel && !hits.includes(svc)) continue;
      const r = by.get(c.id) || { id: c.id, label: c.label || c.id, calls: 0, codes: 0, total: 0, lastAt: 0 };
      if (wantKind === 'call') r.calls += n; else r.codes += n;
      r.total += n;
      r.lastAt = Math.max(r.lastAt, Date.now() - (Number(c.lastAgoSec) || 0) * 1000);
      by.set(c.id, r);
    }
  } catch (e) { log('traffic-dm-err', String(e && e.message || e).slice(0, 60)); }
  for (const e of scope) {
    let r = by.get(e.id);
    if (!r) { r = { id: e.id, label: e.country, calls: 0, codes: 0, total: 0, lastAt: 0 }; by.set(e.id, r); }
    if (e.kind === 'call') r.calls++; else r.codes++;
    r.total++;
    r.lastAt = Math.max(r.lastAt, e.at);
  }
  /* الترتيب على **أحدث حدث** مش على العدد: الدولة اللي حصل عليها نشاط دلوقتي
     هي «النشط حاليًا» حتى لو غيرها عندها أحداث أكتر في النافذة. */
  const list = [...by.values()].sort((a, b) => b.lastAt - a.lastAt || b.total - a.total);
  const all = list.reduce((n, r) => n + r.total, 0);
  const now = Date.now();
  return {
    ok: true,
    /* النافذة اللي بتتحسب فعلًا: الأكواد من قنواتها بنافذتها الأوسع. */
    windowSec: Math.round((wantKind === 'call' ? TRAFFIC_WINDOW_MS : Math.max(TRAFFIC_WINDOW_MS, CODE_WINDOW_MS)) / 1000),
    source: 'panel-channels',
    service: svc,
    kind: wantKind,
    channels: snap.channels,
    events: all,
    countries: list.map((r) => ({
      id: r.id,
      label: r.label,
      calls: r.calls,
      codes: r.codes,
      total: r.total,
      share: all ? Math.round((r.total / all) * 1000) / 1000 : 0,
      lastAgoSec: r.lastAt ? Math.round((now - r.lastAt) / 1000) : null,
      lastAt: r.lastAt ? new Date(r.lastAt).toISOString() : null,
    })),
  };
};

export const whoami = async (target) => {
  const { client: c } = await openTargetClient(target);
  try {
    const me = await c.getMe();
    let phone = (me && me.phone) || null;
    let id = me && (me.id != null ? String(me.id) : null);
    let username = (me && me.username) || null;
    if (!phone) {
      try {
        const full = await c.call({ _: 'users.getFullUser', id: { _: 'inputUserSelf' } });
        const u = full && (full.user || (full.users && full.users[0]));
        if (u) { phone = u.phone || phone; id = u.id != null ? String(u.id) : id; username = u.username || username; }
      } catch (e) { /* الرقم مش متاح من الـAPI في بعض الحالات */ }
    }
    log('whoami', `${target} id=${id || '?'} hasPhone=${!!phone}`);
    return { ok: true, target, id, username, phone: phone ? '+' + String(phone) : null };
  } finally { try { await c.destroy(); } catch {} }
};

export const phoneCheck = async (target, phone) => {
  const { client: c } = await openTargetClient(target);
  try {
    const p = String(phone || '').trim();
    if (!p) throw new Error('phone-required');
    try {
      const r = await c.call({ _: 'auth.checkPhone', phoneNumber: p });
      return { ok: true, phone: p, registered: !!(r && r.phoneRegistered), via: 'auth.checkPhone' };
    } catch (e) {
      /* بديل: إضافة الرقم كجهة اتصال مؤقتة (بترجّع المستخدم لو الرقم مسجّل)،
         وبعدها بنحذف جهة الاتصال فورًا. من غير أي تسجيل ومن غير أي كود. */
      const firstErr = String((e && e.message) || e).slice(0, 120);
      const imp = await c.call({ _: 'contacts.importContacts', contacts: [{ _: 'inputPhoneContact', clientId: 1, phone: p, firstName: 'check', lastName: '' }] });
      const users = (imp && imp.users) || [];
      const u = users[0] || null;
      if (u) {
        try { await c.call({ _: 'contacts.deleteContacts', id: [{ _: 'inputUser', userId: u.id, accessHash: u.accessHash }] }); } catch {}
      }
      return { ok: true, phone: p, registered: !!u, via: 'contacts.importContacts', id: u ? String(u.id) : null, username: (u && u.username) || null, firstError: firstErr };
    }
  } finally { try { await c.destroy(); } catch {} }
};

export { pullNumber };
