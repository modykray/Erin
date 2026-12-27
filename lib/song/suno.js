/* .سونو — Suno بمجموعة حسابات بتتبدّل لما واحدة تخلص كريدت أو التوكن يبطل.
   الشكل اللي بنستقبله في SUNO_ACCOUNTS (JSON في متغيّر واحد):
     {"accounts":[{"id":"a1","token":"...","cookie":"...","deviceId":"...","credits":50}, ...]}
   أو مصفوفة على طول: [{"id":"a1","token":"..."}]
   الحالة (مين خلص/اترفض) بتتحفظ على الفوليوم عشان ما نضربش حساب ميت كل مرة.

   نقطة التبديل الوحيدة للعميل بتاع Suno هي callSuno تحت — لو العميل الرسمي
   (suno_client.py) اسمه أو مساراته مختلفة، بيتغير المكان ده وبس. */

import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import { listAccounts as storeAccounts } from './suno_store.js';

const DATA_DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.';
const STATE_FILE = DATA_DIR + '/erin_suno_state.json';

export const sunoConfigured = (env = process.env) => parseAccounts(env).length > 0;

/* الحسابات بتيجي من متغيّر البيئة + الملف اللي الـendpoint الإداري بيكتبه */
export const parseAccounts = (env = process.env) => {
  try {
    const pool = storeAccounts(env);
    if (pool.length) return pool;
  } catch {}
  const raw = String(env.SUNO_ACCOUNTS || '').trim();
  if (!raw) return [];
  let j;
  try { j = JSON.parse(raw); } catch { return []; }
  const arr = Array.isArray(j) ? j : (Array.isArray(j?.accounts) ? j.accounts : []);
  return arr
    .filter((a) => a && (a.token || a.sessionId || a.cookie))
    .map((a, i) => ({
      id: String(a.id || a.email || a.name || 'acc' + (i + 1)),
      token: String(a.token || a.accessToken || ''),
      cookie: String(a.cookie || a.clientCookie || ''),
      deviceId: String(a.deviceId || a.device_id || ''),
      sessionId: String(a.sessionId || a.session_id || ''),
      credits: a.credits == null ? null : Number(a.credits),
      refresh: String(a.refresh || a.refreshToken || ''),
      at: Number(a.at || new Date(a.updatedAt || 0).getTime() || 0),
    }));
};

let state = {};
try {
  const j = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
  if (j && typeof j === 'object') state = j;
} catch {}
const save = () => { try { fs.writeFileSync(STATE_FILE, JSON.stringify(state)); } catch (e) { console.error('[ERIN-ERR] suno state save', e?.message); } };

const dayKey = (now = Date.now()) => {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: process.env.SONG_QUOTA_TZ || 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now)); } catch { return new Date(now).toISOString().slice(0, 10); }
};

export const markExhausted = (id, now = Date.now(), why = 'credits') => {
  state[String(id)] = { day: dayKey(now), why, at: now };
  save();
};
export const markOk = (id) => { if (state[String(id)]) { delete state[String(id)]; save(); } };
export const isSpentToday = (id, now = Date.now()) => {
  const e = state[String(id)];
  return !!e && e.day === dayKey(now);
};

/* الحساب اللي عليه الدور: أول حساب مش مستهلك النهاردة */
export const pickAccount = (accounts, now = Date.now()) => accounts.find((a) => !isSpentToday(a.id, now)) || null;

/* اختيار المقطع: المطلوب بين دقيقتين وأربع دقايق، والأقرب لـ٣ دقايق.
   لو مفيش ولا واحد في المدى، الأقرب للحدود (ومفيش أي زيادة في عدد التوليدات —
   الكريدت محدود، فبنختار من الدفعة اللي رجعت وبس). */
export const clipWindow = (env = process.env) => {
  const min = Math.max(10, Number(env.SUNO_MIN_SEC || 120));
  const max = Math.max(min + 5, Number(env.SUNO_MAX_SEC || 240));
  const target = Math.min(max, Math.max(min, Number(env.SUNO_TARGET_SEC || 180)));
  return { min, max, target };
};

