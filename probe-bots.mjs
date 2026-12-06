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
const dump = (m) => {
  const out = [];
  const rm = m.raw?.richMessage;
  if (rm) {
    const walk = (bs) => { for (const b of bs || []) {
      const k = b._ || '';
      if (k === 'pageBlockParagraph' || k.startsWith('pageBlockHeading')) out.push('P: ' + flat(b.text));
      else if (k === 'pageBlockTable') { for (const row of b.rows || []) out.push('ROW: ' + (row.cells || []).map((x) => flat(x?.text)).join(' | ')); }
      else if (k === 'pageBlockBlockquoteBlocks') walk(b.blocks || []);
      else if (k === 'pageBlockButtonRow') { for (const x of b.buttons || []) out.push('BTN: ' + flat(x.text).trim()); }
    } };
    walk(rm.blocks);
  }
  if (m.text && !out.length) out.push('TXT: ' + String(m.text).slice(0, 400).replace(/\n/g, ' / '));
  return out;
};

const probe = async (name) => {
  console.log(`\n########## ${name}`);
  try {
    const before = await c.getHistory(name, { limit: 1 });
    const base = Number(before?.[0]?.id || 0);
    const sent = await c.sendText(name, '/start');
    console.log('sent /start id', String(sent.id));
    await new Promise((r) => setTimeout(r, 22000));
    const h = await c.getHistory(name, { limit: 8 });
    for (const m of h.filter((x) => Number(x.id) > base).reverse()) {
      console.log(`--- ${m.id} ${new Date(m.date).toISOString()} ${m.isOut ? 'OUT' : 'IN'}`);
      for (const line of dump(m).slice(0, 16)) console.log('   ', line.slice(0, 200));
    }
  } catch (e) { console.log('ERR', name, e.message); }
};

await probe('IPRN_SMMS_panel_bot');
await probe('MEDOOOOOOOTPBOT');
await c.destroy();
