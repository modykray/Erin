import fs from 'node:fs';
import { TelegramClient } from '@mtcute/node';
import { MemoryStorage } from '@mtcute/core';
const [apiId, apiHash] = fs.readFileSync('/tmp/tglogin/creds.txt', 'utf8').trim().split(':');
const session = fs.readFileSync('/tmp/tglogin/tg_session_mt.txt', 'utf8').trim();
const c = new TelegramClient({ apiId: Number(apiId), apiHash, storage: new MemoryStorage() });
await c.start({ session });
const flat = (t) => {
  if (!t) return '';
  if (typeof t === 'string') return t;
  switch (t._) {
    case 'textPlain': return t.text || '';
    case 'textCustomEmoji': return t.alt || '';
    case 'textConcat': return (t.texts || []).map(flat).join('');
    case 'textButton': return `[${flat(t.text).trim()} copy=${t.type?.copyText || ''}]`;
    case 'textBold': case 'textItalic': case 'textUnderline': case 'textStrike':
    case 'textCode': case 'textMarked': case 'textSub': case 'textSup':
    case 'textUrl': case 'textAnchor': case 'textMath': return flat(t.text);
    default: return '';
  }
};
const h = await c.getHistory('IPRN_SMMS_panel_bot', { limit: 1 });
const m = h[0];
console.log('msg', m.id, new Date(m.date).toISOString());
const walk = (bs) => { for (const b of bs || []) {
  const k = b._ || '';
  if (k === 'pageBlockParagraph' || k.startsWith('pageBlockHeading')) console.log('P:', flat(b.text).slice(0, 200));
  else if (k === 'pageBlockTable') { for (const row of b.rows || []) console.log('ROW:', (row.cells || []).map((x) => flat(x?.text)).join(' | ').slice(0, 200)); }
  else if (k === 'pageBlockBlockquoteBlocks') walk(b.blocks || []);
  else if (k === 'pageBlockButtonRow') { for (const x of b.buttons || []) console.log('BTN:', flat(x.text).trim()); }
} };
walk(m.raw?.richMessage?.blocks);
await c.destroy();
