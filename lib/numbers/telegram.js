/* ============================================================
   محوّل الأرقام الحقيقي: بوت @REZ_NUMX_BOT من حساب إيرين نفسه.

   البوت بيردّ بـ"rich message" (بلوكات). الأرقام جوه جدول، وكل رقم
   في خلية نصها TextButton نوعه copy — الرقم نفسه في copy_text.

   اللي بيحتاجه التشغيل (env على Railway، مش في الريبو):
     TG_API_ID, TG_API_HASH, TG_SESSION
   ============================================================ */

import fs from 'node:fs';
import path from 'node:path';
import { TelegramClient } from '@mtcute/node';
import { MemoryStorage } from '@mtcute/core';
import { setAdapter } from './adapter.js';

const BOT = 'REZ_NUMX_BOT';
const LOG = (t, m) => console.log('[ERIN-NUM] tg', t, String(m || '').slice(0, 200));
const ERR = (t, e) => console.error('[ERIN-ERR] num-tg', t, String(e?.message || e || '').slice(0, 200));

let client = null;
let ready = false;
let queue = Promise.resolve();
const codeHandlers = new Set();
let lastIssued = null; // { number, serviceId }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- قراءة الرد ---------- */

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
    case 'textUrl': case 'textAnchor': case 'textMath': return flat(t.text);
    case 'textEmail': return t.email || '';
    case 'textPhone': return t.phone || '';
    case 'textEmpty': return '';
    default: return '';
  }
};

/* بيرجّع { id, text, buttons: [{text, data, url}], numbers: [{number, label}] } */
const normalize = (msg) => {
  const rm = msg?.raw?.richMessage;
  const out = { id: Number(String(msg?.id ?? 0)), text: '', buttons: [], numbers: [] };
  if (!rm) { out.text = msg?.text || ''; return out; }
  const lines = [];
  for (const b of rm.blocks || []) {
    const k = b._ || '';
    if (k === 'pageBlockParagraph' || k.startsWith('pageBlockHeading')) {
      const s = flat(b.text); if (s) lines.push(s);
    } else if (k === 'pageBlockTable') {
      for (const row of b.rows || []) {
        for (const cell of row.cells || []) {
          const tx = cell.text || {};
          if (tx._ === 'textButton' && tx.type?._ === 'inlineButtonTypeCopy' && tx.type.copyText) {
            out.numbers.push({ number: tx.type.copyText, label: flat(tx.text).replace(/^\S+\s*\|\s*/, '') });
          } else {
            const s = flat(tx); if (s) lines.push(s);
          }
        }
      }
    } else if (k === 'pageBlockButtonRow') {
      for (const btn of b.buttons || []) {
        out.buttons.push({
          text: flat(btn.text).trim(),
          data: bytesToStr(btn.type?.data),
          url: btn.type?.url || null,
        });
      }
    }
  }
  out.text = lines.join('\n');
  return out;
};

const history = async (limit = 4) => {
  const h = await client.getHistory(BOT, { limit });
  return h.map(normalize);
};

const lastInbound = async () => {
  const h = await history(3);
  return h.find((m) => m.id) || null;
};

const waitReply = async (afterId, timeoutMs = 100000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const h = await history(4);
    const hit = h.filter((m) => m.id > afterId).sort((a, b) => a.id - b.id).pop();
    if (hit) return hit;
    await sleep(3000);
  }
  return null;
};

/* ---------- الأفعال ---------- */

const press = async (msgId, data) => {
  await client.getCallbackAnswer({ chatId: BOT, message: msgId, data, timeout: 4000, fireAndForget: true });
};

/* دوسة + استنى الرد اللي بعدها */
const step = (msgId, data) => new Promise((resolve, reject) => {
  queue = queue.then(async () => {
    try {
      await press(msgId, data);
      const reply = await waitReply(msgId, 100000);
      resolve(reply);
    } catch (e) { reject(e); }
  });
});

