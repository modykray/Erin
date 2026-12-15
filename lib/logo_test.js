/* مسار اختبار مؤقت (توكن فقط) لأوامر اللوجو — بيتشال في كوميت الربط. */
export const installLogoTestRoute = () => {
  if (globalThis.__logoTest) return false;
  globalThis.__logoTest = true;
  global.webRoutes ??= [];
  global.webRoutes.push({
    prefix: '/logotest',
    handler: async (req, res, url) => {
      const sendJson = (c, o) => { res.writeHead(c, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
      const style = String(url.searchParams.get('style') || 'نيون');
      const text = String(url.searchParams.get('text') || 'Erin');
      const raw = String(url.searchParams.get('raw') || '') === '1';
      const started = Date.now();
      try {
        const { renderLogo } = await import('./textpro_src.js');
        const out = await renderLogo(style, text);
        console.log('[ERIN-LOGO] test', JSON.stringify({ style, bytes: out.buf.length, ms: Date.now() - started }));
        if (raw) { res.writeHead(200, { 'content-type': out.type, 'cache-control': 'no-store' }); return res.end(out.buf); }
        return sendJson(200, { ok: true, style, bytes: out.buf.length, type: out.type, ms: Date.now() - started });
      } catch (e) {
        console.log('[ERIN-LOGO] test fail', style, String(e?.message || e).slice(0, 80));
        return sendJson(502, { ok: false, style, error: String(e?.code || '') + ' ' + String(e?.message || e).slice(0, 100), ms: Date.now() - started });
      }
    }
  });
  return true;
};
