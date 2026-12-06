import { z } from 'zod';
const schema = z.object({
  media: z.union([z.string().url(), z.instanceof(Buffer)]), mediaType: z.enum(['image','video']),
  caption: z.string().optional(), footer: z.string().optional(), buttons: z.array(z.any()), mentions: z.array(z.string()).optional(),
});
const adapter = await import('./lib/numbers/adapter.js');
adapter.setAdapter({
  name: 'fake', isReady: () => true,
  listServices: async () => [{ id: 'select_plt_Facebook', label: 'فيسبوك' }],
  listCountries: async () => [{ id: 'country_Yemen_x', label: 'اليمن' }],
  fetchNumbers: async () => ({ numbers: [
    { number: '+967781729791', label: '+967781729791' },
    { number: '+967781729791', label: '+967781729791' },
    { number: '+96777674242', label: '+96777674242' },
    { number: '+967783297111', label: '+967783297111' },
    { number: '+967781910148', label: '+967781910148' },
  ] }),
  confirmCode: async () => ({ code: null }),
});
const out = [];
const conn = { sendButtonNormal: async (c, p) => { const r = schema.safeParse(p); out.push({ ok: r.success, caption: p.caption }); return { ok: true }; }, sendMessage: async (c, b) => out.push({ text: b.text }) };
const m = { chat: '201044013292@s.whatsapp.net', sender: '', isGroup: false, reply: async (t) => out.push({ reply: t }) };
const raqm = (await import('./plugins/tools/raqm.js')).default;
await raqm(m, { conn, text: 'خ س 1' });
await raqm(m, { conn, text: 'خ د 1' });
console.log(JSON.stringify(out, null, 1));
