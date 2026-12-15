/* مسار اختبار محمي لتوليد الصور: بينادي نفس مزوّد .ارسم ويرجّع بيانات وصفية بس
   (كود الحالة، النوع، الحجم) — من غير ما يبعت أي صورة لأي شات ومن غير ما يرجّع الصورة نفسها. */
export const installRasmTestRoute = () => {
  if (globalThis.__rasmTest) return false;
  globalThis.__rasmTest = true;
  global.webRoutes ??= [];
  global.webRoutes.push({
    prefix: '/rastest',
    handler: async (req, res, url) => {
      const send = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
      const q = String(url.searchParams.get('q') || 'a blue cup on a wooden table').slice(0, 200);
      const started = Date.now();
      try {
        const u = 'https://image.pollinations.ai/prompt/' + encodeURIComponent(q) + '?width=512&height=512&seed=11&safe=true';
        const ac = new AbortController();
        const t = setTimeout(() => ac.abort(), 45000);
        let r;
        try { r = await fetch(u, { signal: ac.signal }); } finally { clearTimeout(t); }
        const ctype = String(r.headers.get('content-type') || '');
        const buf = r.ok && ctype.startsWith('image/') ? Buffer.from(await r.arrayBuffer()) : Buffer.alloc(0);
        const out = { ok: r.ok && buf.length > 1000, status: r.status, type: ctype.slice(0, 30), bytes: buf.length, ms: Date.now() - started, retryAfter: Number(r.headers.get('retry-after') || 0) || undefined };
        console.log('[ERIN-RASM] test', JSON.stringify({ status: out.status, type: out.type, bytes: out.bytes, ms: out.ms }));
        return send(out.ok ? 200 : 502, out);
      } catch (e) {
        console.log('[ERIN-RASM] test fail', String(e?.message || e).slice(0, 100));
        return send(500, { ok: false, error: String(e?.name || '') + ' ' + String(e?.message || e).slice(0, 120), ms: Date.now() - started });
      }
    }
  });
  return true;
};
