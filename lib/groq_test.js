/* /groqtest — إثبات إن مفتاح Groq شغال من سيرفر البوت، من غير أي رسالة في أي شات. */
import { groqChat, listModels, groqReady } from './groq.js';

export const installGroqTestRoute = () => {
  if (globalThis.__groqTest) return false;
  globalThis.__groqTest = true;
  global.webRoutes ??= [];
  global.webRoutes.push({
    prefix: '/groqtest',
    handler: async (req, res, url) => {
      const send = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
      if (!groqReady()) return send(503, { ok: false, error: 'no key' });
      const q = String(url.searchParams.get('q') || 'قل كلمة واحدة: تمام').slice(0, 300);
      const t0 = Date.now();
      try {
        const models = url.searchParams.get('models') === '1' ? await listModels() : undefined;
        const r = await groqChat({ system: 'رد بكلمة أو سطر واحد قصير بالعربي.', user: q, maxTokens: 60, timeout: 25000 });
        console.log('[ERIN-GROQ] test ok model=' + r.model + ' chars=' + r.text.length + ' ms=' + (Date.now() - t0));
        return send(200, { ok: true, model: r.model, reply: r.text.slice(0, 200), ms: Date.now() - t0, models: models ? models.slice(0, 40) : undefined });
      } catch (e) {
        console.log('[ERIN-GROQ] test fail status=' + (e?.status || '?') + ' msg=' + String(e?.message || e).slice(0, 60));
        return send(502, { ok: false, status: e?.status || null, error: String(e?.message || e).slice(0, 120), ms: Date.now() - t0 });
      }
    }
  });
  return true;
};
