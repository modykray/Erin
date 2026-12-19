/* نداء مباشر على السبيس مع طباعة أحداث SSE الخام (تشخيص بس). */
import fs from 'node:fs';
import crypto from 'node:crypto';
const base = 'https://eemadd-trap-and-rap-acestep.hf.space';
const dur = Number(process.argv[2] || 30);
const mode = String(process.argv[3] || 'both'); /* both | caption */
const LYR = 'قلبي تعبان والليل طويل\nبمشي في الشارع لوحدي\nبحلم بيوم أحسن\nوالشمس تطلع عليّا';
const CAP = 'arabic trap, sad piano, slow tempo, male vocals';
const data = mode === 'caption' ? [CAP, '', dur, 42, 'ar'] : [CAP, LYR, dur, 42, 'ar'];
const t0 = Date.now();
const out = { dur, mode };
try {
  const r = await fetch(base + '/gradio_api/call/generate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ data }), signal: AbortSignal.timeout(60000) });
  out.submitStatus = r.status;
  const j = await r.json().catch(() => null);
  out.eventId = j?.event_id || null;
  if (!out.eventId) { out.submitBody = JSON.stringify(j).slice(0, 300); throw new Error('no-event-id'); }
  const s = await fetch(base + '/gradio_api/call/generate/' + out.eventId, { signal: AbortSignal.timeout(240000) });
  out.streamStatus = s.status;
  const txt = await s.text();
  out.raw = txt.slice(0, 1200);
  const m = txt.match(/data:\s*(\[.*\]|\{.*\})/g) || [];
  out.events = m.length;
  const fileM = txt.match(/"url":"([^"]+)"/);
  if (fileM) {
    const u = fileM[1];
    const f = await fetch(u, { signal: AbortSignal.timeout(120000) });
    const buf = Buffer.from(await f.arrayBuffer());
    fs.writeFileSync('/downloads/make-test-' + dur + '.bin', buf);
    out.bytes = buf.length;
    out.sha256 = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);
  }
} catch (e) { out.err = String(e?.message || e).slice(0, 120); }
out.ms = Date.now() - t0;
console.log(JSON.stringify(out));
