/* مسار اختبار مؤقت (توكن فقط) لبناء حزمة الملصقات: بيرجّع عددها وأحجامها وعدد إطارات كل واحد،
   وممكن يرجّع الملف نفسه للفحص. بيتشال في كوميت التسليم. */
export const installStkTestRoute = () => {
  if (globalThis.__stkTest) return false;
  globalThis.__stkTest = true;
  global.webRoutes ??= [];
  global.webRoutes.push({
    prefix: '/stkbuild',
    handler: async (req, res, url) => {
      const sendJson = (c, o) => { res.writeHead(c, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
      const term = String(url.searchParams.get('term') || 'ضحك').trim().slice(0, 40);
      const raw = String(url.searchParams.get('raw') || '');
      const idx = Number(url.searchParams.get('i') || 0);
      const t0 = Date.now();
      try {
        const { buildPack, framesOf } = await import('./stickers.js');
        const pack = await buildPack(term);
        const items = [];
        for (const b of pack.buffers) items.push({ bytes: b.length, frames: await framesOf(b) });
        const animated = items.filter((x) => x.frames > 1);
        console.log('[ERIN-STK] test', JSON.stringify({ term, n: items.length, anim: animated.length, ms: Date.now() - t0 }));
        if (raw === '1') {
          const buf = pack.buffers[idx];
          if (!buf) return sendJson(404, { ok: false, error: 'no-item', n: items.length });
          res.writeHead(200, { 'content-type': 'image/webp', 'cache-control': 'no-store' });
          return res.end(buf);
        }
        return sendJson(200, { ok: items.length > 0, term, count: items.length, animated: animated.length, maxBytes: Math.max(0, ...items.map((x) => x.bytes)), items, ms: Date.now() - t0 });
      } catch (e) {
        console.log('[ERIN-STK] test fail', String(e?.message || e).slice(0, 100));
        return sendJson(500, { ok: false, error: String(e?.message || e).slice(0, 120), ms: Date.now() - t0 });
      }
    }
  });
  return true;
};
