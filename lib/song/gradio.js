/* أدابتر Gradio: بيشتغل مع أي Space/تطبيق Gradio بيقدّم الأغاني، من غير ما نعرف أسماء
   الـendpoints مقدمًا — بنقرا /gradio_api/info ونطابق الباراميترز بالاسم.
   البروتوكول: POST /gradio_api/call/{api} {data:[...]} → {event_id} ثم SSE
   GET /gradio_api/call/{api}/{event_id} لحد event: complete. */

const err = (code, extra = '') => {
  const e = new Error(code + (extra ? ': ' + extra : ''));
  e.code = code;
  return e;
};

const authHeaders = (token) => (token ? { Authorization: 'Bearer ' + token } : {});

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

/* أسماء بديلة لكل حقل من حقولنا */
const FIELD_ALIASES = {
  prompt: ['prompt', 'caption', 'tags', 'style', 'description', 'samplequery', 'desc'],
  lyrics: ['lyrics', 'lyric', 'text'],
  duration: ['duration', 'audioduration', 'length', 'seconds'],
  bpm: ['bpm', 'tempo'],
  language: ['vocallanguage', 'language', 'lang'],
  seed: ['seed'],
  steps: ['inferencesteps', 'steps'],
  format: ['audioformat', 'format'],
  thinking: ['thinking', 'uselm'],
};

const matchField = (paramName) => {
  const n = norm(paramName);
  for (const [field, aliases] of Object.entries(FIELD_ALIASES)) {
    if (aliases.some((a) => n === a || n.endsWith(a) || n.startsWith(a))) return field;
  }
  return null;
};

/* بيرجع {apiName, params:[{name, field}]} لأقرب endpoint بياخد كلمات أو برومبت ويرجّع صوت */
export const discover = async (base, { token = '', fetchImpl = fetch } = {}) => {
  const url = base.replace(/\/+$/, '') + '/gradio_api/info';
  let r;
  try {
    r = await fetchImpl(url, { headers: authHeaders(token), signal: AbortSignal.timeout(15000) });
  } catch (e) {
    throw err('unreachable', String(e?.message || e).slice(0, 60));
  }
  if (!r.ok) throw err('no-gradio', 'http ' + r.status);
  const info = await r.json().catch(() => null);
  const named = info?.named_endpoints || {};
  const entries = Object.entries(named);
  if (!entries.length) throw err('no-gradio', 'no endpoints');
  const scored = [];
  for (const [name, ep] of entries) {
    const params = (ep?.parameters || []).map((p) => ({ name: p?.parameter_name || p?.label || '', field: matchField(p?.parameter_name || p?.label || '') }));
    const hasPrompt = params.some((p) => p.field === 'prompt');
    const hasLyrics = params.some((p) => p.field === 'lyrics');
    if (!hasPrompt && !hasLyrics) continue;
    scored.push({ apiName: name, params, score: (hasLyrics ? 2 : 0) + (hasPrompt ? 2 : 0) + (params.length <= 12 ? 1 : 0) });
  }
  if (!scored.length) throw err('no-gradio', 'no generation endpoint');
  scored.sort((a, b) => b.score - a.score);
  return scored[0];
};

/* بيبني مصفوفة data بترتيب باراميترز الـendpoint: المعروف بيتحط، والباقي default من الوصف */
export const buildData = (params, body = {}) => params.map((p) => {
  switch (p.field) {
    case 'prompt': return body.prompt || body.sample_query || '';
    case 'lyrics': return body.lyrics || '';
    case 'duration': return Number(body.audio_duration || body.duration || 45);
    case 'bpm': return Number(body.bpm || 0) || null;
    case 'language': return body.vocal_language || 'ar';
    case 'format': return body.audio_format || 'mp3';
    case 'thinking': return body.thinking !== false;
    case 'steps': return Number(body.inference_steps || 8);
    case 'seed': return Number.isFinite(Number(body.seed)) && Number(body.seed) >= 0 ? Number(body.seed) : Math.floor(Math.random() * 999999);
    default: return null;
  }
});

const parseSse = (text) => {
  const out = [];
  for (const block of String(text || '').split(/\n\n/)) {
    const lines = block.split('\n');
    const ev = (lines.find((l) => l.startsWith('event:')) || '').slice(6).trim();
    const dataLines = lines.filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim());
    if (!ev) continue;
    let payload = null;
    if (dataLines.length) { try { payload = JSON.parse(dataLines.join('\n')); } catch { payload = dataLines.join('\n'); } }
    out.push({ event: ev, data: payload });
  }
  return out;
};

