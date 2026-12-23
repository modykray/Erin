import fs from 'node:fs';
/* ============================================================
   .رقم — منيو أرقام مؤقتة
   اختار الخدمة → اختار الدولة → ٤ أرقام مع زراير:
   أرقام تانية / تغيير الدولة / رجوع للخدمات

   الزراير هنا quick_reply (زي كارت .اغنية) وبتتبعت كأمر قصير
   .رقم_خ <حرف> [رقم] — عشان الضغطة ترجع رسالة عادية والكود يمسكها.
   (sendButton العادي بيطلع الرسالة كتصويت والتصويت مش بيوصل للكود)

   مصدر الأرقام نفسه مش هنا: كل النداءات بتروح لـ lib/numbers/adapter.js
   والكود اللي يوصل بيتبعت للشات اللي طلب الرقم من lib/numbers/relay.js
   ============================================================ */

import * as adapter from '../../lib/numbers/adapter.js';
import * as state from '../../lib/numbers/state.js';
import { setSender, deliverCode, deliverFromChannel, noteHandout } from '../../lib/numbers/relay.js';
import * as live from '../../lib/numbers/live.js';

const LOG = (tag, msg) => console.log('[ERIN-NUM]', tag, String(msg || '').slice(0, 200));
const ERR = (tag, e) => console.error('[ERIN-ERR] raqm', tag, String(e?.message || e || '').slice(0, 200));

const COOLDOWN_MS = 8 * 1000;
const last = new Map();
const lastProbe = new Map();

const cool = (chat) => {
  const t = Date.now();
  const prev = last.get(chat) || 0;
  if (t - prev < COOLDOWN_MS) return Math.ceil((COOLDOWN_MS - (t - prev)) / 1000);
  last.set(chat, t);
  return 0;
};

const NOT_READY_TEXT = '⚠️ خدمة الأرقام مش متاحة دلوقتي.\nالمنيو شغال، بس مفيش أرقام تتنزّل لحد ما الخدمة ترجع.';

const cleanLabel = (raw, id) => {
  const t = String(raw || '').replace(/^\S+\s*\|\s*/, '').trim();
  return t || String(id || '');
};
const svcLabel = (id, st) => {
  const fromState = ((st && st.services) || []).find((s) => s.id === id);
  if (fromState) return cleanLabel(fromState.label, id);
  const fb = adapter.services().find((s) => s.id === id);
  return cleanLabel(fb && fb.label, id);
};
const ctyLabel = (id, st) => {
  const fromState = ((st && st.countries) || []).find((c) => c.id === id);
  if (fromState) return cleanLabel(fromState.label, id);
  const fb = adapter.countries().find((c) => c.id === id);
  return cleanLabel(fb && fb.label, id);
};

const btn = (text, id) => ({ name: 'quick_reply', params: { display_text: text, id } });

/* sendButtonNormal في المكتبة بيرفض أي كارت من غير media + mediaType
   (zod بيرمي invalid_type: expected string, received undefined)، وده اللي
   كان بيخلّي .رقم يقع فورًا في الخاص وفي الجروب. بنبعت صورة مع الكارت،
   ولو الصورة وقعت بنبعت بكسل واحد مضمون عشان الأمر يفضل شغال. */
/* صورة الكارت = صورة إيرن الرسمية نفسها اللي .اوامر والترحيب بيستخدموها (assets/erin-bot.jpg) */
let MENU_IMG = null;
try { MENU_IMG = fs.readFileSync(new URL('../../assets/erin-bot.jpg', import.meta.url)); } catch (e) { console.error('[ERIN-ERR] raqm image', e?.message); }
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
const who = (m) => (m && typeof m.sender === 'string' && m.sender ? [m.sender] : []);
const card = async (conn, m, payload) => {
  const base = { ...payload, mentions: who(m) };
  try {
    return await conn.sendButtonNormal(m.chat, { ...base, media: MENU_IMG, mediaType: 'image' }, m);
  } catch (e) {
    ERR('card-media', e);
    return conn.sendButtonNormal(m.chat, { ...base, media: PIXEL, mediaType: 'image' }, m);
  }
};

/* ===== قائمة الخدمات ===== */
/* المنيو ثابت: مبنستناش نداء للمصدر عشان نبعته. القايمة الحقيقية بتتجاب في
   الخلفية، فأول .رقم بعد اي نشر مبيستناش نداء البانل اللي ممكن ياخد ثواني. */
/* المنيو = اربع خدمات بس اللي المصدر عنده مخزون ليها. ايمو/انستا/تيك توك اتشالوا
   بقرار صاحب البوت: مفيش لهم pools عند المصدر. */
