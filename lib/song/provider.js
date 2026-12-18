/* مزوّد الأغاني: ACE-Step 1.5 عبر الـHTTP API الرسمي (MIT).
   POST /release_task → {task_id}
   POST /query_result → {status: 0 شغال / 1 تم / 2 فشل, result: JSON string فيه file}
   GET  /v1/audio?path=... → ملف الصوت
   المزوّد قابل للتبديل: أي خدمة بتتكلم نفس البروتوكول بتمشي بمجرد تغيير SONG_API_URL
   (سواء space على HF أو Modal أو سيرفر خاص). لو المتغير فاضي، الأمر بيقول إنه مش متظبط. */

export const config = (env = process.env) => ({
  base: String(env.SONG_API_URL || '').trim().replace(/\/+$/, ''),
  key: String(env.SONG_API_KEY || '').trim(),
  timeoutMs: Math.max(30000, Number(env.SONG_TIMEOUT_MS || 180000)),
  pollMs: Math.max(1000, Number(env.SONG_POLL_MS || 2500)),
});

export const isConfigured = (env = process.env) => !!config(env).base;

const withKey = (headers, key) => {
  const h = { ...headers };
  if (key) h.Authorization = 'Bearer ' + key;
  return h;
};

const err = (code, extra = '') => {
  const e = new Error(code + (extra ? ': ' + extra : ''));
  e.code = code;
  return e;
};

export const submitTask = async (body, { env = process.env, fetchImpl = fetch } = {}) => {
  const c = config(env);
  if (!c.base) throw err('not-configured');
  const payload = { ...body };
  if (c.key) payload.ai_token = c.key;
  let r;
  try {
    r = await fetchImpl(c.base + '/release_task', {
      method: 'POST',
      headers: withKey({ 'Content-Type': 'application/json' }, c.key),
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(30000),
    });
  } catch (e) {
    throw err('unreachable', String(e?.message || e).slice(0, 60));
  }
  if (!r.ok) throw err('submit-failed', 'http ' + r.status);
  const j = await r.json().catch(() => null);
  const d = j?.data;
  const id = d?.task_id || d?.taskId || (typeof d === 'string' ? d : '');
  if (!id) throw err('submit-failed', String(j?.error || 'no task id').slice(0, 60));
  return String(id);
};

export const queryTask = async (id, { env = process.env, fetchImpl = fetch } = {}) => {
  const c = config(env);
  if (!c.base) throw err('not-configured');
  let r;
  try {
    r = await fetchImpl(c.base + '/query_result', {
      method: 'POST',
      headers: withKey({ 'Content-Type': 'application/json' }, c.key),
      body: JSON.stringify({ task_id_list: [id], ai_token: c.key || undefined }),
      signal: AbortSignal.timeout(30000),
    });
  } catch (e) {
    throw err('unreachable', String(e?.message || e).slice(0, 60));
  }
  if (!r.ok) throw err('query-failed', 'http ' + r.status);
  const j = await r.json().catch(() => null);
  const row = Array.isArray(j?.data) ? j.data[0] : j?.data;
  const status = Number(row?.status ?? -1);
  let items = [];
  try {
    const parsed = typeof row?.result === 'string' ? JSON.parse(row.result) : row?.result;
    if (Array.isArray(parsed)) items = parsed;
    else if (parsed && typeof parsed === 'object') items = [parsed];
  } catch { items = []; }
  return { status, items };
};

export const downloadAudio = async (filePath, { env = process.env, fetchImpl = fetch } = {}) => {
  const c = config(env);
  if (!c.base) throw err('not-configured');
  const url = /^https?:/i.test(filePath) ? filePath : c.base + (filePath.startsWith('/') ? filePath : '/' + filePath);
  let r;
  try {
    r = await fetchImpl(url, { headers: withKey({}, c.key), signal: AbortSignal.timeout(60000) });
  } catch (e) {
    throw err('unreachable', String(e?.message || e).slice(0, 60));
  }
  if (!r.ok) throw err('download-failed', 'http ' + r.status);
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length < 2048) throw err('download-empty');
  return buf;
};

/* المسار الكامل: إرسال → استعلام كل pollMs لحد النجاح أو المهلة → تنزيل.
   بيرجع {buf, metas, ms} وبيرمي كود واضح لو حصلت مشكلة (مفيش رد وهمي). */
export const generate = async (body, { env = process.env, fetchImpl = fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = Date.now } = {}) => {
  const c = config(env);
  const t0 = now();
  const id = await submitTask(body, { env, fetchImpl });
  for (;;) {
    const { status, items } = await queryTask(id, { env, fetchImpl });
    if (status === 2) throw err('failed');
    if (status === 1) {
      const item = items.find((x) => x && x.file) || items[0];
      if (!item?.file) throw err('no-file');
      const buf = await downloadAudio(item.file, { env, fetchImpl });
      return { buf, metas: item.metas || {}, ms: now() - t0, taskId: id };
    }
    if (now() - t0 > c.timeoutMs) throw err('timeout');
    await sleep(c.pollMs);
  }
};
