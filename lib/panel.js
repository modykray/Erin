/* لوحة تحكم الويب — إيرن
   صفحة واحدة للمالك بس: دخول بباسورد، تنفيذ أي أمر على أي جروب من المتصفح،
   تاج للكل، رسالة جماعية، قفل/فتح الجروب، وسجل بكل اللي اتعمل.

   الباسورد بيتولد على السيرفر ويتحفظ على الفوليوم (/data/erin_panel.json)
   وبيوصل للمالك في الخاص بأمر .لوحة — مش في الريبو ولا في اللوج ولا في أي رسالة جروب.

   الأمان: كوكي موقّع HMAC مربوط بالباسورد (تغيير الباسورد بيلغي كل الجلسات)،
   مقارنة بزمن ثابت، قفل بعد محاولات دخول غلط، وفحص Origin لكل POST. */
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { devs } from './devlist.js';
/* من غير import لـ web.js/lastin.js: الاتنين بيفتحوا سيرفر/تايمرات، واللوحة
   محتاجة تشتغل في الاختبار من غير أي شبكة. */

const DATA = () => process.env.DATA_DIR || '/data';
const STATE_PATH = () => path.join(DATA(), 'erin_panel.json');
const COOKIE = 'erin_panel';
const MAX_AGE_S = 30 * 24 * 3600;      /* 30 يوم */
const PASS_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';  /* من غير 0/O و1/I */
const PASS_LEN = 16;
const LOG_MAX = 300;
const BROADCAST_MAX = 20;
const BROADCAST_GAP_MS = 3000;
const GROUP_CACHE_MS = 60000;

/* ===== أدوات صغيرة ===== */
const numOf = (j) => String(j || '').replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '');
const numJid = (j) => String(j || '').split(':')[0].split('@')[0];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fp = (s) => crypto.createHash('sha256').update(String(s)).digest('hex').slice(0, 16);

export const makePassword = () => {
  const n = PASS_ALPHABET.length;
  let out = '';
  const buf = crypto.randomBytes(PASS_LEN * 2);
  for (let i = 0; i < PASS_LEN; i++) out += PASS_ALPHABET[buf[i] % n];
  return out;
};

const safeEq = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  if (x.length !== y.length) return false;
  return crypto.timingSafeEqual(x, y);
};

/* ===== الحالة على الفوليوم ===== */
let state = null;
const save = () => {
  try {
    fs.mkdirSync(DATA(), { recursive: true });
    fs.writeFileSync(STATE_PATH(), JSON.stringify(state), { mode: 0o600 });
  } catch (e) { console.log('[ERIN-PANEL] save failed', e?.message); }
};
export const ensureState = () => {
  if (state) return state;
  try { state = JSON.parse(fs.readFileSync(STATE_PATH(), 'utf8')); } catch { state = null; }
  if (!state || !state.pass || !state.secret) {
    state = { pass: makePassword(), secret: crypto.randomBytes(32).toString('hex'), created: Date.now(), log: [] };
    save();
    console.log('[ERIN-PANEL] password generated');
  }
  if (!Array.isArray(state.log)) state.log = [];
  return state;
};

export const panelPassword = () => ensureState().pass;
export const baseUrl = () => {
  if (process.env.TEST_BASE) return String(process.env.TEST_BASE).replace(/\/$/, '');
  if (process.env.PUBLIC_URL) return String(process.env.PUBLIC_URL).replace(/\/$/, '');
  if (process.env.RAILWAY_PUBLIC_DOMAIN) return 'https://' + process.env.RAILWAY_PUBLIC_DOMAIN;
  return 'https://erin-production-8c4c8d8a.up.railway.app';
};
export const panelUrl = () => baseUrl() + '/panel';
export const rotatePassword = () => {
  const st = ensureState();
  st.pass = makePassword();
  st.created = Date.now();
  save();
  console.log('[ERIN-PANEL] password rotated');
  return st.pass;
};

