/* مسار اختبار مؤقت (توكن فقط): بينفّذ buildNewPack كذا مرة على نفس الكلمة وبيرجّع
   عدد الملصقات والهاشات لكل مرة (بدون أي نص بحث في الرد). بيتشال بعد التحقق. */
export const installStkRunTestRoute = () => {
  if (globalThis.__stkRunTest) return false;
  globalThis.__stkRunTest = true;
  global.webRoutes ??= [];
  global.webRoutes.push({
    prefix: '/stkrun',
    handler: async (req, res, url) => {
      const sendJson = (c, o) => { res.writeHead(c, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
      const term = String(url.searchParams.get('term') || 'cats').slice(0, 40);
      const times = Math.max(1, Math.min(3, Number(url.searchParams.get('n') || 2)));
      try {
        const { buildNewPack } = await import('./stickers.js');
        const { stats } = await import('./stk_history.js');
        const runs = [];
        for (let i = 0; i < times; i++) {
          const p = await buildNewPack(term, {});
          runs.push({ n: p.buffers.length, anim: p.anim.length, exhausted: !!p.exhausted, hashes: p.hashes, bytes: p.buffers.map((b) => b.length) });
        }
        const overlaps = [];
        for (let i = 1; i < runs.length; i++) overlaps.push(runs[i].hashes.filter((h) => runs[i - 1].hashes.includes(h)).length);
        console.log('[ERIN-STK] run-test', JSON.stringify({ runs: runs.map((r) => r.n), exhausted: runs.map((r) => r.exhausted), overlaps }));
        return sendJson(200, { ok: true, runs, overlaps, history: stats() });
      } catch (e) {
        return sendJson(500, { ok: false, error: String(e?.message || e).slice(0, 140) });
      }
    }
  });
  return true;
};
