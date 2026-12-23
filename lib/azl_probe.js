/* فحص .عزل من غير أي شات: POST /azl-probe
   بياخد ملف صوت صغير من assets، يبعته لخدمة الأرقام زي ما .عزل بيعمل بالحرف،
   ويرجّع الملفات اللي رجعت (نوع/اسم/حجم) + الوقت. مسار محمي بالتوكن. */
import fs from 'node:fs';
import { tgSeparate } from './numbers/sep_client.js';

const SAMPLE = new URL('../assets/gamed.ogg', import.meta.url);

export const installAzlProbeRoute = () => {
  if (globalThis.__azlProbe) return false;
  globalThis.__azlProbe = true;
  global.webRoutes ??= [];
  global.webRoutes.push({
    prefix: '/azl-probe',
    handler: async (req, res, url) => {
      const out = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
      if (String(req.method).toUpperCase() !== 'POST') return out(405, { ok: false, why: 'post-only' });
      let buffer = null;
      try { buffer = fs.readFileSync(SAMPLE); } catch (e) { return out(500, { ok: false, why: 'no-sample ' + String(e?.message || e).slice(0, 60) }); }
      const timeoutMs = Math.min(280000, Math.max(60000, Number(url.searchParams.get('timeout') || 180000)));
      try {
        const r = await tgSeparate({ buffer, filename: 'probe.ogg', mime: 'audio/ogg', timeoutMs });
        const files = (r.files || []).map((f) => ({ type: f.type || '', name: f.name || '', mime: f.mime || '', bytes: f.bytes || 0, error: f.error || null }));
        console.log('[ERIN-AZLPROBE]', JSON.stringify({ ok: !!r.ok, reason: r.reason, tookSec: Math.round((r.tookMs || 0) / 1000), files: files.map((f) => `${f.type}:${Math.round(f.bytes / 1024)}KB${f.error ? '!' + f.error : ''}`) }));
        return out(200, { ok: !!r.ok, reason: r.reason, tookSec: Math.round((r.tookMs || 0) / 1000), files, sampleKb: Math.round(buffer.length / 1024) });
      } catch (e) {
        console.error('[ERIN-ERR] azl-probe', String(e?.message || e).slice(0, 120));
        return out(500, { ok: false, why: String(e?.code || e?.message || e).slice(0, 120) });
      }
    },
  });
  console.log('[ERIN-AZLPROBE] route on /azl-probe');
  return true;
};
