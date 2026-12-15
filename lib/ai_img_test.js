/* مسار اختبار مؤقت (توكن فقط) لأوامر الصور: بيشغّل نفس دالة التوليد ويرجّع الصورة نفسها. */
export const installAiImgTestRoute = () => {
  if (globalThis.__aiImgTest) return false;
  globalThis.__aiImgTest = true;
  global.webRoutes ??= [];
  global.webRoutes.push({
    prefix: '/aiimgtest',
    handler: async (req, res, url) => {
      const sendJson = (c, o) => { res.writeHead(c, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
      const kind = String(url.searchParams.get('kind') || 'ai');
      const prompt = String(url.searchParams.get('prompt') || 'a cat astronaut on the moon, digital art');
      const raw = String(url.searchParams.get('raw') || '') === '1';
      const t0 = Date.now();
      try {
        const { generate, restyle, PROMPTS } = await import('./horde.js');
        let out;
        if (kind === 'ai') out = await generate(PROMPTS.ai(prompt));
        else {
          const fs = await import('fs');
          const src = fs.readFileSync('/app/assets/sample_flower.jpg');
          out = await restyle(kind === 'pencil' ? PROMPTS.pencil : PROMPTS.cartoon, src, { denoise: kind === 'pencil' ? 0.4 : 0.45 });
        }
        console.log('[ERIN-AIIMG] test', JSON.stringify({ kind, bytes: out.buf.length, ms: Date.now() - t0 }));
        if (raw) { res.writeHead(200, { 'content-type': 'image/webp', 'cache-control': 'no-store' }); return res.end(out.buf); }
        return sendJson(200, { ok: true, kind, bytes: out.buf.length, ms: Date.now() - t0 });
      } catch (e) {
        console.log('[ERIN-AIIMG] fail', kind, String(e?.code || e?.message || '').slice(0, 80));
        return sendJson(502, { ok: false, kind, error: String(e?.code || '') + ' ' + String(e?.message || e).slice(0, 100), ms: Date.now() - t0 });
      }
    }
  });
  return true;
};