/* ترتيب منيو smslybot نفسه: واتساب كول، تليجرام كول، واتساب، تليجرام، فيسبوك */
const MENU_ORDER = ['whatsapp_call', 'telegram_call', 'whatsapp', 'telegram', 'facebook'];
const STATIC_SERVICES = [
  { id: 'whatsapp_call', label: 'واتساب كول' },
  { id: 'telegram_call', label: 'تليجرام كول' },
  { id: 'whatsapp', label: 'واتساب' },
  { id: 'telegram', label: 'تليجرام' },
  { id: 'facebook', label: 'فيسبوك' },
];
const orderMenu = (list) => {
  const byId = new Map((Array.isArray(list) ? list : []).map((x) => [String((x && x.id) || '').toLowerCase(), x]));
  const out = MENU_ORDER.map((id) => byId.get(id)).filter(Boolean).map((x) => ({ id: x.id, label: x.label }));
  return out.length ? out : STATIC_SERVICES.slice();
};
const isMenuService = (id) => MENU_ORDER.includes(String(id || '').toLowerCase());

let liveServices = null;
let refreshing = false;
const refreshServices = () => {
  if (refreshing) return;
  refreshing = true;
  Promise.resolve()
    .then(() => adapter.listServices())
    .then((l) => { if (Array.isArray(l) && l.length) liveServices = l; })
    .catch(() => {})
    .finally(() => { refreshing = false; });
};
try { const t = setTimeout(refreshServices, 3000); t.unref?.(); } catch {}

const sendServices = async (conn, m, chat) => {
  const t0 = Date.now();
  const list = orderMenu((liveServices && liveServices.length) ? liveServices : adapter.services());
  state.set(chat, { services: list, serviceId: null, countryId: null, numbers: [] });
  if (!liveServices) refreshServices();
  const lines = list.map((s, i) => `${i + 1}) ${s.label}`);
  const body = ['📱 *اختار الخدمة*', '', lines.join('\n'), '', '> *كول* = الكود بييجي بمكالمة · *العادي* = الكود بييجي رسالة SMS', '> دوس على الزرار تحت أو اكتب رقم الخدمة'].join('\n');
  /* الزرار بيشيل id الخدمة نفسه مش ترتيبها: زرار قديم ما يقدرش يفتح خدمة تانية
     بالغلط ولا خدمة اتشالت من المنيو. */
  const buttons = list.slice(0, 6).map((s) => btn(s.label, `.رقم_خ س ${s.id}`));
  const out = await card(conn, m, {
    caption: body,
    footer: adapter.isReady() ? 'الأرقام بتيجي من المصدر المتوصل' : 'المصدر لسه مش متوصل',
    buttons,
  });
  LOG('menu-sent', `${chat} ${Date.now() - t0}ms n=${list.length}`);
  return out;
};

/* ===== قائمة الدول ===== */
/* كارت الدول: صاحب البوت عايز ١٠ دول بالظبط في الكارت — لا أقل ولا أكتر.
   ١٠ دول + زرارين تنقّل = ١٢ زرار، وده اللي كان شغال أيام السبت من غير مشاكل. */
const CTRY_PAGE = 10;
const sendCountries = async (conn, m, chat, serviceId, page = 0) => {
  const t0 = Date.now();
  LOG('tap-step', `1-enter ${chat} ${serviceId} p=${page}`);
  /* القايمة بتيجي من smslybot وقت الضغط — لكل خدمة قايمتها. مفيش قايمة
     محفوظة عندنا، ولو المصدر مردش بنقول الحقيقة بدل ما نعرض دول قديمة. */
  const list = await adapter.liveCountries(serviceId);
  LOG('tap-step', `3-response ${serviceId} ${Date.now() - t0}ms n=${Array.isArray(list) ? list.length : 'x'}`);
  const st = state.get(chat) || {};
  const all = Array.isArray(list) ? list : [];
  if (!all.length) {
    LOG('countries-empty', `${chat} ${serviceId} ${Date.now() - t0}ms`);
    const hhmm = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Cairo' });
    return card(conn, m, {
      caption: [
        `📱 *${svcLabel(serviceId, st)}*`,
        '',
        '⚠️ *قايمة الدول مش راجعة من المصدر دلوقتي*',
        '',
        `> آخر محاولة ${hhmm} (القاهرة)`,
        '> القايمة بتيجي من البوت نفسه لكل خدمة — مش محفوظة عندنا ولا بنعرض قايمة من عندنا.',
      ].join('\n'),
      footer: 'جرّب تاني بعد شوية',
      buttons: [btn('🔄 جرّب تاني', `.رقم_خ س ${serviceId}`), btn('⬅️ الخدمات', '.رقم_خ ر')],
    });
  }
  /* ١٠ دول في آخر صفحة، و٩ في الصفحات اللي فيها تنقّل — عشان زرار «اونلاين»
     يبقى موجود تحت القايمة في كل الخدمات من غير ما نعدّي حد الأزرار. */
  const per = all.length > CTRY_PAGE ? CTRY_PAGE - 1 : CTRY_PAGE;
  const pages = Math.max(1, Math.ceil(all.length / per));
  const pg = Math.max(0, Math.min(Number(page) || 0, pages - 1));
  const shown = all.slice(pg * per, pg * per + per);
  const more = (pg + 1) * per < all.length;
  state.set(chat, { ...st, serviceId, countries: shown, ctryPage: pg, countryId: null, numbers: [] });
  const lines = shown.map((c, i) => `${i + 1}) ${c.label}`);
  const head = pages > 1 ? `🌍 *اختار الدولة* (${pg + 1}/${pages})` : '🌍 *اختار الدولة*';
  const tail = more ? '> دوس على الزرار أو اكتب رقم الدولة · 🟢 اونلاين: .رقم_خ ن' : '> دوس على الزرار أو اكتب رقم الدولة';
  const body = [`📱 *${svcLabel(serviceId, st)}*`, '', head, '', lines.join('\n'), '', tail].join('\n');
  /* ١٠ دول + زرارين بس. «اونلاين» بياخد مكان «دول تانية» في آخر صفحة،
     وفي الصفحات اللي قبلها بيتكتب في السطر الأخير كأمر. */
  const mk = (rows) => {
    const b = rows.map((c, i) => btn(c.label.slice(0, 24), `.رقم_خ د ${i + 1}`));
    b.push(btn('⬅️ الخدمات', '.رقم_خ ر'));
    if (more) b.push(btn('➡️ دول تانية', '.رقم_خ ص'));
    /* «اونلاين» تحت القايمة في كل الخدمات — بيوري اللي شغال فعلًا */
    b.push(btn('🟢 اونلاين', '.رقم_خ ن'));
    return b;
  };
  LOG('tap-step', `4-send-attempt ${serviceId} n=${mk(shown).length} p=${pg}`);
  try {
    const out = await card(conn, m, { caption: body, footer: 'الدول اللي مش في القايمة مش متاحة دلوقتي', buttons: mk(shown) });
    LOG('tap-step', `5-send-ok ${serviceId} ${Date.now() - t0}ms`);
    return out;
  } catch (e) {
    ERR('countries-buttons', e);
    LOG('tap-step', `5-send-err ${serviceId} ${String(e && e.message || e).slice(0, 100)}`);
    try {
      const out = await card(conn, m, { caption: body, footer: 'الدول اللي مش في القايمة مش متاحة دلوقتي', buttons: mk(shown.slice(0, 4)) });
      LOG('tap-step', `6-send-retry-ok ${serviceId}`);
      return out;
    } catch (e2) {
      LOG('tap-step', `6-send-retry-err ${serviceId} ${String(e2 && e2.message || e2).slice(0, 100)}`);
      return conn.sendMessage(m.chat, { text: body }, { quoted: m });
    }
  }
};

