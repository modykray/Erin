/* اختبار حجب الأسرار: كل مسارات الطبع اللي سرّبت المفاتيح في الإنتاج لازم تتحجب، واللوج العادي يفضل زي ما هو */
import assert from 'assert';
import { spawnSync } from 'child_process';

const SECRET = 'privkey-material-DO-NOT-LOG-0123456789';

const run = (body) => {
  const r = spawnSync(process.execPath, ['--input-type=module', '-e',
    `import './lib/logredact.js';\nconst b = Buffer.from('${SECRET}');\n${body}`], { encoding: 'utf8' });
  return String(r.stdout || '') + String(r.stderr || '');
};

/* 1) JSON داخل نص - كان بيسرب كامل */
const t1 = run(`console.log('j', JSON.stringify({ privKey: b.toString('base64') }));`);
assert.ok(!t1.includes('cHJpdmtleS1tYXRlcmlhbC'), 'base64 key in a string arg is redacted');
assert.ok(t1.includes('<b64>'), 'marker present');

/* 2) Error.data - كان بيطبع بايتات الـ Buffer كاملة */
const t2 = run(`const e = new Error('x'); e.data = { privKey: b }; console.error(e);`);
assert.ok(!t2.includes('70 72 69 76 6b 65 79'), 'error.data buffer bytes are not printed');
assert.ok(t2.includes('<redacted>') || t2.includes('<binary>'), 'redaction marker present');

/* 3) util.inspect داخل نص */
const t3 = run(`import util from 'util'; console.log(util.inspect({ privKey: b }, { depth: null }));`);
assert.ok(!t3.includes('70 72 69 76 6b 65 79'), 'inspect dump bytes are not printed');

/* 4) console.dir - كان غير مغطى */
const t4 = run(`console.dir({ privKey: b });`);
assert.ok(!t4.includes('112, 114, 105, 118'), 'dir dump bytes are not printed');

/* 5) getter بيرمي - اللوج ما يرميش استثناء */
const t5 = run(`const o = {}; Object.defineProperty(o, 'x', { enumerable: true, get() { throw new Error('g'); } }); console.log(o);`);
assert.ok(t5.includes('getter-threw'), 'throwing getter is contained');

/* 6) اللوج العادي ما يتغيرش */
const t6 = run(`console.log('user sent: السلام عليكم', 42, '120363410643139097@g.us');`);
assert.ok(t6.includes('السلام عليكم') && t6.includes('120363410643139097@g.us') && t6.includes('42'), 'plain text, numbers and jids preserved');

/* 7) circular */
const t7 = run(`const c = { a: 1 }; c.self = c; console.log(c);`);
assert.ok(t7.includes('[circular]'), 'cycles do not hang or throw');

console.log('ALL LOGREDACT V2 TESTS PASSED');
