/* واجهة خارجية لموقع Lost: فصل الصوت (عزل) + أرقام افتراضية.
   الاتنين بيشتغلوا على نفس جلسة تلجرام اللي جوّه البيئة — الجلسة نفسها مش بتطلع بره،
   اللي بيطلع هو الناتج بس.

   الحماية: توكن مشترك في الهيدر `X-Lost-Token` لازم يطابق ERIN_EXT_TOKEN، والراوت
   مش بيتسجل أصلاً لو المتغير مش موجود. أي طلب من غير التوكن بياخد 403 من غير أي تفاصيل.
   ملفات الناتج بتتخدم برابط موقّع بمهلة (30 دقيقة) — التوقيع نفسه توكن، والهيدر مقبول كمان.

   العقد (زي ما Lost كتبه):
     POST /api/lost/separate        multipart, part اسمه "file"
       200 {ok, vocals:<url>, instrumental:<url>}
       413 كبير جدًا / 415 نوع غلط / 429 فوق الحد / 504 مهلدة / 502 فشل الخدمة
     POST /api/lost/number          {service, country}
       200 {ok, id, numbers:[{number:"+2010...", label}]}
     GET  /api/lost/number/code?id=...
       200 {ok, code} | {ok:true, pending:true} | {ok:false, error}
     GET  /api/lost/services        {ok, services:[], countries:[]}
     GET  /api/lost/file/:id/:kind  الملف نفسه (توقيع أو هيدر)

   مفيش أي تغيير في سلوك واتساب ولا أي مساس بالجلسة. */

import { createHmac, randomBytes } from 'node:crypto';
import { writeFileSync, readFileSync, mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const LOG = (t, o) => console.log('[ERIN-LOST]', t, JSON.stringify(o || {}).slice(0, 200));
const ERR = (t, e) => console.error('[ERIN-ERR] lost', t, String(e?.message || e || '').slice(0, 160));

const CAP_NUM = Math.max(1, Number(process.env.ERIN_EXT_CAP_HOUR || 20));
const CAP_SEP = Math.max(1, Number(process.env.ERIN_EXT_SEP_HOUR || 10));
const HOUR = 3600 * 1000;
const MAX_BYTES = 19 * 1024 * 1024;
const FILE_TTL_MS = 30 * 60 * 1000;
const CODE_TTL_MS = 5 * 60 * 1000;

const AUDIO_OK = /^(audio\/|video\/mp4$|application\/ogg$)/i;

const buckets = new Map();
const take = (caller, kind, cap) => {
  const key = kind + ':' + caller;
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || now - b.at > HOUR) { buckets.set(key, { n: 1, at: now }); return { ok: true, left: cap - 1 }; }
  if (b.n >= cap) return { ok: false, left: 0, resetSec: Math.ceil((HOUR - (now - b.at)) / 1000) };
  b.n += 1;
  return { ok: true, left: cap - b.n };
};

const readBody = (req, limit) => new Promise((resolve, reject) => {
  const chunks = [];
  let size = 0;
  req.on('data', (c) => {
    size += c.length;
    if (size > limit) { reject(Object.assign(new Error('too-big'), { code: 413 })); try { req.destroy(); } catch {} return; }
    chunks.push(c);
  });
  req.on('end', () => resolve(Buffer.concat(chunks)));
  req.on('error', reject);
});

/* multipart بسيط: بنلاقي الـboundary من الهيدر، وبناخد أول جزء اسمه "file".
   كفاية للعقد (جزء واحد) ومش بنحاول نبقى مكتبة. */
export const parseMultipartFile = (contentType, body) => {
  const m = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(String(contentType || ''));
  if (!m) return { error: 'no-boundary' };
  const boundary = Buffer.from('--' + (m[1] || m[2]).trim());
  const idx = body.indexOf(boundary);
  if (idx < 0) return { error: 'no-part' };
  /* كل الأجزاء */
  let pos = idx;
  while (pos >= 0 && pos < body.length) {
    const start = pos + boundary.length;
    const headEnd = body.indexOf('\r\n\r\n', start);
    if (headEnd < 0) break;
    const headers = body.slice(start, headEnd).toString('utf8');
    const next = body.indexOf(boundary, headEnd);
    if (next < 0) break;
    const data = body.slice(headEnd + 4, next - 2); /* نشيل \r\n اللي قبل الـboundary */
    const name = /name="([^"]*)"/i.exec(headers)?.[1] || '';
    const type = /content-type:\s*([^\r\n;]+)/i.exec(headers)?.[1]?.trim() || '';
    if (name === 'file') return { buffer: data, mime: type || 'application/octet-stream', name };
    pos = next;
  }
  return { error: 'no-file-part' };
};

