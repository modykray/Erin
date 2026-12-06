import fs from 'node:fs';
import { TelegramClient } from '@mtcute/node';
import { MemoryStorage } from '@mtcute/core';

const [apiId, apiHash] = fs.readFileSync('/tmp/tglogin/creds.txt', 'utf8').trim().split(':');
const session = fs.readFileSync('/tmp/tglogin/tg_session_mt.txt', 'utf8').trim();
const c = new TelegramClient({ apiId: Number(apiId), apiHash, storage: new MemoryStorage() });
await c.start({ session });
const h = await c.getHistory('IPRN_OTP_1', { limit: 2 });
const rm = h[0].raw.richMessage;
console.log('keys', Object.keys(rm));
console.log(JSON.stringify(rm, (k, v) => (typeof v === 'bigint' ? String(v) : v), 1).slice(0, 4500));
await c.destroy();
