import { z } from 'zod';

/* نفس مخطط المكتبة (xo) من meowsab/dist/index.mjs */
const Ue = z.any();
const fe = z.any();
const schema = z.object({
  media: z.union([z.string().url(), z.instanceof(Buffer), z.object({ url: z.string().url() }), z.object({ buffer: z.instanceof(Buffer) })]),
  mediaType: z.enum(['image', 'video']),
  caption: z.string().optional(),
  footer: z.string().optional(),
  buttons: z.array(Ue),
  mentions: z.array(z.string()).optional(),
  newsletter: fe.optional(),
});

const seen = [];
const conn = {
  sendButtonNormal: async (chat, payload, m) => {
    const r = schema.safeParse(payload);
    seen.push({ chat, ok: r.success, err: r.success ? null : JSON.stringify(r.error.issues).slice(0, 300), buttons: (payload.buttons || []).length, mediaType: payload.mediaType, mediaKind: Buffer.isBuffer(payload.media) ? 'buffer' : 'url' });
    if (!r.success) throw new Error('schema ' + JSON.stringify(r.error.issues).slice(0, 120));
    if (Buffer.isBuffer(payload.media) === false && globalThis.__failUrl) throw new Error('media fetch failed');
    return { ok: true };
  },
  sendMessage: async () => ({ ok: true }),
};

const m = { chat: '201044013292@s.whatsapp.net', sender: '', isGroup: false, reply: async (t) => { seen.push({ reply: String(t).slice(0, 60) }); } };

globalThis.__failUrl = true;
const mod = await import('./plugins/tools/raqm.js');
const raqm = mod.default;
await raqm(m, { conn, text: '' });
console.log(JSON.stringify(seen, null, 1));