/* ===== الدول الشغالة دلوقتي =====
   الإشارة الوحيدة اللي بنثق فيها: أحداث حقيقية من قناة الخدمة نفسها — كود وصل
   (خدمات الرسايل) أو مكالمة (خدمات الكول). الترتيب بعدد الأحداث، وأول ١٠ دول.
   مفيش نشاط = بنقول مفيش نشاط، مش بنخترع دولة من المخزون. */
const ONLINE_CAP = 10;
const sendOnline = async (conn, m, chat) => {
  const st = state.get(chat) || {};
  const svc = st.serviceId || null;
  if (!svc) return sendServices(conn, m, chat);
  let traffic = null;
  try { traffic = await adapter.workingCountries?.(svc); } catch (e) { ERR('online-traffic', e); }
  const mins = Math.round((Number(traffic && traffic.windowSec) || 1800) / 60);
  const clean = (x) => String(x || '').replace(/ · متاح \d+$/, '').trim();
  const list = (traffic && Array.isArray(traffic.countries) ? traffic.countries : [])
    .slice()
    .sort((a, b) => (Number(b.total) || 0) - (Number(a.total) || 0))
    .slice(0, ONLINE_CAP);
  LOG('online', `${chat} ${svc} events=${traffic ? traffic.events : 'x'} countries=${list.length}`);
  if (!list.length) {
    const why = traffic === null
      ? 'مصدر النشاط مش راد دلوقتي — مش معناها إن مفيش نشاط، معناها إننا مش شايفينه.'
      : `آخر ${mins} دقيقة: صفر حدث من قناة الخدمة`;
    return card(conn, m, {
      caption: [
        `📱 *${svcLabel(svc, st)}*`,
        '',
        traffic === null ? '⚠️ *مش قادر أقرا النشاط دلوقتي*' : '⚠️ *مفيش نشاط حقيقي على الخدمة دي دلوقتي*',
        '',
        `> ${why}`,
        '> مش بنسمّي دولة «شغالة» من غير دليل — أول ما كود أو مكالمة يوصل، هتظهر هنا.',
      ].join('\n'),
      footer: 'الترتيب بعدد الأحداث الحقيقية',
      buttons: [btn('🔄 تحديث', '.رقم_خ ن'), btn('⬅️ الدول', `.رقم_خ س ${svc}`), btn('⬅️ الخدمات', '.رقم_خ ر')],
    });
  }
  const lines = list.map((c, i) => {
    const n = Number(c.total) || 0;
    const kind = traffic.kind === 'call' ? 'مكالمة' : 'كود';
    const ago = c.lastAgoSec != null ? ` · آخر ${Number(c.lastAgoSec)}ث` : '';
    return `${i + 1}) *${clean(c.label)}* — ${n} ${kind}${ago}`;
  });
  return card(conn, m, {
    caption: [
      `📱 *${svcLabel(svc, st)}*`,
      '',
      traffic.kind === 'call' ? '📞 *الشغال في المكالمات*' : '💬 *الشغال في الأكواد*',
      '',
      ...lines,
      '',
      `> آخر ${mins} دقيقة — ${Number(traffic.events) || 0} حدث حقيقي من قناة الخدمة`,
    ].join('\n'),
    footer: 'الترتيب بعدد الأحداث، مش بالمخزون',
    buttons: [btn('🔄 تحديث', '.رقم_خ ن'), btn('⬅️ الخدمات', '.رقم_خ ر')],
  });
};

