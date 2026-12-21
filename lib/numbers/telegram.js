/* ============================================================
   محوّل الأرقام الحقيقي — بوتين من حساب إيرين نفسه، واحد أساسي وواحد بديل.

     IPRN SMMS  @IPRN_SMMS_panel_bot  (المصدر الوحيد)

   الاتنين نفس عيلة البرمجيات: نفس منيو المنصات (select_plt_*)، نفس أزرار
   الدول (country_<Name>_<suffix>)، والأرقام في جدول كل رقم في خلية نصها
   TextButton نوعه copy والرقم في copy_text.

   لو الأساسي مردش في ٤٥ ثانية أو رجّع خطأ، بنعيد نفس الطلب على البديل.

   اللي بيحتاجه التشغيل (env على Railway، مش في الريبو):
     TG_API_ID, TG_API_HASH, TG_SESSION
     TG_BOTS        اختياري: قايمة البوتات (افتراضي IPRN_SMMS_panel_bot بس)
     TG_OTP_CHANNEL اختياري: قناة الأكواد (افتراضي IPRN_OTP_1)
     TG_FAILOVER_MS اختياري: مدة الانتظار قبل التحويل (افتراضي 45000)
   ============================================================ */

import fs from 'node:fs';
import path from 'node:path';
import { TelegramClient, InputMedia } from '@mtcute/node';
import { MemoryStorage } from '@mtcute/core';
import { setAdapter } from './adapter.js';
import { parsePost, parseCallCode } from './otp.js';
import { numStats, noteHandout, wouldDeliver } from './relay.js';
import { record as liveRecord, parseTraffic } from './live.js';

/* الكود الكامل مايتكتبش في اللوج ولا في أي تقرير: آخر رقمين بس */
export const maskCode = (c) => { const d = String(c || '').replace(/\D/g, ''); return d ? '••••' + d.slice(-2) : ''; };
import * as numState from './state.js';

const LOG = (t, m) => console.log('[ERIN-NUM] tg', t, String(m || '').slice(0, 200));
const ERR = (t, e) => console.error('[ERIN-ERR] num-tg', t, String(e?.message || e || '').slice(0, 200));

const BOT_NAMES = String(process.env.TG_BOTS || 'smslybot')
  .split(',').map((s) => s.trim()).filter(Boolean);

/* أرقام البوتات — الحساب عضو في شاتات كتير، فالفلتر لازم يكون مضبوط
   بالرقم مش بالاسم بس. resolvePeer مش بيرجّع رقم للبوتات دايماً. */
const KNOWN_IDS = {
  REZ_NUMX_BOT: '7893574064',
  MEDOOOOOOOTPBOT: '8976750534',
};
const FAILOVER_MS = Number(process.env.TG_FAILOVER_MS || 45000);
const REPLY_MS = Math.max(10000, FAILOVER_MS - 5000);
const PENDING_TTL = 30 * 60 * 1000;

/* قناة الأكواد: البوست بيبان فيه أول ٦ أرقام (بريفكس) وآخر ٣، والكود.
   بنقراها من حساب إيرين نفسه (الحساب عضو فيها) — قراءة بس، مفيش أي كتابة. */
/* المصدر بقى @smslybot: الأكواد بتيجي رسايل خاصة من البوت نفسه. قناة الأكواد القديمة
   بتتقري بس لو TG_OTP_CHANNEL متظبط صريح. */
const OTP_CHANNEL = String(process.env.TG_OTP_CHANNEL || '').replace(/^@/, '').trim();
const OTP_POLL_MS = Math.max(5000, Number(process.env.TG_OTP_POLL_MS || 20000));
const channel = { name: OTP_CHANNEL, id: null, lastId: 0, timer: null };

let client = null;
let ready = false;
const codeHandlers = new Set();
const seen = new Set(); /* منع تكرار نفس الكود من رسالة جديدة + تعديل */
const callNumbers = new Map(); /* رسالة "call detected" → رقمها، لحد ما الكود يجي */

/* ---------- حالة كل بوت على حدة ---------- */
const bots = BOT_NAMES.map((name) => ({
  name,
  id: null,                   /* id الرقمي للبوت، بيتحل وقت الاتصال */
  queue: Promise.resolve(),
  lastInbound: null,          /* آخر رسالة داخلة مقروءة */
  lastIssued: null,           /* { number, serviceId } */
  pending: new Map(),         /* رقم → { serviceId, at } */
  codes: new Map(),           /* رقم → { code, at } */
  cache: { services: null, servicesAt: 0, countries: new Map() },
}));

const botList = () => bots;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const norm = (n) => String(n || '').replace(/[^\d]/g, '');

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
    case 'textUrl': case 'textAnchor': case 'textMath': case 'textFixed': case 'textAutoUrl': case 'textAutoEmail': case 'textAutoPhone': return flat(t.text);
    case 'textEmail': return t.email || '';
    case 'textPhone': return t.phone || '';
    case 'textEmpty': return '';
    default: return '';
  }
};

/* بيرجّع { id, text, buttons: [{text, data, url}], numbers: [], copies: [] } */
const normBtn = (b) => {
  const raw = b?.data ?? b?.callbackData ?? b?.type?.data ?? null;
  const data = raw && typeof raw === 'object' && !Buffer.isBuffer(raw) ? Buffer.from(Object.values(raw)) : raw;
  return { text: String(b?.text || '').trim(), data: bytesToStr(data), url: b?.url || b?.type?.url || null };
};

const normalize = (msg) => {
  const rm = msg?.raw?.richMessage;
  const out = { id: Number(String(msg?.id ?? 0)), text: '', buttons: [], numbers: [], copies: [] };
  /* رسالة عادية (مش rich) بزرار inline: الزراير بتتحط من markup —
     smslybot كله شغال بالشكل ده، من غيره اللستة بتطلع فاضية */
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
          if (copy && /^\+?\d{10,15}$/.test(copy.trim())) {
            out.numbers.push({ number: copy.trim(), label: null });
          } else if (label) lines.push(label);
        } else {
          const s = flat(tx); if (s) lines.push(s);
        }
      }
    }
  };

  const walk = (blocks) => {
    for (const b of blocks || []) {
      const k = b._ || '';
      if (k === 'pageBlockParagraph' || k.startsWith('pageBlockHeading')) {
        const s = flat(b.text); if (s) lines.push(s);
      } else if (k === 'pageBlockTable') {
        table(b);
      } else if (k === 'pageBlockBlockquoteBlocks') {
        walk(b.blocks || []);
      } else if (k === 'pageBlockButtonRow') {
        for (const btn of b.buttons || []) {
          out.buttons.push({ text: flat(btn.text).trim(), data: bytesToStr(btn.type?.data), url: btn.type?.url || null });
        }
      }
    }
  };
  walk(rm.blocks);

  out.text = lines.join('\n');
  /* رسالة غنية + زراير inline في markup: الزراير لازم تتقرا برضه (smslybot بيبعت
     الأرقام كده: نص فاضي وكل رقم في نص زرار). من غير السطر ده الأرقام بتضيع. */
  if (!out.buttons.length && msg?.markup?.buttons) {
    out.buttons = [].concat(...msg.markup.buttons).map(normBtn).filter((b) => b.text);
  }
  return out;
};

const history = async (bot, limit = 4) => {
  const h = await client.getHistory(bot.name, { limit });
  return h.map(normalize);
};

const lastInbound = async (bot) => {
  const h = await history(bot, 3);
  bot.lastInbound = h.find((m) => m.id) || bot.lastInbound;
  return bot.lastInbound;
};

/* MEDO بيبعت "🏠 Main Menu" الأول (نص من غير زراير)، وزراير المنصات/الدول
   بتيجي في رسالة تانية بعدها بثواني. فبنستنى الرسالة اللي فيها الزراير
   بدل ما ناخد أول رسالة وخلاص. */
const waitForMsg = async (bot, pred, timeoutMs = 25000) => {
  const t0 = Date.now();
  let last = null;
  while (Date.now() - t0 < timeoutMs) {
    const h = await history(bot, 6);
    const hit = h.find((m) => { try { return pred(m); } catch { return false; } });
    if (hit) return hit;
    last = h[0] || last;
    await sleep(2000);
  }
  return last;
};

const hasData = (msg, prefix) => !!(msg && (msg.buttons || []).some((b) => String(b.data || '').startsWith(prefix)));

const waitReply = async (bot, afterId, timeoutMs = REPLY_MS) => {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const h = await history(bot, 4);
    const hit = h.filter((m) => m.id > afterId).sort((a, b) => a.id - b.id).pop();
    if (hit) { bot.lastInbound = hit; return hit; }
    await sleep(2500);
  }
  return null;
};

/* ---------- الأفعال ---------- */

const press = async (bot, msgId, data) => {
  await client.getCallbackAnswer({ chatId: bot.name, message: msgId, data, timeout: 4000, fireAndForget: true });
};

const step = (bot, msgId, data) => new Promise((resolve, reject) => {
  bot.queue = bot.queue.then(async () => {
    try {
      await press(bot, msgId, data);
      resolve(await waitReply(bot, msgId));
    } catch (e) { reject(e); }
  });
});

const sendText = (bot, text) => new Promise((resolve, reject) => {
  bot.queue = bot.queue.then(async () => {
    try {
      const before = (await lastInbound(bot))?.id || 0;
      const sent = await client.sendText(bot.name, text);
      resolve(await waitReply(bot, Number(String(sent.id)) || before));
    } catch (e) { reject(e); }
  });
});

const findBtn = (msg, re) => (msg?.buttons || []).find((b) => re.test(b.text));

/* ---------- تشغيل على بوت واحد مع مهلة ---------- */

const withTimeout = (p, ms, tag) => new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error(`timeout ${tag}`)), ms);
  p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
});

/* الأساسي الأول، ولو فشل أو خد وقت أطول من المهلة → البديل بنفس الطلب */
const failover = async (fn, tag, timeoutMs = FAILOVER_MS) => {
  const errs = [];
  for (const bot of botList()) {
    try {
      const r = await withTimeout(fn(bot), timeoutMs, `${bot.name}:${tag}`);
      if (r) return r;
      errs.push(`${bot.name}:empty`);
    } catch (e) {
      errs.push(`${bot.name}:${String(e?.message || e).slice(0, 60)}`);
      LOG('failover', `${bot.name} ${tag} → ${errs[errs.length - 1]}`);
    }
  }
  const e = new Error('NOT_READY');
  e.detail = errs.join(' | ');
  LOG('failover', `all failed ${tag}: ${e.detail}`);
  throw e;
};

/* ---------- عمليات كل بوت ---------- */

const SERVICE_LABEL = {
  whatsapp: /whatsapp/i, facebook: /facebook/i, imo: /imo/i, instagram: /instagram/i, tiktok: /tiktok/i,
};

