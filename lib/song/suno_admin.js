/* Endpoint إداري واحد لتحديث مخزون حسابات سونو من غير redeploy.
   POST /suno-accounts بهيدر x-suno-key (سر في Railway env باسم SUNO_ADMIN_KEY).
   بياخد {email, session, device_id} وخلاص: مفيش قراءة ولا أي فعل تاني.
   لو السر مش متظبط أو غلط → 404 بالظبط زي مسار مش موجود. */
import { upsertAccount, listAccounts } from './suno_store.js';
import { generateSuno, lyricsState, instrumentalFlag } from './suno.js';
import { buildSunoRequest } from '../../plugins/ai/song_suno.js';

const KEY = () => String(process.env.SUNO_ADMIN_KEY || '').trim();

const same = (a, b) => {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
};

/* CORS محدود: بنسمح لصفحات railway.com وsuno.com تنادي المسار من المتصفح
   (التوكن بيقرا من صفحة سونو، والسر بيتقرا من صفحة Railway، فمفيش سر بيعدي في أي رسالة). */
const ALLOWED_ORIGINS = new Set(['https://railway.com', 'https://backboard.railway.com', 'https://suno.com', 'https://www.suno.com']);
const corsFor = (req) => {
  const o = String(req.headers.origin || '');
  if (!ALLOWED_ORIGINS.has(o)) return {};
  return {
    'access-control-allow-origin': o,
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': 'content-type, x-suno-key',
    'access-control-max-age': '600',
    vary: 'origin',
  };
};

const json = (res, code, obj, extra = {}) => {
  res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store', ...extra });
  res.end(JSON.stringify(obj));
};

const readBody = (req, limit = 8 * 1024) => new Promise((resolve) => {
  let n = 0;
  const chunks = [];
  req.on('data', (c) => { n += c.length; if (n > limit) { req.destroy(); resolve(''); return; } chunks.push(c); });
  req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
  req.on('error', () => resolve(''));
});

export const sunoAdminRoute = async (req, res) => {
  const cors = corsFor(req);
  if (String(req.method || '').toUpperCase() === 'OPTIONS') {
    res.writeHead(204, { ...cors, 'content-length': '0' });
    return res.end();
  }
  const secret = KEY();
  const given = String(req.headers['x-suno-key'] || '').trim();
  if (!secret || !same(given, secret)) { res.writeHead(404, { 'content-type': 'text/plain', ...cors }); return res.end('not found'); }
  if (String(req.method || '').toUpperCase() !== 'POST') return json(res, 405, { ok: false, error: 'POST only' }, cors);
  const raw = await readBody(req);
  let body = null;
  try { body = JSON.parse(raw || '{}'); } catch { return json(res, 400, { ok: false, error: 'bad json' }, cors); }
  /* {action:'test', text} — تجربة واحدة (كريدت واحد) من غير أي إرسال لدردشة:
     بترجع الكليب id ومدته وأول سطر من الكلمات اللي اتغنت + كل مدد الدفعة. */
  if (String(body?.action || '') === 'test') {
    const text = String(body?.text || '').trim().slice(0, 500);
    const t0 = Date.now();
    try {
      const req = await buildSunoRequest(text, { log: (...a) => console.log('[ERIN-SUNO] test-brief', ...a) });
      const out = await generateSuno(req, {});
      const md = out.clip?.metadata || {};
      const lyrics = typeof md.prompt === 'string' ? md.prompt : '';
      const info = {
        ok: true,
        clip_id: String(out.clip?.id || ''),
        sec: Math.round(Number(md.duration || 0)),
        title: String(out.clip?.title || '').slice(0, 60),
        mode: req.mode,
        brief_title: String(req.title || '').slice(0, 60),
        brief_desc: String(req.description || req.tags || '').slice(0, 200),
        instrumental: instrumentalFlag(out.clip),
        lyrics_state: lyricsState(out.clip),
        lyrics_chars: lyrics.length,
        lyrics_first: lyrics.split(/\n/).map((l) => l.trim()).filter(Boolean)[0]?.slice(0, 80) || '',
        durations: out.durations || [],
        short: !!out.short,
        bytes: out.buf?.length || 0,
        via: out.via,
        ms: Date.now() - t0,
      };
      console.log('[ERIN-SUNO] test-ok', JSON.stringify({ sec: info.sec, lyr: info.lyrics_state, bytes: info.bytes, ms: info.ms }));
      return json(res, 200, info, cors);
    } catch (e) {
      console.log('[ERIN-SUNO] test-fail', String(e?.message || e?.code || e).slice(0, 200));
      return json(res, 500, { ok: false, error: String(e?.code || e?.message || 'error').slice(0, 80) }, cors);
    }
  }

  const r = upsertAccount(body || {});
  if (!r.ok) return json(res, 400, { ok: false, error: r.error }, cors);
  console.log('[ERIN-SUNO] account upserted', JSON.stringify({ id: String(r.id).slice(0, 40), pool: r.count }));
  return json(res, 200, { ok: true, pool: listAccounts().length }, cors);
};
