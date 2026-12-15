/* مسار تحقق مؤقت (توكن فقط) لموقع xoxostickers من العملية الحية:
   بيجيب صفحة/ملف ويرجّع كود الحالة والنوع والحجم وأول بايتات — بدون أي بيانات مستخدمين. */
const TARGETS = {
  home: 'https://www.xoxostickers.com/ar/',
  cat: 'https://www.xoxostickers.com/ar/cat/anime/',
  search: 'https://www.xoxostickers.com/ar/search/cats',
  api: 'https://api.xoxostickers.com/',
  cdn: 'https://stickers.xoxostickers.com/whatstickers/folders/1005/xoxo-stk-2233907.webp'
};

export const installXoxoTestRoute = () => {
  if (globalThis.__xoxoTest) return false;
  globalThis.__xoxoTest = true;
  global.webRoutes ??= [];
  global.webRoutes.push({
    prefix: '/xoxotest',
    handler: async (req, res, url) => {
      const sendJson = (c, o) => { res.writeHead(c, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
      const name = String(url.searchParams.get('t') || 'home');
      const target = TARGETS[name];
      if (!target) return sendJson(400, { ok: false, error: 'unknown-target', keys: Object.keys(TARGETS) });
      const t0 = Date.now();
      try {
        const ac = new AbortController();
        const to = setTimeout(() => ac.abort(), 20000);
        let r;
        try {
          r = await fetch(target, { headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/138.0 Safari/537.36', 'accept-language': 'ar,en', accept: 'text/html,image/webp,*/*' }, signal: ac.signal });
        } finally { clearTimeout(to); }
        const ct = String(r.headers.get('content-type') || '');
        const buf = Buffer.from(await r.arrayBuffer());
        const out = { ok: r.ok, target: name, status: r.status, type: ct.slice(0, 40), bytes: buf.length, ms: Date.now() - t0, head: buf.slice(0, 120).toString('utf8').replace(/\s+/g, ' ') };
        console.log('[ERIN-XOXO] test', JSON.stringify({ target: name, status: out.status, type: out.type, bytes: out.bytes }));
        return sendJson(200, out);
      } catch (e) {
        console.log('[ERIN-XOXO] fail', name, String(e?.message || e).slice(0, 80));
        return sendJson(502, { ok: false, target: name, error: String(e?.name || '') + ' ' + String(e?.message || e).slice(0, 100), ms: Date.now() - t0 });
      }
    }
  });
  return true;
};