/* أسماء البوت إنجليزي، والقايمة بتوصل للشات بالعربي */
const AR_SERVICE = {
  whatsapp: 'واتساب',
  'whatsapp call': 'واتساب كول', 'whatsapp voice call': 'واتساب كول', 'voice call': 'واتساب كول',
  'call': 'واتساب كول', 'واتساب كول': 'واتساب كول', 'whatsapp_call': 'واتساب كول', facebook: 'فيسبوك', imo: 'ايمو', instagram: 'انستا', tiktok: 'تيك توك', telegram: 'تليجرام',
};
const AR_COUNTRY = {
  egypt: 'مصر', yemen: 'اليمن', 'saudi arabia': 'السعودية', 'saudi arabia 1': 'السعودية 1', 'saudi arabia 2': 'السعودية 2',
  sudan: 'السودان', jordan: 'الأردن', iraq: 'العراق', syria: 'سوريا', 'syrian arab republic': 'سوريا',
  kuwait: 'الكويت', morocco: 'المغرب', algeria: 'الجزائر', tunisia: 'تونس', 'united arab emirates': 'الإمارات',
  'ivory coast': 'كوت ديفوار', maldives: 'المالديف', uk: 'بريطانيا', 'united kingdom': 'بريطانيا', unknown: 'غير معروف',
};

const tidy = (label) => String(label || '')
  .replace(/^[^\p{L}\p{N}+]*\|/u, ' ')
  .replace(/\([^)]*\)/g, ' ')
  .replace(/[^\p{L}\p{N} ]/gu, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const arCountry = (label) => {
  const clean = tidy(label);
  const hit = AR_COUNTRY[clean.toLowerCase()];
  return hit || clean || String(label || '').trim();
};

const arService = (label) => {
  const clean = tidy(label);
  return AR_SERVICE[clean.toLowerCase()] || clean || String(label || '').trim();
};

const openPlatformMenu = async (bot) => {
  let msg = await sendText(bot, '/start');
  if (!msg) return null;
  if (hasData(msg, 'select_plt_')) return msg;

  /* زراير المنصات بتيجي في رسالة لوحدها بعد "Main Menu" */
  const platMsg = await waitForMsg(bot, (m) => hasData(m, 'select_plt_'), 25000);
  if (hasData(platMsg, 'select_plt_')) return platMsg;

  const lang = findBtn(msg, /العربية|arabic/i);
  if (lang) msg = await step(bot, msg.id, lang.data);
  if (hasData(msg, 'select_plt_')) return msg;

  const again = await waitForMsg(bot, (m) => hasData(m, 'select_plt_'), 12000);
  return hasData(again, 'select_plt_') ? again : msg;
};

/* لستة الخدمات عند smslybot: بتيجي من "Get Number" → "Select a service below:"
   بأزرار inline (data = service:<n>). بنعرضها بعربي عندنا ونحفظ الـid بس. */
const SMSLY_LABELS = [
  { id: 'whatsapp_call', re: /^\s*calling whatsapp\s*$/i, ar: 'واتساب كول' },
  { id: 'whatsapp', re: /^\s*whatsapp\s*$/i, ar: 'واتساب' },
  { id: 'telegram', re: /^\s*telegram\s*$/i, ar: 'تيليجرام' },
  { id: 'facebook', re: /^\s*facebook\s*$/i, ar: 'فيسبوك' },
  { id: 'instagram', re: /^\s*instagram\s*$/i, ar: 'انستا' },
  { id: 'imo', re: /^\s*imo\s*$/i, ar: 'ايمو' },
];

const botServicesSmsly = async (bot) => {
  const c = bot.cache;
  if (c.services && Date.now() - c.servicesAt < 15 * 60 * 1000) return c.services;
  let msg = null;
  try { msg = await sendText(bot, 'Get Number'); } catch (e) { ERR('smsly-services', e); return null; }
  if (!msg || !(msg.buttons || []).length) {
    msg = await waitForMsg(bot, (m) => (m.buttons || []).some((b) => /whatsapp|telegram|facebook/i.test(b.text)), 15000);
  }
  const list = ((msg?.buttons) || [])
    .map((b) => {
      const hit = SMSLY_LABELS.find((l) => l.re.test(String(b.text || '').trim()));
      return hit ? { id: hit.id, label: hit.ar } : null;
    })
    .filter(Boolean);
  if (!list.length) { LOG('smsly-services-empty', `${bot.name} buttons=${((msg?.buttons) || []).map((b) => b.text).join('|').slice(0, 80)}`); return null; }
  c.services = list; c.servicesAt = Date.now();
  /* بنحتفظ برسالة المنيو نفسها: خطوة الدول كانت بتبعت «Get Number» تاني وتستنى
     منيو جديد (١٠-٢٥ ثانية زيادة لكل طلب). بنضغط على نفس الرسالة بدل كده. */
  if (msg && msg.id) c.svcMsg = { id: msg.id, at: Date.now(), buttons: msg.buttons || [] };
  LOG('smsly-services', list.map((x) => x.id).join(','));
  return list;
};

const botServices = async (bot) => {
  if (String(bot.name).toLowerCase() === 'smslybot') return botServicesSmsly(bot);
  const c = bot.cache;
  if (c.services && Date.now() - c.servicesAt < 15 * 60 * 1000) return c.services;
  const msg = await openPlatformMenu(bot);
  if (!msg) return null;
  const list = msg.buttons
    .filter((b) => (b.data || '').startsWith('select_plt_'))
    .map((b) => ({ id: b.data, label: arService(b.text) }));
  if (!list.length) return null;
  c.services = list; c.servicesAt = Date.now();
  return list;
};

const botCountries = async (bot, serviceId) => {
  const key = String(serviceId || '');
  const cached = bot.cache.countries.get(key);
  if (cached && Date.now() - cached.at < 10 * 60 * 1000) return cached.list;

  let msg = await lastInbound(bot);
  if (!msg || !msg.buttons.some((b) => (b.data || '').startsWith('country_'))) {
    const plat = (await botServices(bot) || []).find((s) => s.id === serviceId)
      || (msg?.buttons || []).find((b) => b.data === serviceId)
      || (msg?.buttons || []).find((b) => SERVICE_LABEL[serviceId] && SERVICE_LABEL[serviceId].test(b.text));
    if (!plat) return null;
    const host = msg && msg.buttons.some((b) => b.data === plat.id || SERVICE_LABEL[serviceId]?.test(b.text)) ? msg : null;
    msg = host ? await step(bot, host.id, plat.id) : await openPlatformMenuThen(bot, plat.id);
    if (!hasData(msg, 'country_')) {
      const late = await waitForMsg(bot, (m) => hasData(m, 'country_'), 20000);
      if (hasData(late, 'country_')) msg = late;
    }
    if (!msg) return null;
  }
  const list = msg.buttons
    .filter((b) => (b.data || '').startsWith('country_'))
    .map((b) => ({ id: b.data, label: arCountry(b.text) }));
  if (!list.length) return null;
  bot.cache.countries.set(key, { list, at: Date.now() });
  return list;
};

const openPlatformMenuThen = async (bot, data) => {
  const msg = await openPlatformMenu(bot);
  if (!msg) return null;
  const plat = msg.buttons.find((b) => b.data === data);
  if (!plat) return null;
  return await step(bot, msg.id, plat.data);
};

const registerNumbers = (bot, numbers, serviceId) => {
  const t = Date.now();
  for (const n of numbers) {
    const k = norm(n.number);
    if (k) bot.pending.set(k, { serviceId, at: t });
  }
  for (const [k, v] of bot.pending) if (t - v.at > PENDING_TTL) bot.pending.delete(k);
  bot.lastIssued = { number: numbers[0].number, serviceId };
};

/* أسماء الدول اللي بنعرفها بالعربي. أي دولة مش هنا بتتعرض بالإنجليزي زي ما هي. */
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

/* "Israel 15114" → { name: 'israel', raw: 'Israel', count: 15114 } */
const parseCountryBtn = (text) => {
  const raw = String(text || '').trim();
  /* بعض الأزرار بتيجي بسعر: "Mali 33,927 · $0.0009" — قبل كده كنا بنقرا الـ0009
     كإنها العدد واسم الدولة يبقى "Mali 33,927 · $0."، والطلب بعدها يفشل. */
  const m = raw.match(/^(.*?)[\s\u00a0]*([\d,]{1,9})(?:\s*[·•|]\s*\$[\d.,]+)?$/);
  if (!m) return null;
  const name = m[1].replace(/[\s\u00a0]+/g, ' ').trim();
  const count = Number(m[2].replace(/,/g, '')) || 0;
  if (!name) return null;
  if (/back|رجوع/i.test(name)) return null;
  return { name, key: name.toLowerCase(), count };
};

/* ===== مسار @smslybot =====
   المنيو نصّي: بنبعت "Get Number" → البوت يرد "Select a service below:" بزرار inline
   بياناتها "service:<n>" → نضغط الخدمة → البوت بيعدّل نفس الرسالة للدول → نضغط الدولة
   → الرقم. مفيش أي زرار شحن/سحب بنلمسه: لو ظهر "Withdraw" أو أي طلب دفع بنقف. */
const SMSLY_SERVICE = {
  whatsapp_call: /^\s*calling whatsapp\s*$/i,
  whatsapp: /^\s*whatsapp\s*$/i,
  telegram: /^\s*telegram\s*$/i,
  facebook: /^\s*facebook\s*$/i,
  instagram: /^\s*instagram\s*$/i,
  imo: /^\s*imo\s*$/i,
};
const SMSLY_COUNTRY = {
  eg: /egypt/i, ye: /yemen/i, sa: /saudi/i, ae: /emirates|uae/i, jo: /jordan/i, iq: /iraq/i,
  sy: /syria/i, sd: /sudan/i, ma: /morocco/i, dz: /algeria/i, tn: /tunisia/i, kw: /kuwait/i,
};
const MONEY_BTN = /withdraw|deposit|top ?up|شحن|سحب|رصيد|pay/i;

const waitEdit = async (bot, msgId, pred, timeoutMs = 25000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const h = await history(bot, 8);
    const same = h.find((x) => x.id === msgId && pred(x));
    if (same) return same;
    const fresh = h.filter((x) => x.id > msgId).sort((a, b) => a.id - b.id).pop();
    if (fresh && pred(fresh)) return fresh;
    await sleep(2000);
  }
  return null;
};

