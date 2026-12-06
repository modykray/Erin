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

const h = await c.getHistory('MEDOOOOOOOTPBOT', { limit: 14 });
for (const m of h) {
  const rm = m.raw?.richMessage;
  const btns = [];
  const walk = (bs) => { for (const b of bs || []) {
    const k = b._ || '';
    if (k === 'pageBlockBlockquoteBlocks') walk(b.blocks || []);
    else if (k === 'pageBlockButtonRow') { for (const x of b.buttons || []) btns.push(`${flat(x.text).trim()}=>${x.type?.data ? Buffer.from(Object.values(x.type.data)).toString('utf8').slice(0, 40) : (x.type?.url || x.type?._)}`); }
    else if (k === 'pageBlockTable') { for (const row of b.rows || []) for (const cell of row.cells || []) { const tx = cell?.text || {}; if (tx._ === 'textButton') btns.push(`CELL ${flat(tx.text).trim()}=>${tx.type?.copyText || tx.type?.data || tx.type?._}`); } }
  } };
  if (rm) walk(rm.blocks);
  console.log('--- id', m.id, new Date(m.date).toISOString(), m.isOut ? 'OUT' : 'IN', 'rich=' + !!rm, 'btnN=' + btns.length);
  if (m.text) console.log('  TXT:', String(m.text).slice(0, 160).replace(/\n/g, ' / '));
  for (const b of btns.slice(0, 12)) console.log('   ', b.slice(0, 90));
}
await c.destroy();