export const pickClip = (clips, opts = {}) => {
  const list = (Array.isArray(clips) ? clips : []).filter((c) => c && (c.audio_url || c.audioUrl || c.url));
  if (!list.length) return null;
  const w = { ...clipWindow(), ...(typeof opts === 'object' && opts ? opts : {}) };
  const dur = (c) => Number(c?.metadata?.duration ?? c?.duration ?? 0) || 0;
  const score = (c) => {
    const d = dur(c);
    if (!d) return Number.MAX_SAFE_INTEGER - 1;            /* مدة مجهولة: آخر حل */
    if (d >= w.min && d <= w.max) return Math.abs(d - w.target);
    return 1000;                                            /* برّه المدى: مش مرشح من المدى */
  };
  const inRange = list.filter((c) => { const d = dur(c); return d >= w.min && d <= w.max; });
  if (inRange.length) return inRange.slice().sort((a, b) => score(a) - score(b))[0];
  /* مفيش ولا واحد في المدى: خد الأطول في الدفعة (مش الأقرب للأقصر) */
  return list.slice().sort((a, b) => dur(b) - dur(a))[0];
};

const err = (code, extra = '') => { const e = new Error(code + (extra ? ': ' + extra : '')); e.code = code; return e; };

const uuid = () => randomUUID();

/* user_tier لكل حساب: من بيانات الحساب نفسه (billing)، ولو مش متاح من التوكن.
   بيتخزن في الكاش لكل حساب، ومش بيتبعت في أي لوج. */
const tierCache = new Map();
const accountTier = async (account, { base, headers, fetchImpl }) => {
  const k = String(account.id || '');
  if (tierCache.has(k)) return tierCache.get(k);
  let tier = '';
  try {
    const r = await fetchImpl(base + '/api/billing/info/', { headers, signal: AbortSignal.timeout(15000) });
    if (r.ok) {
      const j = await r.json();
      tier = String(j?.plan?.plan_name || j?.plan_name || j?.tier || j?.subscription?.plan || '');
    }
  } catch {}
  if (!tier) {
    try {
      const part = String(account.token || '').split('.')[1] || '';
      const p = JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
      tier = String(p.tier || p.plan || p.user_tier || '');
    } catch {}
  }
  tier = tier || 'free';
  tierCache.set(k, tier);
  return tier;
};

/* التوكن المخزَّن هو __session (JWT بتاع Clerk) وعمره قصير (~دقيقة)، فكل طلب
   بياخد توكن جديد من نفس الجلسة قبل ما يبعت. لو التوكن لسه صالح بنستخدمه زي ما هو.
   مفيش أي سر بيتبعت في لوج. */
const jwtPayload = (jwt) => {
  try { return JSON.parse(Buffer.from(String(jwt).split('.')[1] || '', 'base64url').toString('utf8')); } catch { return {}; }
};

const tokenCache = new Map();
const freshToken = async (account, { fetchImpl, env }) => {
  const stored = String(account.token || '');
  const p = jwtPayload(stored);
  const exp = Number(p.exp || 0) * 1000;
  const now = Date.now();
  if (exp && exp - now > 120000) return stored;
  const sid = String(p.sid || account.sessionId || '');
  if (!sid) return stored;
  const authBase = String(env.SUNO_AUTH_BASE || 'https://auth.suno.com').replace(/\/+$/, '');
  const key = String(account.id || '');
  const hit = tokenCache.get(key);
  if (hit && hit.exp - now > 120000) return hit.jwt;
  try {
    const r = await fetchImpl(authBase + '/v1/client/sessions/' + sid + '/tokens', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Cookie: '__session=' + stored + (account.deviceId ? '; suno_device_id=' + account.deviceId : ''),
        Origin: 'https://suno.com',
        Referer: 'https://suno.com/',
        'User-Agent': 'Mozilla/5.0 (ErinBot)',
      },
      body: '',
      signal: AbortSignal.timeout(20000),
    });
    if (!r.ok) return stored;
    const j = await r.json().catch(() => null);
    const jwt = String(j?.jwt || '');
    if (!jwt) return stored;
    tokenCache.set(key, { jwt, exp: Number(jwtPayload(jwt).exp || 0) * 1000 || now + 50000 });
    return jwt;
  } catch { return stored; }
};

/* ===== نقطة التبديل: نداء Suno ===== */
/* بيرجع {clips:[{audio_url, metadata:{duration}, id, status}]} أو يرمي خطأ بكود:
   unauthorized (401/403) أو no-credits أو failed. */
