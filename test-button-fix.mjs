import { z } from 'zod';
const schema = z.object({ media: z.any(), mediaType: z.enum(['image','video']), caption: z.string().optional(), footer: z.string().optional(), buttons: z.array(z.any()), mentions: z.array(z.string()).optional(), newsletter: z.any().optional() });
const log = [];
const conn = {
  sendButtonNormal: async (chat, payload) => { log.push({ n: payload.buttons.length, caption: payload.caption.split('\n')[2], last: payload.buttons.slice(-1)[0].params.id, countries: payload.caption.split('\n').slice(4,14).length }); return { ok:true }; },
  sendMessage: async (c,b) => { log.push({ text:String(b.text||'').slice(0,40) }); return { ok:true }; },
};
const mk = (id) => ({ chat:'x@s.whatsapp.net', sender:'', message:{ buttonsResponseMessage:{ selectedButtonId:id } }, reply: async(t)=>log.push({text:String(t).slice(0,40)}), client: async()=>conn });
const mod = await import('./plugins/tools/raqm.js');
await mod.buttonHook(mk('.رقم_خ س whatsapp_call'));
await mod.buttonHook(mk('.رقم_خ ص'));
console.log(JSON.stringify(log, null, 1));
