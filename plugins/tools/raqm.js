/* ============================================================
   .رقم — منيو أرقام مؤقتة
   اختار الخدمة → اختار الدولة → ٤ أرقام مع زراير:
   أرقام تانية / تغيير الدولة / تأكيد الكود / رجوع للخدمات

   مصدر الأرقام نفسه مش هنا: كل النداءات بتروح لـ lib/numbers/adapter.js
   والكود اللي يوصل بيتبعت للشات اللي طلب الرقم من lib/numbers/relay.js
   ============================================================ */

import * as adapter from '../../lib/numbers/adapter.js';
import * as state from '../../lib/numbers/state.js';
import { setSender, deliverCode } from '../../lib/numbers/relay.js';

const LOG = (tag, msg) => console.log('[ERIN-NUM]', tag, String(msg || '').slice(0, 200));
const ERR = (tag, e) => console.error('[ERIN-ERR] raqm', tag, String(e?.message || e || '').slice(0, 200));

const COOLDOWN_MS = 8 * 1000;
const last = new Map();

const cool = (chat) => {
  const t = Date.now();
  const prev = last.get(chat) || 0;
  if (t - prev < COOLDOWN_MS) return Math.ceil((COOLDOWN_MS - (t - prev)) / 1000);
  last.set(chat, t);
  return 0;
};

const svcLabel = (id) => (adapter.services().find((s) => s.id === id) || {}).label || id || '';
const ctyLabel = (id) => (adapter.countries().find((c) => c.id === id) || {}).label || id || '';

const NOT_READY_TEXT = '⚠️ مصدر الأرقام لسه مش متوصل على السيرفر.\nالمنيو شغال، بس مفيش أرقام تتنزّل دلوقتي.';

const news = () => ({ name: 'إيرن ييغر', jid: globalThis.CH_JID });

/* ===== قائمة الخدمات ===== */
const sendServices = async (conn, m) => {
  const rows = adapter.services().map((s) => ({ title: s.label, id: 'rqm:svc:' + s.id }));
  const body = [
    '📱 *اختار الخدمة*',
    '',
    'هنجيبلك أرقام مؤقتة للخدمة اللي تختارها.',
  ].join('\n');
  return conn.sendButton(m.chat, {
    bodyText: body,
    footerText: adapter.isReady() ? 'الأرقام بتيجي من المصدر المتوصل' : 'المصدر لسه مش متوصل',
    buttons: [{
      name: 'single_select',
      params: { title: '📋 اختار الخدمة', sections: [{ title: 'الخدمات', rows }] },
    }],
    mentions: [m.sender],
    newsletter: news(),
  }, m);
};

/* ===== قائمة الدول ===== */
const sendCountries = async (conn, m, serviceId) => {
  const list = await adapter.listCountries(serviceId);
  const rows = list.slice(0, 10).map((c) => ({ title: c.label, id: 'rqm:cty:' + c.id }));
  const body = [
    `📱 *${svcLabel(serviceId)}*`,
    '',
    '🌍 *اختار الدولة*',
  ].join('\n');
  return conn.sendButton(m.chat, {
    bodyText: body,
    footerText: 'الدول اللي مش في القايمة مش متاحة دلوقتي',
    buttons: [
      { name: 'single_select', params: { title: '🌍 اختار الدولة', sections: [{ title: 'الدول', rows }] } },
      { name: 'quick_reply', params: { display_text: '⬅️ رجوع', id: 'rqm:home' } },
    ],
    mentions: [m.sender],
    newsletter: news(),
  }, m);
};

/* ===== عرض الأرقام ===== */
const numbersText = (svc, cty, nums) => {
  const lines = nums.map((n, i) => `${i + 1}) +${String(n.number).replace(/^\+/, '')}${n.label ? ' — ' + n.label : ''}`);
  return [
    `🧾 *${svcLabel(svc)}* — ${ctyLabel(cty)}`,
    '',
    lines.join('\n'),
    '',
    '> سجّل بالرقم في التطبيق، وأول ما الكود يوصل هيتبعتلك هنا لوحده',
  ].join('\n');
};

const numbersButtons = () => ([
  { name: 'quick_reply', params: { display_text: '🔄 أرقام تانية', id: 'rqm:more' } },
  { name: 'quick_reply', params: { display_text: '🌍 تغيير الدولة', id: 'rqm:cty' } },
  { name: 'quick_reply', params: { display_text: '✅ تأكيد الكود', id: 'rqm:ok' } },
  { name: 'quick_reply', params: { display_text: '⬅️ الخدمات', id: 'rqm:home' } },
]);

