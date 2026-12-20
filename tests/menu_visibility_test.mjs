/* مفيش أمر موجود يبقى مستخبي من `.اوامر`:
   كل أمر لازم يكون له usage وقسمه موجود في قايمة الأقسام (في القائمتين). */
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';

let pass = 0, fail = 0;
const check = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };

const walk = (d, out = []) => { for (const n of fs.readdirSync(d)) { const p = path.join(d, n); if (fs.statSync(p).isDirectory()) walk(p, out); else if (n.endsWith('.js')) out.push(p); } return out; };
const catsOf = (file) => {
  const src = fs.readFileSync(file, 'utf8');
  const list = src.match(/const CATEGORIES = \[([\s\S]*?)\n\];/);
  assert.ok(list, 'CATEGORIES مش موجودة في ' + file);
  return [...list[1].matchAll(/\[\s*\d+\s*,\s*'[^']*'\s*,\s*'([^']+)'/g)].map((m) => m[1]);
};
const menuCats = catsOf('plugins/menu.js');
const menu2Cats = catsOf('plugins/menu2.js');

check('القائمتين فيهم قسم الآر بي جي', () => {
  assert.ok(menuCats.includes('rpg'), 'menu.js: ' + menuCats.join(','));
  assert.ok(menu2Cats.includes('rpg'), 'menu2.js: ' + menu2Cats.join(','));
});

check('أوامر الآر بي جي ليها usage وقسمها rpg', () => {
  const src = fs.readFileSync('plugins/game/rpg_core.js', 'utf8');
  const cmds = [...src.matchAll(/(\w+)\.command = \[([^\]]+)\]/g)];
  assert.ok(cmds.length >= 9, 'عدد أوامر الآر بي جي=' + cmds.length);
  for (const [, name, arr] of cmds) {
    assert.ok(new RegExp(`${name}\\.usage = \\[[^\\]]+\\]`).test(src), name + ' من غير usage');
    assert.ok(new RegExp(`${name}\\.category = 'rpg'`).test(src), name + ' قسمه مش rpg');
  }
});

check('مفيش ملف بيستخدم قسم مش موجود في القايمة', () => {
  const bad = [];
  for (const f of walk('plugins')) {
    const src = fs.readFileSync(f, 'utf8');
    for (const m of src.matchAll(/\.category\s*=\s*['"]([^'"]+)['"]/g)) {
      const c = m[1];
      if (!menuCats.includes(c)) bad.push(f + ' → ' + c);
    }
  }
  assert.deepEqual(bad, [], 'أقسام مستخبية: ' + bad.join(' | '));
});

check('الأوامر اللي كانت مستخبية بقى لها usage', () => {
  const need = [
    ['plugins/admins/mute.js', /handler\.usage\s*=/],
    ['plugins/game/eye.js', /handler\.usage\s*=/],
    ['plugins/group/bot.js', /handler\.usage\s*=/],
    ['plugins/id.js', /user\.usage\s*=/],
    ['plugins/menu.js', /menu\.usage\s*=/],
    ['plugins/menu2.js', /handler\.usage\s*=/],
  ];
  const missing = need.filter(([f, re]) => !re.test(fs.readFileSync(f, 'utf8'))).map(([f]) => f);
  assert.deepEqual(missing, [], 'ناقص usage: ' + missing.join(', '));
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