const sendText = (text) => new Promise((resolve, reject) => {
  queue = queue.then(async () => {
    try {
      const before = (await lastInbound())?.id || 0;
      const sent = await client.sendText(BOT, text);
      const reply = await waitReply(Number(String(sent.id)) || before, 100000);
      resolve(reply);
    } catch (e) { reject(e); }
  });
});

const findBtn = (msg, re) => (msg?.buttons || []).find((b) => re.test(b.text));

/* ---------- التهيئة ---------- */

const SERVICE_LABEL = {
  whatsapp: /whatsapp/i, facebook: /facebook/i, imo: /imo/i, instagram: /instagram/i, tiktok: /tiktok/i,
};

/* الاعتماد: env الأول، ولو مش موجود من /data/tg_creds.json (بيتكتب بمسار مقفول بالتوكن) */
const credsFile = () => path.join(process.env.ERIN_DATA_DIR || '/data', 'tg_creds.json');
const loadCreds = () => {
  let apiId = Number(process.env.TG_API_ID || 0);
  let apiHash = String(process.env.TG_API_HASH || '');
  let session = String(process.env.TG_SESSION || '');
  if (!apiId || !apiHash || !session) {
    try {
      const j = JSON.parse(fs.readFileSync(credsFile(), 'utf8'));
      apiId = apiId || Number(j.api_id || 0);
      apiHash = apiHash || String(j.api_hash || '');
      session = session || String(j.session || '');
    } catch {}
  }
  return { apiId, apiHash, session };
};

const connect = async () => {
  const { apiId, apiHash, session } = loadCreds();
  if (!apiId || !apiHash || !session) throw new Error('missing TG creds');

  const c = new TelegramClient({ apiId, apiHash, storage: new MemoryStorage() });
  await c.importSession(session);
  await c.connect();
  const me = await c.getMe();
  client = c;
  ready = true;
  LOG('connected', `${me.id}`);

  c.onNewMessage.add((msg) => {
    try {
      if (String(msg.chat?.id) !== String(BOT) && String(msg.sender?.id || '') !== String(BOT)) return;
      const n = normalize(msg);
      if (!n.text) return;
      const code = (n.text.match(/\b(\d{4,8})\b/) || [])[1];
      if (!code) return;
      for (const h of codeHandlers) { try { h({ number: lastIssued?.number || null, code, serviceId: lastIssued?.serviceId || null }); } catch {} }
    } catch (e) { ERR('onmessage', e); }
  });
};

/* ---------- العقد ---------- */

const listServices = async () => {
  if (!ready) return [];
  const reply = await sendText('/start');
  let msg = reply;
  if (msg && findBtn(msg, /العربية|arabic/i)) msg = await step(msg.id, findBtn(msg, /العربية|arabic/i).data);
  if (!msg) return [];
  return msg.buttons.filter((b) => b.data && b.data.startsWith('select_plt_')).map((b) => ({ id: b.data, label: b.text }));
};

const listCountries = async (serviceId) => {
  if (!ready) return [];
  let msg = await lastInbound();
  if (!msg || !msg.buttons.some((b) => (b.data || '').startsWith('country_'))) {
    // لازم نختار المنصة الأول
    msg = await sendText('/start');
    if (msg && findBtn(msg, /العربية|arabic/i)) msg = await step(msg.id, findBtn(msg, /العربية|arabic/i).data);
    if (!msg) return [];
    const plat = msg.buttons.find((b) => b.data === serviceId)
      || msg.buttons.find((b) => SERVICE_LABEL[serviceId] && SERVICE_LABEL[serviceId].test(b.text));
    if (!plat) return [];
    msg = await step(msg.id, plat.data);
    if (!msg) return [];
  }
  return msg.buttons.filter((b) => (b.data || '').startsWith('country_')).map((b) => ({ id: b.data, label: b.text.replace(/^\S+\s*\|\s*/, '') }));
};

