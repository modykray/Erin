/* عدّ الأوامر جنب كل قسم: الرقم لازم يطابق عدد السطور اللي بتظهر فعلًا لما القسم يتفتح. */
import assert from 'node:assert';
import fs from 'node:fs';
import { usageLines, commandLines, sectionCount, allCounts } from '../lib/menu_count.js';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const cmds = [
  { command: ['a'], usage: ['a'], category: 'downloads' },
  { command: ['b', 'c'], usage: ['b', 'c'], category: 'downloads' },
  { command: ['d'], usage: [], category: 'downloads' },
  { command: ['e'], usage: ['e'], category: 'owner', ownerOnly: true },
  { command: ['f'], category: 'rpg' },
  { command: ['g'], usage: ['g', '  ', ''], category: 'rpg' },
  { command: ['h'], usage: ['h'], category: 'nope-section' },
];

check('menu.js: سطر لكل usage فقط', () => {
  assert.equal(sectionCount(cmds, 'downloads'), 3);       // a + b,c (d مالوش usage)
  assert.equal(sectionCount(cmds, 'rpg'), 1);             // g بس
  assert.equal(sectionCount(cmds, 'ghost'), 0);
});

check('menu2.js: بيرسم أسماء الأمر لو مفيش usage', () => {
  assert.equal(sectionCount(cmds, 'downloads', { fallbackNames: true }), 4);  // + d
  assert.equal(sectionCount(cmds, 'rpg', { fallbackNames: true }), 2);        // g + f
});

check('ownerOnly بيتشال لغير المالك في menu2', () => {
  assert.equal(sectionCount(cmds, 'owner', { fallbackNames: true, isOwner: false }), 0);
  assert.equal(sectionCount(cmds, 'owner', { fallbackNames: true, isOwner: true }), 1);
});

check('العد يساوي عدد السطور اللي الراسم بيرسمها (menu.js)', () => {
  /* الراسم في menu.js: كل أمر ليه usage، مفيش فلتر ownerOnly */
  for (const key of ['downloads', 'rpg', 'owner']) {
    const rendered = cmds
      .filter((c) => (c.category || 'other') === key)
      .flatMap((c) => usageLines(c)).length;
    assert.equal(sectionCount(cmds, key), rendered, key);
  }
});

check('العد يساوي عدد السطور اللي الراسم بيرسمها (menu2.js)', () => {
  /* الراسم في menu2: سطر لكل usage أو أسماء الأمر، وownerOnly لغير المالك */
  for (const key of ['downloads', 'rpg', 'owner']) {
    const rendered = cmds
      .filter((c) => (c.category || 'other') === key)
      .filter((c) => !c.ownerOnly)
      .flatMap((c) => commandLines(c)).length;
    assert.equal(sectionCount(cmds, key, { fallbackNames: true, isOwner: false }), rendered, key);
  }
});

check('كل أقسام القايمة ليها رقم (مفيش NaN ولا قسم ناقص)', () => {
  const src = fs.readFileSync('plugins/menu.js', 'utf8');
  const list = src.match(/const CATEGORIES = \[([\s\S]*?)\n\];/)[1];
  const cats = [...list.matchAll(/\[\s*\d+\s*,\s*'[^']*'\s*,\s*'([^']+)'/g)].map((m) => m[1]);
  const counts = allCounts(cmds, cats.map((k) => [0, '', k, '']));
  for (const k of cats) {
    assert.equal(typeof counts[k], 'number', k);
    assert.ok(!Number.isNaN(counts[k]), k + ' NaN');
  }
  assert.ok(cats.includes('rpg'), 'قسم المغامرة مش في القايمة');
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const rendered = cmds.filter((c) => !c.ownerOnly).flatMap((c) => usageLines(c)).length;
  assert.equal(total, rendered, 'المجموع مش مطابق');
});

check('الرقم ظاهر في نص القايمة في المنيوين', () => {
  assert.ok(/\(\$\{counts\[c\[2\]\] \|\| 0\}\)/.test(fs.readFileSync('plugins/menu.js', 'utf8')), 'menu.js');
  assert.ok(/\(\$\{countOf\(c\[2\]\)\}\)/.test(fs.readFileSync('plugins/menu2.js', 'utf8')), 'menu2.js');
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
