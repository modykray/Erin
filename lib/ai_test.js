/* مسار اختبار محمي للذكاء الاصطناعي: بينادي نفس دالة الأمر وبيرجّع الرد كنص،
   عشان نقدر نثبت إن الرد حقيقي من غير ما نبعت رسالة في أي شات. */
export const installAiTestRoute = ({ ask } = {}) => {
  if (globalThis.__aiTest) return false;
  globalThis.__aiTest = true;
  global.webRoutes ??= [];
  global.webRoutes.push({
    prefix: '/gtest',
    handler: async (req, res, url) => {
      const send = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
      const text = String(url.searchParams.get('text') || '').trim();
      const chat = String(url.searchParams.get('chat') || 'test-chat').slice(0, 60);
      if (!text) return send(400, { ok: false, error: 'text required' });
      try {
        const r = await ask(chat, text);
        console.log('[ERIN-GPT] test ok', JSON.stringify({ via: r?.via, ms: r?.ms, chars: (r?.text || '').length }));
        return send(200, { ok: true, reply: r?.text || '', via: r?.via || '?', ms: r?.ms || 0 });
      } catch (e) {
        console.log('[ERIN-GPT] test fail', String(e?.message || e).slice(0, 120));
        return send(500, { ok: false, error: String(e?.message || e).slice(0, 160) });
      }
    }
  });
  return true;
};

