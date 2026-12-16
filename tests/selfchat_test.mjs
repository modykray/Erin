/* شات البوت مع نفسه: يشتغل زي مستخدم عادي، ومفيش لوب */
import assert from 'node:assert';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const S = await import('../lib/selfchat.js');

const MAIN = { user: { id: '249125241332:3@s.whatsapp.net', lid: '94520066719890:3@lid' } };
const SUBS = {
  list: () => [{ id: 'sub1', phone: '201000000001', connected: true }],
  get: () => ({ sock: { user: { id: '201000000001:2@s.whatsapp.net' } } }),
};

/* ١) أرقام البوتات (الأم + الفرعي) */
{
  const nums = S.selfNumbers({ mainSock: MAIN, subBots: SUBS });
  check('main number known', () => assert.ok(nums.has('249125241332')));
  check('sub-bot number known', () => assert.ok(nums.has('201000000001')));
}

/* ٢) شات البوت مع نفسه بس */
{
  const nums = S.selfNumbers({ mainSock: MAIN, subBots: SUBS });
  const self = { key: { fromMe: true, remoteJid: '249125241332@s.whatsapp.net' }, chat: '249125241332@s.whatsapp.net' };
  const subSelf = { key: { fromMe: true, remoteJid: '201000000001@s.whatsapp.net' }, chat: '201000000001@s.whatsapp.net' };
  const group = { key: { fromMe: true, remoteJid: '120363416034019756@g.us' }, chat: '120363416034019756@g.us' };
  const dmOther = { key: { fromMe: true, remoteJid: '201142987930@s.whatsapp.net' }, chat: '201142987930@s.whatsapp.net' };
  const inbound = { key: { fromMe: false, remoteJid: '249125241332@s.whatsapp.net' }, chat: '249125241332@s.whatsapp.net' };
  check('main self-chat recognized', () => assert.equal(S.isSelfChat(self, nums), true));
  check('sub-bot self-chat recognized', () => assert.equal(S.isSelfChat(subSelf, nums), true));
  check('group fromMe rejected', () => assert.equal(S.isSelfChat(group, nums), false));
  check('fromMe to another person rejected', () => assert.equal(S.isSelfChat(dmOther, nums), false));
  check('inbound message is not self-chat', () => assert.equal(S.isSelfChat(inbound, nums), false));
}

/* ٣) حماية اللوب */
{
  check('bot ids are recognized', () => assert.equal(S.isBotId('3EB0CB7B93DEB6EB9381BF'), true));
  check('human ids are not bot ids', () => assert.equal(S.isBotId('AC207807EF0CA00D74812CD963DD4400'), false));
  S.noteSent('OURS-1');
  check('our own sent id is remembered', () => assert.equal(S.isSentByUs('OURS-1'), true));
  check('unknown id is not ours', () => assert.equal(S.isSentByUs('NOPE'), false));

  const logs = [];
  const log = (...a) => logs.push(a.join(' '));
  const chat = '249125241332@s.whatsapp.net';
  S.resetStreak(chat);
  let allowed = 0;
  for (let i = 0; i < 5; i++) if (S.allowReply(chat, { log })) allowed++;
  check('only three consecutive replies', () => assert.equal(allowed, 3));
  check('loop guard logged', () => assert.ok(logs.some((l) => l.includes('loop-guard'))));
  check('after the window it allows again', () => {
    S.resetStreak(chat);
    assert.equal(S.allowReply(chat, { log, now: Date.now() + 31000 }), true);
  });
  check('other chats have their own counter', () => {
    S.resetStreak('x@s.whatsapp.net');
    assert.equal(S.allowReply('x@s.whatsapp.net', { log }), true);
  });
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
