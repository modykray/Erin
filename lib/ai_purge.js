/* مسار محمي لتنضيف موضوع من ميموري الشخصيات (مثال: «شروق» من سوكونا).
   GET /ai-purge?term=شروق&tag=SUKUNA        → قراءة بس (مفيش أي مسح)
   GET /ai-purge?term=شروق&tag=SUKUNA&go=1   → ينفّذ ويرجّع تقرير باللي اتشال
   الحماية بنفس توكن الإدارة (x-erin-token). */
import { purgeTerm } from './persona_memory.js';

const tokOf = () => String(process.env.ERIN_ADMIN_TOKEN || '').trim();
const authed = (req) => {
  const t = tokOf();
  if (!t) return false;
  const g = String((req.headers && req.headers['x-erin-token']) || '').trim();
  return !!g && g === t;
};

export const installAiPurgeRoute = () => {
  if (globalThis.__aiPurgeRoute) return false;
  globalThis.__aiPurgeRoute = true;
  global.webRoutes ??= [];
  global.webRoutes.push({
    prefix: '/ai-purge',
    handler: (req, res, url) => {
      const send = (c, o) => { res.writeHead(c, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
      if (!authed(req)) return send(404, { ok: false });
      const q = (n) => String((url && url.searchParams.get(n)) || '').trim();
      const term = q('term');
      const tag = q('tag') || null;
      const go = q('go') === '1';
      try {
        const out = purgeTerm({ term, tag, go });
        console.log('[ERIN-AIPURGE]', JSON.stringify({ tag, go, records: out.records, touched: out.recordsTouched, facts: out.factsRemoved, name: out.nameCleared, last: out.lastCleared }));
        return send(200, out);
      } catch (e) { return send(500, { ok: false, error: String(e && e.message || e).slice(0, 120) }); }
    },
  });
  console.log('[ERIN-AIPURGE] route on /ai-purge');
  return true;
};