/* ===== عرض الأرقام ===== */
const dedupe = (nums) => {
  const out = [];
  const seen = new Set();
  for (const n of nums || []) {
    const d = String(n.number || '').replace(/\D/g, '');
    if (!d || seen.has(d)) continue;
    seen.add(d);
    out.push({ ...n, number: n.number });
  }
  return out;
};

const numbersText = (st, nums) => {
  const list = dedupe(nums);
  const lines = list.map((n, i) => {
    const digits = String(n.number).replace(/\D/g, '');
    const lbl = String(n.label || '').replace(/\D/g, '');
    /* لو الليبل هو نفس الرقم مش بنكرره */
    const extra = n.label && lbl !== digits && !digits.endsWith(lbl) ? ' — ' + n.label : '';
    return `${i + 1}) +${digits}${extra}`;
  });
  return [
    `🧾 *${svcLabel(st.serviceId, st)}* — ${ctyLabel(st.countryId, st)}`,
    '',
    lines.join('\n'),
    '',
    '> سجّل بالرقم في التطبيق — الكود بيوصل هنا لوحده أول ما ييجي، من غير ما تدوس حاجة',
  ].join('\n');
};

const sendNumbers = async (conn, m, chat) => {
  const st = state.get(chat);
  if (!st || !st.serviceId || !st.countryId) return sendServices(conn, m, chat);
  if (!isMenuService(st.serviceId)) return sendServices(conn, m, chat);
  /* مفيش رسالة انتظار ومفيش كلام بين اختيار الدولة والارقام: يا اما الارقام
     بتوصل، يا اما سطر واحد قصير. اللي عايز يعيد المحاولة بيكرر الامر — مفيش زرار. */
  const t0 = Date.now();
  LOG('tap-step', `1-enter-nums ${chat} ${st.serviceId}/${st.countryId}`);
  let res = null;
  try {
    res = await adapter.fetchNumbers({ serviceId: st.serviceId, countryId: st.countryId, count: 4 });
    LOG('tap-step', `3-response-nums ${Date.now() - t0}ms n=${(res && res.numbers || []).length}`);
  } catch (e) {
    if (e && e.code === adapter.NOT_READY) {
      return conn.sendMessage(m.chat, { text: NOT_READY_TEXT }, { quoted: m });
    }
    LOG('fetch-fail', (e && (e.detail || e.message)) || e);
    return conn.sendMessage(m.chat, { text: '⚠️ مفيش أرقام متاحة للدولة دي دلوقتي. اختار دولة تانية.' }, { quoted: m });
  }
  if (!res || !res.numbers || !res.numbers.length) {
    return conn.sendMessage(m.chat, { text: '⚠️ مفيش أرقام متاحة للدولة دي دلوقتي. اختار دولة تانية.' }, { quoted: m });
  }
  const clean = dedupe(res.numbers);
  state.setNumbers(chat, clean);
  /* بنربط الأرقام بالبلد، عشان أول كود يوصل نعرف إن البلد دي شغالة بجد */
  try { live.noteIssued(clean, st.serviceId, st.countryId); } catch (e) { ERR('live-issued', e); }
  /* المراقبة بتبدأ من لحظة التسليم نفسها: ٢٠ دقيقة، ومفيش كود غير لأرقام الشات ده */
  const w = state.watchNumbers(chat, clean);
  const sig = clean.map((n) => { const k = state._keys(n.number); return k ? `${k.prefix6}..${k.tail3}` : '?'; }).join(',');
  LOG('watch', `${chat} n=${clean.length} until=${w ? new Date(w.until).toISOString() : '-'}`);
  noteHandout('رقم', chat, clean);
  const body = numbersText(state.get(chat) || st, clean) + (res.note ? '\n\n_' + res.note + '_' : '');
  const out = await card(conn, m, {
    caption: body,
    footer: 'إيرن ييغر',
    buttons: [
      btn('🔄 أرقام تانية', '.رقم_خ ت'),
      btn('🌍 تغيير الدولة', '.رقم_خ د'),
      btn('⬅️ الخدمات', '.رقم_خ ر'),
    ],
  });
  /* الوقت من لحظة اختيار الدولة لحد ما كارت الأرقام طلع — ده الرقم اللي يهم */
  LOG('numbers-card', `${chat} ${Date.now() - t0}ms n=${clean.length}`);
  return out;
};

