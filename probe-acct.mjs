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
    case 'textButton': return `[${flat(t.text).trim()} copy=${t.type?.copyText || ''}]`;
    case 'textHashtag': return '#' + flat(t.text);
    case 'textBold': case 'textItalic': case 'textUnderline': case 'textStrike':
    case 'textCode': case 'textMarked': case 'textSub': case 'textSup':
    case 'textUrl': case 'textAnchor': case 'textMath': return flat(t.text);
    default: return '';
  }
};
const show = (m) => {
  console.log(`--- ${m.id} ${new Date(m.date).toISOString()} ${m.isOut ? 'OUT' : 'IN'}`);
  if (m.text) console.log('  TXT:', String(m.text).slice(0, 600).replace(/\n/g, ' / '));
  const rm = m.raw?.richMessage;
  if (rm) {
    const walk = (bs) => { for (const b of bs || []) {
      const k = b._ || '';
      if (k === 'pageBlockParagraph' || k.startsWith('pageBlockHeading')) console.log('  P:', flat(b.text).slice(0, 200));
      else if (k === 'pageBlockTable') { for (const row of b.rows || []) console.log('  ROW:', (row.cells || []).map((x) => flat(x?.text)).join(' | ').slice(0, 200)); }
      else if (k === 'pageBlockBlockquoteBlocks') walk(b.blocks || []);
      else if (k === 'pageBlockButtonRow') { for (const x of b.buttons || []) console.log('  BTN:', flat(x.text).trim()); }
    } };
    walk(rm.blocks);
  }
  const mk = m.raw?.replyMarkup;
  if (mk) for (const row of mk.rows || []) console.log('  KBD:', (row.buttons || []).map((b) => b.text).join(' || '));
};

for (const word of ['Live Traffic']) {
  const before = await c.getHistory(NAME, { limit: 1 });
  const base = Number(before?.[0]?.id || 0);
  await c.sendText(NAME, word);
  await sleep(9000);
  console.log(`\n########## sent: ${word}`);
  const h = await c.getHistory(NAME, { limit: 6 });
  for (const m of h.filter((x) => Number(x.id) > base).reverse()) show(m);
}
await c.destroy();