export const callSuno = async (account, req, { env = process.env, fetchImpl = fetch } = {}) => {
  const base = String(env.SUNO_API_BASE || 'https://studio-api.prod.suno.com').replace(/\/+$/, '');
  /* الهيدرز زي ما الويب بيبعتها بالحرف: التوكن المخزون زي ما هو (من غير تجديد)،
     وbrowser-token (base64 لـ{"timestamp":ms}) وdevice-id وUA كروم حقيقي —
     من غير UA كروم Cloudflare بترفض الطلب. */
  const refresh = String(env.SUNO_REFRESH_TOKEN || '') === '1';
  const bearer = refresh ? await freshToken(account, { fetchImpl, env }) : String(account.token || '');
  /* الصيغة اللي الويب بيبعتها: {"token":"<base64 لـ{\"timestamp\":ms}>"} — مش base64 لوحده */
  const btok = JSON.stringify({ token: Buffer.from(JSON.stringify({ timestamp: Date.now() }), 'utf8').toString('base64') });
  const headers = {
    'Content-Type': 'application/json',
    authorization: 'Bearer ' + bearer,
    'browser-token': btok,
    'accept-language': 'en-US',
    accept: '*/*',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    Origin: 'https://suno.com',
    Referer: 'https://suno.com/',
  };
  const cookieParts = [];
  if (account.token) cookieParts.push('__session=' + account.token);
  if (account.deviceId) cookieParts.push('suno_device_id=' + account.deviceId);
  if (account.cookie) cookieParts.push(account.cookie);
  if (cookieParts.length) headers.Cookie = cookieParts.join('; ');
  if (account.deviceId) headers['device-id'] = account.deviceId;
  if (!callSuno._logged) {
    callSuno._logged = true;
    (env.SUNO_LOG || console.log)('[ERIN-SUNO] headers ' + JSON.stringify(Object.keys(headers).sort()));
  }
  const mode = req.mode === 'lyrics' ? 'custom' : 'simple';
  const tier = await accountTier(account, { base, headers, fetchImpl, env });
  const body = {
    token: null,
    task: 'agentic_thinking',
    generation_type: 'TEXT',
    mv: req.model || env.SUNO_MODEL || 'chirp-goose',
    prompt: mode === 'custom' ? String(req.prompt || '').slice(0, 2000) : '',
    gpt_description_prompt: mode === 'simple' ? String(req.description || req.prompt || '').slice(0, 400) : '',
    tags: mode === 'custom' ? String(req.tags || '').slice(0, 200) : '',
    title: String(req.title || '').slice(0, 80),
    make_instrumental: false,
    metadata: {
      web_client_pathname: '/create',
      create_surface: 'desktop_create_form',
      is_max_mode: false,
      is_mumble: false,
      create_mode: mode,
      user_tier: tier,
      create_session_token: uuid(),
      disable_volume_normalization: false,
      lyrics_model: 'default',
    },
    override_fields: [],
    clip: null,
    persona: null,
    continue_clip_id: null,
    continue_at: null,
    transaction_uuid: uuid(),
    token_provider: null,
  };
  /* التوكن عمره ساعة بالظبط من لحظة توليده، ومفيش تجديد من السيرفر.
     أقدم من ساعة → بنرفض بصراحة بدل ما نحاول ونفشل بصمت. */
  const ageMs = account.at ? Date.now() - account.at : 0;
  if (ageMs > 3600000) throw err('token-stale', 'age ' + Math.round(ageMs / 60000) + 'm');
  if (ageMs > 2700000) console.log('[ERIN-SUNO] token-age', JSON.stringify({ acc: account.id, min: Math.round(ageMs / 60000) }));
  let r;
  try {
    r = await fetchImpl(base + '/api/generate/v2/', { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(45000) });
  } catch (e) { throw err('unreachable', String(e?.message || e).slice(0, 50)); }
  if (r.status === 401 || r.status === 403) throw err('unauthorized', 'http ' + r.status);
  if (r.status === 402) throw err('no-credits', 'http 402');
  if (!r.ok) {
    const body = await r.text().catch(() => '');
    /* 422 token_validation_failed = بوابة كابتشا سونو (Turnstile/hCaptcha) على الحساب،
       مش توكن بايظ: /api/c/check بيرجّع {required:true}. كود لوحده عشان الرسالة تبقى واضحة. */
    if (r.status === 422 && /token_validation_failed|Token validation failed/i.test(body)) {
      throw err('captcha', 'gate required');
    }
    throw err('failed', 'http ' + r.status + ' ' + String(body).replace(/\s+/g, ' ').slice(0, 160));
  }
  const j = await r.json().catch(() => null);
  const ids = (j?.clips || []).map((c) => c?.id).filter(Boolean);
  if (!ids.length) throw err('failed', 'no clips ' + JSON.stringify(j).slice(0, 160));

  const timeoutMs = Math.max(30000, Number(env.SUNO_TIMEOUT_MS || 180000));
  const t0 = Date.now();
  for (;;) {
    let q;
    try {
      q = await fetchImpl(base + '/api/feed/v2?ids=' + ids.join(','), { headers, signal: AbortSignal.timeout(30000) });
    } catch (e) { throw err('unreachable', String(e?.message || e).slice(0, 50)); }
    if (q.status === 401 || q.status === 403) throw err('unauthorized', 'http ' + q.status);
    if (!q.ok) throw err('failed', 'feed ' + q.status);
    const d = await q.json().catch(() => null);
    const clips = Array.isArray(d?.clips) ? d.clips : [];
    const done = clips.filter((c) => String(c?.status || '').toLowerCase() === 'complete' && (c.audio_url || c.audioUrl));
    if (done.length) return { clips: done };
    if (clips.some((c) => String(c?.status || '').toLowerCase() === 'error')) throw err('failed', 'clip error');
    if (Date.now() - t0 > timeoutMs) throw err('timeout');
    await new Promise((res) => setTimeout(res, Math.max(1500, Number(env.SUNO_POLL_MS || 3000))));
  }
};