const confirmCode = async (conn, m, chat) => {
  const st = state.get(chat) || {};
  if (!st.numbers || !st.numbers.length) {
    return m.reply('❌ مفيش رقم مفتوح دلوقتي. اكتب .رقم من الأول.');
  }
  /* مفيش زرار تأكيد خلاص: التسليم نفسه بيفتح المراقبة. الزرار القديم
     اللي لسه في رسايل قديمة بيعيد التسليح بس، من غير أي إرسال. */
  const w = state.watchNumbers(chat, st.numbers);
  LOG('rearm', `${chat} n=${(st.numbers || []).length}`);
  if (w) noteHandout('rearm', chat, st.numbers);
  if (!w) return m.reply('❌ مفيش أرقام مفتوحة دلوقتي. اكتب .رقم من الأول.');
  const lines = (st.numbers || []).map((n) => `+${String(n.number).replace(/\D/g, '')}`).join('\n');
  return conn.sendMessage(chat, {
    text: `👀 قاعد أرصد الأرقام دي ٢٠ دقيقة:\n${lines}\n\nأول ما كود يوصل هيتبعتلك هنا لوحده.`,
  }, { quoted: m });
};

/* ===== الأمر ===== */
const raqm = async (m, { conn, text }) => {
  const chat = m.chat;
  try { state.setLastRequester(chat); } catch {}
  setSender(async (to, body) => conn.sendMessage(to, { text: body }));
  const raw = String(text || '').trim();
  const words = raw.split(/\s+/);

  /* ضغطة زرار = نفس الأمر الأساسي + كلمة (خ = اختيار) —
     عشان الزرار مايعتمدش على أمر تاني لازم يتسجل في المكتبة.
     الزراير ملهاش cooldown: المنيو والاختيار ورا بعض في ثواني. */
  if (words[0] === 'خ') return choice(m, { conn, text: words.slice(1).join(' ') });

  const wait = cool(chat);
  if (wait) return m.reply(`⏳ استنى ${wait} ثانية`);

  const first = raw;
  const st = state.get(chat);

  /* .رقم <دولة> بعد ما تكون مختار خدمة → نجيب الأرقام على طول */
  if (first) {
    const svc = (st && st.services ? st.services : await adapter.listServices())
      .find((s) => s.label === first || s.id === first);
    if (svc) return sendCountries(conn, m, chat, svc.id);
    const hit = adapter.countries().find((c) => c.label === first || c.id === first);
    if (hit && st && st.serviceId) {
      state.set(chat, { countryId: hit.id, numbers: [] });
      return sendNumbers(conn, m, chat);
    }
  }

  LOG('menu', chat);
  return sendServices(conn, m, chat);
};

/* ===== الأزرار والأرقام المكتوبة ===== */
const choice = async (m, { conn, text }) => {
  const chat = m.chat;
  setSender(async (to, body) => conn.sendMessage(to, { text: body }));
  const [action, argRaw] = String(text || '').trim().split(/\s+/);
  const arg = Number(argRaw || 0);
  const st = state.get(chat) || {};

  try {
    if (action === 'ر') return sendServices(conn, m, chat);

    if (action === 'ن') return sendOnline(conn, m, chat);

    if (action === 'ص') return sendCountries(conn, m, chat, st.serviceId, (Number(st.ctryPage) || 0) + 1);

    if (action === 'س') {
      const list = orderMenu(st.services || (await adapter.listServices()));
      const raw = String(argRaw || '').trim();
      let svc = list.find((x) => String(x.id).toLowerCase() === raw.toLowerCase() || String(x.label) === raw) || null;
      if (!svc && /^[0-9]+$/.test(raw)) svc = list[Number(raw) - 1] || null;
      if (!svc || !isMenuService(svc.id)) return m.reply('❌ الخدمة دي مش متاحة. اكتب .رقم من الأول.');
      return sendCountries(conn, m, chat, svc.id);
    }

    if (action === 'د') {
      if (!arg) {
        if (!st.serviceId) return sendServices(conn, m, chat);
        return sendCountries(conn, m, chat, st.serviceId);
      }
      const list = st.countries || (st.serviceId ? await adapter.listCountries(st.serviceId) : []);
      const cty = list[arg - 1];
      if (!cty) return m.reply('❌ اختار رقم دولة من الليستة. اكتب .رقم من الأول.');
      state.set(chat, { countryId: cty.id, numbers: [] });
      return sendNumbers(conn, m, chat);
    }

    if (action === 'ت') {
      const wait = cool(chat);
      if (wait) return m.reply(`⏳ استنى ${wait} ثانية`);
      return sendNumbers(conn, m, chat);
    }

    if (action === 'ك') return confirmCode(conn, m, chat);
  } catch (e) {
    ERR('choice', e);
    return m.reply('❌ حصلت مشكلة. جرّب تاني.');
  }
  return m.reply('❌ اختيار مش معروف. اكتب .رقم من الأول.');
};

