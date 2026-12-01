import fs from 'fs';
const dir = fs.mkdtempSync('/tmp/adtest/');
process.env.SESSION_PATH = dir + '/auth';
process.env.ADHAN_LOCK_MS = '1500';
const { closeForAdhan, startAdhan } = await import('../system/adhan.js');
const mk = (o) => { const calls = []; return { calls, user: { id: '111:3@s.whatsapp.net', lid: '222:3@lid' },
  groupMetadata: async () => ({ announce: !!o.announce, participants: [{ id: '222@lid', admin: o.admin ? 'admin' : null }] }),
  groupSettingUpdate: async (c, m) => { if (o.failSet) throw new Error('forbidden'); calls.push(m); } }; };
const eq = (a, b, m) => { if (a !== b) { console.error('FAIL', m, a, b); process.exit(1); } console.log('ok', m); };
let c = mk({ admin: false }); eq(await closeForAdhan(c, 'g@g.us'), 'not-admin', 'not admin skip'); eq(c.calls.length, 0, 'no calls when not admin');
c = mk({ admin: true, announce: true }); eq(await closeForAdhan(c, 'g@g.us'), 'already-closed', 'already closed skip');
c = mk({ admin: true, failSet: true }); eq(await closeForAdhan(c, 'g@g.us'), 'close-failed', 'close failure handled'); eq(fs.existsSync(dir + '/erin_adhan_lock.json') && JSON.parse(fs.readFileSync(dir + '/erin_adhan_lock.json')).pending, null, 'pending cleared on failed close');
c = mk({ admin: true }); eq(await closeForAdhan(c, 'g@g.us'), 'closed', 'closes');
eq(JSON.parse(fs.readFileSync(dir + '/erin_adhan_lock.json')).pending.chat, 'g@g.us', 'pending persisted');
// need LIVE_CONN for reopen: startAdhan sets it (network fetch may fail, fine)
const origFetch = globalThis.fetch; globalThis.fetch = async () => { throw new Error('offline'); };
await startAdhan(c);
await new Promise(r => setTimeout(r, 2200));
eq(c.calls.join(','), 'announcement,not_announcement', 'auto reopen after lock');
eq(JSON.parse(fs.readFileSync(dir + '/erin_adhan_lock.json')).pending, null, 'pending cleared after reopen');
console.log('ALL PASS'); process.exit(0);