/* هل الكليب ده فيه كلام؟ metadata.prompt هي الكلمات اللي اتغنت.
   'none' = الحقل مش راجع أصلًا (مش دليل على instrumental)، 'empty' = راجع فاضي = موسيقى. */
export const lyricsState = (clip) => {
  const md = clip?.metadata || {};
  if (md.make_instrumental === true) return 'empty';
  if (!('prompt' in md) || md.prompt == null) return 'none';
  const p = String(md.prompt).trim();
  return p.length ? 'yes' : 'empty';
};
export const instrumentalFlag = (clip) => {
  const v = clip?.metadata?.make_instrumental;
  return v === true ? true : (v === false ? false : null);
};

/* ===== التوليد والتوصيل منفصلين =====
   ١) generateClip: بيدور على حساب شغال ويطلب الأغنية، وبيرجّع بيانات المقطع (id + duration + title)
      من غير ما ينزّل أي صوت.
   ٢) deliverClip: بياخد clip id وينزّل الصوت ويرجّعه mp3. مستقل تمامًا عن الحساب،
      فلو التوليد حصل برّه البوت (مثلًا بـmain بيولّد) البوت يقدر يوصّل بس. */

export const generateClip = async (req, { env = process.env, fetchImpl = fetch, now = Date.now, log = console.log } = {}) => {
  const all = parseAccounts(env);
  if (!all.length) throw err('not-configured');
  /* الترتيب: الأحدث توكنًا الأول. عمر التوكن ساعة، والحساب اللي عدّى عليه أكتر من ساعة
     كان بيوقف الدورة كلها (token-stale) قبل ما الدورة توصل للحساب الشغال.
     بنستبعد القديم من الترتيب، ولو مفيش ولا حساب طازج بنجرّب الكل زي الأول. */
  const HOUR = 3600000;
  const nowMs = now();
  const fresh = all.filter((a) => !a.at || nowMs - a.at <= HOUR);
  const accounts = (fresh.length ? fresh : all).slice().sort((a, b) => (b.at || 0) - (a.at || 0));
  let last = null;
  let authFails = 0; /* كل الحسابات اترفضت بتوكن = مشكلة تجديد مش كريدت */
  let gateFails = 0; /* حسابات تحت بوابة كابتشا — بنعدّيها ونجرّب اللي بعدها */
  let tried = 0;
  for (let i = 0; i < accounts.length; i++) {
    const acc = pickAccount(accounts, now());
    if (!acc) break;
    try {
      const out = await callSuno(acc, req, { env, fetchImpl });
      const w = clipWindow(env);
      const dur = (c) => Number(c?.metadata?.duration ?? c?.duration ?? 0) || 0;
      /* كل مدد الدفعة في اللوج عشان نشوف سونو بيرجّع إيه فعلًا */
      log('[ERIN-SUNO] batch', JSON.stringify({
        n: out.clips.length,
        secs: out.clips.map((c) => Math.round(dur(c))),
        lyr: out.clips.map((c) => lyricsState(c)),
        inst: out.clips.map((c) => instrumentalFlag(c)),
      }));
      const sung = out.clips.filter((c) => lyricsState(c) !== 'empty' && instrumentalFlag(c) !== true);
      if (!sung.length) throw err('instrumental');
      const clip = pickClip(sung, w);
      if (!clip) throw err('no-file');
      markOk(acc.id);
      const sec = Math.round(dur(clip));
      log('[ERIN-SUNO] clip', JSON.stringify({
        acc: acc.id, id: String(clip.id || '').slice(0, 12), sec,
        short: sec > 0 && sec < w.min, lyr: lyricsState(clip), title: String(clip?.title || '').slice(0, 40),
      }));
      return { clip, account: acc.id, sec, short: sec > 0 && sec < w.min, durations: out.clips.map((c) => Math.round(dur(c))) };
    } catch (e) {
      last = e;
      if (e.code === 'unauthorized') { authFails += 1; tried += 1; markExhausted(acc.id, now(), 'auth'); log('[ERIN-SUNO] auth-fail', acc.id); continue; }
      if (e.code === 'no-credits') { tried += 1; markExhausted(acc.id, now(), 'credits'); log('[ERIN-SUNO] no-credits', acc.id); continue; }
      if (e.code === 'captcha') { gateFails += 1; tried += 1; log('[ERIN-SUNO] gate', acc.id); continue; }
      throw e;
    }
  }
  /* كل الحسابات اترفضت بتوكن مش صالح = المشكلة في التجديد مش في الكريدت:
     بنقول للمستخدم «مش متاحة دلوقتي» بدل «خلص الكريدت» اللي بيضلله. */
  if (tried && gateFails === tried) throw err('captcha', 'all ' + gateFails + ' gated');
  if (tried && authFails === tried) throw err('token-stale', 'all ' + authFails + ' auth-fail');
  throw err('all-exhausted', last ? String(last.code || '') : '');
};

