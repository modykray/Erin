import fs from 'node:fs';
const [apiId, apiHash] = fs.readFileSync('/tmp/tglogin/creds.txt', 'utf8').trim().split(':');
process.env.TG_API_ID = apiId;
process.env.TG_API_HASH = apiHash;
process.env.TG_SESSION = fs.readFileSync('/tmp/tglogin/tg_session_mt.txt', 'utf8').trim();
process.env.TG_FAILOVER_MS = '45000';

const mod = await import('./lib/numbers/telegram.js');
const adapter = await mod.startTelegramNumbers();
console.log('ready:', !!(adapter && adapter.isReady()));
if (!adapter) process.exit(0);

mod.telegramAdapter.onCode((e) => console.log('CODE EVENT', JSON.stringify(e)));

const svcs = await adapter.listServices();
console.log('services:', JSON.stringify(svcs));
const countries = await adapter.listCountries('select_plt_WhatsApp');
console.log('countries:', JSON.stringify(countries.slice(0, 6)), 'count', countries.length);
const res = await adapter.fetchNumbers({ serviceId: 'select_plt_WhatsApp', countryId: (countries.find((c) => /مصر/.test(c.label)) || {}).id, count: 4 });
console.log('numbers:', JSON.stringify(res.numbers));
const cc = await adapter.confirmCode({ number: res.numbers[0].number });
console.log('confirm:', JSON.stringify(cc));
await adapter.stop();
process.exit(0);
