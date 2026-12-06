import { z } from 'zod';
const schema = z.object({
  media: z.union([z.string().url(), z.instanceof(Buffer), z.object({ url: z.string().url() }), z.object({ buffer: z.instanceof(Buffer) })]),
  mediaType: z.enum(['image', 'video']),
  caption: z.string().optional(), footer: z.string().optional(),
  buttons: z.array(z.any()), mentions: z.array(z.string()).optional(), newsletter: z.any().optional(),
});
const log = [];
const conn = {
  sendButtonNormal: async (chat, payload) => {
    const r = schema.safeParse(payload);
    log.push({ step: 'card', ok: r.success, buttons: payload.buttons.map(b => b.params.id), caption: (payload.caption || '').split('\n')[0].slice(0, 40) });
    if (!r.success) throw new Error('schema ' + JSON.stringify(r.error.issues).slice(0, 150));
    return { ok: true };
  },
  sendMessage: async (chat, body) => { log.push({ step: 'text', text: String(body.text || '').slice(0, 50) }); return { ok: true }; },
};
const mkM = () => ({ chat: '201044013292@s.whatsapp.net', sender: '', isGroup: false, reply: async (t) => log.push({ step: 'reply', text: String(t).slice(0, 60) }) });

const mod = await import('./plugins/tools/raqm.js');
const raqm = mod.default;

await raqm(mkM(), { conn, text: '' });
await raqm(mkM(), { conn, text: 'خ س 1' });
await raqm(mkM(), { conn, text: 'خ د 1' });
await raqm(mkM(), { conn, text: 'خ ك' });
console.log(JSON.stringify(log, null, 1));
