/* جروب التنصيب: بيتحل من رابط الدعوة، ومفيش جروب قديم متثبّت في الكود. */
import assert from 'node:assert';

let pass = 0, fail = 0;
const check = async (n, fn) => { try { await fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const I = await import('../lib/install_group.js');

await check('the default link is the new install group', () => {
  assert.ok(/chat\.whatsapp\.com\/FZZaHRTGL4a1itZx2p6wZ5/.test(I.installLink()), I.installLink());
});

await check('the invite code is taken from the link', async () => {
  const seen = [];
  const sock = { groupGetInviteInfo: async (code) => { seen.push(code); return { id: 'NEW@g.us', subject: 'جروب التنصيب' }; } };
  I._resetInstallCache();
  const jid = await I.resolveInstallJid(sock, () => {});
  assert.equal(jid, 'NEW@g.us');
  assert.deepEqual(seen, ['FZZaHRTGL4a1itZx2p6wZ5']);
});

await check('the resolved jid is cached', async () => {
  let calls = 0;
  const sock = { groupGetInviteInfo: async () => { calls++; return { id: 'NEW@g.us' }; } };
  await I.resolveInstallJid(sock, () => {});
  await I.resolveInstallJid(sock, () => {});
  assert.equal(calls, 0, 'cache not used');
});

await check('only the resolved group counts as the install group', async () => {
  assert.equal(await I.isInstallChat({}, 'NEW@g.us'), true);
  assert.equal(await I.isInstallChat({}, 'OLD@g.us'), false);
});

await check('a failed resolution blocks installs instead of opening them to everyone', async () => {
  I._resetInstallCache();
  const sock = { groupGetInviteInfo: async () => { throw new Error('boom'); } };
  assert.equal(await I.isInstallChat(sock, 'ANY@g.us', () => {}), false);
});

await check('an explicit ERIN_INSTALL_GROUP still wins', async () => {
  process.env.ERIN_INSTALL_GROUP = 'PINNED@g.us';
  I._resetInstallCache();
  assert.equal(await I.resolveInstallJid({ groupGetInviteInfo: async () => ({ id: 'NEW@g.us' }) }, () => {}), 'PINNED@g.us');
  assert.equal(await I.isInstallChat({}, 'PINNED@g.us'), true);
  delete process.env.ERIN_INSTALL_GROUP;
});

await check('install is refused outside the install group, with no owner bypass', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync('plugins/subs/sub.js', 'utf8');
  assert.ok(/if \(!inInstall\)/.test(src), 'no install gate');
  assert.ok(!/!inInstall && !m\.isOwner/.test(src), 'owner still bypasses the gate');
  assert.ok(/\[ERIN-INSTALL\] deny/.test(src), 'refusal is not logged as one quiet line');
  /* رسالة الرفض لازم فيها الرابط وجملة واضحة إن التنصيب جوه الجروب */
  assert.ok(/جوه جروب التنصيب بس/.test(src), 'refusal message is not explicit');
  assert.ok(/installLink\(\)/.test(src), 'refusal message has no install group link');
  /* نفس المنطق: جروب تاني = رفض، الخاص = رفض، الجروب الصح = مسموح */
  I._resetInstallCache();
  const good = { groupGetInviteInfo: async () => ({ id: 'NEW@g.us' }) };
  assert.equal(await I.isInstallChat(good, 'OTHER@g.us'), false);
  assert.equal(await I.isInstallChat(good, '201044013292@s.whatsapp.net'), false);
  assert.equal(await I.isInstallChat(good, 'NEW@g.us'), true);
});

await check('install messages stay plain, with no foreign brand', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync('plugins/subs/sub.js', 'utf8');
  assert.ok(!/installCard/.test(src), 'install card added (Erin asked to keep install messages as they were)');
  assert.ok(!/POMNI/i.test(src), 'old foreign brand still there');
});

await check('the old banned group is not referenced anywhere in the code', async () => {
  const fs = await import('node:fs');
  const hits = [];
  const walk = (d) => {
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
      if (f.name === 'node_modules' || f.name.startsWith('.')) continue;
      const p = d + '/' + f.name;
      if (f.isDirectory()) walk(p);
      else if (f.name.endsWith('.js')) {
        const t = fs.readFileSync(p, 'utf8');
        if (t.includes('120363413125594895')) hits.push(p);
      }
    }
  };
  walk('.');
  assert.deepEqual(hits, [], 'old group referenced in: ' + hits.join(', '));
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
