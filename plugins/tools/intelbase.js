/* ============================================================
   .بحث <ايميل أو يوزرنيم> — بحث IntelBase
   بيعرف لوحده ده ايميل ولا يوزرنيم، وينده /lookup/email أو /lookup/username
   وبيرجّع ملخص عربي قصير: مواقع التسجيل + التسريبات + ستيلر لوجز.
   المفتاح من process.env.INTELBASE_API_KEY — مش في الكود ولا في الريبو.
   ============================================================ */

const BASE = 'https://api.intelbase.is';
const LOG = (tag, msg) => console.log('[ERIN-IB]', tag, String(msg || '').slice(0, 200));
const ERR = (tag, e) => console.error('[ERIN-ERR] intelbase', tag, String(e?.message || e || '').slice(0, 200));

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const USER_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,64}$/;

/* كول داون بسيط لكل عضو — كل بحث بيتخصم من الحصة اليومية */
const last = new Map();
const COOLDOWN_MS = 20 * 1000;

const key = () => String(process.env.INTELBASE_API_KEY || '').trim();

const nums = (n) => {
  const v = Number(n);
  return Number.isFinite(v) ? v : 0;
};

/* جمع عربي بسيط: 1 / 2 / 3-10 / 11+ */
const plural = (n, one, two, few, many) => {
  const v = Math.abs(Number(n) || 0);
  if (v === 1) return one;
  if (v === 2) return two;
  if (v >= 3 && v <= 10) return `${v} ${few}`;
  return `${v} ${many}`;
};

/* أسماء المواقع من validator.registered */
const siteNames = (list, max) => {
  const out = [];
  for (const s of Array.isArray(list) ? list : []) {
    const name = String(s?.name_formatted || s?.name || s?.domain || '').trim();
    if (name && !out.includes(name)) out.push(name);
    if (out.length >= max) break;
  }
  return out;
};

const shortList = (arr, max) => {
  if (!arr.length) return '';
  if (arr.length <= max) return arr.join('، ');
  return arr.slice(0, max).join('، ') + ` +${arr.length - max}`;
};

const breachLine = (b) => {
  if (!b || typeof b !== 'object') return null;
  const amount = nums(b.amount);
  const sources = Array.isArray(b.sources) ? b.sources.length : nums(b.sources);
  const names = [];
  for (const r of Array.isArray(b.results) ? b.results : []) {
    const n = String(r?.source?.name || '').trim();
    const d = String(r?.source?.date || '').trim();
    if (!n) continue;
    const item = d ? `${n} (${d})` : n;
    if (!names.includes(item)) names.push(item);
  }
  if (!amount && !sources) return '🛢️ تسريبات: مفيش';
  const redacted = b.redacted || b.partially_redacted ? ' — البيانات نفسها مقفولة على خطتنا' : '';
  return `🛢️ تسريبات: ${plural(amount, 'تسريبة واحدة', 'تسريبتين', 'تسريبات', 'تسريبة')} من ${plural(sources, 'مصدر واحد', 'مصدرين', 'مصادر', 'مصدر')}${names.length ? '\n• ' + shortList(names, 4) : ''}${redacted}`;
};

const stealerLine = (s) => {
  if (!s || typeof s !== 'object') return null;
  const count = nums(s.count);
  if (!count) return '🦠 ستيلر لوجز: مفيش';
  return `🦠 ستيلر لوجز: ${plural(count, 'سجل واحد', 'سجلين', 'سجلات', 'سجل')} ⚠️${s.compromised ? ' (الجهاز متسجل كمخترق)' : ''}`;
};

const exposureLine = (j) => {
  const e = j?.insights?.score?.exposure;
  if (!e || typeof e !== 'object' || !Number.isFinite(Number(e.score))) return null;
  const label = String(e.label || '').trim();
  return `📊 التعرّض: ${nums(e.score)}/100${label ? ' — ' + label : ''}`;
};

const summarize = (j, identifier, kind) => {
  const accounts = Array.isArray(j?.identifier?.accounts) ? j.identifier.accounts : [];
  const registered = Array.isArray(j?.validator?.registered) ? j.validator.registered : [];
  const names = siteNames(registered, 20);
  const lines = [];

  if (kind === 'email') {
    if (registered.length) lines.push(`📧 مسجّل في ${plural(registered.length, 'موقع واحد', 'موقعين', 'مواقع', 'موقع')}`);
    if (accounts.length) lines.push(`👤 فيه بيانات بروفايل: ${plural(accounts.length, 'حساب واحد', 'حسابين', 'حسابات', 'حساب')}`);
    if (names.length) lines.push('• ' + shortList(names, 8));
    const bl = breachLine(j?.data_breaches);
    if (bl) lines.push(bl);
    const sl = stealerLine(j?.stealer_logs);
    if (sl) lines.push(sl);
    const el = exposureLine(j);
    if (el) lines.push(el);
  } else {
    if (registered.length) lines.push(`📧 ظاهر في ${plural(registered.length, 'موقع واحد', 'موقعين', 'مواقع', 'موقع')}`);
    if (accounts.length) lines.push(`👤 فيهم بيانات بروفايل: ${plural(accounts.length, 'حساب واحد', 'حسابين', 'حسابات', 'حساب')}`);
    if (names.length) lines.push('• ' + shortList(names, 8));
  }

  if (!lines.length) return 'مفيش أي نتيجة — مش مسجّل في المواقع اللي بنفحصها.';
  return lines.join('\n');
};

