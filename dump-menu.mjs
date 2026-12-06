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
for (const name of ['IPRN_SMMS_panel_bot', 'MEDOOOOOOOTPBOT']) {
  const h = await c.getHistory(name, { limit: 4 });
  const menu = h.find((m) => m.raw?.richMessage) || h[0];
  console.log('#####', name, 'msg', menu.id);
  const rm = menu.raw?.richMessage;
  const walk = (bs, d = 0) => { for (const b of bs || []) {
    const k = b._ || '';
    if (k === 'pageBlockParagraph' || k.startsWith('pageBlockHeading')) console.log('  '.repeat(d) + 'P:', flat(b.text).slice(0, 300).replace(/\n/g, ' / '));
    else if (k === 'pageBlockTable') { for (const row of b.rows || []) console.log('  '.repeat(d) + 'ROW:', (row.cells || []).map((x) => flat(x?.text)).join(' | ').slice(0, 200)); }
    else if (k === 'pageBlockBlockquoteBlocks') walk(b.blocks || [], d + 1);
    else if (k === 'pageBlockButtonRow') { for (const x of b.buttons || []) console.log('  '.repeat(d) + 'BTN:', flat(x.text).trim(), '|', x.type?.data ? Buffer.from(Object.values(x.type.data)).toString('utf8') : (x.type?.url || '')); }
    else if (k === 'pageBlockPhoto' || k === 'pageBlockVideo') console.log('  '.repeat(d) + k);
    else console.log('  '.repeat(d) + 'OTHER', k);
  } };
  if (rm) walk(rm.blocks); else console.log('  TXT:', String(menu.text || '').slice(0, 300));
}
await c.destroy();
