/* تنصيب من جروب التنصيب: الكود بيروح للخاص مرة واحدة، تنصيب واحد في نفس الوقت،
   ومفيش تنصيب من بره الجروب لما يكون متحدد. */
import assert from 'node:assert';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

process.env.ERIN_INSTALL_GROUP = '120363000000000900@g.us';
globalThis.erinChannelUrl = 'https://whatsapp.com/channel/TEST';
globalThis.db = { noSub: false };

const handler = (await import('../plugins/subs/sub.js')).default;

const mkSub = () => {
  const subs = { handlers: {}, add: async () => 'uid-1', on(e, f) { this.handlers[e] = f; }, off(e) { delete this.handlers[e]; } };
  globalThis.subBots = subs;
  return subs;
};

const mk = ({ chat = '120363000000000900@g.us', sender = '201111111111@s.whatsapp.net', owner = false } = {}) => {
  const sent = [];
  const conn = {
    sendButton: async (jid, payload) => { sent.push({ jid, payload }); return { key: { id: 'B' + sent.length } }; },
    sendMessage: async (jid, payload) => { sent.push({ jid, payload }); return { key: { id: 'M' + sent.length } }; },
  };
  const m = {
    chat, sender, isOwner: owner,
    key: { remoteJid: chat },
    reply: async (t) => { sent.push({ jid: chat, payload: { text: t } }); return { key: { id: 'R' + sent.length } }; },
    react: async () => ({}),
  };
  return { m, conn, sent };
};

{
  const sub = mkSub();
  const t = mk();
  const p = handler(t.m, { conn: t.conn, bot: { config: { info: { images: ['x'] } } } });
  /* الكود بييجي من حدث pair بتاع المكتبة */
  await new Promise((r) => setTimeout(r, 10));
  sub.handlers.pair?.('uid-1', 'ABCD-1234');
  await p;

  check('the pairing code is not DM-ed automatically; it goes to the chat the command came from', () => {
    const leaked = t.sent.filter((x) => /@s\.whatsapp\.net$|@lid$/.test(String(x.jid)));
    assert.equal(leaked.length, 0, 'automatic DM: ' + leaked.map((x) => x.jid).join(','));
  });

  check('the pairing code goes to the same chat, never an automatic DM', () => {
    const dm = t.sent.filter((s) => /@s\.whatsapp\.net$|@lid$/.test(String(s.jid)));
    assert.equal(dm.length, 0, 'sent an automatic DM: ' + JSON.stringify(dm.map((d) => d.jid)));
    const inChat = t.sent.filter((s) => s.jid === t.m.chat);
    assert.ok(inChat.length >= 1, 'nothing sent to the chat the command came from');
  });

  check('the group gets a short line saying the code is in DM', () => {
    const ack = t.sent.find((s) => s.jid === t.m.chat && /الخاص/.test(JSON.stringify(s.payload)));
    assert.ok(ack, 'no group ack');
  });

  check('the channel link is one tap away in the DM buttons', () => {
    const withLink = t.sent.find((s) => JSON.stringify(s.payload).includes('whatsapp.com/channel/TEST'));
    assert.ok(withLink, 'channel link missing');
  });

  check('lock released after ready', () => {
    sub.handlers.ready?.('uid-1');
    assert.equal(globalThis.erinInstallBusy, false);
  });
}

{
  const t = mk();
  const sub = mkSub();
  globalThis.erinInstallBusy = true;
  await handler(t.m, { conn: t.conn, bot: { config: { info: { images: [] } } } });
  check('one install at a time', () => {
    assert.match(JSON.stringify(t.sent), /في تنصيب شغال/);
  });
  globalThis.erinInstallBusy = false;
}

{
  const sub = mkSub();
  const t = mk({ chat: '120363000000000777@g.us' });
  await handler(t.m, { conn: t.conn, bot: { config: { info: { images: [] } } } });
  check('outside the install group it refuses and shows the install group link', () => {
    const txt = JSON.stringify(t.sent);
    assert.match(txt, /جروب التنصيب/);
    /* إيرين طلب: رسالة الرفض فيها رابط جروب التنصيب نفسه، مش رابط القناة */
    assert.match(txt, /chat\.whatsapp\.com\//);
  });
  check('nothing was installed outside the group', () => assert.equal(sub.handlers.pair, undefined));
}

{
  const sub = mkSub();
  const t = mk({ chat: '120363000000000777@g.us', owner: true });
  const p = handler(t.m, { conn: t.conn, bot: { config: { info: { images: [] } } } });
  await new Promise((r) => setTimeout(r, 10));
  /* إيرين طلب إن مفيش استثناء للمالك: التنصيب في جروب التنصيب بس */
  check('even the owner is refused outside the install group', () => assert.equal(sub.handlers.pair, undefined, 'owner bypassed the install gate'));
  sub.handlers.timeout = null;
  globalThis.erinInstallBusy = false;
  await Promise.race([p, new Promise((r) => setTimeout(r, 50))]);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