/* لو حد كتب رقم لوحده بعد ما المنيو يبعت (رد عادي مش زرار) */
const numeric = async (m, { conn, text }) => {
  const chat = m.chat;
  const t = String(text || '').trim();
  if (!/^\d{1,2}$/.test(t)) return false;
  const st = state.get(chat);
  if (!st) return false;
  const n = Number(t);
  if (st.countries && st.countries.length && st.serviceId && !st.countryId) {
    const cty = st.countries[n - 1];
    if (!cty) return false;
    state.set(chat, { countryId: cty.id, numbers: [] });
    await sendNumbers(conn, m, chat);
    return true;
  }
  if (st.services && st.services.length && !st.serviceId) {
    const svc = orderMenu(st.services)[n - 1];
    if (!svc || !isMenuService(svc.id)) return false;
    await sendCountries(conn, m, chat, svc.id);
    return true;
  }
  return false;
};

raqm.before = numeric;
/* ===== ضغطة زرار =====
   الزرار بيرجع رسالة فيها id أو نص الزرار. قبل كده الضغطة كانت بتفوت على طبقة
   الكلمات المفتاحية والستيكر والردود التلقائية، فزرار «جرّب تاني» طلع صورة
   لوجو بدل ما يعيد المحاولة. القاعدة: الضغطة بتتحل هنا الأول، ولو مش من ازرارنا
   بتبلع (return true) فمبتوصلش لاي تربير تاني. */
const BTN_IDS = [
  [/^[\.]?رقم[\s_]+خ[\s_]+ت\s*$/, '.رقم_خ ت'],
  [/^[\.]?رقم[\s_]+خ[\s_]+ر\s*$/, '.رقم_خ ر'],
  [/^[\.]?رقم[\s_]+خ[\s_]+ن\s*$/, '.رقم_خ ن'],
  [/^[\.]?رقم[\s_]+خ[\s_]+د\s*(\d+)?\s*$/, '.رقم_خ د'],
  [/^[\.]?رقم[\s_]+خ[\s_]+س[\s_]+(\S+)\s*$/, '.رقم_خ س'],
  [/^[\.]?رقم[\s_]+خ[\s_]+ص\s*$/, '.رقم_خ ص'],
];
const BTN_TEXT = new Map([
  ['🔄 جرّب تاني', '.رقم_خ ت'],
  ['🔄 أرقام تانية', '.رقم_خ ت'],
  ['🔄 تحديث', '.رقم_خ ن'],
  ['🌍 تغيير الدولة', '.رقم_خ د'],
  ['⬅️ الخدمات', '.رقم_خ ر'],
  ['➡️ دول تانية', '.رقم_خ ص'],
  ['🟢 اونلاين', '.رقم_خ ن'],
]);
/* تنفيذ أمر جاي من آيدي زرار: بنلاقي البلجن في جدول الأوامر وبنشغّله بنفس الشكل
   اللي بيتشغل بيه لما الأمر يتكتب في الشات (m + ctx فيه args و conn). */
/* التتبع مقفول افتراضيًا؛ يتفتح بـERIN_BTN_TRACE=1 لما نحتاج نفحص مسار زرار تاني. */
const BTN_TRACE = String(process.env.ERIN_BTN_TRACE || '') === '1';
const BTN_T = (step, obj) => { if (!BTN_TRACE) return; try { console.log('[BTN-T' + step + ']', JSON.stringify(obj)); } catch {} };

const findButtonCommand = async (client, name) => {
  try {
    /* getAllCommands بيرجّع Promise في النسخة دي (menu2.js بيستناه بـawait)، فمن غير
       await الجدول كان بيرجع Promise فاضي وكل ضغطة كانت بتفشل (button-cmd-miss). */
    const all = (typeof client?.getAllCommands === 'function' ? await client.getAllCommands() : null) || {};
    const list = Array.isArray(all) ? all : Object.values(all || {});
    const want = String(name || '').toLowerCase();
    BTN_T(4, { shape: Array.isArray(all) ? 'array' : typeof all, size: list.length, want, sample: list.slice(0, 3).map((c) => String((Array.isArray(c?.command) ? c.command[0] : c?.command) || c?.name || '?')) });
    for (const c of list) {
      if (!c) continue;
      const rawCmd = c.command ?? c.cmd ?? c.name;
      const names = (Array.isArray(rawCmd) ? rawCmd : [rawCmd]).filter(Boolean).map((x) => String(x).toLowerCase());
      if (names.includes(want)) return c;
      if (String(c.name || '').toLowerCase() === want) return c;
    }
  } catch (e) { ERR('btn-find', e); }
  return null;
};