/* التنزيل: لو فيه مزوّد تنزيل مخصوص (بفك التشفير من غير كوكيز ولا كريدت) بنستخدمه،
   وإلا بننزل الرابط اللي جاي من سونو نفسه. */
export const deliverClip = async (clip, { env = process.env, fetchImpl = fetch, log = console.log, downloader = null, allowDecrypt = true } = {}) => {
  const dl = downloader || (allowDecrypt ? await import('./suno_audio.js').then((m) => m.downloadClipAudio).catch(() => null) : null);
  if (dl) {
    const out = await dl(clip, { env, fetchImpl });
    const buf = Buffer.isBuffer(out) ? out : out?.buf;
    if (!buf?.length) throw err('download-empty');
    return { buf, via: 'decrypt', info: out?.info || null };
  }
  const url = clip?.audio_url || clip?.audioUrl || clip?.url;
  if (!url) throw err('no-file');
  let r;
  try { r = await fetchImpl(url, { signal: AbortSignal.timeout(60000) }); } catch (e) { throw err('unreachable', String(e?.message || e).slice(0, 50)); }
  if (!r.ok) throw err('download-failed', 'http ' + r.status);
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length < 2048) throw err('download-empty');
  return { buf, via: 'url' };
};

/* المسار الكامل (توليد + توصيل) — اللي الأمر بيستخدمه */
export const generateSuno = async (req, opts = {}) => {
  const { clip, account } = await generateClip(req, opts);
  const { buf, via } = await deliverClip(clip, opts);
  (opts.log || console.log)('[ERIN-SUNO] ok', JSON.stringify({ acc: account, bytes: buf.length, via, sec: Number(clip?.metadata?.duration || 0) }));
  return { buf, clip, account, via };
};

export const _reset = () => { state = {}; save(); };
export const _file = STATE_FILE;
