/* اختبارات مزوّد الصور المجاني — من غير أي شبكة: بنستبدل fetch بدالة مزيفة. */
let pass = 0, fail = 0;
const ok = (c, n) => { if (c) { pass++; console.log('PASS', n); } else { fail++; console.log('FAIL', n); } };

const calls = [];
let script = [];
globalThis.fetch = async (url, opts = {}) => {
  calls.push({ url: String(url), method: opts.method || 'GET', body: opts.body ? JSON.parse(opts.body) : null });
  const next = script.shift();
  if (!next) throw new Error('unexpected-fetch ' + url);
  return {
    ok: next.status ? next.status < 400 : true,
    status: next.status || 200,
    text: async () => JSON.stringify(next.json || {}),
    json: async () => next.json || {},
    arrayBuffer: async () => new Uint8Array(next.bytes || 4096).buffer,
  };
};

const H = await import(new URL('../lib/horde.js', import.meta.url).href);

ok(H.isUnsafePrompt('قطة على القمر') === false, 'normal prompt passes the filter');
ok(H.isUnsafePrompt('nude girl') === true, 'english unsafe word is caught');
ok(H.isUnsafePrompt('صورة عريانة') === true, 'arabic unsafe word is caught');

{
  calls.length = 0;
  script = [
    { json: { id: 'job-1', kudos: 6 } },
    { json: { finished: true, faulted: false } },
    { json: { done: true, generations: [{ img: 'https://cdn.test/img.webp', censored: false, model: 'stable_diffusion' }] } },
    { bytes: 9000 },
  ];
  const out = await H.generate('a cat on the moon');
  ok(out.buf.length === 9000 && out.jobId === 'job-1', 'generate returns image bytes');
  const sub = calls.find((c) => c.url.endsWith('/generate/async'));
  ok(sub && sub.method === 'POST', 'job submitted by POST');
  ok(sub.body.params.width === 512 && sub.body.censor_nsfw === true && sub.body.nsfw === false, 'job requests 512px with nsfw censoring on');
  ok(!sub.body.params.source_image, 'text-to-image sends no source image');
}
{
  calls.length = 0;
  script = [
    { json: { id: 'job-2', kudos: 6 } },
    { json: { finished: true } },
    { json: { generations: [{ img: 'https://cdn.test/i2i.webp', censored: false }] } },
    { bytes: 8000 },
  ];
  const out = await H.restyle(H.PROMPTS.cartoon, 'BASE64DATA', { denoise: 0.55 });  /* نص جاهز: بيتخطى التحجيم */
  const sub = calls.find((c) => c.url.endsWith('/generate/async'));
  ok(sub.body.params.source_image === 'BASE64DATA', 'img2img sends the replied image');
  ok(sub.body.params.denoising_strength === 0.55, 'img2img sends the denoise strength');
  ok(/cartoon/.test(sub.body.prompt), 'cartoon prompt is used for the cartoon command');
  ok(out.buf.length === 8000, 'restyle returns image bytes');
}
{
  calls.length = 0;
  script = [];
  let err = null;
  try { await H.generate('nude photo'); } catch (e) { err = e; }
  ok(err?.code === 'UNSAFE' && calls.length === 0, 'unsafe prompt is refused before any request');
}
{
  script = [{ json: { id: 'job-3' } }, { json: { faulted: true } }];
  let err = null;
  try { await H.generate('a tree'); } catch (e) { err = e; }
  ok(/faulted/.test(String(err?.message)), 'faulted job raises instead of returning junk');
}
{
  script = [{ json: { id: 'job-4' } }, { json: { finished: true } }, { json: { generations: [{ img: 'https://cdn.test/x.webp', censored: true }] } }];
  let err = null;
  try { await H.generate('a tree'); } catch (e) { err = e; }
  ok(err?.code === 'CENSORED', 'censored result is refused (fail closed)');
}
{
  script = [{ json: { id: 'job-5' } }, { json: { finished: true } }, { json: { generations: [{ img: 'https://cdn.test/y.webp' }] } }, { bytes: 10 }];
  let err = null;
  try { await H.generate('a tree'); } catch (e) { err = e; }
  ok(/tiny-image/.test(String(err?.message)), 'suspiciously small image is refused');
}
{
  const mods = await import(new URL('../plugins/tools/ai_image.js', import.meta.url).href);
  const hs = mods.default;
  /* .رصاص/.كرتون متوقفين عن القصد (AI Horde مش بيلتزم بالستايل)، فالمتوقع المصدَّر هو .ai بس */
  const names = (hs || []).map((h) => h.command[0]).join(',');
  ok(Array.isArray(hs) && names === 'ai', `commands exported: .ai (${names})`);
  ok((hs || []).every((h) => h.category === 'media'), 'media commands');
}
console.log(`\n${fail === 0 ? 'ALL PASS' : 'FAILURES'} — ${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
