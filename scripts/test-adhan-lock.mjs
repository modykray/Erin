import fs from 'fs';
const dir = fs.mkdtempSync('/tmp/adtest/');
process.env.SESSION_PATH = dir + '/auth';
process.env.ADHAN_LOCK_MS = '1500';
const { closeForAdhan, startAdhan, __fireForTest } = await import('../system/adhan.js');
const mk = (o) => { const calls = []; return { calls, user: { id: '111:3@s.whatsapp.net', lid: '222:3@lid' },
  groupMetadata: async () => ({ announce: !!o.announce, participants: [{ id: '222@lid', admin: o.admin ? 'admin' : null }] }),
  groupSettingUpdate: async (c, m) => { if (o.failSet) throw new Error('forbidden'); calls.push(m); } }; };
const eq = (a, b, m) => { if (a !== b) { console.error('FAIL', m, a, b); process.exit(1); } console.log('ok', m); };
let c = mk({ admin: false }); eq(await closeForAdhan(c, 'g@g.us'), 'not-admin', 'not admin skip'); eq(c.calls.length, 0, 'no calls when not admin');
c = mk({ admin: true, announce: true }); eq(await closeForAdhan(c, 'g@g.us'), 'already-closed', 'already closed skip');
c = mk({ admin: true, failSet: true }); eq(await closeForAdhan(c, 'g@g.us'), 'close-failed', 'close failure handled'); eq(Object.keys(JSON.parse(fs.readFileSync(dir + '/erin_adhan_lock.json')).pending).length, 0, 'pending cleared on failed close');
c = mk({ admin: true }); eq(await closeForAdhan(c, 'g@g.us'), 'closed', 'closes');
eq(Object.keys(JSON.parse(fs.readFileSync(dir + '/erin_adhan_lock.json')).pending)[0], 'g@g.us', 'pending persisted');
// need LIVE_CONN for reopen: startAdhan sets it (network fetch may fail, fine)
const origFetch = globalThis.fetch; globalThis.fetch = async () => { throw new Error('offline'); };
await startAdhan(c);
await new Promise(r => setTimeout(r, 2200));
eq(c.calls.join(','), 'announcement,not_announcement', 'auto reopen after lock');
eq(Object.keys(JSON.parse(fs.readFileSync(dir + '/erin_adhan_lock.json')).pending).length, 0, 'pending cleared after reopen');
// broadcast: 3 groups, one not admin, one send fails; spacing 50ms
process.env.ADHAN_SPACING_MS='50';
const sent = []; const gcalls = []; const payloads = [];
const bc = { user: { id: '111:3@s.whatsapp.net', lid: '222:3@lid' },
  groupFetchAllParticipating: async () => ({ 'a@g.us': {}, 'b@g.us': {}, 'c@g.us': {}, 'x@newsletter': {} }),
  groupMetadata: async (g) => ({ announce: false, participants: [{ id: '222@lid', admin: g === 'b@g.us' ? null : 'admin' }, { id: '901@lid' }, { id: '902@lid' }, { id: '111@s.whatsapp.net' }] }),
  groupSettingUpdate: async (g, m) => { gcalls.push(g + ':' + m); },
  sendMessage: async (g, m) => { if (g === 'c@g.us') throw new Error('rate'); sent.push(g + ':' + (m.text ? 'text' : 'audio')); if (m.text) payloads.push(m); } };
const t0 = Date.now();
await __fireForTest(bc, { key: 'Asr', ar: 'العصر', at: Date.now() });
eq(sent.join(','), '120363410643139097@g.us:text,120363410643139097@g.us:audio,a@g.us:text,a@g.us:audio,b@g.us:text,b@g.us:audio', 'sent to all groups, failing one skipped, newsletter excluded');
eq(gcalls.includes('b@g.us:announcement'), false, 'no lock where not admin');
eq(gcalls.includes('a@g.us:announcement'), true, 'lock where admin');
eq(Date.now() - t0 >= 100, true, 'spaced between groups');
eq(payloads.length, 3, 'three text payloads');
eq(payloads.every((m) => JSON.stringify(m.mentions) === JSON.stringify(['901@lid', '902@lid'])), true, 'mentions everyone except the bot');
eq(payloads.every((m) => m.text.includes('الصلاة اثابكم الله') && m.text.startsWith('🕌 *حان موعد صلاة العصر*')), true, 'text has the line');
console.log('RENDERED:\n' + payloads[0].text);
const { to12, sendTest } = await import('../system/adhan.js');
eq(to12('14:36'), '2:36 م', '14:36'); eq(to12('04:55'), '4:55 ص', '04:55'); eq(to12('12:05'), '12:05 م', 'noon'); eq(to12('00:10'), '12:10 ص', 'midnight'); eq(to12('23:59'), '11:59 م', '23:59'); eq(to12('13:00 (EET)'), '1:00 م', 'suffix tolerated');
console.log('ALL PASS'); process.exit(0);