const runButtonCommand = async (m, id, clientArg = null) => {
  try {
    /* العميل بييجي من التسجيل في index.js. قبل كده كنا بندور على globalThis.erinClient
       اللي مش موجود في الكود خالص، فكل ضغطة كانت بترجع miss من غير ما تدور أصلاً. */
    const client = clientArg || (typeof m.client === 'function' ? await m.client() : null);
    const conn = client?.sock || null;
    if (!client || !conn) { ERR('btn-no-client', !!client, !!conn); return false; }
    BTN_T(2, { client: !!client, sock: !!conn, hasTable: typeof client?.getAllCommands === 'function' });
    const clean = String(id).replace(/^[.!\/]/, '').trim();
    if (!clean) { BTN_T(3, { empty: true }); return false; }
    const parts = clean.split(/\s+/);
    const name = parts[0];
    const args = parts.slice(1);
    BTN_T(3, { clean: clean.slice(0, 40), name, args });
    const cmd = await findButtonCommand(client, name);
    if (!cmd) { BTN_T(5, { found: false }); return false; }
    const ctx = {
      args, conn, client, command: name, text: clean, prefix: '.',
      chat: m.chat, sender: m.sender,
      mentionedJid: m.mentionedJid || [], quotedMessage: m.quoted || null,
      getAllCommands: (...a) => client.getAllCommands(...a),
      commandSystem: client.commandSystem,
      /* menu2 بيفكّ bot من الوسيط التاني (ctx)، مش التالت */
      bot: client,
    };
    const t0 = Date.now();
    const run = async (fn, via) => {
      BTN_T(5, { found: true, via, ms0: Date.now() - t0 });
      await fn.call(cmd, m, ctx, client);
      BTN_T(6, { via, ok: true, ms: Date.now() - t0 });
      return true;
    };
    /* البلجن الخام من ملفه: الغلاف cmd.execute بيقصر الوسيط التالت (menu2 بتقرا
       bot.getAllCommands من الوسيط التالت فبتقع). بنستورد الملف وننادي default
       بنفس توقيع المكتبة (m, ctx, client). */
    if (cmd.__filePath) {
      try {
        const { pathToFileURL } = await import('node:url');
        const mod = await import(pathToFileURL(String(cmd.__filePath)).href);
        const fn = mod?.default;
        if (typeof fn === 'function') return await run(fn, 'module');
        BTN_T(5, { found: true, via: 'module-no-default' });
      } catch (e) { ERR('btn-module', e); BTN_T(6, { via: 'module', ok: false, err: String(e?.message || e).slice(0, 90) }); }
    }
    for (const key of ['handler', 'run']) {
      if (typeof cmd[key] === 'function') return await run(cmd[key], key);
    }
    if (typeof cmd.execute === 'function') {
      try { return await run(cmd.execute, 'execute'); } catch (e) { ERR('btn-exec', e); BTN_T(6, { via: 'execute', ok: false, err: String(e?.message || e).slice(0, 90) }); }
    }
    if (typeof cmd === 'function') return await run(cmd, 'callable');
    BTN_T(5, { found: true, via: 'none' });
    return false;
  } catch (e) { ERR('btn-run', e); return false; }
};