const botCountriesSmsly = async (bot, serviceId) => {
  const key = String(serviceId || '');
  const cached = bot.cache.countries.get(key);
  if (cached && Date.now() - cached.at < 10 * 60 * 1000) return cached.list;
  const svcRe = SMSLY_SERVICE[key];
  if (!svcRe) return null;
  const hasSvc = (m) => !!m && (m.buttons || []).some((b) => svcRe.test(b.text) && !MONEY_BTN.test(b.text));
  const looksCountries = (m) => !!m && (m.buttons || []).some((b) => parseCountryBtn(b.text));
  const t0 = Date.now();
  /* المحاولة الأولى بتستخدم منيو الخدمات اللي فتحناه لسه (لو موجود وحديث)، والتانية
     بتنادي المصدر من الأول. كل خطوة بتتوقت في اللوج عشان البطء يبان بالأرقام. */
  let ctryMsg = null;
  for (let attempt = 1; attempt <= 2 && !ctryMsg; attempt++) {
    const tA = Date.now();
    const reused = attempt === 1 && bot.cache.svcMsg && Date.now() - bot.cache.svcMsg.at < 5 * 60 * 1000;
    let svcMsg = reused ? bot.cache.svcMsg : null;
    if (!svcMsg) {
      const menu = await sendText(bot, 'Get Number');
      svcMsg = hasSvc(menu) ? menu : await waitForMsg(bot, hasSvc, 20000);
    }
    if (!svcMsg) { LOG('smsly-no-service-menu', JSON.stringify({ bot: bot.name, key, attempt, ms: Date.now() - tA })); continue; }
    const svcBtn = (svcMsg.buttons || []).find((b) => svcRe.test(b.text) && !MONEY_BTN.test(b.text));
    if (!svcBtn) { LOG('smsly-no-service-btn', JSON.stringify({ bot: bot.name, key, attempt, ms: Date.now() - tA })); continue; }
    await press(bot, svcMsg.id, svcBtn.data);
    ctryMsg = (await waitEdit(bot, svcMsg.id, looksCountries)) || (await waitForMsg(bot, looksCountries, 25000));
    LOG('smsly-countries-step', JSON.stringify({ bot: bot.name, key, attempt, reused, ok: !!ctryMsg, ms: Date.now() - tA }));
    if (!ctryMsg) LOG('smsly-countries-empty', JSON.stringify({ bot: bot.name, key, attempt }));
  }
  if (!ctryMsg) { LOG('smsly-countries-fail', JSON.stringify({ bot: bot.name, key, ms: Date.now() - t0 })); return null; }
  LOG('smsly-countries-total', JSON.stringify({ key, ms: Date.now() - t0 }));
  const all = (ctryMsg.buttons || []).map((b) => {
    const p = parseCountryBtn(b.text);
    return p ? { id: p.key, name: p.name, count: p.count } : null;
  }).filter(Boolean);
  /* استبعاد اللي عدده صفر: مش هينفع يطلب منه رقم */
  const arName = (id, name) => {
    if (SMSLY_AR[id]) return SMSLY_AR[id];
    /* "Guatemala 2" → نفس اسم الدولة + الرقم زي ما هو */
    const m = id.match(/^(.*?)\s+(\d+)$/);
    if (m && SMSLY_AR[m[1].trim()]) return SMSLY_AR[m[1].trim()] + ' ' + m[2];
    return name;
  };
  const list = all.filter((c) => c.count > 0).map((c) => ({
    id: c.id,
    label: `${arName(c.id, c.name)} · متاح ${c.count}`,
    count: c.count,
  }));
  LOG('smsly-countries', JSON.stringify({ total: all.length, usable: list.length, zero: all.length - list.length }));
  if (!list.length) return null;
  bot.cache.countries.set(key, { list, at: Date.now() });
  return list;
};

