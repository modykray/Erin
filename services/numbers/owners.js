/* ============================================================
   مين صاحب الرقم: الموقع ولا البوت؟
   الاتنين بيتكلموا مع نفس الخدمة ونفس حساب تيليجرام، فكل حاجة بتتسجل باسم
   صاحبها من أول لحظة: الرقم اللي بيتسحب، الكود اللي بيوصله، والترافيك اللي
   بيتحسب منه. محدش بيقرا حاجة مش بتاعته — لا نتيجة سحب، لا كود، ولا نسبة.

   الهوية بتيجي من التوكن اللي الطلب جاي بيه (server.js بيحددها)، مش من هيدر
   العميل، فمفيش طريقة إن طلب من ناحية يتسجل على الناحية التانية بالغلط.
   ============================================================ */

const norm = (v) => String(v || '').replace(/\D/g, '');
const CALLERS = ['site', 'bot'];
const CLAIM_TTL_MS = 30 * 60 * 1000;
const TRAFFIC_WINDOW_MS = Math.max(5 * 60 * 1000, Number(process.env.TRAFFIC_WINDOW_MS || 60 * 60 * 1000));

const claims = new Map();   /* number → { caller, country, serviceId, at } */
const codes = new Map();    /* number → { caller, code, at, serviceId } */
const events = [];          /* { caller, country, kind: 'call'|'code', at } */

const asCaller = (c) => (CALLERS.includes(String(c)) ? String(c) : null);

const pruneClaims = () => {
  const cut = Date.now() - CLAIM_TTL_MS;
  for (const [k, v] of claims) if (v.at < cut) claims.delete(k);
};
const pruneEvents = () => { const cut = Date.now() - TRAFFIC_WINDOW_MS; while (events.length && events[0].at < cut) events.shift(); };

/* سحب رقم = ملكية لصاحب الطلب. الرقم بيتسحب مرة واحدة، فمالك واحد بس. */
export const claim = (numbers, { caller, country, serviceId } = {}) => {
  const who = asCaller(caller);
  if (!who) throw new Error('caller-required');
  pruneClaims();
  const at = Date.now();
  const out = [];
  for (const n of numbers || []) {
    const num = norm(n && n.number);
    if (!num) continue;
    claims.set(num, { caller: who, country: String(country || ''), serviceId: String(serviceId || ''), at });
    out.push(num);
  }
  return out;
};

export const ownerOf = (number) => {
  const hit = claims.get(norm(number));
  if (!hit) return null;
  if (Date.now() - hit.at > CLAIM_TTL_MS) { claims.delete(norm(number)); return null; }
  return hit.caller;
};

export const countryOf = (number) => {
  const hit = claims.get(norm(number));
  if (!hit || Date.now() - hit.at > CLAIM_TTL_MS) return null;
  return hit.country || null;
};

export const claimInfo = (number) => {
  const hit = claims.get(norm(number));
  if (!hit || Date.now() - hit.at > CLAIM_TTL_MS) return null;
  return { ...hit };
};

/* الكود بيتسجل باسم مالك الرقم. رقم مالوش مالك بيتسجل caller=null —
   يعني مش بيتسلّم لحد، بدل ما يتحسب على ناحية بالغلط. */
export const noteCode = ({ number, code, caller, serviceId, at } = {}) => {
  const num = norm(number);
  if (!num || !code) return null;
  const owner = asCaller(caller) || ownerOf(num);
  const rec = { caller: owner || null, code: String(code), at: Number(at) || Date.now(), serviceId: serviceId || (claims.get(num)?.serviceId || null) };
  codes.set(num, rec);
  return rec;
};

export const codeFor = (number, caller) => {
  const who = asCaller(caller);
  const hit = codes.get(norm(number));
  if (!hit || !hit.code) return null;
  if (Date.now() - hit.at > CLAIM_TTL_MS) return null;
  if (!who || hit.caller !== who) return null;
  return hit.code;
};

