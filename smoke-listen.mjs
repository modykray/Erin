import fs from 'node:fs';
const [apiId, apiHash] = fs.readFileSync('/tmp/tglogin/creds.txt', 'utf8').trim().split(':');
process.env.TG_API_ID = apiId;
process.env.TG_API_HASH = apiHash;
process.env.TG_SESSION = fs.readFileSync('/tmp/tglogin/tg_session_mt.txt', 'utf8').trim();
const mod = await import('./lib/numbers/telegram.js');
const adapter = await mod.startTelegramNumbers();
mod.telegramAdapter.onCode((e) => console.log('CODE EVENT', JSON.stringify(e)));
console.log('ready', !!adapter?.isReady());
// افتح منيو MEDO عشان نتأكد إن المستمع شايف الرسائل ومش بيرفع كود غلط
const { TelegramClient } = await import('@mtcute/node');
await new Promise((r) => setTimeout(r, 12000));
await adapter.stop();
process.exit(0);
