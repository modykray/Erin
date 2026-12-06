import fs from 'node:fs';
import { TelegramClient } from '@mtcute/node';
import { MemoryStorage } from '@mtcute/core';

const [apiId, apiHash] = fs.readFileSync('/tmp/tglogin/creds.txt', 'utf8').trim().split(':');
const session = fs.readFileSync('/tmp/tglogin/tg_session_mt.txt', 'utf8').trim();
const c = new TelegramClient({ apiId: Number(apiId), apiHash, storage: new MemoryStorage() });
await c.start({ session });
const NAME = 'IPRN_SMMS_panel_bot';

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
const dump = (m) => {
  const out = [];
  const rm = m.raw?.richMessage;
  if (rm) {
    const walk = (bs) => { for (const b of bs || []) {
      const k = b._ || '';
      if (k === 'pageBlockParagraph' || k.startsWith('pageBlockHeading')) out.push('P: ' + flat(b.text));
      else if (k === 'pageBlockTable') { for (const row of b.rows || []) out.push('ROW: ' + (row.cells || []).map((x) => flat(x?.text)).join(' | ')); }
      else if (k === 'pageBlockBlockquoteBlocks') walk(b.blocks || []);
      else if (k === 'pageBlockButtonRow') { for (const x of b.buttons || []) out.push('BTN: ' + flat(x.text).trim() + '  data=' + (x.type?.data ? Buffer.from(Object.values(x.type.data)).toString('utf8') : '')); }
    } };
    walk(rm.blocks);
  }
  if (m.text && !out.length) out.push('TXT: ' + String(m.text).slice(0, 400).replace(/\n/g, ' / '));
  return out;
};

const h = await c.getHistory(NAME, { limit: 3 });
const menu = h[0];
const btns = [];
const rm = menu.raw?.richMessage;
const walk = (bs) => { for (const b of bs || []) {
  const k = b._ || '';
  if (k === 'pageBlockBlockquoteBlocks') walk(b.blocks || []);
  else if (k === 'pageBlockButtonRow') { for (const x of b.buttons || []) btns.push({ label: flat(x.text).trim(), data: x.type?.data ? Buffer.from(Object.values(x.type.data)).toString('utf8') : null }); }
} };
if (rm) walk(rm.blocks);
console.log('menu id', menu.id, 'buttons:', JSON.stringify(btns));

const wa = btns.find((b) => /whatsapp/i.test(b.label));
if (!wa) { console.log('no whatsapp button'); await c.destroy(); process.exit(0); }
await c.getCallbackAnswer({ chatId: NAME, message: menu.id, data: wa.data, timeout: 5000, fireAndForget: true });
await new Promise((r) => setTimeout(r, 15000));
const after = await c.getHistory(NAME, { limit: 3 });
for (const m of after.filter((x) => Number(x.id) > Number(menu.id)).reverse()) {
  console.log(`--- ${m.id} ${new Date(m.date).toISOString()}`);
  for (const line of dump(m).slice(0, 20)) console.log('   ', line.slice(0, 200));
}
await c.destroy();
