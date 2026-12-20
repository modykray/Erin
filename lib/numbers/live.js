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

/* key: service|country → { traffic, ok, at, verified }
   verified = وصل كود فعلاً لرقم من البلد دي. ده الدليل الوحيد اللي المصدر مايقدرش يزوّره:
   مخزون أرقام ≠ رقم يتسجل. (Erin جرّب: المصدر قال جيبوتي، والشغال تايلاند والسلفادور.) */
let store = {};
/* أرقام اتسلّمت للشاتات: number → { s, c, at } — بنربط الكود اللي بييجي بالبلد اللي جابه */
let issued = {};
const ISSUED_FILE = 'erin_num_issued.json';
const load = () => {
  for (const d of DIRS) {
    try { store = JSON.parse(fs.readFileSync(`${d}/${FILE}`, 'utf8')) || {}; break; } catch {}
  }
  for (const d of DIRS) {
    try { issued = JSON.parse(fs.readFileSync(`${d}/${ISSUED_FILE}`, 'utf8')) || {}; break; } catch {}
  }
};
const save = () => {
  for (const d of DIRS) { try { fs.writeFileSync(`${d}/${FILE}`, JSON.stringify(store)); return; } catch {} }
};
const saveIssued = () => {
  const now = Date.now();
  for (const [k, v] of Object.entries(issued)) if (now - Number(v.at || 0) > 6 * 3600 * 1000) delete issued[k];
  for (const d of DIRS) { try { fs.writeFileSync(`${d}/${ISSUED_FILE}`, JSON.stringify(issued)); return; } catch {} }
};
const dig = (n) => String(n || '').replace(/\D/g, '');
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

/* رقم اتسلّم من بلد معيّنة: بنسجله لحد ما الكود ييجي (أو يضيع) */
export const noteIssued = (numbers = [], serviceId, countryId) => {
  if (!serviceId || !countryId) return 0;
  let n = 0;
  for (const x of numbers) {
    const d = dig(typeof x === 'string' ? x : x?.number);
    if (!d) continue;
    issued[d] = { s: serviceId, c: countryId, at: Date.now() };
    n++;
  }
  if (n) saveIssued();
  return n;
};

/* الكود وصل فعلًا لرقم من بلد: ده الدليل الحقيقي إن البلد دي بتشتغل للخدمة دي */
export const recordCode = (number, serviceId = null) => {
  const d = dig(number);
  const e = issued[d];
  if (!e) return null;
  const svc = serviceId || e.s;
  const rec = { ...(store[keyOf(svc, e.c)] || {}), ok: true, at: Date.now(), verified: Date.now() };
  store[keyOf(svc, e.c)] = rec;
  save();
  LOG('code-verified', `${keyOf(svc, e.c)}`);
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
  /* الكود وصل = الدليل الوحيد اللي مايتزوّرش */
  if (r.verified) return { state: 'verified', label: '🟢 الكود وصل', traffic: r.traffic ?? null, at: r.at, verified: r.verified };
  if (!r.ok) return { state: 'down', label: '🔴 مش شغال', traffic: null, at: r.at };
  const t = r.traffic;
  if (t == null) return { state: 'up', label: '🟢 شغال', traffic: null, at: r.at };
  if (t >= 20) return { state: 'good', label: `🟢 شغال ${t}%`, traffic: t, at: r.at };
  if (t >= 5) return { state: 'weak', label: `🟡 ضعيف ${t}%`, traffic: t, at: r.at };
  return { state: 'bad', label: `🔴 واطي ${t}%`, traffic: t, at: r.at };
};

const RANK = { verified: 0, good: 1, up: 2, weak: 3, bad: 4, unknown: 5, down: 6 };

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
  const by = { verified: 0, good: 0, up: 0, weak: 0, bad: 0, down: 0, unknown: 0 };
  for (const r of rows) by[r.live.state] = (by[r.live.state] || 0) + 1;
  return { rows, by };
};

/* الدولة الواحدة اللي «شغالة دلوقتي»: بس اللي وصل منها كود فعلًا، أو اللي المصدر
   بيقول عليها تسليم عالي. المخزون لوحده مش دليل — عشان كده 'up' (طلب نجح ومفيش
   معدل) و'unknown' (مفيش أي قياس) مايتقالوش «شغالة». */
const PROVEN = new Set(['verified', 'good']);
export const bestOf = (serviceId, countries = []) => {
  const rows = rank(serviceId, countries);
  return rows.find((r) => PROVEN.has(r.live.state)) || null;
};

/* أعلى البلاد مخزونًا — للعرض كـ«متاح»، مش كـ«شغال» */
export const topStock = (serviceId, countries = [], n = 3) => {
  const rows = (countries || []).slice().sort((a, b) => Number(b.count || 0) - Number(a.count || 0));
  return rows.slice(0, n);
};