/* ===== توكنز الجلسات: كل رقم مربوط بالبوت له توكن، والتوكن بيفتح لوحة الجلسة دي بس ===== */
const tokHash = (raw) => crypto.createHash('sha256').update(String(raw || '')).digest('hex');
const ensureTokens = () => {
  const st = ensureState();
  if (!st.tokens || typeof st.tokens !== 'object') st.tokens = {};
  return st.tokens;
};
/* بيرجع التوكن الخام مرة واحدة بس؛ المخزّن على الفوليوم هو الهاش */
export const issueToken = (num, scope = 'own') => {
  const st = ensureState();
  const toks = ensureTokens();
  const raw = crypto.randomBytes(24).toString('hex');
  toks[tokHash(raw)] = { num: String(num || ''), scope: scope === 'all' ? 'all' : 'own', created: Date.now() };
  save();
  console.log('[ERIN-PANEL] token issued', JSON.stringify({ num: String(num || ''), scope }));
  return raw;
};
export const revokeTokens = (num) => {
  const toks = ensureTokens();
  let n = 0;
  for (const [k, v] of Object.entries(toks)) {
    if (String(v.num) === String(num)) { delete toks[k]; n++; }
  }
  if (n) save();
  console.log('[ERIN-PANEL] tokens revoked', JSON.stringify({ num: String(num || ''), n }));
  return n;
};
export const tokenInfo = (raw) => {
  if (!raw) return null;
  const v = ensureTokens()[tokHash(raw)];
  return v ? { num: String(v.num || ''), scope: v.scope === 'all' ? 'all' : 'own' } : null;
};
export const panelLinkFor = (raw) => `${panelUrl()}?t=${encodeURIComponent(raw)}`;

const logAction = (act, detail = '', ok = true) => {
  const st = ensureState();
  st.log.unshift({ t: Date.now(), act, detail: String(detail).slice(0, 120), ok });
  if (st.log.length > LOG_MAX) st.log.length = LOG_MAX;
  save();
};

/* ===== الجلسة: exp.hmac(v1|exp|بصمة الباسورد) ===== */
export const signExp = (exp, pass) => crypto.createHmac('sha256', ensureState().secret).update('v1|' + exp + '|' + fp(pass)).digest('hex').slice(0, 40);

export const makeSession = (pass) => {
  const exp = Math.floor(Date.now() / 1000) + MAX_AGE_S;
  return `${exp}.${signExp(exp, pass)}`;
};

export const verifySession = (value, pass) => {
  const [exp, sig] = String(value || '').split('.');
  if (!exp || !sig) return false;
  const n = Number(exp);
  if (!Number.isFinite(n) || n * 1000 < Date.now()) return false;
  return safeEq(sig, signExp(n, pass));
};

const cookieOf = (req) => {
  const raw = String(req.headers?.cookie || '');
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    if (part.slice(0, i).trim() === COOKIE) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return '';
};

/* ===== قفل محاولات الدخول ===== */
const FAILS = new Map();     /* ip -> {n, until} */
const FAIL_MAX = 8;
const FAIL_LOCK_MS = 15 * 60 * 1000;
const lockedFor = (ip) => {
  const f = FAILS.get(ip);
  if (!f) return 0;
  if (f.until && f.until > Date.now()) return Math.ceil((f.until - Date.now()) / 1000);
  return 0;
};
const noteFail = (ip) => {
  const f = FAILS.get(ip) || { n: 0, until: 0 };
  f.n++;
  if (f.n >= FAIL_MAX) { f.until = Date.now() + FAIL_LOCK_MS; f.n = 0; console.log('[ERIN-PANEL] login locked', ip.slice(0, 12)); }
  FAILS.set(ip, f);
  if (FAILS.size > 500) FAILS.clear();
};
const clearFail = (ip) => FAILS.delete(ip);

/* ===== أدوات الرد ===== */
const json = (res, code, obj) => {
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  res.end(JSON.stringify(obj));
};
const readJson = (req, max = 64 * 1024) => new Promise((resolve, reject) => {
  let size = 0;
  const chunks = [];
  req.on('data', (c) => {
    size += c.length;
    if (size > max) { try { req.destroy(); } catch {} reject(new Error('too_large')); return; }
    chunks.push(c);
  });
  req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch { reject(new Error('bad_json')); } });
  req.on('error', reject);
});

const sameOrigin = (req) => {
  const o = String(req.headers?.origin || '');
  if (!o) return true;                       /* طلبات من غير Origin (curl) بتتفحص بالكوكي */
  const host = String(req.headers?.host || '');
  try { return new URL(o).host === host; } catch { return false; }
};

/* ===== تنفيذ الأوامر =====
   بنبني رسالة وهمية من المالك وبنشغّل نفس هاندلر الأمر اللي بيشتغل من واتساب،
   فالأمر بيتنفذ فعلًا في الجروب مش بيتبعت كنص. */
