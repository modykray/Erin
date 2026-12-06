import fs from 'node:fs';
import { TelegramClient } from '@mtcute/node';
import { MemoryStorage } from '@mtcute/core';
const [apiId, apiHash] = fs.readFileSync('/tmp/tglogin/creds.txt', 'utf8').trim().split(':');
const session = fs.readFileSync('/tmp/tglogin/tg_session_mt.txt', 'utf8').trim();
const c = new TelegramClient({ apiId: Number(apiId), apiHash, storage: new MemoryStorage() });
await c.start({ session });
const NAME = 'IPRN_SMMS_panel_bot';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const flat = (t) => {
  if (!t) return '';
  if (typeof t === 'string') return t;
  switch (t._) {
    case 'textPlain': return t.text || '';
    case 'textCustomEmoji': return t.alt || '';
    case 'textConcat': return (t.texts || []).map(flat).join('');
    case 'textButton': return `[BTN ${flat(t.text).trim()}]`;
    case 'textBold': case 'textItalic': case 'textUnderline': case 'textStrike':
    case 'textCode': case 'textMarked': case 'textSub': case 'textSup':
    case 'textUrl': case 'textAnchor': case 'textMath': return flat(t.text);
    default: return '';
  }
};
const btnsOf = (m) => {
  const out = [];
  const walk = (bs) => { for (const b of bs || []) {
    const k = b._ || '';
    if (k === 'pageBlockBlockquoteBlocks') walk(b.blocks || []);
    else if (k === 'pageBlockButtonRow') { for (const x of b.buttons || []) out.push({ label: flat(x.text).trim(), data: x.type?.data ? Buffer.from(Object.values(x.type.data)).toString('utf8') : null }); }
  } };
  const rm = m.raw?.richMessage;
  if (rm) walk(rm.blocks);
  return out;
};
const latest = async () => (await c.getHistory(NAME, { limit: 1 }))[0];
const waitFor = async (pred, ms = 25000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const m = await latest();
    if (m && pred(m)) return m;
    await sleep(2000);
  }
  return latest();
};

const sent = await c.sendText(NAME, '/start');
console.log('sent /start', String(sent.id));
const menu = await waitFor((m) => btnsOf(m).some((b) => /select_plt_/.test(b.data || '')));
console.log('menu', menu.id, JSON.stringify(btnsOf(menu)));

const wa = btnsOf(menu).find((b) => /whatsapp/i.test(b.label));
await c.getCallbackAnswer({ chatId: NAME, message: menu.id, data: wa.data, timeout: 5000, fireAndForget: true });
const cl = await waitFor((m) => btnsOf(m).some((b) => /^country_/.test(b.data || '')));
const cbtns = btnsOf(cl);
console.log('country list', cl.id, JSON.stringify(cbtns.filter((b) => /Egypt|Yemen/.test(b.label))));

const eg = cbtns.find((b) => /Egypt/i.test(b.label));
await c.getCallbackAnswer({ chatId: NAME, message: cl.id, data: eg.data, timeout: 5000, fireAndForget: true });
const card = await waitFor((m) => {
  const rm = m.raw?.richMessage;
  if (!rm) return false;
  let hit = false;
  const walk = (bs) => { for (const b of bs || []) {
    if ((b._ || '') === 'pageBlockTable') { for (const row of b.rows || []) for (const cell of row.cells || []) { const tx = cell?.text || {}; if (tx._ === 'textButton' && /^\+\d{10,15}$/.test(String(tx.type?.copyText || ''))) hit = true; } }
    else if ((b._ || '') === 'pageBlockBlockquoteBlocks') walk(b.blocks || []);
  } };
  walk(rm.blocks);
  return hit;
}, 30000);
console.log('numbers card id', card.id, new Date(card.date).toISOString());
for (const b of btnsOf(card)) console.log('   ', b.label, '|', b.data);
await c.destroy();