export const recentCodes = (sinceMs = 0, caller) => {
  const who = asCaller(caller);
  if (!who) return [];
  const out = [];
  for (const [number, rec] of codes) {
    if (!rec || !rec.code) continue;
    if (rec.caller !== who) continue;
    if (Number(rec.at) > Number(sinceMs)) out.push({ number, code: rec.code, serviceId: rec.serviceId || null, at: rec.at });
  }
  return out.sort((a, b) => a.at - b.at);
};

export const noteEvent = ({ caller, country, kind } = {}) => {
  if (!country || !kind) return null;
  const e = { caller: asCaller(caller) || null, country: String(country), kind: String(kind), at: Date.now() };
  events.push(e);
  pruneEvents();
  return e;
};

/* الترافيك لكل ناحية لوحدها. caller='all' بيدي التفصيل لكل ناحية مع الإجمالي،
   وبيتسمح بيه للبوت بس (سيرفر بيقرر مين يقدر يطلبه). */
export const workingCountries = (caller, labelFor) => {
  pruneEvents();
  const who = caller === 'all' ? 'all' : asCaller(caller);
  if (!who) return { ok: true, windowSec: Math.round(TRAFFIC_WINDOW_MS / 1000), source: 'service-traffic', caller: null, note: 'مفيش ناحية محددة، مش بنحسب نسب.', events: 0, countries: [] };
  const label = (id) => (typeof labelFor === 'function' ? labelFor(id) : id);
  const scope = events.filter((e) => (who === 'all' ? true : e.caller === who));
  const by = new Map();
  for (const e of scope) {
    const k = e.country || 'unknown';
    let r = by.get(k);
    if (!r) { r = { id: k, calls: 0, codes: 0, lastCallAt: 0, lastCodeAt: 0, total: 0, byCaller: { site: 0, bot: 0, unclaimed: 0 } }; by.set(k, r); }
    if (e.kind === 'call') { r.calls++; r.lastCallAt = Math.max(r.lastCallAt, e.at); }
    else { r.codes++; r.lastCodeAt = Math.max(r.lastCodeAt, e.at); }
    r.total++;
    r.byCaller[e.caller || 'unclaimed'] = (r.byCaller[e.caller || 'unclaimed'] || 0) + 1;
  }
  const list = [...by.values()].sort((a, b) => b.total - a.total);
  const all = list.reduce((n, r) => n + r.total, 0);
  const now = Date.now();
  const countries = list.map((r) => ({
    id: r.id,
    label: label(r.id),
    calls: r.calls,
    codes: r.codes,
    total: r.total,
    share: all ? Math.round((r.total / all) * 1000) / 1000 : 0,
    ...(who === 'all' ? { byCaller: r.byCaller } : {}),
    lastCallAgoSec: r.lastCallAt ? Math.round((now - r.lastCallAt) / 1000) : null,
    lastCodeAgoSec: r.lastCodeAt ? Math.round((now - r.lastCodeAt) / 1000) : null,
  }));
  return {
    ok: true,
    windowSec: Math.round(TRAFFIC_WINDOW_MS / 1000),
    source: 'service-traffic',
    caller: who,
    note: who === 'all'
      ? 'إجمالي الاتنين مع تفصيل لكل ناحية في byCaller؛ النسبة لكل ناحية بتتحسب لوحدها من /working-countries بتوكنها.'
      : 'الحصص محسوبة من الأحداث اللي الخدمة شافتها بنفسها في النافذة (call detected + كود) للناحية دي بس، مش من مخزون البانل ولا من السوق كله. الدولة اللي مالهاش أحداث في النافذة مش موجودة في الليستة.',
    events: all,
    countries,
  };
};

/* للتشخيص: كام حاجة مسجلة على كل ناحية */
export const stats = () => {
  pruneClaims();
  const out = { site: { claims: 0, codes: 0 }, bot: { claims: 0, codes: 0 }, unclaimed: { codes: 0 } };
  for (const v of claims.values()) if (out[v.caller]) out[v.caller].claims += 1;
  for (const v of codes.values()) {
    if (v.caller === 'site' || v.caller === 'bot') out[v.caller].codes += 1;
    else out.unclaimed.codes += 1;
  }
  return out;
};

export const _reset = () => { claims.clear(); codes.clear(); events.length = 0; };
