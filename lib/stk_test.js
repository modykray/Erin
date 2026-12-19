/* مسار تشخيص مؤقت (هيتشال في النشرة اللي بعده): بيرسم ستيكر نصي ويرجّعه كصورة
   عشان نتأكد إن الخط العربي موجود جوه الحاوية. محمي بتوكن الأدمن. */
export const installStkTestRoute = () => {
  if (globalThis.__stkTest) return false;
  globalThis.__stkTest = true;
  global.webRoutes ??= [];
  global.webRoutes.push({
    prefix: '/stk-test',
    handler: async (req, res, url) => {
      const tok = String(req.headers['x-erin-token'] || '');
      const want = String(process.env.ERIN_ADMIN_TOKEN || '');
      if (!want || tok !== want) { res.writeHead(403, { 'content-type': 'text/plain' }); return res.end('no'); }
      const text = String(url.searchParams.get('t') || 'إيرين بيحب الحمام').slice(0, 80);
      const bg = String(url.searchParams.get('bg') || '#8ace00');
      try {
        const { renderTextSticker, toSticker } = await import('./brat.js');
        const png = await renderTextSticker(text, { bg, fg: '#000000' });
        const webp = await toSticker(png);
        console.log('[ERIN-STK2] test', JSON.stringify({ bytes: webp.length, len: text.length }));
        res.writeHead(200, { 'content-type': 'image/webp', 'cache-control': 'no-store' });
        return res.end(webp);
      } catch (e) {
        console.log('[ERIN-STK2] test fail', String(e?.message || e).slice(0, 100));
        res.writeHead(500, { 'content-type': 'text/plain' });
        return res.end('err');
      }
    }
  });
  return true;
};
