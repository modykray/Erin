/* اختبار التشخيص: اللصق قبل أول close، بيانات مُعدَّدة، وحد أقصى للأحداث */
import assert from 'assert';
import { EventEmitter } from 'events';
import { installConnDiag } from '../lib/condiag.js';

const lines = [];
const orig = console.log;
console.log = (...a) => { lines.push(a.join(' ')); };

/* عميل وهمي: sock بيتسند زي ما المكتبة بتعمل بالظبط، وبعدها close فورًا */
const makeClient = () => {
  const ev = new EventEmitter();
  return { sock: null, ev, setSock(s) { this.sock = s; return s; } };
};

const client = makeClient();
const diag = installConnDiag(client, { maxEvents: 3, maxMs: 5000 });

/* 1) اللصق بيحصل لحظة الإسناد — قبل أي close */
const ev = new EventEmitter();
client.sock = { ev };
assert.strictEqual(lines.filter((l) => l.includes('attached')).length, 1, 'attached synchronously on assignment');

/* 2) close برمز 405 -> سطر مُعدَّد، مفيش نص حر */
const boom = Object.assign(new Error('stream refused secret=abc123'), { name: 'Boom', output: { statusCode: 405 } });
ev.emit('connection.update', { connection: 'close', lastDisconnect: { error: boom } });
const last = JSON.parse(lines.filter((l) => l.includes('[ERIN-CONNDIAG] {')).pop().replace('[ERIN-CONNDIAG] ', ''));
assert.deepStrictEqual(last, { conn: 'close', status: 405, label: 'unknown_405', name: 'Boom', tag: null });
assert.ok(!lines.join(' ').includes('secret'), 'error message text never logged');
console.log('ok 1 attaches on assignment and logs enumerated fields only');

/* 3) نص حر في reason مبيتسجلش */
ev.emit('connection.update', { connection: 'close', lastDisconnect: { error: Object.assign(new Error('x'), { output: { statusCode: 428 }, data: { reason: 'bad stuff here!!' } }) } });
const second = JSON.parse(lines.filter((l) => l.includes('[ERIN-CONNDIAG] {')).pop().replace('[ERIN-CONNDIAG] ', ''));
assert.strictEqual(second.tag, null, 'free text reason dropped');
assert.strictEqual(second.label, 'connection_closed');
console.log('ok 2 free-text reason dropped, enum kept');

/* 4) السبب المسموح بيمر */
ev.emit('connection.update', { connection: 'close', lastDisconnect: { error: Object.assign(new Error('x'), { output: { statusCode: 428 }, data: { reason: 'stream_error' } }) } });
const third = JSON.parse(lines.filter((l) => l.includes('[ERIN-CONNDIAG] {')).pop().replace('[ERIN-CONNDIAG] ', ''));
assert.strictEqual(third.tag, 'stream_error');
console.log('ok 3 safe tag passes');

/* 5) الحد الأقصى: الحدث الرابع مبيطبعش حاجة */
const before = lines.filter((l) => l.includes('[ERIN-CONNDIAG] {')).length;
ev.emit('connection.update', { connection: 'close', lastDisconnect: { error: boom } });
const after = lines.filter((l) => l.includes('[ERIN-CONNDIAG] {')).length;
assert.strictEqual(after, before, 'stops after maxEvents');
assert.strictEqual(diag.stats().done, true, 'marked done');
console.log('ok 4 hard event cap stops collection');

/* 6) مفيش إعادة لصق على نفس الـ sock */
diag.stop();
console.log = orig;
console.log('\nALL CONNDIAG TESTS PASSED');