const sendNumbers = async (conn, m, chat) => {
  const st = state.get(chat);
  if (!st || !st.serviceId || !st.countryId) return sendServices(conn, m);
  let res;
  try {
    res = await adapter.fetchNumbers({ serviceId: st.serviceId, countryId: st.countryId, count: 4 });
  } catch (e) {
    if (e && e.code === adapter.NOT_READY) {
      return conn.sendMessage(m.chat, { text: NOT_READY_TEXT }, { quoted: m });
    }
    ERR('fetch', e);
    return conn.sendMessage(m.chat, { text: '❌ مش قادر أجيب أرقام دلوقتي. جرّب تاني بعد شوية.' }, { quoted: m });
  }
  if (!res.numbers.length) {
    return conn.sendMessage(m.chat, { text: '⚠️ مفيش أرقام متاحة للدولة دي دلوقتي. جرّب دولة تانية.' }, { quoted: m });
  }
  state.setNumbers(chat, res.numbers);
  const body = numbersText(st.serviceId, st.countryId, res.numbers) + (res.note ? '\n\n_' + res.note + '_' : '');
  return conn.sendButton(m.chat, {
    bodyText: body,
    footerText: 'إيرن ييغر',
    buttons: numbersButtons(),
    mentions: [m.sender],
    newsletter: news(),
  }, m);
};

/* ===== الأمر ===== */
const raqm = async (m, { conn, text }) => {
  const chat = m.chat;
  setSender(async (to, body) => conn.sendMessage(to, { text: body }));
  const wait = cool(chat);
  if (wait) return m.reply(`⏳ استنى ${wait} ثانية`);

  const st = state.get(chat);
  const first = String(text || '').trim();

  /* لو كتب .رقم مع دولة، نقفز على طول للدولة */
  if (first) {
    const hit = adapter.countries().find((c) => c.label === first || c.id === first);
    if (hit && st && st.serviceId) {
      state.set(chat, { countryId: hit.id });
      return sendNumbers(conn, m, chat);
    }
  }

  state.set(chat, {});
  LOG('menu', chat);
  return sendServices(conn, m);
};

/* ===== استقبال ضغطات الزراير ===== */
const onButton = async (m, { conn }) => {
  const id = String(m.buttonId || (m.isButtonResponse ? m.text : '') || '');
  if (!id.startsWith('rqm:')) return false;

  const chat = m.chat;
  setSender(async (to, body) => conn.sendMessage(to, { text: body }));
  const [, action, arg] = id.split(':');
  const st = state.get(chat) || {};

  try {
    if (action === 'home') {
      state.set(chat, {});
      await sendServices(conn, m);
      return true;
    }

    if (action === 'svc') {
      state.set(chat, { serviceId: arg, countryId: null, numbers: [] });
      await sendCountries(conn, m, arg);
      return true;
    }

    if (action === 'cty') {
      /* لو جاي من زرار "تغيير الدولة" من غير دولة → نعرض القايمة */
      if (!arg) {
        if (!st.serviceId) { await sendServices(conn, m); return true; }
        await sendCountries(conn, m, st.serviceId);
        return true;
      }
      state.set(chat, { countryId: arg, numbers: [] });
      await sendNumbers(conn, m, chat);
      return true;
    }

    if (action === 'more') {
      const wait = cool(chat);
      if (wait) { await m.reply(`⏳ استنى ${wait} ثانية`); return true; }
      await sendNumbers(conn, m, chat);
      return true;
    }

    if (action === 'ok') {
      if (!st.numbers || !st.numbers.length) { await m.reply('❌ مفيش رقم مفتوح دلوقتي. اكتب .رقم من الأول.'); return true; }
      const number = st.numbers[0].number;
      try {
        const r = await adapter.confirmCode({ number });
        if (r && r.code) {
          state.setLastCode(chat, r.code);
          await conn.sendMessage(chat, { text: `🔑 الكود: *${r.code}*\n📱 +${String(number).replace(/^\+/, '')}` }, { quoted: m });
        } else {
          await m.reply('⏳ لسه مفيش كود وصل للرقم ده. أول ما يوصل هيتبعتلك هنا لوحده.');
        }
      } catch (e) {
        if (e && e.code === adapter.NOT_READY) await m.reply(NOT_READY_TEXT);
        else { ERR('confirm', e); await m.reply('❌ مش قادر أجيب الكود دلوقتي. جرّب تاني.'); }
      }
      return true;
    }
  } catch (e) {
    ERR('button', e);
    return true;
  }
  return true;
};

raqm.before = onButton;
raqm.usage = ['رقم'];
raqm.category = 'tools';
raqm.command = ['رقم', 'numbers'];

/* اشتراك الأكواد جاهز من أول تحميل — لما يبقى فيه محوّل متسجل هيشتغل لوحده */
try { adapter.onCode(deliverCode); } catch (e) { ERR('subscribe', e); }

export default raqm;
export { sendServices, sendCountries, sendNumbers };