/* رسائل الأخطاء بالعربي */
const errText = (status, body) => {
  const msg = String(body?.error || body?.message || '').toLowerCase();
  if (status === 400) {
    return '❌ الطلب مش مفهوم. اتأكد إن الإيميل أو اليوزرنيم مكتوب صح.';
  }
  if (status === 401) {
    if (msg.includes('whitelist') || (msg.includes('ip') && !msg.includes('skip'))) {
      return '🔒 المفتاح شغال، بس الـIP بتاع السيرفر مش متضاف في قائمة الـIP المسموحة في حساب IntelBase.';
    }
    if (msg.includes('limit') || msg.includes('quota') || msg.includes('daily')) {
      return '⏳ خلصت حصة البحث اليومية في الخطة. جرّب تاني بكرة.';
    }
    if (msg.includes('plan') || msg.includes('subscri') || msg.includes('upgrade')) {
      return '💳 الخطة الحالية مفيهاش وصول للـAPI.';
    }
    return '🔑 مفتاح IntelBase غلط أو مش متسجل.';
  }
  if (status === 403) {
    return '🚫 الإيميل أو اليوزرنيم ده اتشال من البحث بطلب صاحبه.';
  }
  if (status === 429) {
    return '⏳ زيادة عن حد البحث في الدقيقة. استنى شوية وجرّب تاني.';
  }
  if (status >= 500) {
    return '⚠️ سيرفر IntelBase رجع خطأ. جرّب تاني بعد شوية.';
  }
  return '❌ البحث مافيش معاه نتيجة. جرّب تاني.';
};

const search = async (m, { text }) => {
  const raw = String(text || '').trim().split(/\s+/)[0] || '';
  if (!raw) {
    return m.reply('❌ اكتب الإيميل أو اليوزرنيم بعد الأمر\nمثال: .بحث someone@example.com\nمثال: .بحث someuser');
  }

  const clean = raw.replace(/^@+/, '');
  const isEmail = clean.includes('@') && EMAIL_RE.test(clean);
  const isUser = !clean.includes('@') && USER_RE.test(clean);
  if (!isEmail && !isUser) {
    return m.reply('❌ ده مش إيميل ولا يوزرنيم صحيح.\nاليوزرنيم: حروف وأرقام ونقطة وشرطة بس، من غير @ في الأول.');
  }

  if (!key()) {
    ERR('nokey', 'INTELBASE_API_KEY missing');
    return m.reply('⚠️ الأمر ده لسه مش متظبط على السيرفر (المفتاح ناقص).');
  }

  const me = String(m.sender || m.chat || '');
  const now = Date.now();
  const prev = last.get(me) || 0;
  if (now - prev < COOLDOWN_MS) {
    const wait = Math.ceil((COOLDOWN_MS - (now - prev)) / 1000);
    return m.reply(`⏳ استنى ${wait} ثانية بين كل بحث والتاني.`);
  }
  last.set(me, now);

  const kind = isEmail ? 'email' : 'username';
  const body = isEmail
    ? { email: clean, timeout_ms: 12000 }
    : { username: clean, timeout_ms: 15000 };

  try { m.react('⏳'); } catch {}

  let res, data;
  try {
    res = await fetch(`${BASE}/lookup/${kind}`, {
      method: 'POST',
      headers: { 'x-api-key': key(), 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(45000),
    });
    data = await res.json().catch(() => null);
  } catch (e) {
    ERR('net', e);
    try { m.react('❌'); } catch {}
    last.delete(me);
    return m.reply('❌ مش قادر أوصل لسيرفر IntelBase دلوقتي. جرّب تاني بعد شوية.');
  }

  if (!res.ok) {
    LOG('http', `${res.status} ${JSON.stringify(data).slice(0, 120)}`);
    try { m.react('❌'); } catch {}
    if (res.status === 401 || res.status === 403 || res.status === 429 || res.status === 400) last.delete(me);
    return m.reply(errText(res.status, data));
  }

  const head = isEmail ? `🔎 *${clean}*` : `🔎 *@${clean}*`;
  const out = `${head}\n${summarize(data, clean, kind)}`;

  try { m.react('✅'); } catch {}
  LOG('ok', `${kind} ${clean} ${res.status}`);
  return m.reply(out);
};

search.usage = ['بحث'];
search.category = 'tools';
search.command = ['بحث', 'intelbase', 'ib'];
search.admin = false;
search.cooldown = 20;
export default search;

export { summarize, errText };