export const parseCommandInput = (input) => {
  let s = String(input || '').trim();
  if (!s) return null;
  s = s.replace(/^[.\u066B\u066C]+/, '').trim();
  if (!s) return null;
  const parts = s.split(/\s+/);
  return { name: parts[0], args: parts.slice(1), text: parts.slice(1).join(' ') };
};

const ownerJid = () => String(process.env.ERIN_OWNER_NUMBER || '201044019293').replace(/\D/g, '') + '@s.whatsapp.net';

const botNums = (sock) => [sock?.user?.id, sock?.user?.lid].filter(Boolean).map(numJid);

const mineIn = (participants, sock) => {
  const me = botNums(sock);
  return (participants || []).find((p) => [p?.id, p?.lid, p?.phoneNumber].filter(Boolean).some((x) => me.includes(numJid(x))));
};

const botAdminIn = (participants, sock) => /admin/i.test(String(mineIn(participants, sock)?.admin || ''));

/* مين المالك الحقيقي في اللوحة: كلمة سر المالك (scope=all) أو رقم موجود في قائمة المطورين.
   توكن البوت الفرعي مربوط برقم صاحبه — صاحبه مش مالك البوت الأساسي. */
const numOnly = (x) => String(x || '').replace(/\D/g, '');
export const isOwnerNumber = (num) => {
  const n = numOnly(num);
  if (!n) return false;
  try { return devs().some((d) => numOnly(d.pn) === n || (d.lid && numOnly(d.lid) === n)); } catch { return false; }
};

export const runCommand = async (client, chat, input, opts = {}) => {
  const sock = client?.sock;
  if (!sock?.user) throw new Error('offline');
  const parsed = parseCommandInput(input);
  if (!parsed) throw new Error('empty');
  const cs = client.commandSystem;
  let cmd = null;
  try { cmd = cs?.findCommand ? cs.findCommand(parsed.name, true, false) : null; } catch {}
  if (!cmd && typeof client.getCommand === 'function') { try { cmd = client.getCommand(parsed.name); } catch {} }
  const fn = typeof cmd === 'function' ? cmd : cmd?.execute;
  if (typeof fn !== 'function') throw new Error('unknown');

  /* نفس حارس المكتبة بالظبط: أمر المطورين مايتنفذش من اللوحة إلا للمالك الحقيقي.
     من غير الفحص ده كانت اللوحة بتستدعي الأمر مباشرة بـisOwner مزوّر، فأي صاحب
     بوت فرعي كان يقدر ينفّذ أوامر المطورين على سيشن البوت الأساسي. */
  if (cmd?.owner && opts.isOwner !== true) {
    let sent = 0;
    try { await sock.sendMessage(chat, { text: 'الأمر ده للمطورين بس 👑' }); sent++; } catch {}
    console.log('[ERIN-PANEL] deny-owner', JSON.stringify({ cmd: parsed.name, chat }));
    return { sent, command: parsed.name, denied: 'owner' };
  }

  const isGroup = String(chat || '').endsWith('@g.us');
  let participants = [];
  if (isGroup) { try { participants = (await sock.groupMetadata(chat))?.participants || []; } catch {} }

  const from = ownerJid();
  const id = 'PANEL' + Date.now().toString(36).toUpperCase() + crypto.randomBytes(3).toString('hex').toUpperCase();
  let sent = 0;
  const send = async (content, opts = {}) => {
    const payload = typeof content === 'string' ? { text: content } : (content && typeof content === 'object' ? content : { text: String(content ?? '') });
    sent++;
    return sock.sendMessage(chat, payload, opts && opts.quoted ? { quoted: opts.quoted } : undefined);
  };
  const m = {
    id,
    key: { id, remoteJid: chat, fromMe: false, participant: from },
    chat, from, sender: from, participant: from,
    body: String(input).trim(), text: parsed.text, args: parsed.args, command: parsed.name, prefix: '.',
    pushName: 'إيرين', name: 'إيرين',
    isGroup, isOwner: true, isAdmin: true, isBotAdmin: botAdminIn(participants, sock),
    fromMe: false, mentionedJid: [], quoted: undefined, msg: {}, message: {}, raw: {},
    timestamp: new Date(), client: () => client,
    reply: send, reply2: send, send,
    react: async () => null, delete: async () => null, typing: async () => null, recording: async () => null,
    download: async () => { throw new Error('media_not_available'); },
  };
  const ctx = {
    conn: sock, text: parsed.text, args: parsed.args, command: parsed.name, prefix: '.',
    bot: client, Api: client?.Api, isOwner: true, isAdmin: true, isGroup,
    isBotAdmin: m.isBotAdmin, isSubBot: false, participants,
  };
  await fn(m, ctx, client);
  return { sent, command: parsed.name };
};

