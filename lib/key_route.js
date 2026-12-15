/* /setkey — كتابة مفتاح مزوّد على الفوليوم. محمي بتوكن الأدمن (?t= أو الهيدر)،
   ومحدود بأسماء مسموحة، وبيرفض أي قيمة مش شكل مفتاح. مش بيرجّع المفتاح أبداً. */
import { setKey } from './keys.js';

export const installKeyRoute = () => {
  if (globalThis.__keyRoute) return false;
  globalThis.__keyRoute = true;
  global.webRoutes ??= [];
  global.webRoutes.push({
    prefix: '/setkey',
    handler: async (req, res, url) => {
      const send = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
      if (req.method !== 'POST') return send(405, { ok: false, error: 'POST only' });
      const name = String(url.searchParams.get('name') || '');
      let body = '';
      try {
        for await (const chunk of req) { body += chunk; if (body.length > 4000) break; }
      } catch { return send(400, { ok: false, error: 'body read failed' }); }
      const r = setKey(name, body);
      return send(r.ok ? 200 : 400, r);
    }
  });
  return true;
};
