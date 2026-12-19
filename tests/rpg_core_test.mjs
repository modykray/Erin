/* نواة المغامرة: الطاقة بتصرف، الكولداون بيمنع، الخبرة بترقّي، والحالة بتتحفظ. */
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let pass = 0, fail = 0;
const check = async (n, fn) => { try { await fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rpg-'));
process.env.SESSION_PATH = path.join(dir, 'erin_auth');
fs.mkdirSync(process.env.SESSION_PATH, { recursive: true });

const R = await import('../lib/rpg.js');
const P = await import('../plugins/game/rpg_core.js');
const cmds = (Array.isArray(P.default) ? P.default : [P.default]).flatMap((h) => h.command || []);

await check('الأوامر نزلت', () => {
  for (const c of ['مستوى_آر_بي_جي', 'حالة_الطاقة', 'مغامرة', 'عمل', 'تسول', 'جمع_نفايات', 'استشفاء', 'مخزون', 'أسبوعي']) {
    assert.ok(cmds.includes(c), 'ناقص ' + c);
  }
});

await check('المستخدم الجديد بيبدأ بقيم معروفة', () => {
  const u = R.user('u1');
  assert.equal(u.hp, 100);
  assert.equal(u.energy, 100);
  assert.equal(u.level, 1);
  assert.equal(u.coins, 100);
});

await check('الطاقة بتصرف ومش بتصرف أقل من الصفر', () => {
  assert.equal(R.spendEnergy('u1', 15), true);
  assert.equal(R.user('u1').energy, 85);
  assert.equal(R.spendEnergy('u1', 999), false);
  assert.equal(R.user('u1').energy, 85);
});

await check('الكولداون بيمنع التكرار', () => {
  R.touch('u1', 'adv');
  assert.ok(R.cdLeft('u1', 'adv', 10 * 60 * 1000) > 0);
});

await check('الخبرة بترقّي المستوى', () => {
  const r = R.addXp('u1', 150);
  assert.equal(r.level, 2);
  assert.equal(r.ups, 1);
});

await check('المخزون بيزيد وينقص', () => {
  R.addItem('u1', 'خردة', 2);
  assert.equal(R.user('u1').inv['خردة'], 2);
  assert.equal(R.takeItem('u1', 'خردة', 1), true);
  assert.equal(R.user('u1').inv['خردة'], 1);
  assert.equal(R.takeItem('u1', 'خردة', 5), false);
});

await check('الحالة على القرص', async () => {
  R.flushNow();
  const again = await import('../lib/rpg.js?restart=1');
  assert.equal(again.user('u1').level, 2);
});

await check('مفيش فلوس حقيقية في النصوص', () => {
  const src = fs.readFileSync('plugins/game/rpg_core.js', 'utf8');
  assert.ok(/عملات لعبة/.test(src));
  assert.ok(!/فيزا|فودافون كاش/.test(src));
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
