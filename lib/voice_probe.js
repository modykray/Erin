/* مسار محمي لتجربة صوت من غير أي إرسال في شات حقيقي:
   GET /voice-probe?tag=DIAA&text=…  → بيولّد نفس مسار fishTts اللي الأمر بيستخدمه
   ويرجّع طول الملف والمدة. مفيش أي رسالة بتطلع لحد. */
import { fishTts } from './voicebot.js';

const tokOf = () => String(process.env.ERIN_ADMIN_TOKEN || '').trim();
const authed = (req) => {
  const t = tokOf();
  if (!t) return false;
  const g = String((req.headers && req.headers['x-erin-token']) || '').trim();
  return !!g && g === t;
};

export const installVoiceProbeRoute = () => {
  if (globalThis.__voiceProbeRoute) return false;
  globalThis.__voiceProbeRoute = true;
  global.webRoutes ??= [];
  global.webRoutes.push({
    prefix: '/voice-probe',
    handler: async (req, res, url) => {
      const send = (c, o) => { res.writeHead(c, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
      if (!authed(req)) return send(404, { ok: false });
      const q = (n) => String((url && url.searchParams.get(n)) || '').trim();
      const tag = (q('tag') || 'DIAA').toUpperCase();
      const text = q('text') || 'أهلاً بيك، أنا ضياء. الصوت ده تجربة سريعة من غير أي رسالة.';
      try {
        const mod = await import('../plugins/ai/char_voices.js');
        const v = (mod.VOICES || []).find((x) => String(x.tag).toUpperCase() === tag);
        if (!v) return send(400, { ok: false, error: 'unknown-tag', tag });
        const voiceId = typeof v.voice === 'function' ? v.voice() : String(v.voice || '');
        const t0 = Date.now();
        const buf = await fishTts(text, voiceId, { format: 'opus' });
        const out = { ok: true, tag, label: v.label, voiceId, bytes: buf.length, ms: Date.now() - t0, chars: text.length };
        console.log('[ERIN-VPROBE]', JSON.stringify({ tag, voiceId: voiceId.slice(0, 8) + '…', bytes: out.bytes, ms: out.ms }));
        return send(200, out);
      } catch (e) {
        return send(500, { ok: false, error: String(e && e.message || e).slice(0, 120) });
      }
    },
  });
  console.log('[ERIN-VPROBE] route on /voice-probe');
  return true;
};
