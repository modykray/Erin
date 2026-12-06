import fs from 'node:fs';
import { TelegramClient } from '@mtcute/node';
import { MemoryStorage } from '@mtcute/core';
import { parsePost } from './lib/numbers/otp.js';

const [apiId, apiHash] = fs.readFileSync('/tmp/tglogin/creds.txt', 'utf8').trim().split(':');
const session = fs.readFileSync('/tmp/tglogin/tg_session_mt.txt', 'utf8').trim();
const c = new TelegramClient({ apiId: Number(apiId), apiHash, storage: new MemoryStorage() });
await c.start({ session });
const h = await c.getHistory('IPRN_OTP_1', { limit: 8 });
for (const m of h) console.log(JSON.stringify(parsePost(m)));
await c.destroy();