/* بيرجع أول رابط/مسار ملف صوتي في نتيجة Gradio */
export const findAudio = (value, depth = 0) => {
  if (!value || depth > 6) return null;
  if (Array.isArray(value)) {
    for (const v of value) { const hit = findAudio(v, depth + 1); if (hit) return hit; }
    return null;
  }
  if (typeof value === 'object') {
    const name = String(value.orig_name || value.name || value.path || value.url || '');
    if (/\.(mp3|wav|flac|ogg|opus|m4a)(\?|$)/i.test(name) || (value.url && /\/file=|\/v1\/audio/.test(String(value.url)))) {
      return value.url || value.path || name;
    }
    for (const k of ['audio', 'data', 'files', 'output', 'result']) {
      if (k in value) { const hit = findAudio(value[k], depth + 1); if (hit) return hit; }
    }
    for (const v of Object.values(value)) { const hit = findAudio(v, depth + 1); if (hit) return hit; }
  }
  return null;
};

const absUrl = (base, p) => (/^https?:/i.test(p) ? p : base.replace(/\/+$/, '') + (String(p).startsWith('/') ? p : '/' + p));

export const call = async (base, apiName, data, { token = '', fetchImpl = fetch, timeoutMs = 180000 } = {}) => {
  const b = base.replace(/\/+$/, '');
  /* Gradio بيسمي الـendpoint بـ/generate_music في info، والنداء بيبقى /call/generate_music */
  const apiPath = String(apiName).replace(/^\/+/, '');
  let r;
  try {
    r = await fetchImpl(`${b}/gradio_api/call/${apiPath}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
      body: JSON.stringify({ data }),
      signal: AbortSignal.timeout(30000),
    });
  } catch (e) {
    throw err('unreachable', String(e?.message || e).slice(0, 60));
  }
  if (!r.ok) throw err('submit-failed', 'http ' + r.status);
  const j = await r.json().catch(() => null);
  const eventId = j?.event_id;
  if (!eventId) throw err('submit-failed', 'no event id');
  let stream;
  try {
    stream = await fetchImpl(`${b}/gradio_api/call/${apiPath}/${eventId}`, {
      headers: authHeaders(token),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e) {
    throw err('timeout', String(e?.message || e).slice(0, 40));
  }
  if (!stream.ok) throw err('query-failed', 'http ' + stream.status);
  const events = parseSse(await stream.text());
  const complete = events.find((e) => e.event === 'complete');
  const failed = events.find((e) => e.event === 'error');
  if (failed) {
    const msg = String(failed.data || '');
    /* كوتة الـGPU بتاعة المساحة بتظهر كخطأ: نترجمها لرسالة مفهومة بدل "فشل" */
    if (/quota|gpu|exceed|limit|too many/i.test(msg)) throw err('quota', msg.slice(0, 80));
    throw err('failed', msg.slice(0, 80));
  }
  if (!complete) throw err('timeout');
  const file = findAudio(complete.data);
  if (!file) throw err('no-file');
  return absUrl(b, file);
};

/* بصمة مختصرة للكلمات: بنسجل الطول وهاش ٨ حروف بس — مش بنكتب كلمات المستخدم في اللوج */
const sha8 = async (v) => {
  try {
    const { createHash } = await import('node:crypto');
    return createHash('sha256').update(String(v || '')).digest('hex').slice(0, 8);
  } catch { return '-'; }
};

export const generateGradio = async (body, { env = process.env, fetchImpl = fetch, now = Date.now, token = '', log = console.log } = {}) => {
  const base = String(env.SONG_API_URL || '').trim().replace(/\/+$/, '');
  if (!base) throw err('not-configured');
  const tk = token || String(env.HF_TOKEN || env.SONG_API_KEY || '');
  const t0 = now();
  const ep = await discover(base, { token: tk, fetchImpl });
  const data = buildData(ep.params, body);
  /* اللوج ده بيقول بالظبط إيه اللي اتبعت: الوصف، طول الكلمات وهاشها، المدة، والـseed */
  log('[ERIN-MAKE] payload', JSON.stringify({
    api: ep.apiName,
    fields: ep.params.map((p) => p.field || '?').join(','),
    captionLen: String(data[0] || '').length,
    lyricsLen: String(data[1] || '').length,
    lyricsSha: await sha8(data[1]),
    duration: data[2],
    seed: data[3],
    lang: data[4],
  }));
  const t1 = now();
  const fileUrl = await call(base, ep.apiName, data, { token: tk, fetchImpl, timeoutMs: Math.max(30000, Number(env.SONG_TIMEOUT_MS || 180000)) });
  let r;
  try {
    r = await fetchImpl(fileUrl, { headers: authHeaders(tk), signal: AbortSignal.timeout(60000) });
  } catch (e) {
    throw err('unreachable', String(e?.message || e).slice(0, 60));
  }
  if (!r.ok) throw err('download-failed', 'http ' + r.status);
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length < 2048) throw err('download-empty');
  /* الملف اللي رجع فعلًا: المسار والهاش — عشان نعرف لو اتنين نداءات رجّعوا نفس الملف */
  log('[ERIN-MAKE] result', JSON.stringify({ file: String(fileUrl).slice(-60), bytes: buf.length, sha: await sha8(buf.toString('base64')), ms: now() - t1 }));
  return { buf, metas: {}, ms: now() - t0, apiName: ep.apiName, fileUrl };
};
