import { z } from 'zod';
const schema = z.object({ media: z.any(), mediaType: z.enum(['image','video']), caption: z.string().optional(), footer: z.string().optional(), buttons: z.array(z.any()), mentions: z.array(z.string()).optional(), newsletter: z.any().optional() });
const log = [];
const conn = {
  sendButtonNormal: async (chat, payload) => { log.push({ step:'card', n: payload.buttons.length, ids: payload.buttons.map(b=>b.params.id).slice(-3), caption:(payload.caption||'').split('\n')[2] }); return { ok:true }; },
  sendMessage: async (chat, body) => { log.push({ step:'text', text:String(body.text||'').slice(0,40) }); return { ok:true }; },
};
const mk = (id) => ({ chat:'x@s.whatsapp.net', sender:'', message:{ buttonsResponseMessage:{ selectedButtonId:id } }, reply: async(t)=>log.push({step:'reply',text:String(t).slice(0,40)}), client: async()=>conn });
const mod = await import('./plugins/tools/raqm.js');
const r1 = await mod.buttonHook(mk('.رقم_خ س whatsapp_call'));
const r2 = await mod.buttonHook(mk('.رقم_خ ص'));
console.log(JSON.stringify({ r1, r2, log }, null, 1));
