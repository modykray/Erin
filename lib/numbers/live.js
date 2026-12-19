/* ============================================================
   قياس «شغال دلوقتي» لكل بلد من مصدر الأرقام.

   المصدر مش بيعرض حالة online في لستة البلاد — اللي بيعرضه عدّاد مخزون
   بيتغيّر كل ثانية (إسرائيل ٢٨٨١٧ وفي الآخر مفيش كود بيوصل). المؤشر الحقيقي
   الوحيد اللي المصدر بيقوله هو «Live Traffic X%» في رسالة الأرقام نفسها،
   وبيظهر بس بعد ما تطلب أرقام من البلد.

   فبنعمل حاجة واحدة: كل طلب أرقام حقيقي بيتسجل هنا بمعدل التسليم اللي
   المصدر رجّعه (أو فشل الطلب). وزرار «اونلاين» بيرتّب البلاد على الأساس ده.
   ============================================================ */

import fs from 'node:fs';

const DIRS = ['/data', '/tmp'];
const FILE = 'erin_num_live.json';
const TTL_MS = Math.max(30, Number(process.env.NUM_LIVE_TTL_MIN || 360)) * 60 * 1000;

const LOG = (t, m) => console.log('[ERIN-NUM] live', t, String(m || '').slice(0, 180));
const ERR = (t, e) => console.error('[ERIN-ERR] num-live', t, String(e?.message || e || '').slice(0, 160));

/* key: service|country → { traffic, ok, at } */
let store = {};
const load = () => {
  for (const d of DIRS) {
    try { store = JSON.parse(fs.readFileSync(`${d}/${FILE}`, 'utf8')) || {}; return; } catch {}
  }
  store = {};
};
const save = () => {
  for (const d of DIRS) { try { fs.writeFileSync(`${d}/${FILE}`, JSON.stringify(store)); return; } catch {} }
};
try { load(); } catch (e) { ERR('load', e); }

const keyOf = (serviceId, countryId) => `${String(serviceId || '').toLowerCase()}|${String(countryId || '').toLowerCase()}`;

/* معدل التسليم من نص رسالة الأرقام: "Live Traffic\n33.5% · 5 min" */
export const parseTraffic = (text) => {
  const m = /live\s*traffic[^0-9]{0,20}([\d.]+)\s*%/i.exec(String(text || ''));
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : null;
};

export const record = (serviceId, countryId, { traffic = null, ok = true } = {}) => {
  if (!serviceId || !countryId) return null;
  const rec = { traffic: traffic == null ? null : Number(traffic), ok: !!ok, at: Date.now() };
  store[keyOf(serviceId, countryId)] = rec;
  save();
  LOG('record', `${keyOf(serviceId, countryId)} traffic=${rec.traffic == null ? '-' : rec.traffic + '%'} ok=${rec.ok}`);
  return rec;
};

export const get = (serviceId, countryId) => {
  const r = store[keyOf(serviceId, countryId)];
  if (!r) return null;
  if (Date.now() - Number(r.at || 0) > TTL_MS) return null;
  return r;
};

/* الحالة: ok + معدل → شغال/ضعيف/واقف. فشل الطلب → واقف. مفيش قياس → مجهول */
export const stateOf = (serviceId, countryId) => {
  const r = get(serviceId, countryId);
  if (!r) return { state: 'unknown', label: '⚪ لسه ماتقاسش', traffic: null, at: 0 };
  if (!r.ok) return { state: 'down', label: '🔴 مش شغال', traffic: null, at: r.at };
  const t = r.traffic;
  if (t == null) return { state: 'up', label: '🟢 شغال', traffic: null, at: r.at };
  if (t >= 20) return { state: 'good', label: `🟢 شغال ${t}%`, traffic: t, at: r.at };
  if (t >= 5) return { state: 'weak', label: `🟡 ضعيف ${t}%`, traffic: t, at: r.at };
  return { state: 'bad', label: `🔴 واطي ${t}%`, traffic: t, at: r.at };
};

const RANK = { good: 0, up: 1, weak: 2, bad: 3, unknown: 4, down: 5 };

/* بلاد شغالة الأول: مرتبة بالمعدل، واللي مش مقاس في الآخر */
export const rank = (serviceId, countries = []) => {
  const rows = (countries || []).map((c) => ({ ...c, live: stateOf(serviceId, c.id) }));
  rows.sort((a, b) => {
    const ra = RANK[a.live.state] ?? 9;
    const rb = RANK[b.live.state] ?? 9;
    if (ra !== rb) return ra - rb;
    const ta = a.live.traffic == null ? -1 : a.live.traffic;
    const tb = b.live.traffic == null ? -1 : b.live.traffic;
    if (tb !== ta) return tb - ta;
    return Number(b.count || 0) - Number(a.count || 0);
  });
  return rows;
};

export const summary = (serviceId, countries = []) => {
  const rows = rank(serviceId, countries);
  const by = { good: 0, up: 0, weak: 0, bad: 0, down: 0, unknown: 0 };
  for (const r of rows) by[r.live.state] = (by[r.live.state] || 0) + 1;
  return { rows, by };
};

/* الدولة الواحدة اللي شغالة دلوقتي: الأعلى تسليمًا للخدمة المختارة.
   «ضعيف» بيتقبل لو مفيش أحسن منه، والمجهول والواقف مش بيتقالوا شغالين. */
const WORKING = new Set(['good', 'up', 'weak']);
export const bestOf = (serviceId, countries = []) => {
  const rows = rank(serviceId, countries);
  return rows.find((r) => WORKING.has(r.live.state)) || null;
};
