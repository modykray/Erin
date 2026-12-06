import fs from 'node:fs';
import { TelegramClient } from '@mtcute/node';
import { MemoryStorage } from '@mtcute/core';
const [apiId, apiHash] = fs.readFileSync('/tmp/tglogin/creds.txt', 'utf8').trim().split(':');
const session = fs.readFileSync('/tmp/tglogin/tg_session_mt.txt', 'utf8').trim();
const c = new TelegramClient({ apiId: Number(apiId), apiHash, storage: new MemoryStorage() });
await c.start({ session });
const NAME = 'IPRN_SMMS_panel_bot';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const markup = (m) => {
  const rm = m.raw?.replyMarkup;
  if (!rm) return null;
  const out = [];
  const walk = (rows) => { for (const row of rows || []) { const line = [];
    for (const b of row) { line.push(`${b.text}${b.data ? ' => ' + Buffer.from(Object.values(b.data)).toString('utf8') : (b.url ? ' => ' + b.url : '')}`); }
    out.push(line.join('  ||  ')); } };
  if (rm._ === 'replyInlineMarkup' || rm.buttons) walk(rm.buttons);
  return out.length ? out : [JSON.stringify(rm).slice(0, 300)];
};

const before = await c.getHistory(NAME, { limit: 1 });
const base = Number(before?.[0]?.id || 0);
await c.sendText(NAME, '/start');
await sleep(12000);
const h = await c.getHistory(NAME, { limit: 8 });
for (const m of h.filter((x) => Number(x.id) > base).reverse()) {
  console.log(`--- ${m.id} ${new Date(m.date).toISOString()} ${m.isOut ? 'OUT' : 'IN'}`);
  if (m.text) console.log('  TXT:', String(m.text).slice(0, 300).replace(/\n/g, ' / '));
  const mk = markup(m);
  if (mk) for (const line of mk) console.log('  KBD:', line.slice(0, 300));
  const rich = m.raw?.richMessage;
  if (rich) {
    const walk = (bs) => { for (const b of bs || []) {
      const k = b._ || '';
      if (k === 'pageBlockParagraph' || k.startsWith('pageBlockHeading')) console.log('  P:', String(b.text?.text || '').slice(0, 120));
      else if (k === 'pageBlockButtonRow') { for (const x of b.buttons || []) console.log('  RICHBTN:', (x.text?.text || '').trim()); }
      else if (k === 'pageBlockBlockquoteBlocks') walk(b.blocks || []);
    } };
    walk(rich.blocks);
  }
}
await c.destroy();