export const installLostApi = ({ sep = null, numbers = null, storeDir = null, parts = null } = {}) => {
  const token = process.env.ERIN_EXT_TOKEN;
  if (!token) return false;
  global.webRoutes ??= [];

  /* التبعيات: في التشغيل الحقيقي بنحمّل وحدات المشروع، وفي التست بنحقن بدايل */
  const deps = { sep, numbers, dir: storeDir, parts };
  const getSep = async () => {
    if (deps.sep) return deps.sep;
    const m = await import('./numbers/sep_client.js');
    return m.tgSeparate;
  };
  const getNumbers = async () => {
    if (deps.numbers) return deps.numbers;
    return import('./numbers/adapter.js');
  };
  const getParts = async () => {
    if (deps.parts) return deps.parts;
    return import('./voice/parts.js');
  };

  const runs = new Map(); /* id → { numbers:Set, at, code, service, country } */
  let stockCache = null; /* آخر رد /services — دقيقتين */
  const files = new Map(); /* id → { path, kind, at, mime } */
  const sign = (id, kind) => createHmac('sha256', token).update(id + ':' + kind).digest('hex').slice(0, 24);
  const json = (res, code, body) => { try { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); } catch {} };
  const callerOf = (req) => String(req.headers['x-ext-caller'] || req.headers['x-forwarded-for'] || 'lost').split(',')[0].trim().slice(0, 60);

  const baseUrl = (req) => {
    const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0];
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'erin-production-8c4c8d8a.up.railway.app');
    return `${proto}://${host}`;
  };

  const saveOut = (buf, id, kind) => {
    const dir = deps.dir || process.env.LOST_OUT_DIR || '/data/lost-out';
    try {
      mkdirSync(dir, { recursive: true });
      const path = join(dir, `${id}-${kind}.mp3`);
      writeFileSync(path, buf);
      files.set(`${id}:${kind}`, { path, at: Date.now() });
      return path;
    } catch (e) { ERR('save-out', e); return null; }
  };

  global.webRoutes.push({
    prefix: '/api/lost',
    handler: async (req, res) => { try {
      const url = new URL(req.url, 'http://x');
      const path = url.pathname.replace(/^\/api\/lost/, '').replace(/\/+$/, '') || '/';
      const signedOk = (() => {
        const mm = /^\/file\/([a-z0-9]+)\/(vocals|instrumental)$/.exec(path);
        if (!mm) return false;
        return String(url.searchParams.get('k') || '') === sign(mm[1], mm[2]);
      })();
      /* توكن Lost، وكمان توكن الإدارة اللي بيحمي /health — نفس مستوى الثقة، وبيخلينا
         نجرّب سحب حقيقي من غير ما نعرف توكن Lost. الاتنين توكنات، مفيش راوت مفتوح. */
      const adminTok = String(process.env.ERIN_ADMIN_TOKEN || '').trim();
      const given = String(req.headers['x-lost-token'] || '');
      const adminGiven = String(req.headers['x-erin-token'] || '');
      const tokenOk = given === String(token) || (adminTok && adminGiven === adminTok);
      if (!signedOk && !tokenOk) return json(res, 403, { ok: false, error: 'forbidden' });
      const caller = callerOf(req);

      /* ملف الناتج */
      const fm = /^\/file\/([a-z0-9]+)\/(vocals|instrumental)$/.exec(path);
      if (fm && req.method === 'GET') {
        const rec = files.get(`${fm[1]}:${fm[2]}`);
        if (!rec || Date.now() - rec.at > FILE_TTL_MS) return json(res, 404, { ok: false, error: 'expired' });
        try {
          const buf = readFileSync(rec.path);
          res.writeHead(200, { 'content-type': 'audio/mpeg', 'content-length': String(buf.length), 'cache-control': 'no-store' });
          return res.end(buf);
        } catch (e) { ERR('file', e); return json(res, 404, { ok: false, error: 'missing' }); }
      }

      if (path === '/services' && req.method === 'GET') {
        /* المخزون بيتحرك، فبنكاش الرد دقيقتين بدل ما كل فتح صفحة يكلّم البوت
           (كل نداء للمصدر بياخد ثواني). الكاش للرد كله: خدمات + بلاد. */
        const TTL = Number(process.env.LOST_STOCK_TTL_MS || 120000);
        if (stockCache && Date.now() - stockCache.at < TTL) {
          return json(res, 200, { ...stockCache.body, cached: true, at: new Date(stockCache.at).toISOString() });
        }
        const n = await getNumbers();
        let services = [];
        try { services = (await n.listServices?.()) || []; } catch {}
        if (!services.length) { try { services = n.services?.() || []; } catch {} }
        /* البلاد من خدمة واحدة (واتساب لو موجودة) — نداء واحد للمصدر مش عشرة */
        const primary = (services.find((s) => String(s.id).toLowerCase() === 'whatsapp') || services[0] || {}).id || '';
        let countries = [];
        try { countries = (await n.liveCountries?.(primary)) || []; } catch {}
        const body = {
          ok: true,
          services: services.map((s) => ({ id: s.id, label: s.label || s.name || s.id })),
          countries: countries.map((c) => ({ id: c.id, label: c.label || c.name || c.id, count: Number.isFinite(Number(c.count)) ? Number(c.count) : null })),
          service: primary,
          stockAt: new Date().toISOString(),
        };
        /* منخزّنش رد فاضي: لو المصدر وقع لحظة، المرة الجاية نحاول تاني بدل ما نعلّق
           قايمة فاضية دقيقتين. */
        if (countries.length || services.length) stockCache = { at: Date.now(), body };
        return json(res, 200, { ...body, cached: false });
      }

      /* دول خدمة واحدة بعينها — نفس اللي منيو .رقم بيعرضه للخدمة دي.
         read-only: بيفتح قايمة الخدمة عند المصدر وبيقرا البلاد، من غير أي سحب رقم. */
      if (path === '/countries' && req.method === 'GET') {
        const service = String(url.searchParams.get('service') || '').toLowerCase();
        if (!service) return json(res, 400, { ok: false, error: 'service-required' });
        const n = await getNumbers();
        let list = [];
        try { list = (await n.liveCountries?.(service)) || []; } catch (e) { ERR('countries', e); }
        return json(res, 200, {
          ok: true,
          service,
          count: list.length,
          countries: list.map((c) => ({ id: c.id, label: c.label || c.name || c.id, count: Number.isFinite(Number(c.count)) ? Number(c.count) : null })),
        });
      }

      if (path === '/separate' && req.method === 'POST') {
        const cap = take(caller, 'sep', CAP_SEP);
        if (!cap.ok) return json(res, 429, { ok: false, error: 'busy', resetSec: cap.resetSec });
        const ctype = String(req.headers['content-type'] || '');
        if (!/multipart\/form-data/i.test(ctype)) return json(res, 415, { ok: false, error: 'multipart-required' });
        let body = null;
        try { body = await readBody(req, MAX_BYTES + 1024 * 1024); } catch (e) { return json(res, 413, { ok: false, error: 'too-big', limit: MAX_BYTES }); }
        const part = parseMultipartFile(ctype, body);
        if (part.error) return json(res, 415, { ok: false, error: part.error });
        if (!part.buffer?.length) return json(res, 415, { ok: false, error: 'empty-file' });
        if (part.buffer.length > MAX_BYTES) return json(res, 413, { ok: false, error: 'too-big', limit: MAX_BYTES });
        const mime = part.mime || 'audio/mpeg';
        if (!AUDIO_OK.test(mime)) return json(res, 415, { ok: false, error: 'unsupported-type', mime });
        const partsMod = await getParts();
        const lim = partsMod.checkLimits?.({ bytes: part.buffer.length, seconds: Number(url.searchParams.get('seconds') || 0) }) || { ok: true };
        if (!lim.ok) return json(res, 413, { ok: false, error: lim.why === 'big' ? 'too-big' : 'too-long' });
        const id = randomBytes(8).toString('hex');
        const t0 = Date.now();
        LOG('separate-start', { caller, id, kb: Math.round(part.buffer.length / 1024), mime });
        let r = null;
        const sep = await getSep();
        try {
          r = await sep({ buffer: part.buffer, filename: `lost-${id}.mp3`, mime, timeoutMs: 240000 });
        } catch (e) {
          ERR('separate', e);
          const notReady = /not ready/i.test(String(e?.message || ''));
          return json(res, notReady ? 504 : 502, { ok: false, error: notReady ? 'tg-not-ready' : 'separate-failed' });
        }
        if (r?.reason === 'ambiguous') return json(res, 429, { ok: false, error: 'busy' });
        const picked = partsMod.pickParts?.(r?.files || []) || {};
        const vocals = picked.vocals, music = picked.music;
        if (!vocals?.buffer && !music?.buffer) return json(res, 502, { ok: false, error: 'no-files' });
        const base = baseUrl(req);
        const vPath = vocals?.buffer ? saveOut(vocals.buffer, id, 'vocals') : null;
        const iPath = music?.buffer ? saveOut(music.buffer, id, 'instrumental') : null;
        if (!vPath && !iPath) return json(res, 502, { ok: false, error: 'store-failed' });
        LOG('separate-done', { caller, id, vocal: vocals?.bytes || 0, music: music?.bytes || 0, sec: Math.round((Date.now() - t0) / 1000) });
        return json(res, 200, {
          ok: true,
          vocals: vPath ? `${base}/api/lost/file/${id}/vocals?k=${sign(id, 'vocals')}` : null,
          instrumental: iPath ? `${base}/api/lost/file/${id}/instrumental?k=${sign(id, 'instrumental')}` : null,
          ms: Date.now() - t0,
        });
      }

      if (path === '/number' && req.method === 'POST') {
        const cap = take(caller, 'num', CAP_NUM);
        if (!cap.ok) return json(res, 429, { ok: false, error: 'cap', resetSec: cap.resetSec });
        let body = {};
        try { body = JSON.parse((await readBody(req, 64 * 1024)).toString('utf8') || '{}'); } catch { return json(res, 400, { ok: false, error: 'bad-json' }); }
        const service = String(body.service || '').toLowerCase();
        const country = String(body.country || '').toLowerCase();
        const count = Math.max(1, Math.min(4, Number(body.count || 1)));
        if (!service || !country) return json(res, 400, { ok: false, error: 'service-and-country-required' });
        const n = await getNumbers();
        if (typeof n.isReady === 'function' && !n.isReady()) return json(res, 503, { ok: false, error: 'numbers-not-ready' });
        /* السحب من تيليجرام بياخد دقيقة-دقيقتين، وRailway بيقطع أي طلب بعد ٦٠ ثانية
           بـ502 فاضي. فبنرجّع id فورًا ونسحب في الخلفية، والطرف التاني يستعلم.
           لو السحب خلص بسرعة (أقل من FAST_MS) بنرجّع الأرقام في نفس الرد كمان
           عشان أي كود قديم عند الطرف التاني يفضل شغال. */
        const id = randomBytes(8).toString('hex');
        const job = { status: 'pending', numbers: [], error: null, at: Date.now(), code: null, service, country, numbersSet: new Set() };
        runs.set(id, job);
        const work = (async () => {
          const withTimeout = (p, ms, why) => new Promise((resolve, reject) => {
            const t = setTimeout(() => reject(new Error(why)), ms);
            Promise.resolve(p).then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
          });
          const r = await withTimeout(n.fetchNumbers({ serviceId: service, countryId: country, count }), 120000, 'numbers-timeout');
          const list = (r?.numbers || []).map((x) => ({
            number: String(x.number || '').startsWith('+') ? String(x.number) : '+' + String(x.number || '').replace(/\D/g, ''),
            label: x.label || null,
          })).filter((x) => x.number.replace(/\D/g, '').length > 5);
          if (!list.length) throw new Error('no-numbers');
          job.numbers = list;
          job.numbersSet = new Set(list.map((x) => x.number.replace(/\D/g, '')));
          job.status = 'ready';
          LOG('number', { caller, id, service, country, got: list.length, sec: Math.round((Date.now() - job.at) / 1000) });
        })().catch((e) => {
          job.status = 'error';
          /* NOT_READY معناها عند المصدر حاجتين مختلفين: البوت رد فاضي (مفيش أرقام
             للخدمة/البلد دي دلوقتي) أو البوت ماردش أصلاً. لازم يتفرقوا عشان
             الطرف التاني يعرف يستنى ولا يجرّب بلد تانية. */
          const msg = String(e?.message || '');
          const detail = String(e?.detail || '');
          if (/NOT_READY/.test(msg)) job.error = /empty/.test(detail) ? 'no-numbers' : 'numbers-not-ready';
          else if (/timeout/i.test(msg)) job.error = 'timeout';
          else if (/no-numbers/.test(msg)) job.error = 'no-numbers';
          else job.error = 'fetch-failed';
          ERR('number', e);
        });
        /* سقف زمني صلب: لو السحب اتعلّق لأي سبب، الحالة بتتحول لخطأ والسوكت بيتقفل.
           مفيش job يفضل pending للأبد. */
        const hardTimer = setTimeout(() => {
          if (job.status === 'pending') { job.status = 'error'; job.error = 'timeout'; LOG('number-timeout', { id }); }
        }, Number(process.env.LOST_NUM_HARD_MS || 180000));
        hardTimer.unref?.();
        work.finally(() => clearTimeout(hardTimer));
        const FAST_MS = Number(process.env.LOST_FAST_MS || 1500);
        await Promise.race([work, new Promise((r) => setTimeout(r, FAST_MS))]);
        /* كل الردود 200: أي 5xx من الراوت بيبان عند الحافة كأن العملية وقعت */
        if (job.status === 'ready') return json(res, 200, { ok: true, id, numbers: job.numbers });
        if (job.status === 'error') return json(res, 200, { ok: false, id, error: job.error });
        return json(res, 200, { ok: true, id, pending: true, poll: `/api/lost/number/result?id=${id}`, retryAfterSec: 3 });
      }

      /* نتيجة السحب: pending / numbers / error واضح */
      if (path === '/number/result' && req.method === 'GET') {
        /* الرد كله من الحالة المخزنة: مفيش أي شغل تيليجرام جوه الطلب، ومفيش 5xx —
           الحافة بتحوّل أي 5xx لـ502 فاضي والطرف التاني يفتكره موت عملية. */
        const id = String(url.searchParams.get('id') || '');
        const run = runs.get(id);
        if (!run) return json(res, 200, { ok: false, id, error: 'unknown-id' });
        if (run.status === 'error') return json(res, 200, { ok: false, id, error: run.error || 'fetch-failed' });
        if (run.status === 'ready' || (run.numbers && run.numbers.length)) return json(res, 200, { ok: true, id, numbers: run.numbers });
        if (Date.now() - run.at > Number(process.env.LOST_NUM_HARD_MS || 180000)) return json(res, 200, { ok: false, id, error: 'timeout' });
        return json(res, 200, { ok: true, id, pending: true, retryAfterSec: 3 });
      }

      if (path === '/number/code' && req.method === 'GET') {
        const id = String(url.searchParams.get('id') || '');
        const run = runs.get(id);
        if (!run) return json(res, 404, { ok: false, error: 'unknown-id' });
        if (Date.now() - run.at > CODE_TTL_MS + 60000) { runs.delete(id); return json(res, 410, { ok: false, error: 'expired' }); }
        if (run.code) return json(res, 200, { ok: true, code: run.code });
        /* ممكن الكود يكون وصل قبل أول استعلام */
        const n = await getNumbers();
        try {
          for (const num of run.numbers) {
            const hit = await n.confirmCode?.({ number: num });
            if (hit?.code) { run.code = String(hit.code); return json(res, 200, { ok: true, code: run.code }); }
          }
        } catch {}
        if (Date.now() - run.at > CODE_TTL_MS) return json(res, 504, { ok: false, error: 'timeout' });
        return json(res, 200, { ok: true, pending: true });
      }

      return json(res, 404, { ok: false, error: 'not-found' });
    } catch (e) { ERR('route', e); try { return json(res, 500, { ok: false, error: 'internal', detail: String(e?.message || e).slice(0, 120) }); } catch {} } },
  });

  /* أي كود بيوصل من المصدر: بنلاقي الطلب اللي فيه الرقم ده ونسجله */
  (async () => {
    try {
      const n = await getNumbers();
      n.onCode?.((p) => {
        const num = String(p?.number || '').replace(/\D/g, '');
        if (!num || !p?.code) return;
        for (const [id, run] of runs) {
          if ((run.numbersSet || run.numbers || new Set()).has(num)) { run.code = String(p.code); LOG('code-hit', { id }); }
        }
      });
    } catch (e) { ERR('oncode', e); }
  })();

  console.log('[ERIN-LOST] routes on /api/lost (token-gated)');
  return true;
};