export const buildTagPayload = (participants, text, mode, sock) => {
  const me = botNums(sock);
  const ids = (participants || [])
    .map((p) => (typeof p === 'string' ? p : p?.id))
    .filter((id) => id && !me.includes(numJid(id)));
  const body = String(text || '').trim() || '📢 يا جماعة، في حاجة مهمة 👀';
  const mentions = ids;
  const finalText = mode === 'hidden' ? body : body + '\n\n' + ids.map((id) => '@' + numJid(id)).join(' ');
  return { text: finalText, mentions, count: ids.length };
};

export const tagAll = async (sock, chat, text, mode) => {
  if (!sock?.user) throw new Error('offline');
  const meta = await sock.groupMetadata(chat);
  const payload = buildTagPayload(meta?.participants || [], text, mode, sock);
  if (!payload.count) throw new Error('no_members');
  await sock.sendMessage(chat, { text: payload.text, mentions: payload.mentions });
  return { tagged: payload.count };
};

export const setAnnounce = async (sock, chat, action) => {
  if (!sock?.user) throw new Error('offline');
  if (action !== 'close' && action !== 'open') throw new Error('bad_action');
  await sock.groupSettingUpdate(chat, action === 'close' ? 'announcement' : 'not_announcement');
  return { announce: action === 'close' };
};

export const broadcast = async (sock, chats, text) => {
  if (!sock?.user) throw new Error('offline');
  const body = String(text || '').trim();
  if (!body) throw new Error('empty');
  const list = (Array.isArray(chats) ? chats : []).filter((c) => String(c).endsWith('@g.us')).slice(0, BROADCAST_MAX);
  if (!list.length) throw new Error('no_groups');
  const out = [];
  for (let i = 0; i < list.length; i++) {
    try { await sock.sendMessage(list[i], { text: body }); out.push({ chat: list[i], ok: true }); }
    catch (e) { out.push({ chat: list[i], ok: false, error: String(e?.message || e).slice(0, 80) }); }
    if (i < list.length - 1) await sleep(BROADCAST_GAP_MS);
  }
  return out;
};

/* ===== كاش الجروبات ===== */
let groupCache = { at: 0, list: [] };
const groupsOf = async (sock, force = false) => {
  if (!sock?.user) throw new Error('offline');
  if (!force && Date.now() - groupCache.at < GROUP_CACHE_MS && groupCache.list.length) return groupCache.list;
  const all = await sock.groupFetchAllParticipating();
  const list = Object.values(all || {}).map((g) => {
    const parts = g.participants || [];
    return {
      id: g.id,
      subject: g.subject || '(من غير اسم)',
      size: parts.length,
      botAdmin: botAdminIn(parts, sock),
      announce: !!g.announce,
      restrict: !!g.restrict,
    };
  }).sort((a, b) => b.size - a.size);
  groupCache = { at: Date.now(), list };
  return list;
};

const commandsOf = (client) => {
  const all = (client?.getAllCommands ? client.getAllCommands() : []) || [];
  const out = [];
  for (const c of all) {
    const names = Array.isArray(c?.command) ? c.command.map(String) : (c?.command ? [String(c.command)] : []);
    if (!names.length && c?.name) names.push(String(c.name));
    if (!names.length) continue;
    out.push({
      n: names[0],
      all: names,
      cat: String(c?.category || ''),
      owner: !!c?.owner,
      admin: !!c?.admin,
      group: !!c?.group,
      priv: !!c?.private,
    });
  }
  return out.sort((a, b) => a.n.localeCompare(b.n, 'ar'));
};

const botInfo = (client) => {
  const sock = client?.sock;
  const raw = sock?.user?.id || '';
  const num = numJid(raw);
  return {
    name: 'إيرن',
    number: num ? '+' + num : '',
    online: !!sock?.user,
    uptimeSec: Math.max(0, Math.round(process.uptime())),
    conn: sock?.user ? 'open' : 'close',
  };
};