export const buttonHook = async (m, _ctx = null, clientArg = null) => {
  try {
    const msg = (m && m.message) || {};
    const br = msg.buttonsResponseMessage || msg.templateButtonReplyMessage || msg.interactiveResponseMessage || null;
    const ls = msg.listResponseMessage || null;
    if (!br && !ls) return false;
    /* واتساب بيبعت الضغطة بأشكال مختلفة: زرار قديم، ليستة، أو native flow
       والآيدي جوه paramsJson. قبل كده كنا بنقرا أول شكلين بس، فالضغطة كانت
       توصل بآيدي فاضي ومفيش حاجة تتنفّذ. */
    const idFrom = () => {
      const direct = br && (br.selectedButtonId || br.selectedId || br.id);
      const flow = br && (br.nativeFlowResponseMessage || br.nativeFlowResponse || br.responseJson);
      let fromFlow = '';
      if (flow) {
        const pj = flow.paramsJson || flow.params || flow.response;
        try { const o = typeof pj === 'string' ? JSON.parse(pj) : pj; fromFlow = String((o && (o.id || o.button_id || o.selectedId || o.rowId)) || ''); } catch {}
      }
      const fromList = ls && ls.singleSelectReply && (ls.singleSelectReply.selectedRowId || ls.singleSelectReply.selectedRowID);
      return String(direct || fromFlow || fromList || '').trim();
    };
    const id = idFrom();
    const shown = String((br && (br.selectedDisplayText || br.title)) || (ls && ls.title) || '').trim();
    /* تتبع مؤقت لكل خطوة في مسار الزرار — بيتشال بعد ما نثبت إن الضغطة بتوصل وتنفّذ. */
    BTN_T(1, { id: id.slice(0, 40), shown: shown.slice(0, 30), msgKeys: Object.keys(msg).filter((k) => /Response|Reply|list/i.test(k)) });
    const pick = (v) => {
      if (!v) return null;
      const hit = BTN_TEXT.get(v);
      if (hit) return hit;
      for (const pair of BTN_IDS) {
        const mm = v.match(pair[0]);
        if (mm) return pair[1] + (mm[1] ? ' ' + mm[1] : '');
      }
      return null;
    };
    /* بعض الضغطات بتوصل بآيدي فاضي وبس نص ظاهر (زي «١ ~ التحميل»)، فبنحوّل النص
       لأمر القسم. قبل كده كانت بتتبلع زي الباقي. */
    const fromShown = (v) => {
      /* الأرقام العربية-الهندية (١٢٣) مش رقم في \d، فبنحوّلها الأول */
      const norm = String(v || '').replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));
      const mm = norm.match(/^\s*(\d{1,2})\s*[~\-\u060C]\s*/);
      return mm ? '.اوامر ' + mm[1] : null;
    };
    const cmd = pick(id) || pick(shown) || fromShown(shown) || (() => {
      /* رسالة قديمة ضغطتها بتبعت نص الزرار بدل الـid: اسم خدمة معروف ينفع */
      const svc = adapter.services().find((x) => x.label === shown);
      return svc ? '.رقم_خ س ' + svc.id : null;
    })();
    if (cmd) {
      m.text = cmd; m.body = cmd; LOG('button', cmd);
      /* الضغطة بتتنفذ هنا على طول. الديسپاتشر خلص شغله قبل الهوك، فمجرد ما نحط النص
         مفيش حاجة بتقراه — لازم ننفّذ بنفسنا. ده كان سبب إن أزرار الأقسام
         (.اوامر 1) ما كانتش بتبعت القايمة. */
      try {
        const client0 = clientArg || (typeof m.client === 'function' ? await m.client() : null);
        const conn = client0?.sock || null;
        if (conn && /^[.]?رقم_خ/.test(cmd)) {
          const rest = cmd.replace(/^[.]/, '').replace(/^رقم_خ\s*/, '').trim();
          LOG('button-run', rest);
          await choice(m, { conn, text: rest });
          return true;
        }
        const ran = await runButtonCommand(m, cmd, client0);
        LOG('button-cmd', cmd.slice(0, 48), ran ? 'ok' : 'miss');
        return ran ? true : false;
      } catch (e) { ERR('button-run', e); BTN_T(6, { via: 'choice', ok: false, err: String(e?.message || e).slice(0, 90) }); }
      return false;
    }
    /* أي زرار تاني في البوت (تفعيل/إيقاف، أقسام المنيو، تأكيد مسح، بند جروب) الآيدي
       بتاعه أمر بوت. قبل كده الضغطة كانت بتتبلع هنا من غير تنفيذ خالص، فالكارت
       ما كانش بيتغير والحالة ما كانش بتتغير — ده كان سبب «منع الروابط» وهو مقفول. */
    const looksCmd = !!id && id.length <= 60 && !/^https?:/i.test(id) && /^[.]?[^\s]{1,40}(\s|$)/.test(id);
    if (looksCmd) {
      const ran = await runButtonCommand(m, id, clientArg);
      if (ran) { LOG('button-cmd', id.slice(0, 48)); return true; }
      LOG('button-cmd-miss', id.slice(0, 48));
      /* أمر مش موجود = زرار قديم أو حمولة بايظة: بنرد بجملة قصيرة بدل السكوت */
      try {
        const c1 = clientArg || (typeof m.client === 'function' ? await m.client() : null);
        const conn1 = c1 && c1.sock;
        if (conn1) await conn1.sendMessage(m.chat, { text: 'الزرار ده مش متعرّف عليه — اكتب .اوامر وشوف الأزرار المتاحة.' }, { quoted: m });
      } catch (e) { ERR('button-miss-reply', e); }
      return true;
    }
    LOG('button-foreign', (id || shown).slice(0, 40));
    /* ضغطة مش متعرّف عليها: بنرد بجملة قصيرة بدل ما تسكت — السكوت كان بيخلي
       المستخدم فاكر إن الزرار بايظ. مرة واحدة لكل رسالة. */
    try {
      const c0 = clientArg || (typeof m.client === 'function' ? await m.client() : null);
      const conn0 = c0 && c0.sock;
      if (conn0 && !globalThis.__erinUnmatched?.[m.key?.id]) {
        globalThis.__erinUnmatched = globalThis.__erinUnmatched || {};
        globalThis.__erinUnmatched[m.key?.id] = 1;
        await conn0.sendMessage(m.chat, { text: 'الزرار ده مش متعرّف عليه — اكتب .اوامر وشوف الأزرار المتاحة.' }, { quoted: m });
      }
    } catch (e) { ERR('button-unmatched', e); }
    return true;
  } catch (e) { ERR('button', e); return false; }
};

raqm.usage = ['رقم'];
raqm.category = 'tools';
raqm.command = ['رقم', 'numbers'];

choice.usage = ['رقم_خ'];
choice.category = 'tools';
choice.command = ['رقم_خ'];

/* اشتراك الأكواد جاهز من أول تحميل — لما يبقى فيه محوّل متسجل هيشتغل لوحده */
const onAdapterCode = (p) => {
  /* الكود وصل = دليل إن البلد اللي جابت الرقم ده بتشتغل فعلًا */
  try { if (p?.number) live.recordCode(p.number, p.serviceId || null); } catch (e) { ERR('live-code', e); }
  return (p && p.tail3 ? deliverFromChannel(p) : deliverCode(p));
};
try { adapter.onCode(onAdapterCode); } catch (e) { ERR('subscribe', e); }

export { choice };
export default raqm;