const fetchNumbers = async ({ serviceId, countryId } = {}) => {
  if (!ready) throw new Error('NOT_READY');
  let msg = await lastInbound();
  if (!msg) throw new Error('NOT_READY');

  // نضمن إننا واقفين على ليستة الدول بتاعة المنصة الصح
  if (!msg.buttons.some((b) => (b.data || '').startsWith('country_'))) {
    const back = msg.buttons.find((b) => b.data === 'choose_country' || b.data === 'back_to_main' || b.data === 'back_to_platforms');
    if (back) msg = await step(msg.id, back.data);
    if (!msg) throw new Error('NOT_READY');
  }
  if (!msg.buttons.some((b) => (b.data || '').startsWith('country_'))) {
    const plat = msg.buttons.find((b) => b.data === serviceId)
      || msg.buttons.find((b) => SERVICE_LABEL[serviceId] && SERVICE_LABEL[serviceId].test(b.text));
    if (!plat) throw new Error('NOT_READY');
    msg = await step(msg.id, plat.data);
    if (!msg) throw new Error('NOT_READY');
  }

  /* كود الزرار ممكن ياخد لاحقة مختلفة كل رسالة، فبنطابق بالاسم الأول */
  const key = String(countryId || '').split('_').slice(0, 2).join('_') + '_';
  const target = msg.buttons.find((b) => b.data === countryId)
    || msg.buttons.find((b) => (b.data || '').startsWith(key));
  if (!target) throw new Error('NOT_READY');
  const reply = await step(msg.id, target.data);
  if (!reply || !reply.numbers.length) throw new Error('NOT_READY');

  lastIssued = { number: reply.numbers[0].number, serviceId };
  return { numbers: reply.numbers.map((n) => ({ number: n.number, label: n.label })) };
};

const moreNumbers = async () => {
  if (!ready) throw new Error('NOT_READY');
  const msg = await lastInbound();
  const btn = findBtn(msg, /change number|أرقام تانية/i) || msg?.buttons.find((b) => b.data === 'change_number');
  if (!btn) throw new Error('NOT_READY');
  const reply = await step(msg.id, btn.data);
  if (!reply || !reply.numbers.length) throw new Error('NOT_READY');
  lastIssued = { number: reply.numbers[0].number, serviceId: lastIssued?.serviceId || null };
  return { numbers: reply.numbers.map((n) => ({ number: n.number, label: n.label })) };
};

const confirmCode = async () => ({ code: null });

const onCode = (handler) => {
  if (typeof handler !== 'function') return () => {};
  codeHandlers.add(handler);
  return () => codeHandlers.delete(handler);
};

/* ===== مسار مقفول بالتوكن لكتابة اعتماد تليجرام على /data =====
   مقصود إنه ملف مش env: الجلسة دي بتفتح الحساب كله، فمش بنحطها في متغيرات
   ولا في الريبو. المسار مش موجود من غير ERIN_ADMIN_TOKEN. */
const credsRoute = (req, res) => {
  if (req.method !== 'POST') { res.writeHead(405, { 'content-type': 'text/plain' }); return res.end('post only'); }
  let body = '';
  req.on('data', (c) => { body += c; if (body.length > 16384) req.destroy(); });
  req.on('end', async () => {
    try {
      JSON.parse(body);
      fs.mkdirSync(path.dirname(credsFile()), { recursive: true });
      fs.writeFileSync(credsFile(), body, { mode: 0o600 });
      const a = await startTelegramNumbers();
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, ready: !!(a && a.isReady()) }));
    } catch (e) {
      res.writeHead(400, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: false, err: String((e && e.message) || e).slice(0, 200) }));
    }
  });
};
try { (global.webRoutes ??= []).push({ prefix: '/tgcreds', handler: credsRoute }); } catch {}

export const telegramAdapter = {
  name: 'telegram',
  isReady: () => ready,
  listServices,
  listCountries,
  fetchNumbers,
  moreNumbers,
  confirmCode,
  onCode,
  stop: async () => { try { await client?.destroy(); } catch {} ready = false; client = null; },
};

export const startTelegramNumbers = async () => {
  if (ready) return telegramAdapter;
  try {
    await connect();
    setAdapter(telegramAdapter);
    LOG('adapter', 'registered');
    return telegramAdapter;
  } catch (e) {
    ERR('start', e);
    return null;
  }
};
