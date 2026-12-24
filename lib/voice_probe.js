/* مسار محمي لتجربة صوت من غير أي إرسال في شات حقيقي:
   GET /voice-probe?tag=DIAA&text=…  → بيولّد نفس مسار fishTts اللي الأمر بيستخدمه
   ويرجّع طول الملف والمدة. مفيش أي رسالة بتطلع لحد. */
import { fishTts, speakChain, answerText } from './voicebot.js';
import { cannedFor } from './owner_facts.js';
import { isYlehwiOn, applyYlehwi, setYlehwi, toggleYlehwi } from './islam_switch.js';

const tokOf = () => String(process.env.ERIN_ADMIN_TOKEN || '').trim();
const authed = (req) => {
  const t = tokOf();
  if (!t) return false;
  const g = String((req.headers && req.headers['x-erin-token']) || '').trim();
  return !!g && g === t;
};

/* GET /voice-reply?tag=SUKUNA&text=…[&from=<jid>] — نص الرد الحقيقي بنفس البرومبت
   اللي الأمر بيستخدمه (بيرسونا + جنس + ميموري الشخصية)، من غير TTS ومن غير أي إرسال.
   الغرض: نراجع نص الرد في اختبار من غير ما نبعت في شات حد. */
const installVoiceReplyRoute = () => {
  if (globalThis.__voiceReplyRoute) return false;
  globalThis.__voiceReplyRoute = true;
  global.webRoutes.push({
    prefix: '/voice-reply',
    handler: async (req, res, url) => {
      const send = (c, o) => { res.writeHead(c, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
      if (!authed(req)) return send(404, { ok: false });
      const q = (n) => String((url && url.searchParams.get(n)) || '').trim();
      const tag = (q('tag') || 'SUKUNA').toUpperCase();
      const text = q('text');
      const from = q('from') || (String(process.env.ERIN_MAIN_NUMBER || '201554302724').replace(/\D/g, '') + '@s.whatsapp.net');
      if (!text) return send(400, { ok: false, error: 'text-required' });
      try {
        const mod = await import('../plugins/ai/char_voices.js');
        const v = (mod.VOICES || []).find((x) => String(x.tag).toUpperCase() === tag);
        if (!v) return send(400, { ok: false, error: 'unknown-tag', tag });
        /* owner=0 بيحاكي أي حد تاني (مش إيرين) — عشان نجرّب رد «مين مطورك» من غير رقمه */
        const asOwner = q('owner') !== '0';
        let sys = mod.systemFor(v, { fromOwner: asOwner });
        let memUsed = false;
        try {
          const g = await import('./gender.js');
          const mem = await import('./persona_memory.js');
          const ids = g.idsFromMessage({ sender: from, key: { remoteJid: from } });
          const withMem = mem.withMemory(g.withGender(sys, ids), tag, from, from);
          memUsed = withMem !== sys;
          sys = withMem;
        } catch (e) { /* لو الميموري وقعت بنكمل بالبرومبت الأساسي */ }
        const t0 = Date.now();
        const canned = cannedFor(text, { fromOwner: asOwner });
        let answer = canned || await answerText(sys, text, { priority: true });
        /* نفس مسار الأمر: صوت اسلام + سويتش .s (الرد الجاهز بيفضل حرفي) */
        if (!canned && tag === 'ISLAM' && isYlehwiOn()) answer = applyYlehwi(answer);
        const out = { ok: true, tag, asOwner, text, canned: !!canned, answer: String(answer || ''), hasShorouk: /شروق/.test(String(answer || '')), chars: String(answer || '').length, memUsed, ms: Date.now() - t0 };
        console.log('[ERIN-VREPLY]', JSON.stringify({ tag, chars: out.chars, shorouk: out.hasShorouk }));
        return send(200, out);
      } catch (e) {
        return send(500, { ok: false, error: String(e && e.message || e).slice(0, 140) });
      }
    },
  });
  console.log('[ERIN-VREPLY] route on /voice-reply');
  return true;
};

export const installVoiceProbeRoute = () => {
  installVoiceReplyRoute();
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
        /* chain=1: نفس المسار الحقيقي اللي الأمر بيستخدمه (speakChain: تقسيم + مهلة + محاولات)
           بدل النداء الخام. بيرجّع نفس البايتات من غير أي إرسال في أي شات. */
        const useChain = /^(1|true|yes)$/i.test(q('chain')) || /^(1|true|yes)$/i.test(q('sim'));
        let buf, via;
        if (/^(1|true|yes)$/i.test(q('sim'))) {
          /* sim=1: صوت وهمي بياخد المهلة كلها ويرفض — بيثبت سقف الصمت من غير ما نلمس فيش
             ومن غير أي إرسال. المفروض يرجع فشل بعد ~١٦ ثانية، مش ٣٢. */
          const fake = async (_t, _v, o = {}) => {
            const w = Math.max(1000, Number(o.timeoutMs || 16000));
            await new Promise((r) => setTimeout(r, w));
            const e = new Error('The operation was aborted due to timeout');
            e.name = 'TimeoutError';
            throw e;
          };
          const tSim = Date.now();
          const gotSim = await speakChain('sim-' + Date.now(), voiceId, (k, ...a) => console.log(k, ...a), { tts: fake });
          return send(gotSim?.buf?.length ? 500 : 502, { ok: false, error: 'sim-timeout', tag, simMs: Date.now() - tSim, produced: !!gotSim?.buf?.length });
        }
        if (useChain) {
          const got = await speakChain(text, voiceId, (k, ...a) => console.log(k, ...a));
          if (!got?.buf?.length) return send(502, { ok: false, error: 'chain-null', tag });
          buf = got.buf; via = got.via;
        } else {
          buf = await fishTts(text, voiceId, { format: 'opus' }); via = 'fish-raw';
        }
        const out = { ok: true, tag, label: v.label, voiceId, via, bytes: buf.length, ms: Date.now() - t0, chars: text.length };
        console.log('[ERIN-VPROBE]', JSON.stringify({ tag, voiceId: voiceId.slice(0, 8) + '…', bytes: out.bytes, ms: out.ms }));
        return send(200, out);
      } catch (e) {
        return send(500, { ok: false, error: String(e && e.message || e).slice(0, 120) });
      }
    },
  });
  /* /islam-switch?on=1|0|toggle — للمراجعة من غير رسالة واتساب */
  global.webRoutes.push({
    prefix: '/islam-switch',
    handler: async (req, res, url) => {
      const send = (c, o) => { res.writeHead(c, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
      if (!authed(req)) return send(404, { ok: false });
      const want = String((url && url.searchParams.get('on')) || '').trim();
      let on;
      if (want === '1') on = setYlehwi(true);
      else if (want === '0') on = setYlehwi(false);
      else on = toggleYlehwi();
      console.log('[ERIN-ISLAM-SW]', JSON.stringify({ on, via: 'route' }));
      return send(200, { ok: true, on });
    },
  });
  console.log('[ERIN-VPROBE] route on /voice-probe');
  return true;
};
