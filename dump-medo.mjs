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
    case 'textHashtag': return '#' + flat(t.text);
    case 'textButton': return `[BTN ${flat(t.text).trim()}]`;
    case 'textBold': case 'textItalic': case 'textUnderline': case 'textStrike':
    case 'textCode': case 'textMarked': case 'textSub': case 'textSup':
    case 'textUrl': case 'textAnchor': case 'textMath': return flat(t.text);
    default: return '';
  }
};
const dump = (rm) => {
  const out = [];
  const walk = (bs) => { for (const b of bs || []) {
    const k = b._ || '';
    if (k === 'pageBlockParagraph' || k.startsWith('pageBlockHeading')) out.push(flat(b.text));
    else if (k === 'pageBlockTable') { for (const row of b.rows || []) out.push((row.cells || []).map((c2) => flat(c2?.text)).join(' | ')); }
    else if (k === 'pageBlockBlockquoteBlocks') walk(b.blocks || []);
    else if (k === 'pageBlockButtonRow') { for (const x of b.buttons || []) out.push('[ROW ' + flat(x.text).trim() + ']'); }
  } };
  walk(rm.blocks);
  return out;
};

const h = await c.getHistory('MEDOOOOOOOTPBOT', { limit: 8 });
for (const m of h) {
  console.log('--- id', m.id, new Date(m.date).toISOString(), m.isOut ? 'OUT' : 'IN');
  if (m.text) console.log('  TXT:', String(m.text).slice(0, 300).replace(/\n/g, ' / '));
  const rm = m.raw?.richMessage;
  if (rm) for (const line of dump(rm).slice(0, 12)) console.log('   ', line.slice(0, 220));
}
await c.destroy();