/* ===== الراوتر ===== */
export const installPanelRoute = ({ getClient } = {}) => {
  if (globalThis.__erinPanel) return false;
  globalThis.__erinPanel = true;
  global.webRoutes ??= [];
  const pagePath = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'web', 'panel.html');

  global.webRoutes.push({
    prefix: '/panel',
    handler: async (req, res, url) => {
      const p = url.pathname.replace(/\/+$/, '') || '/panel';
      const ip = String((req.headers['x-forwarded-for'] || '').split(',')[0] || req.socket?.remoteAddress || '?').trim();

      if (p === '/panel') {
        /* لينك الجلسة: /panel?t=<token> — بيتحول لكوكي وبيتشال من العنوان */
        const t = String(url.searchParams.get('t') || '').trim();
        if (t) {
          if (!tokenInfo(t)) {
            console.log('[ERIN-PANEL] bad token');
            res.writeHead(401, { 'content-type': 'text/plain; charset=utf-8' });
            return res.end('توكن غير صالح');
          }
          res.writeHead(302, {
            location: '/panel',
            'set-cookie': `${COOKIE}=${encodeURIComponent(t)}; Path=/panel; HttpOnly; Secure; SameSite=Strict; Max-Age=${MAX_AGE_S}`,
            'cache-control': 'no-store',
          });
          return res.end();
        }
        let html = '';
        try { html = fs.readFileSync(pagePath, 'utf8'); } catch (e) {
          console.log('[ERIN-PANEL] page missing', e?.message);
          res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
          return res.end('panel page missing');
        }
        res.writeHead(200, {
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'no-store',
          'x-frame-options': 'DENY',
          'x-content-type-options': 'nosniff',
          'referrer-policy': 'no-referrer',
          'content-security-policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'",
        });
        return res.end(html);
      }

      if (!p.startsWith('/panel/api/')) return json(res, 404, { error: 'not_found' });
      if (req.method === 'POST' && !sameOrigin(req)) return json(res, 403, { error: 'bad_origin' });

      const act = p.slice('/panel/api/'.length);
      const st = ensureState();

      if (act === 'login') {
        if (req.method !== 'POST') return json(res, 405, { error: 'post_only' });
        const wait = lockedFor(ip);
        if (wait) return json(res, 429, { error: 'locked', waitSec: wait });
        let body = {};
        try { body = await readJson(req); } catch { return json(res, 400, { error: 'bad_body' }); }
        const given = String(body.password || '').trim().toUpperCase();
        if (!given || !safeEq(given, st.pass)) {
          noteFail(ip);
          console.log('[ERIN-PANEL] login failed');
          return json(res, 401, { error: 'wrong_password' });
        }
        clearFail(ip);
        const val = makeSession(st.pass);
        res.setHeader('set-cookie', `${COOKIE}=${encodeURIComponent(val)}; Path=/panel; HttpOnly; Secure; SameSite=Strict; Max-Age=${MAX_AGE_S}`);
        logAction('login', ip);
        return json(res, 200, { ok: true });
      }

      if (act === 'logout') {
        res.setHeader('set-cookie', `${COOKIE}=; Path=/panel; HttpOnly; Secure; SameSite=Strict; Max-Age=0`);
        return json(res, 200, { ok: true });
      }

      /* الجلسة: إما باسورد المطور (كل الجلسات) أو توكن رقم معيّن (جلسته بس) */
      const ck = cookieOf(req);
      let auth = null;
      if (verifySession(ck, st.pass)) auth = { scope: 'all', num: '' };
      else {
        const info = tokenInfo(ck);
        if (info) auth = info;
      }
      if (!auth) return json(res, 401, { error: 'auth' });

      const client = getClient ? getClient() : null;
      /* سوكت الجلسة المطلوبة: المطور يقدر يختار رقم، والفرعي محبوس على رقمه */
      const pickNum = () => (auth.scope === 'all' ? String(url.searchParams.get('bot') || '').replace(/\D/g, '') : auth.num);
      const sockFor = (num) => {
        const main = client?.sock || null;
        const mainNum = String(process.env.BOT_NUMBER || '').replace(/\D/g, '');
        if (!num || num === mainNum) return main;
        try { return global.subBots?.get?.(num)?.sock || null; } catch { return null; }
      };
      const groupsOfSock = async (sock, force) => {
        const all = await groupsOf(sock, force);
        if (auth.scope === 'all') return all;
        return all; /* الفرعي أصلاً بيشوف جروباته بس من سوكتـه */
      };
      const allowedChat = async (sock, chat) => {
        if (!chat) return false;
        try {
          const all = await groupsOf(sock);
          if (all.some((g) => g.id === chat)) return true;
        } catch {}
        return false;
      };

      const activeNum = pickNum();
      const activeSock = sockFor(activeNum);
      const scopedClient = { ...(client || {}), sock: activeSock, user: activeSock?.user || client?.user || null };

      if (act === 'state') {
        if (!activeSock) return json(res, 403, { error: 'no_session' });
        let groups = [];
        let groupError = '';
        try { groups = await groupsOfSock(activeSock); } catch (e) { groupError = String(e?.message || e).slice(0, 80); }
        const cmds = commandsOf(scopedClient);
        return json(res, 200, {
          bot: botInfo(scopedClient),
          scope: auth.scope,
          session: String(activeSock?.user?.id || '').split(':')[0].split('@')[0],
          groups,
          groupError,
          counts: { groups: groups.length, commands: cmds.length, admins: groups.filter((g) => g.botAdmin).length },
        });
      }

      if (act === 'commands') return json(res, 200, { commands: commandsOf(scopedClient) });

      if (act === 'log') return json(res, 200, { log: st.log.slice(0, 100) });

      if (req.method !== 'POST') return json(res, 405, { error: 'post_only' });

      let body = {};
      try { body = await readJson(req); } catch { return json(res, 400, { error: 'bad_body' }); }
      const chat = String(body.chat || '').trim();
      if (chat && !/^[\w.-]+@(g\.us|s\.whatsapp\.net|lid)$/.test(chat)) return json(res, 400, { error: 'bad_chat' });

      try {
        if (act === 'run') {
          if (!chat) return json(res, 400, { error: 'no_chat' });
          if (!activeSock) return json(res, 403, { error: 'no_session' });
          if (!(await allowedChat(activeSock, chat))) return json(res, 403, { error: 'not_my_group' });
          const r = await runCommand(scopedClient, chat, body.input, { isOwner: auth.scope === 'all' || isOwnerNumber(auth.num) });
          logAction('run', `${r.command} · ${chat}`);
          return json(res, 200, { ok: true, ...r });
        }
        if (act === 'tag') {
          if (!chat) return json(res, 400, { error: 'no_chat' });
          if (!activeSock) return json(res, 403, { error: 'no_session' });
          if (!(await allowedChat(activeSock, chat))) return json(res, 403, { error: 'not_my_group' });
          const r = await tagAll(activeSock, chat, body.text, body.mode === 'hidden' ? 'hidden' : 'visible');
          logAction('tag', `${r.tagged} عضو · ${chat}`);
          return json(res, 200, { ok: true, ...r });
        }
        if (act === 'group') {
          if (!chat) return json(res, 400, { error: 'no_chat' });
          if (!activeSock) return json(res, 403, { error: 'no_session' });
          if (!(await allowedChat(activeSock, chat))) return json(res, 403, { error: 'not_my_group' });
          const r = await setAnnounce(activeSock, chat, String(body.action || ''));
          groupCache.at = 0;
          logAction('group', `${body.action === 'close' ? 'قفل' : 'فتح'} · ${chat}`);
          return json(res, 200, { ok: true, ...r });
        }
        if (act === 'broadcast') {
          if (!activeSock) return json(res, 403, { error: 'no_session' });
          let list = Array.isArray(body.chats) ? body.chats : [];
          /* الفرعي: جروبه بس، وبحد أقصى أصغر */
          const mine = await groupsOf(activeSock).catch(() => []);
          const mineIds = new Set(mine.map((g) => g.id));
          list = list.filter((c) => mineIds.has(String(c)));
          const cap = auth.scope === 'all' ? BROADCAST_MAX : 5;
          list = list.slice(0, cap);
          if (!list.length) return json(res, 403, { error: 'not_my_group' });
          const r = await broadcast(activeSock, list, body.text);
          logAction('broadcast', `${r.filter((x) => x.ok).length} من ${r.length} جروب`);
          return json(res, 200, { ok: true, results: r });
        }
      } catch (e) {
        const msg = String(e?.message || e);
        logAction(act, msg.slice(0, 80), false);
        return json(res, 400, { error: msg });
      }
      return json(res, 404, { error: 'not_found' });
    },
  });
  return true;
};
