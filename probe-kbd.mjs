import fs from 'node:fs';
import { TelegramClient } from '@mtcute/node';
import { MemoryStorage } from '@mtcute/core';
const [apiId, apiHash] = fs.readFileSync('/tmp/tglogin/creds.txt', 'utf8').trim().split(':');
const session = fs.readFileSync('/tmp/tglogin/tg_session_mt.txt', 'utf8').trim();
const c = new TelegramClient({ apiId: Number(apiId), apiHash, storage: new MemoryStorage() });
await c.start({ session });
const h = await c.getHistory('IPRN_SMMS_panel_bot', { limit: 6 });
for (const m of h) {
  const rm = m.raw?.replyMarkup;
  if (!rm) continue;
  console.log('msg', m.id, new Date(m.date).toISOString(), rm._);
  for (const row of rm.rows || []) {
    console.log('  ROW:', (row.buttons || []).map((b) => `${b.text}${b.type ? ' [' + JSON.stringify(b.type).slice(0, 80) + ']' : ''}`).join('  ||  '));
  }
}
await c.destroy();