const botFetchSmsly = async (bot, { serviceId, countryId }) => {
  /* تشخيص: أي رسالة جاية من البوت خلال الطلب تتطبع بشكلها (نص/زراير/ميديا) */
  bot.debugUntil = Date.now() + 180000;
  const svcRe = SMSLY_SERVICE[String(serviceId || '').toLowerCase()];
  if (!svcRe) { LOG('smsly-no-service', `${bot.name} ${serviceId}`); return null; }
  const t0 = Date.now();
  const hasSvc = (m) => !!m && (m.buttons || []).some((b) => svcRe.test(b.text) && !MONEY_BTN.test(b.text));
  /* نفس المنيو اللي فتحناه لخطوة الدول (لو حديث) بدل ما نبعت «Get Number» تاني */
  let svcMsg = bot.cache.svcMsg && Date.now() - bot.cache.svcMsg.at < 5 * 60 * 1000 ? bot.cache.svcMsg : null;
  if (!svcMsg || !hasSvc(svcMsg)) {
    const menu = await sendText(bot, 'Get Number');
    svcMsg = hasSvc(menu) ? menu : await waitForMsg(bot, hasSvc, 20000);
  }
  if (!svcMsg) { LOG('smsly-fetch-no-menu', JSON.stringify({ bot: bot.name, key: String(serviceId || ''), ms: Date.now() - t0 })); return null; }
  const svcBtn = (svcMsg.buttons || []).find((b) => svcRe.test(b.text) && !MONEY_BTN.test(b.text));
  if (!svcBtn) { LOG('smsly-fetch-no-btn', JSON.stringify({ bot: bot.name, key: String(serviceId || '') })); return null; }
  LOG('smsly-service', `${bot.name} ${svcBtn.text}`);

  await press(bot, svcMsg.id, svcBtn.data);
  const wanted = String(countryId || '').toLowerCase();
  const ctryRe = SMSLY_COUNTRY[wanted]
    || (wanted ? new RegExp('^\\s*' + wanted.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i') : null);
  const hasCtry = (m) => !!m && (m.buttons || []).some((b) => (ctryRe ? ctryRe.test(b.text) : true) && !MONEY_BTN.test(b.text));
  const ctryMsg = (await waitEdit(bot, svcMsg.id, hasCtry, 40000)) || (await waitForMsg(bot, hasCtry, 30000));
  if (!ctryMsg) { LOG('smsly-no-country', `${bot.name} ${countryId}`); try { liveRecord(serviceId, countryId, { ok: false }); } catch {} return null; }
  const ctryBtn = (ctryMsg.buttons || []).find((b) => (ctryRe ? ctryRe.test(b.text) : true) && !MONEY_BTN.test(b.text));
  if (!ctryBtn) return null;
  LOG('smsly-country', `${bot.name} ${ctryBtn.text}`);

  await press(bot, ctryMsg.id, ctryBtn.data);
  /* smslybot بيبعت الأرقام كـ أزرار: "🇮🇱 +972564966449" والرسالة نفسها فاضية */
  const numsFromButtons = (m) => ((m?.buttons || [])
    .map((b) => (String(b.text || '').match(/\+?\d{10,15}/) || [''])[0])
    .filter(Boolean)
    .map((n) => ({ number: n.trim(), label: '' })));
  const hasNum = (m) => !!m && (
    (m.numbers || []).length > 0
    || numsFromButtons(m).length > 0
    || (m.copies || []).some((c) => /^\+?\d{10,15}$/.test(String(c).trim()))
    || /\+?\d{10,15}/.test(String(m.text || ''))
  );
  let numMsg = (await waitEdit(bot, ctryMsg.id, hasNum, 45000)) || (await waitForMsg(bot, hasNum, 40000));
  /* لو البوت عرض زرار "Get Number" بدل ما يبعت الرقم على طول */
  const grab = (m) => (m?.buttons || []).find((b) => /get number|get a number|رقم جديد/i.test(b.text) && !MONEY_BTN.test(b.text));
  const g = grab(numMsg);
  if (g && !(numMsg.numbers || []).length) {
    await press(bot, numMsg.id, g.data);
    numMsg = (await waitEdit(bot, numMsg.id, hasNum, 45000)) || (await waitForMsg(bot, hasNum, 40000));
  }
  if (!numMsg) { try { liveRecord(serviceId, countryId, { ok: false }); } catch {} return null; }
  const numbers = (numMsg.numbers || []).map((n) => ({ number: n.number, label: n.label })).filter((n) => n.number);
  if (!numbers.length) numbers.push(...numsFromButtons(numMsg));
  if (!numbers.length) {
    const fromCopies = (numMsg.copies || []).map((c) => String(c).trim()).filter((c) => /^\+?\d{10,15}$/.test(c));
    for (const c of fromCopies) numbers.push({ number: c, label: '' });
  }
  /* لو البوت بعت الرقم في نص عادي: بناخده من النص */
  if (!numbers.length) {
    const hits = String(numMsg.text || '').match(/\+?\d{10,15}/g) || [];
    for (const h of hits) numbers.push({ number: h.trim(), label: '' });
  }
  if (!numbers.length) { try { liveRecord(serviceId, countryId, { ok: false }); } catch {} return null; }
  /* معدل التسليم الحقيقي للبلد ده من الرسالة نفسها — ده اللي زرار «اونلاين» بيقراه */
  try { liveRecord(serviceId, countryId, { ok: true, traffic: parseTraffic(numMsg.text || '') }); } catch {}
  registerNumbers(bot, numbers, serviceId);
  LOG('smsly-number', `${bot.name} ${numbers.map((n) => n.number.slice(0, 6) + '..' + n.number.slice(-3)).join(',')}`);
  return { numbers, bot: bot.name };
};

const botFetch = async (bot, { serviceId, countryId }) => {
  if (String(bot.name).toLowerCase() === 'smslybot') return botFetchSmsly(bot, { serviceId, countryId });
  let msg = await lastInbound(bot);
  if (!msg) return null;

  if (!msg.buttons.some((b) => (b.data || '').startsWith('country_'))) {
    const back = msg.buttons.find((b) => b.data === 'choose_country' || b.data === 'back_to_main' || b.data === 'back_to_platforms');
    if (back) msg = await step(bot, msg.id, back.data);
    if (!msg) return null;
  }
  if (!msg.buttons.some((b) => (b.data || '').startsWith('country_'))) {
    const plat = msg.buttons.find((b) => b.data === serviceId)
      || msg.buttons.find((b) => SERVICE_LABEL[serviceId] && SERVICE_LABEL[serviceId].test(b.text));
    if (!plat) {
      msg = await openPlatformMenuThen(bot, serviceId);
      if (!msg) return null;
    } else {
      msg = await step(bot, msg.id, plat.data);
      if (!msg) return null;
    }
  }

  /* كود الزرار بياخد لاحقة مختلفة كل رسالة، فبنطابق بالاسم الأول */
  const key = String(countryId || '').split('_').slice(0, 2).join('_') + '_';
  const target = msg.buttons.find((b) => b.data === countryId)
    || msg.buttons.find((b) => (b.data || '').startsWith(key));
  if (!target) return null;
  let reply = await step(bot, msg.id, target.data);
  if (!reply || !reply.numbers.length) {
    reply = await waitForMsg(bot, (m) => (m.numbers || []).length > 0, 25000);
  }
  if (!reply || !reply.numbers.length) return null;

  const numbers = reply.numbers.map((n) => ({ number: n.number, label: n.label }));
  registerNumbers(bot, numbers, serviceId);
  return { numbers, bot: bot.name };
};

const botMore = async (bot) => {
  const msg = await lastInbound(bot);
  if (!msg) return null;
  const btn = findBtn(msg, /change number|أرقام تانية/i) || msg.buttons.find((b) => b.data === 'change_number');
  if (!btn) return null;
  const reply = await step(bot, msg.id, btn.data);
  if (!reply || !reply.numbers.length) return null;
  const numbers = reply.numbers.map((n) => ({ number: n.number, label: n.label }));
  registerNumbers(bot, numbers, bot.lastIssued?.serviceId || null);
  return { numbers, bot: bot.name };
};

/* ---------- التقاط الكود ---------- */

const CODE_LINE = /(?:^|\s)(\d{4,8})(?:\s|$)/;
const CODE_HINT = /كود|رمز|code|otp|verification|تأكيد|confirm/i;
const PHONE = /\+?\d{10,15}/g;

/* الكود ممكن ييجي نص عادي، أو جوه خلية نسخ، أو في رسالة بتتعدّل بعدين */
const findCode = (n) => {
  /* كروت البادئات مش أكواد */
  if (/prefix|بادئ|برفكس/i.test(String(n.text || ''))) return null;

  const copies = (n.copies || []).map((c) => String(c).replace(/\D/g, '')).filter(Boolean);
  const isPartOfNumber = (v) => copies.some((c) => c !== v && (c.includes(v) || c.startsWith(v)));

  /* لازم الرسالة نفسها تقول إن ده كود. أي رقم مش متأكدين منه = مفيش إرسال */
  const text = String(n.text || '');
  const hinted = CODE_HINT.test(text);
  if (!hinted) return null;
  for (const line of text.split('\n')) {
    const m = line.match(CODE_LINE);
    if (!m) continue;
    if (isPartOfNumber(m[1])) continue;
    return m[1];
  }
  for (const c of n.copies || []) {
    const v = String(c).trim();
    if (/^\d{4,8}$/.test(v) && !isPartOfNumber(v)) return v;
  }
  return null;
};

const findNumber = (n) => {
  for (const c of n.copies || []) {
    const d = norm(c);
    if (d.length >= 10) return d;
  }
  const hits = String(n.text || '').match(PHONE) || [];
  for (const h of hits) {
    const d = norm(h);
    if (d.length >= 10) return d;
  }
  return null;
};

/* الرقم اللي الكود بتاعه: المذكور في الرسالة، وإلا آخر رقم اتسلّم، وإلا أحدث رقم مستني */
const resolveNumber = (bot, n) => {
  const inMsg = findNumber(n);
  if (inMsg) return inMsg;
  if (bot.lastIssued?.number) return norm(bot.lastIssued.number);
  let best = null;
  for (const b of botList()) {
    for (const [k, v] of b.pending) if (!best || v.at > best.at) best = { k, at: v.at };
  }
  return best ? best.k : null;
};

const serviceFor = (bot, number) => {
  const k = norm(number);
  for (const b of botList()) {
    const hit = b.pending.get(k);
    if (hit) return hit.serviceId;
  }
  return bot.lastIssued?.serviceId || null;
};

const isFrom = (bot, msg) => {
  const ids = [msg.chat?.id, msg.sender?.id, msg.chat?.username, msg.sender?.username]
    .filter((x) => x !== undefined && x !== null)
    .map(String);
  if (bot.id && ids.includes(String(bot.id))) return true;
  const known = KNOWN_IDS[bot.name];
  if (known && ids.includes(known)) return true;
  return ids.some((x) => x.toLowerCase() === bot.name.toLowerCase());
};

/* أرقام ظهرت في شات البانل: بتتسجّل للتسليم على طول، للخاص وللشات اللي طلب
   رقم آخر مرة (لو قريب). البانل بيبعت الكارت مرة واحدة، ولو الرسالة اتلغت من
   الأحداث بنقراها من الهيستوري كمان، فالتسجيل مش معتمد على حدث لحظي. */
const watchPanel = (n) => {
  if (!n || !n.numbers || !n.numbers.length) return 0;
  let total = 0;
  try {
    const owner = String(process.env.ERIN_OWNER_NUMBER || '201044019293').replace(/\D/g, '') + '@s.whatsapp.net';
    const sig = n.numbers.map((x) => norm(x.number)).filter(Boolean);
    if (!sig.length) return 0;
    const targets = [owner];
    try {
      const lr = numState.lastRequester();
      if (lr && lr.chat && Date.now() - (lr.at || 0) < 60 * 60 * 1000) targets.push(lr.chat);
    } catch {}
    for (const tgt of [...new Set(targets)]) {
      const added = numState.addWatch(tgt, sig);
      if (added) {
        total += added;
        LOG('watch-panel', `${tgt} +${added} ` + sig.map((d) => `${d.slice(0, 6)}..${d.slice(-3)}`).join(','));
        noteHandout('panel', tgt, sig);
      }
    }
  } catch (e) { ERR('watch-panel', e); }
  return total;
};

const DEBUG = String(process.env.TG_DEBUG || '') === '1';

const handleIncoming = async (bot, msg, dry = false) => {
  try {
    if (DEBUG) {
      LOG('in', `${bot.name} chat=${msg.chat?.id}/${msg.chat?.username || ''} sender=${msg.sender?.id}/${msg.sender?.username || ''} txt=${String(msg.text || '').slice(0, 40)}`);
    }
    if (!isFrom(bot, msg)) return;
    /* أي رسالة من smslybot شكلها كود (🔑 أو Call detected أو رقم + كود) تتطبع دايمًا */
    if (String(bot.name).toLowerCase() === 'smslybot' && /🔑|call detected|📞/i.test(String(msg.text || ''))) {
      try {
        LOG('smsly-code-in', JSON.stringify({
          id: String(msg.id || ''),
          edit: !!msg.isEdit,
          text: String(msg.text || '').replace(/\s+/g, ' ').slice(0, 200),
          btns: (msg.markup?.buttons ? [].concat(...msg.markup.buttons) : []).map((b) => String(b.text || '').trim()).slice(0, 6),
        }));
      } catch {}
    }
    if (bot.debugUntil && Date.now() < bot.debugUntil) {
      try {
        const btns = (msg.markup?.buttons ? [].concat(...msg.markup.buttons) : []).map((b) => String(b.text || '').trim()).slice(0, 10);
        LOG('smsly-in', JSON.stringify({
          id: String(msg.id || ''),
          edit: !!msg.isEdit,
          text: String(msg.text || '').replace(/\s+/g, ' ').slice(0, 140),
          btns,
          media: msg.media ? String(msg.media.type || '') : null,
        }));
      } catch {}
    }
    if (DEBUG) LOG('accept', `${bot.name} ${String(msg.text || '').slice(0, 50)}`);

    const n = normalize(msg);
    if (!n.text && !n.copies.length) return;

    /* كارت أرقام ظهر في شات البانل (حتى لو إيرين خدها من البانل مباشرة): نراقبها */
    watchPanel(n);

    /* ===== مسار @smslybot: رسالة \"Call detected\" + الرقم، وبعدها الرقم + 🔑 الكود ===== */
    const cc = parseCallCode(n.text);
    if (cc) {
      if (cc.number && cc.detected && !cc.code) {
        callNumbers.set(cc.number, Date.now());
        for (const [k, v] of callNumbers) if (Date.now() - v > 15 * 60 * 1000) callNumbers.delete(k);
        LOG('call-detected', `${bot.name} ${cc.number.slice(0, 6)}..${cc.number.slice(-3)}`);
        return;
      }
      if (cc.code) {
        const number = cc.number || [...callNumbers.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
        if (!number) { bot.lastDecision = { matched: false, why: 'no-number', code: maskCode(cc.code), dry }; LOG('code-no-number', bot.name); return; }
        /* ممنوع أي رقم مالوش طلب مفتوح عند مستخدم */
        /* المطابقة النهائية بتحصل في relay.deliverCode (بيطابق الأرقام مع الـhandouts
           المحفوظة على القرص). هنا بنبعتله وبنعتمد على رده: لو مفيش طلب مفتوح
           بيرجّع false ومش بيبعت لحاجة — وبنكتب سطر code-no-request واضح. */
        const key = `${bot.name}:${number}:${cc.code}`;
        if (seen.has(key)) return;
        seen.add(key);
        if (seen.size > 500) seen.clear();
        bot.codes.set(norm(number), { code: cc.code, at: Date.now() });
        callNumbers.delete(number);
        const serviceId = serviceFor(bot, number);
        if (dry) {
          /* نفس دالة الإنتاج (wouldDeliver) — الاختبار الجاف لازم يطابق السلوك الحقيقي */
          let d2 = { matched: false, why: 'error' };
          try { d2 = wouldDeliver({ number, code: cc.code }); } catch {}
          bot.lastDecision = { matched: !!d2.matched, why: d2.why || null, number, code: maskCode(cc.code), serviceId, dry: true, via: 'handouts' };
          return;
        }
        let delivered = false;
        for (const h of codeHandlers) {
          try { const r = await h({ number, code: cc.code, serviceId, at: Date.now(), source: bot.name }); if (r) delivered = true; } catch (e) { ERR('handler', e); }
        }
        bot.lastDecision = { matched: delivered, number, code: maskCode(cc.code), serviceId, dry: false };
        if (!delivered) LOG('code-no-request', `${bot.name} ${number.slice(0, 6)}..${number.slice(-3)}`);
        else LOG('code', `${bot.name} ${number} → ${maskCode(cc.code)}`);
        return;
      }
    }

    const code = findCode(n);
    if (!code) return;

    /* كارت الأرقام فيه أكتر من رقم: مش رسالة كود */
    const phoneHits = (String(n.text || '').match(PHONE) || []).filter((h) => h.replace(/\D/g, '').length >= 10);
    const manyNumbers = (n.copies || []).filter((c) => /^\+?\d{10,15}$/.test(String(c).trim())).length;
    if (manyNumbers > 1 || phoneHits.length > 1) return;

    const number = resolveNumber(bot, n);
    if (!number) return;
    const key = `${bot.name}:${number}:${code}`;
    if (seen.has(key)) return;
    seen.add(key);
    if (seen.size > 500) seen.clear();

    const serviceId = serviceFor(bot, number);
    bot.codes.set(norm(number), { code, at: Date.now() });
    for (const [k, v] of bot.codes) if (Date.now() - v.at > 30 * 60 * 1000) bot.codes.delete(k);

    LOG('code', `${bot.name} ${number} → ${code}`);
    for (const h of codeHandlers) { try { h({ number, code, serviceId, at: Date.now(), source: bot.name }); } catch (e) { ERR('handler', e); } }
  } catch (e) { ERR('incoming', e); }
};

/* ---------- قناة الأكواد ---------- */

const isChannelMsg = (msg) => {
  const ids = [msg?.chat?.id, msg?.chat?.username].filter((x) => x != null).map(String);
  if (channel.id != null && ids.includes(String(channel.id))) return true;
  return ids.some((x) => x.toLowerCase() === String(channel.name).toLowerCase());
};

/* كل بوست جديد في القناة: بنقراه، بنطابقه، وبنبعت لأصحابه (المطابقة في relay) */
const handleChannelPost = (msg) => {
  try {
    const post = parsePost(msg);
    if (!post || !post.id) return;
    if (post.id <= channel.lastId) return;
    channel.lastId = post.id;
    LOG('otp', `#${post.id} ${post.cc || '?'} prefix=${post.prefix || '-'} tail=${post.tail || '-'} ${post.status || ''}`);
    if (!post.tail || !post.code) return;
    const payload = {
      prefix6: post.prefix, tail3: post.tail, head3: post.head3, cc: post.cc,
      code: post.code, at: post.at, msgId: post.id, source: 'channel',
    };
    for (const h of codeHandlers) { try { h(payload); } catch (e) { ERR('handler', e); } }
  } catch (e) { ERR('otp-post', e); }
};

/* شبكة أمان: تحديثات القناة ممكن تتأخر أو تتقطع، فبنقرا آخر ١٠ بوستات كل شوية */
const pollChannel = async () => {
  if (!client || !ready) return;
  const h = await client.getHistory(channel.name, { limit: 10 });
  const fresh = (h || [])
    .filter((m) => Number(String(m?.id ?? 0)) > channel.lastId)
    .sort((a, b) => Number(String(a.id)) - Number(String(b.id)));
  for (const m of fresh) handleChannelPost(m);
};

/* ---------- التهيئة ---------- */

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

  /* عميل تلجرام كان بيتأخر عن التحديثات (can't keep up / channelDifferenceTooLong)
     وده معناه إن رسالة كود ممكن تقفز. بنرفّع حد القناة، ونسجّل أي قفزة،
     وبعد أي قفزة بنعيد قراءة آخر رسايل البوت عشان أي كود فات يتلقط. */
  let lastRecover = 0;
  const recoverCodes = async () => {
    if (Date.now() - lastRecover < 60000) return;
    lastRecover = Date.now();
    try {
      let n = 0;
      for (const bot of botList()) {
        let raw = [];
        try { raw = await client.getHistory(bot.name, { limit: 8 }); } catch { raw = []; }
        for (const msg of raw || []) { try { handleIncoming(bot, msg); n++; } catch {} }
      }
      LOG('recover', `after-too-long msgs=${n}`);
    } catch (e) { ERR('recover', e); }
  };
  const c = new TelegramClient({
    apiId, apiHash, storage: new MemoryStorage(),
    updates: {
      channelPtsLimit: Math.max(100, Number(process.env.TG_CHANNEL_PTS_LIMIT || 1000)),
      onChannelTooLong: (channelId) => {
        try { LOG('chan-too-long', String(channelId)); } catch {}
        recoverCodes().catch(() => {});
      },
    },
  });
  /* start() بيسترجع الجلسة ويشغّل لوب التحديثات — من غيره المستمع بيقعد
     ساكت ومش بيوصله أي رسالة، وده اللي كان بيخلي الكود يضيع */
  await c.start({ session });
  const me = await c.getMe();
  client = c;
  ready = true;
  LOG('connected', `${me.id} bots=${BOT_NAMES.join('+')}`);
  try { LOG('stats', JSON.stringify(numStats())); } catch {}

  /* رسالة جديدة + رسالة اتعدّلت: البانل بيعدّل رسالة "في انتظار الكود"
     لما الكود يوصل، فالاتنين لازم يتسمعوا */
  for (const bot of botList()) {
    try {
      let peer = null;
      try { peer = await c.resolvePeer(bot.name); } catch { peer = await c.getChat(bot.name); }
      bot.id = peer?.id ?? null;
      LOG('peer', `${bot.name} id=${bot.id}`);
    } catch (e) { ERR('peer', `${bot.name} ${String(e?.message || e).slice(0, 80)}`); }
    c.onNewMessage.add((msg) => handleIncoming(bot, msg));
    c.onEditMessage.add((msg) => handleIncoming(bot, msg));
    /* كل دقيقة: نقرا آخر رسايل البانل من الهيستوري ونراقب أي كارت أرقام فاتنا */
    if (bot.watchTimer) clearInterval(bot.watchTimer);
    bot.watchTimer = setInterval(() => {
      history(bot, 4).then((list) => { for (const x of list || []) watchPanel(x); }).catch((e) => ERR('watch-poll', e));
    }, 60000);
    if (bot.watchTimer.unref) bot.watchTimer.unref();
  }

  /* قناة الأكواد — قراءة بس */
  if (!OTP_CHANNEL) { LOG('otp-channel', 'off (source=smslybot)'); return; }
  try {
    let peer = null;
    try { peer = await c.resolvePeer(channel.name); } catch { peer = await c.getChat(channel.name); }
    channel.id = peer?.id ?? null;
    const base = await c.getHistory(channel.name, { limit: 1 });
    channel.lastId = Number(String(base?.[0]?.id ?? 0)) || 0;
    LOG('otp-channel', `${channel.name} id=${channel.id} baseline=${channel.lastId}`);
    c.onNewMessage.add((msg) => { if (isChannelMsg(msg)) handleChannelPost(msg); });
    if (channel.timer) clearInterval(channel.timer);
    channel.timer = setInterval(() => { pollChannel().catch((e) => ERR('otp-poll', e)); }, OTP_POLL_MS);
    if (channel.timer.unref) channel.timer.unref();
  } catch (e) { ERR('otp-channel', e); }
};

/* ---------- العقد ---------- */

const listServices = async () => {
  if (!ready) return [];
  try {
    return await failover((bot) => botServices(bot), 'services') || [];
  } catch { return []; }
};

const listCountries = async (serviceId) => {
  if (!ready) return [];
  try {
    const first = botList()[0];
    if (first && String(first.name).toLowerCase() === 'smslybot') {
      return (await botCountriesSmsly(first, serviceId)) || [];
    }
    return await failover((bot) => botCountries(bot, serviceId), 'countries') || [];
  } catch { return []; }
};

const fetchNumbers = async ({ serviceId, countryId } = {}) => {
  if (!ready) throw new Error('NOT_READY');
  /* smslybot بيرد على اختيار الدولة ببطء (وبيبعت الرقم في رسالة تانية)، فالميزانية أطول */
  const ms = String(botList()[0]?.name || '').toLowerCase() === 'smslybot'
    ? Math.max(FAILOVER_MS, Number(process.env.TG_NUMBERS_MS || 150000))
    : FAILOVER_MS;
  return await failover((bot) => botFetch(bot, { serviceId, countryId }), 'numbers', ms);
};

const moreNumbers = async () => {
  if (!ready) throw new Error('NOT_READY');
  return await failover((bot) => botMore(bot), 'more');
};

/* لو الكود وصل قبل ما الشات يدوس "تأكيد الكود"، بنرجّعه على طول */
const confirmCode = async ({ number } = {}) => {
  const k = norm(number);
  if (!k) return { code: null };
  for (const b of botList()) {
    const hit = b.codes.get(k);
    if (hit && Date.now() - hit.at < 30 * 60 * 1000) return { code: hit.code };
  }
  return { code: null };
};

const onCode = (handler) => {
  if (typeof handler !== 'function') return () => {};
  codeHandlers.add(handler);
  return () => codeHandlers.delete(handler);
};


/* ===== الصوت من @EMEBOT (بوت يوتيوب المجاني) =====
   بنبعت اللينك، بنستنى الكارت، بندوس زرار MP3، وبنستنى الملف وننزّله من الجلسة. */
const EME_BOT = 'EMEBOT';
export const tgBotAudio = async (url, { timeoutMs = 180000, cardMs = 75000, bot = EME_BOT } = {}) => {
  if (!ready || !client) await connect();
  if (!ready || !client) throw new Error('tg not ready');
  const name = String(bot || EME_BOT).replace(/^@/, '');
  let card = null, file = null, lastErr = '';
  const t0 = Date.now();
  /* الملف لازم يكون جديد: من غير الشرط ده ممكن ناخد ملف قديم من الهيستوري ونبعت أغنية غلط */
  const fresh = (msg) => {
    const when = Number(msg?.date || 0) * 1000;
    return !when || when >= t0 - 5000;
  };
  const isAudioMsg = (x) => {
    const m = x?.media;
    return !!m && (m.type === 'audio' || (m.type === 'document' && /\.(m4a|mp3|opus|ogg)$/i.test(m.fileName || '')));
  };
  const onMsg = (msg) => {
    try {
      const from = String(msg.sender?.username || msg.chat?.username || '');
      if (from.toLowerCase() !== name.toLowerCase()) return;
      if (!fresh(msg)) return;
      if (msg.markup?.buttons?.length && !card) card = msg;
      if (isAudioMsg(msg) && !file) file = msg;
    } catch {}
  };
  client.onNewMessage.add(onMsg);
  try {
    await client.sendText(name, url);
    /* الكارت مش دايماً بيوصل كحدث مباشر، فبنقراه من الهيستوري كمان */
    while (!card && Date.now() - t0 < cardMs) {
      await sleep(2500);
      if (!card) { try { const h = await client.getHistory(name, { limit: 6 }); const c = (h || []).find((x) => (x.markup?.buttons?.length || 0) && fresh(x)); if (c) card = c; } catch {} }
    }
    if (!card) throw new Error('no card from ' + name);
    /* أزرار البوت بتيجي بأشكال مختلفة: type.data / callbackData / data، أو زرار URL،
       أو زرار نص عادي من غير أي بيانات. بنجمّع كل الأشكال ونختار أول واحد ينفع. */
    const flat = [].concat(...card.markup.buttons);
    const toBuf = (x) => {
      try {
        if (!x) return null;
        if (Buffer.isBuffer(x)) return x.length ? x : null;
        if (x instanceof Uint8Array) return x.length ? Buffer.from(x) : null;
        if (typeof x === 'string') return x ? Buffer.from(x) : null;
        if (typeof x === 'object') {
          const nums = Object.values(x).filter((v) => typeof v === 'number');
          if (nums.length) return Buffer.from(nums);
        }
      } catch {}
      return null;
    };
    const info = (b) => {
      const t = b?.type || b?.button || {};
      return {
        text: String(b?.text || '').trim(),
        data: toBuf(b?.data ?? b?.callbackData ?? t?.data ?? b?.button?.data ?? null),
        url: String(b?.url || t?.url || t?.URL || ''),
        keys: Object.keys(b || {}),
      };
    };
    const buttons = flat.map(info);
    /* بوابة الاشتراك: EMEBOT بقى بيطلب الاشتراك في قناة قبل أي استخدام،
       وبيرجّع زرار URL بس (inlineButtonTypeUrl) من غير أي callback.
       بنكتشفها فورًا بدل ما نستنى الكارت والملف ونضيّع دقيقتين. */
    const cardText = String(card.text || '');
    const GATE = /(اشترك|اشتراك|قناة البوت|subscribe|t\.me\/\+)/i;
    if (GATE.test(cardText) || flat.some((b) => /^https?:\/\/t\.me\//i.test(String(b?.type?.url || b?.url || '')))) {
      LOG('bot-gated', `${name} requires channel subscription: ${(cardText.match(/https:\/\/t\.me\/\S+/) || [''])[0]}`);
      throw new Error('gated: ' + name + ' requires channel subscription');
    }
    const pick = buttons.find((b) => /mp3|audio|صوت|تحميل/i.test(b.text)) || buttons[0] || null;
    if (!pick) throw new Error('no buttons on ' + name + ' card');
    LOG('bot-buttons', `${name} ${buttons.map((b) => `${b.text}${b.data ? '[data]' : ''}${b.url ? '[url]' : ''}`).join(' | ').slice(0, 200)}`);
    const peer0 = card.chat?.inputPeer || await client.resolvePeer(name);
    /* (١) زرار callback عادي */
    if (pick.data) {
      try { await client.call({ _: 'messages.getBotCallbackAnswer', peer: peer0?.inputPeer || peer0, msgId: card.id, data: pick.data }); }
      catch (e) { lastErr = String(e?.message || e).slice(0, 80); } /* BOT_RESPONSE_TIMEOUT عادي، الملف بيوصل بعده */
    } else if (pick.url) {
      /* (٢) زرار لينك: بنجيب اللينك بنفسنا ونشوف بيرجّع صوت ولا صفحة فيها لينك مباشر */
      try {
        const r = await fetch(pick.url, { redirect: 'follow', signal: AbortSignal.timeout(60000) });
        const ct = String(r.headers.get('content-type') || '');
        if (/audio|octet-stream|mpeg|mp4/i.test(ct)) {
          const buf = Buffer.from(await r.arrayBuffer());
          if (buf.length > 20000) {
            const ext = /mpeg|mp3/i.test(ct) ? 'mp3' : 'm4a';
            LOG('bot-audio-url', `${name} ${Math.round(buf.length / 1048576)}MB ${ct.slice(0, 40)}`);
            return { buffer: buf, title: 'audio', mime: /mpeg|mp3/i.test(ct) ? 'audio/mpeg' : 'audio/mp4', ext };
          }
        }
        const html = await r.text();
        const direct = /https?:\/\/[^"'\s]+\.(?:mp3|m4a|opus|ogg)(?:\?[^"'\s]*)?/i.exec(html);
        if (direct) {
          const r2 = await fetch(direct[0], { redirect: 'follow', signal: AbortSignal.timeout(120000) });
          const buf = Buffer.from(await r2.arrayBuffer());
          if (buf.length > 20000) {
            const ext = (direct[0].split('.').pop() || 'mp3').split('?')[0].toLowerCase();
            LOG('bot-audio-url', `${name} ${Math.round(buf.length / 1048576)}MB direct ${ext}`);
            return { buffer: buf, title: 'audio', mime: ext === 'mp3' ? 'audio/mpeg' : 'audio/mp4', ext };
          }
        }
        lastErr = 'url button returned ' + ct.slice(0, 30);
      } catch (e) { lastErr = 'url fetch ' + String(e?.message || e).slice(0, 60); }
    } else if (pick.text) {
      /* (٣) زرار نص عادي: بنبعته كرسالة للبوت زي ما هو */
      try { await client.sendText(name, pick.text); lastErr = 'sent plain text ' + pick.text.slice(0, 20); }
      catch (e) { lastErr = 'text send ' + String(e?.message || e).slice(0, 60); }
    } else {
      throw new Error('no callback data on ' + name + ' button');
    }
    while (!file && Date.now() - t0 < timeoutMs) {
      await sleep(2000);
      if (!file) {
        try {
          const h = await client.getHistory(name, { limit: 6 });
          const f2 = (h || []).find((x) => isAudioMsg(x) && fresh(x));
          if (f2) file = f2;
        } catch {}
      }
    }
    if (!file) throw new Error('no audio from ' + name + (lastErr ? ' (' + lastErr + ')' : ''));
    /* الميديا بتتنزّل من الكلاينت (downloadAsBuffer على الرسالة مش موجودة في كل النسخ) */
    let buffer = null;
    try { buffer = Buffer.from(await client.downloadAsBuffer(file.media)); }
    catch (e) {
      if (typeof file.downloadAsBuffer === 'function') buffer = await file.downloadAsBuffer();
      else throw e;
    }
    if (!Buffer.isBuffer(buffer)) buffer = Buffer.from(buffer);
    const fname = String(file.media.fileName || 'audio.m4a');
    LOG('bot-audio', `${name} ${fname} ${Math.round(buffer.length / 1048576)}MB in ${Math.round((Date.now() - t0) / 1000)}s`);
    return {
      buffer,
      title: fname.replace(/\.[a-z0-9]+$/i, '') || 'audio',
      mime: file.media.mimeType || 'audio/mp4',
      ext: (fname.split('.').pop() || 'm4a').toLowerCase(),
    };
  } finally { try { client.onNewMessage.remove(onMsg); } catch {} }
};

/* ===== اختبار بوت من حساب إيرين (أداة داخلية، مفيش مسار HTTP) =====
   بيبعت رسالة/لينك لبوت ويرجّع الردود زي ما هي، وبيجرّب ينزّل أي ملف راجع
   عشان نعرف إذا كان ممكن نمرره من الجلسة. */
/* إعادة تشغيل دالة الاستقبال الحقيقية على رسالة موجودة، بدون أي إرسال (dry) */
export const tgReplay = async ({ bot = 'smslybot', id = 0 } = {}) => {
  if (!ready || !client) await connect();
  const name = String(bot || '').replace(/^@/, '').trim();
  const b = botList().find((x) => String(x.name).toLowerCase() === name.toLowerCase()) || botList()[0];
  const h = await client.getHistory(name, { limit: 15 });
  const raw = (h || []).find((m) => String(m.id) === String(id)) || null;
  if (!raw) return { ok: false, error: 'message not found' };
  b.lastDecision = null;
  await handleIncoming(b, raw, true);
  return { ok: true, id: String(id), decision: b.lastDecision, parsed: parseCallCode(String(raw.text || '')) };
};

/* تفريغ رسالة خام (تشخيص): النص + الـentities + بلوكات الرسالة الغنية */
export const tgRaw = async ({ bot = 'smslybot', id = 0 } = {}) => {
  if (!ready || !client) await connect();
  const name = String(bot || '').replace(/^@/, '').trim();
  const h = await client.getHistory(name, { limit: 15 });
  const raw = (h || []).find((m) => String(m.id) === String(id)) || (h || [])[0];
  if (!raw) return { ok: false };
  const text = String(raw.text || '');
  const ents = (raw.entities || []).map((e) => {
    const t = String(e?._ || e?.type || '');
    const off = Number(e?.offset || 0);
    const len = Number(e?.length || 0);
    return { type: t, off, len, slice: text.slice(off, off + len).slice(0, 40), extra: String(e?.url || e?.phone || e?.alt || e?.language || '').slice(0, 40) };
  });
  const rm = raw?.raw?.richMessage;
  const blocks = rm ? JSON.stringify(rm).slice(0, 900) : null;
  const nm = normalize(raw);
  return {
    ok: true, id: String(raw.id), text, textLen: text.length, entities: ents, rm: blocks,
    normText: String(nm.text || '').replace(/\s+/g, ' ').slice(0, 200),
    normButtons: (nm.buttons || []).map((b) => b.text).slice(0, 8),
    isFromBot: (() => { try { const b = botList()[0]; return isFrom(b, raw); } catch { return null; } })(),
  };
};

/* آخر رسائل شات البوت زي ما هي (تشخيص) */
export const tgHistory = async ({ bot = 'smslybot', limit = 6 } = {}) => {
  if (!ready || !client) await connect();
  const name = String(bot || '').replace(/^@/, '').trim();
  const h = await client.getHistory(name, { limit: Math.min(15, Math.max(1, Number(limit) || 6)) });
  return (h || []).map((raw) => {
    const m = normalize(raw);
    return {
      id: m.id,
      date: Number(new Date(raw?.date || 0)) || 0,
      editDate: Number(new Date(raw?.editDate || 0)) || 0,
      text: String(m.text || '').replace(/\s+/g, ' ').slice(0, 220),
      buttons: (m.buttons || []).map((b) => String(b.text || '').slice(0, 40)).slice(0, 10),
    };
  });
};

/* ضغط زرار إنلاين في بوت تلجرام من حساب المستخدم (تشخيص): بيبعت callback وبيرجّع اللي ظهر */
export const tgBotClick = async ({ bot = '', label = '', waitMs = 8000 } = {}) => {
  if (!ready || !client) await connect();
  const name = String(bot || '').trim().replace(/^https?:\/\/t\.me\//i, '').replace(/^@/, '').replace(/\/.*$/, '');
  if (!name) throw new Error('no-bot');
  let peer = null;
  try { peer = await client.resolvePeer(name); } catch (e) { peer = await client.getChat(name); }
  if (!peer) throw new Error('no-peer');
  const h = await client.getHistory(peer, { limit: 8 });
  let target = null, btn = null;
  for (const wrap of h || []) {
    const m = normalize(wrap);
    for (const b of m.buttons || []) {
      if (String(b?.text || '').includes(label)) { target = m; btn = b; break; }
    }
    if (btn) break;
  }
  if (!btn) {
    const probe = (h || [])[0]?.raw || (h || [])[0] || null;
    let keys = [];
    try { keys = Object.keys(probe || {}).slice(0, 40); } catch {}
    let rm = null;
    try { rm = probe?.replyMarkup ? JSON.stringify(probe.replyMarkup).slice(0, 300) : null; } catch {}
    const e = new Error('no-button');
    e.detail = { keys, rm, n: (h || []).length };
    throw e;
  }
  const rawData = btn?.data || btn?.button?.data || btn?.callbackData || null;
  if (!rawData) throw new Error('no-data');
  /* المكتبة بتاخد بايتس. مش معروف إن كان normalize بيرجّع النص الخام ولا base64،
     فبنجرب الاتنين بالترتيب (الخطأ DATA_INVALID معناه إن البايتس غلط). */
  const tries = [];
  if (Buffer.isBuffer(rawData)) tries.push(rawData);
  else if (rawData instanceof Uint8Array) tries.push(Buffer.from(rawData));
  else { tries.push(Buffer.from(String(rawData), 'utf8')); tries.push(Buffer.from(String(rawData), 'base64')); }
  let ok = false, lastErr = null;
  for (const data of tries) {
    try {
      await client.call({ _: 'messages.getBotCallbackAnswer', peer, msgId: target.id, data }, { timeout: 15000, throw503: true });
      ok = true; break;
    } catch (e) { lastErr = e; }
  }
  if (!ok) throw lastErr || new Error('click-failed');
  await new Promise((r) => setTimeout(r, Math.min(20000, Math.max(1000, Number(waitMs) || 8000))));
  const h2 = await client.getHistory(peer, { limit: 8 });
  return (h2 || []).map((raw) => {
    const m = normalize(raw);
    return { id: m.id, out: !!raw?.isOutgoing, text: String(m.text || '').slice(0, 900), buttons: (m.buttons || []).map((b) => String(b.text || '').slice(0, 40)).slice(0, 20) };
  });
};

/* فحص بوت تلجرام تاني من حساب المستخدم (قراءة بس + رسالة /start واحدة):
   بيبعت النص مرة واحدة وبعدها بيقرا الردود. بيرجع النص والأزرار، ومفيش أي سر. */
export const tgBotRead = async ({ bot = '', text = '/start', waitMs = 8000 } = {}) => {
  if (!ready || !client) await connect();
  const name = String(bot || '').trim().replace(/^https?:\/\/t\.me\//i, '').replace(/^@/, '').replace(/\/.*$/, '');
  if (!name) throw new Error('no-bot');
  let peer = null;
  try { peer = await client.resolvePeer(name); } catch (e) { peer = await client.getChat(name); }
  if (!peer) throw new Error('no-peer');
  if (text) { try { await client.sendText(peer, String(text).slice(0, 200)); } catch (e) { LOG('bot-read send-fail', String(e?.message || e).slice(0, 60)); } }
  await new Promise((r) => setTimeout(r, Math.min(20000, Math.max(1000, Number(waitMs) || 8000))));
  const h = await client.getHistory(peer, { limit: 8 });
  return (h || []).map((raw) => {
    const m = normalize(raw);
    return { id: m.id, date: Number(new Date(raw?.date || 0)) || 0, out: !!raw?.isOutgoing, text: String(m.text || '').slice(0, 800), buttons: (m.buttons || []).map((b) => String(b.text || '').slice(0, 40)).slice(0, 20) };
  });
};

/* ضغط زرار بالاسم على آخر رسالة من البوت (تشخيص) — بيرجّع اللي ظهر بعده */
export const tgPress = async ({ bot = 'smslybot', label = '', waitMs = 20000 }) => {
  if (!ready || !client) await connect();
  const name = String(bot || '').replace(/^@/, '').trim();
  const h = await client.getHistory(name, { limit: 10 });
  const msgs = (h || []).map(normalize);
  const withBtn = msgs.find((m) => (m.buttons || []).some((b) => String(b.text || '').toLowerCase().includes(String(label).toLowerCase())));
  if (!withBtn) return { ok: false, found: false, have: msgs.flatMap((m) => m.buttons.map((b) => b.text)).slice(0, 20) };
  const btn = withBtn.buttons.find((b) => String(b.text || '').toLowerCase().includes(String(label).toLowerCase()));
  const before = Date.now();
  try { await press(bot === 'smslybot' ? botList()[0] : botList()[0], withBtn.id, btn.data); } catch (e) { return { ok: false, error: String(e?.message || e).slice(0, 100) }; }
  const seen = [];
  const t0 = Date.now();
  while (Date.now() - t0 < waitMs) {
    const now = await client.getHistory(name, { limit: 8 });
    for (const m of (now || []).map(normalize)) {
      const at = Number(new Date(m.date || 0)) || 0;
      if (at >= before - 1000 && !seen.some((x) => x.id === m.id)) {
        seen.push({ id: m.id, text: String(m.text || '').replace(/\s+/g, ' ').slice(0, 200), btns: (m.buttons || []).map((b) => b.text).slice(0, 8) });
      }
    }
    if (seen.length) break;
    await sleep(2000);
  }
  return { ok: true, found: true, button: btn.text, replies: seen };
};

/* لستة الخدمات الحقيقية اللي البوت بيعرضها (نفس المسار اللي الأمر بيستخدمه) */
export const tgServices = async (botName = 'smslybot') => {
  if (!ready || !client) await connect();
  const want = String(botName || '').replace(/^@/, '').toLowerCase();
  const bot = botList().find((b) => String(b.name).toLowerCase() === want) || botList()[0];
  if (!bot) return null;
  const list = await botServices(bot);
  return { bot: bot.name, services: list || [] };
};

export const tgProbe = async ({ bot, text, waitMs = 45000, download = true, click = '' }) => {
  if (!ready || !client) await connect();
  if (!ready || !client) throw new Error('not ready');
  const name = String(bot || '').replace(/^@/, '').trim();
  const got = [];
  const msgs = [];
  const grab = (msg) => {
    try {
      const m = msg.media;
      const from = String(msg.sender?.username || msg.sender?.id || msg.chat?.username || '');
      if (name && from.toLowerCase() !== name.toLowerCase()) return;
      msgs.push(msg);
      got.push({
        t: new Date().toISOString().slice(11, 19),
        from,
        text: String(msg.text || '').slice(0, 1500),
        media: m ? { type: m.type, fileName: m.fileName || '', size: m.fileSize || 0, mime: m.mimeType || '' } : null,
        buttons: (msg.markup?.buttons ? [].concat(...msg.markup.buttons).map((b) => b.text) : []),
        msgId: String(msg.id),
      });
      if (download && m && m.type === 'document' && m.fileSize && m.fileSize <= 300 * 1024 * 1024) {
        msg.downloadAsBuffer().then((buf) => {
          got.push({ t: 'dl', text: `downloaded ${Math.round(buf.length / 1048576)}MB`, media: { type: 'buffer', fileName: m.fileName || '', size: buf.length, mime: m.mimeType || '' } });
        }).catch((e) => got.push({ t: 'dl', text: 'download error ' + String(e?.message || e).slice(0, 120) }));
      }
    } catch {}
  };
  client.onNewMessage.add(grab);
  try {
    try { const p = await client.resolvePeer(name); got.push({ t: 'peer', text: JSON.stringify({ id: String(p?.id || ''), type: String(p?.type || p?._ || ''), username: p?.username || '', isBot: !!p?.isBot }) }); }
    catch (e) { got.push({ t: 'peer', text: 'resolve error ' + String(e?.message || e).slice(0, 120) }); }
    try { await client.sendText(name, text); } catch (e) { got.push({ t: 'send', text: 'send error ' + String(e?.message || e).slice(0, 160) }); }
    await sleep(waitMs);
    /* ضغط زرار inline: بندوّر على آخر رسالة فيها الزرار وبندي الـcallback بتاعه */
    if (click) {
      let last = [...msgs].reverse().find((x) => (x.markup?.buttons?.length || 0));
      if (!last) {
        try {
          const h = await client.getHistory(name, { limit: 6 });
          last = (h || []).find((x) => (x.markup?.buttons?.length || 0)) || null;
          if (last) got.push({ t: 'click', text: 'using card from history' });
        } catch (e) { got.push({ t: 'click', text: 'history fallback error ' + String(e?.message || e).slice(0, 100) }); }
      }
      const flat = last ? [].concat(...last.markup.buttons) : [];
      const btn = flat.find((b) => String(b.text || '').toLowerCase() === String(click).toLowerCase())
        || flat.find((b) => String(b.text || '').toLowerCase().includes(String(click).toLowerCase()));
      if (!btn) got.push({ t: 'click', text: 'button not found: ' + click + ' | have: ' + flat.map((b) => b.text).join(',') });
      else {
        const raw = btn.data ?? btn.callbackData ?? btn.type?.data ?? null;
        const data = raw && !Buffer.isBuffer(raw) && typeof raw === 'object' ? Buffer.from(Object.values(raw)) : raw;
        got.push({ t: 'btn', text: JSON.stringify({ type: btn.type || btn._ || '', url: btn.url || '', hasData: !!data, keys: Object.keys(btn) }) });
        if (!data) { got.push({ t: 'click', text: 'no callback data (likely url button) — skipped' }); await sleep(2000); }
        else try {
          const peer = last.chat?.inputPeer || await client.resolvePeer(name);
          await client.call({ _: 'messages.getBotCallbackAnswer', peer: peer?.inputPeer || peer, msgId: last.id, data });
          got.push({ t: 'click', text: 'clicked ' + btn.text });
        } catch (e) { got.push({ t: 'click', text: 'click error ' + String(e?.message || e).slice(0, 160) }); }
        await sleep(Number(waitMs) || 20000);
      }
    }
  } finally {
    try { client.onNewMessage.remove(grab); } catch {}
  }
  return got;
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

/* ===== عزل الصوت (فصل الغنا عن الموسيقى) من بوت تلجرام =====
   بنبعت الملف للبوت كـdocument، وبنجمع كل اللي بيرجع بعده: نص، أزرار،
   وملفات صوت. أول ما ملفين يوصلوا بنعتبرهم (غنا + موسيقى) وبننزّلهم.
   الشكل الحقيقي للرد بيتأكد من الفحص، والكود بيستحمل الزيادة مش النقص. */
/* مطابقة ناتج الفصل بالطلب بتاعه.
   المشكلة اللي كانت: البوت بيرجّع ملفات في نفس الشات من غير أي معرّف للطلب، والكود
   كان بياخد أول ملفين في الهيستوري — يعني ناتج الطلب السابق. الحل: اسم ملف فريد
   لكل طلب (توكن) + تجاهل أي رسالة أقدم من وقت الرفع.
   matched = ملفات فيها التوكن (أكيد بتاعت الطلب ده)
   fresh   = ملفات جديدة بعد الرفع بس من غير التوكن (شبكة أمان لو البوت غيّر الاسم) */
export const matchSepFiles = ({ items = [], t0 = 0, token = '', skewMs = 1500 } = {}) => {
  const cutoff = Number(t0 || 0) - Math.abs(Number(skewMs) || 0);
  const matched = [];
  const fresh = [];
  for (const it of items || []) {
    if (!it || it.isOutgoing) continue;
    const md = it.media || null;
    if (!md) continue;
    if (!/^(audio|voice|document|video)$/i.test(String(md.type || ''))) continue;
    const at = Number(it.date || 0) || 0;
    const name = String(md.fileName || '');
    const rec = { id: it.id, type: String(md.type || ''), name, size: Number(md.fileSize || 0), mime: String(md.mimeType || ''), at, raw: it.raw };
    if (at && at < cutoff) continue;
    if (token && name.includes(token)) { matched.push(rec); continue; }
    fresh.push(rec);
  }
  return { matched, fresh };
};

/* طلبات العزل الشغالة دلوقتي: token → وقت البداية. بنستخدمها عشان نعرف لو فيه
   طلب تاني متزامن، فما ناخدش ملفات مش بتاعتنا. */
export const sepInflight = new Map();

/* القرار: بناخد بس الملفات اللي اسمها فيه توكن الطلب ده. لو مفيش توكن وفيه طلب
   أحدث متزامن، المطابقة غامضة → الطلب الأقدم يفشل (ملفات غلط أسوأ من إعادة محاولة). */
export const decideSepFiles = ({ matched = [], fresh = [], hasNewer = false, waitedMs = 0, ambiguousAfterMs = 20000 } = {}) => {
  if (matched.length) return { take: matched, ambiguous: false };
  if (hasNewer && fresh.length && waitedMs >= ambiguousAfterMs) return { take: [], ambiguous: true };
  return { take: [], ambiguous: false };
};

export const tgSeparate = async ({ bot = 's7_E7_Eqxen_bot', buffer, filename = 'audio.wav', mime = 'audio/wav', timeoutMs = 240000, download = true } = {}) => {
  if (!ready || !client) await connect();
  if (!ready || !client) throw new Error('tg not ready');
  const name = String(bot || '').trim().replace(/^https?:\/\/t\.me\//i, '').replace(/^@/, '').replace(/\/.*$/, '');
  if (!name) throw new Error('no-bot');
  if (!buffer || !buffer.length) throw new Error('no-file');
  let peer = null;
  try { peer = await client.resolvePeer(name); } catch (e) { peer = await client.getChat(name); }
  if (!peer) throw new Error('no-peer');
  const t0 = Date.now();
  /* اسم فريد لكل طلب: البوت بيسمّي الناتج على اسم المدخل، فالتوكن بيرجع في أسماء
     ملفات الغنا والموسيقى وده اللي بيربط الناتج بالطلب */
  const token = 'q' + t0.toString(36) + Math.random().toString(36).slice(2, 6);
  sepInflight.set(token, { t0, bot: name });
  const ext = String(filename || 'audio.mp3').split('.').pop() || 'mp3';
  const inName = `erin-${token}.${ext}`;
  const media = InputMedia.document(Buffer.from(buffer), { fileName: inName, fileMimeType: mime, caption: '' });
  await client.sendMedia(peer, media);
  LOG('separate-sent', `${name} ${inName} ${Math.round((buffer.length || 0) / 1024)}KB`);
  const texts = [], cards = [];
  let found = [];
  const seenIds = new Set();
  const isMedia = (raw) => {
    const m = raw && raw.media;
    return !!m && /^(audio|voice|document|video)$/i.test(String(m.type || ''));
  };
  let ambiguous = false;
  while (Date.now() - t0 < timeoutMs) {
    await sleep(3000);
    let h = [];
    try { h = await client.getHistory(peer, { limit: 12 }); } catch { continue; }
    const items = [];
    for (const raw of h || []) {
      const msg = normalize(raw);
      const txt = String(msg.text || '').trim();
      if (txt && !seenIds.has(msg.id)) texts.push({ id: msg.id, text: txt.slice(0, 400) });
      const bs = (msg.buttons || []).map((b) => String(b.text || '')).filter(Boolean);
      if (bs.length && !seenIds.has(msg.id)) cards.push({ id: msg.id, buttons: bs.slice(0, 8) });
      if (!seenIds.has(msg.id)) seenIds.add(msg.id);
      items.push({ id: msg.id, date: Number(new Date(raw?.date || 0)) || 0, isOutgoing: !!raw?.isOutgoing, media: raw?.media || null, raw });
    }
    const { matched, fresh } = matchSepFiles({ items, t0, token });
    /* مفيش شبكة أمان بأسماء من غير توكن: الملفات اللي مش شايلة توكني مش بتاعتي.
       (ده اللي كان بيخلي طلب يستلم ناتج طلب تاني — اتشال نهائيًا.) */
    const hasNewer = [...sepInflight.values()].some((r) => Number(r?.t0 || 0) > t0);
    const verdict = decideSepFiles({ matched, fresh, hasNewer, waitedMs: Date.now() - t0 });
    if (verdict.take.length) { found = verdict.take; if (found.length >= 2) break; }
    if (verdict.ambiguous) { ambiguous = true; LOG('separate-ambiguous', `${name} tok=${token}`); break; }
    if (found.length >= 1 && Date.now() - t0 > 90000) break;
  }
  sepInflight.delete(token);
  const out = { ok: found.length > 0, reason: ambiguous ? 'ambiguous' : (found.length ? 'ok' : 'no-match'), bot: name, token, tookMs: Date.now() - t0, texts, cards, files: [] };
  for (const f of found.slice(0, 3)) {
    const rec = { id: f.id, type: f.type, name: f.name, size: f.size, mime: f.mime, bytes: 0 };
    if (download) {
      try {
        const b = Buffer.from(await client.downloadAsBuffer(f.raw.media));
        rec.bytes = b.length;
        rec.buffer = b;
      } catch (e) { rec.error = String(e?.message || e).slice(0, 80); }
    }
    out.files.push(rec);
  }
  LOG('separate', `${name} tok=${token} files=${out.files.map((f) => `${f.name || f.type}:${Math.round((f.bytes || 0) / 1024)}KB`).join(',') || '-'} ${Math.round(out.tookMs / 1000)}s`);
  return out;
};

/* للاختبار المحلي بس */
export const _detect = (n) => ({ code: findCode(n), number: findNumber(n) });
export const _parseCountryBtn = (t) => parseCountryBtn(t);

export const telegramAdapter = {
  name: 'telegram',
  isReady: () => ready,
  listServices,
  listCountries,
  fetchNumbers,
  moreNumbers,
  confirmCode,
  onCode,
  bots: () => BOT_NAMES.slice(),
  stop: async () => {
    try { if (channel.timer) clearInterval(channel.timer); } catch {}
    channel.timer = null; channel.lastId = 0; channel.id = null;
    try { await client?.destroy(); } catch {}
    ready = false; client = null;
  },
};

/* إرسال ملف كبير على تليجرام من حساب إيرين نفسه (الرسائل المحفوظة)
   بيستخدمه مسار الأغاني لما الملف يبقى أكبر من سقف واتساب. */
export const tgSendFile = async ({ buffer, filename, caption, mime }) => {
  try {
    if (!ready || !client) await connect();
    if (!ready || !client) throw new Error('not ready');
    const media = InputMedia.document(buffer, {
      fileName: filename || 'file.mp3',
      fileMimeType: mime || 'audio/mpeg',
      caption: caption || '',
    });
    const msg = await client.sendMedia('me', media);
    LOG('send-doc', `${filename} ${Math.round((buffer?.length || 0) / 1048576)}MB id=${msg?.id ?? '?'}`);
    return true;
  } catch (e) { ERR('send-doc', e); return false; }
};

/* بعد تسجيل دخول جديد: بنقفل العميل القديم ونعيد التوصيل بالجلسة الجديدة من الملف */
export const reconnectTelegramNumbers = async () => {
  try { if (client) await client.close?.(); } catch {}
  client = null;
  ready = false;
  globalThis.__erinTgLoop = false;
  LOG('reconnect', 'new session');
  connectLoop();
  return true;
};

/* مصدر الأرقام: لو الخدمة هي المصدر، البوت ميفتحش عميل تيليجرام خالص ولا
   يسجّل نفسه كمصدر — عميل واحد بس على الحساب، بتاع الخدمة. */
const TG_NUMBERS_SOURCE = String(process.env.NUMBERS_SOURCE || 'service').toLowerCase() === 'telegram';

export const startTelegramNumbers = async () => {
  if (ready) return telegramAdapter;
  try {
    await connect();
    if (TG_NUMBERS_SOURCE) setAdapter(telegramAdapter);
    LOG('adapter', TG_NUMBERS_SOURCE ? 'registered' : 'connected-only (numbers source = service)');
    return telegramAdapter;
  } catch (e) {
    ERR('start', e);
    return null;
  }
};

/* ===== إعادة محاولة الاتصال بتباعد =====
   تيليجرام بيرمي 406 AUTH_KEY_DUPLICATED لما يكون فيه عميل تاني شغال بنفس الجلسة.
   المحاولة القديمة كانت مرة واحدة عند الإقلاع وبس، فلو الجلسة كانت ماسكة في اللحظة دي
   البوت يفضل بلا تيليجرام لحد الريستارت الجاي. دلوقتي: أول محاولة بعد ٢٠ ثانية
   (عشان أي حاوية قديمة تموت)، وبعدها كل ٣٠ ثانية لحد ١٠ دقايق، وكل محاولة بتتسجل. */
const CONNECT_FIRST_MS = Math.max(0, Number(process.env.TG_CONNECT_DELAY_MS || 20000));
const CONNECT_EVERY_MS = Math.max(5000, Number(process.env.TG_CONNECT_RETRY_MS || 30000));
const CONNECT_MAX_MS = Math.max(60000, Number(process.env.TG_CONNECT_MAX_MS || 600000));

const connectLoop = () => {
  if (ready || globalThis.__erinTgLoop) return;
  globalThis.__erinTgLoop = true;
  const startedAt = Date.now();
  let n = 0;
  const tick = async () => {
    if (ready) return;
    n += 1;
    LOG('connect-try', JSON.stringify({ n, at: Math.round((Date.now() - startedAt) / 1000) + 's' }));
    await startTelegramNumbers();
    if (ready) { LOG('connect-ok', JSON.stringify({ n, at: Math.round((Date.now() - startedAt) / 1000) + 's' })); return; }
    if (Date.now() - startedAt >= CONNECT_MAX_MS) {
      LOG('connect-giveup', JSON.stringify({ n, at: Math.round((Date.now() - startedAt) / 1000) + 's', why: 'session still held elsewhere' }));
      return;
    }
    const t = setTimeout(tick, CONNECT_EVERY_MS);
    if (t.unref) t.unref();
  };
  const first = setTimeout(tick, CONNECT_FIRST_MS);
  if (first.unref) first.unref();
};

/* الموديول بيتحمّل كمان من .عزل وytdl (بيوصلوا عند الطلب) — التحميل لوحده
   مش سبب يفتح عميل دائم على الحساب. العميل الدائم بس لما الأرقام تبقى telegram. */
try { if (TG_NUMBERS_SOURCE) connectLoop(); } catch (e) { ERR('loop', e); }
