/* حارس أوامر المطورين: كل أمر مخصص للمطورين لازم يعدّي على حارس المكتبة (owner),
   ويرد سطر واحد واضح لغير المطور — مش يفضل ساكت ولا يطلع خطأ عام. */
import assert from 'node:assert';
import fs from 'node:fs';
import { access } from '../system/control.js';

let pass = 0, fail = 0;
const checks = [];
const check = (n, fn) => checks.push([n, fn]);

const walk = (d, out = []) => { for (const n of fs.readdirSync(d)) { const p = d + '/' + n; if (fs.statSync(p).isDirectory()) walk(p, out); else if (n.endsWith('.js')) out.push(p); } return out; };
const files = walk('plugins');

check('مفيش أي أمر بيستخدم المفتاح الميت ownerOnly', () => {
  /* global.db.ownerOnly ده مفتاح تاني (قفل الأوامر من الإعدادات) — مش علامة أمر */
  const bad = files.filter((f) => /(^|[^.\w])[A-Za-z_$][\w$]*\.ownerOnly\s*=/.test(fs.readFileSync(f, 'utf8')) && !/db\.ownerOnly\s*=/.test(fs.readFileSync(f, 'utf8')));
  assert.deepEqual(bad, [], 'لسه بيستخدم ownerOnly: ' + bad.join(', '));
});

check('كل أمر في قسم owner ليه حارس', () => {
  const unguarded = [];
  for (const f of files) {
    const s = fs.readFileSync(f, 'utf8');
    const isOwnerCat = /category\s*[:=]\s*['"]owner['"]/.test(s);
    if (!isOwnerCat) continue;
    const guarded = /owner\s*[:=]\s*true/.test(s) || /isOwner/.test(s);
    /* الاستثناء الوحيد: أمر كارت المطور (.المطور) — بيبعت رقم المطور لأي عضو، وده مقصود */
    const publicContact = f === 'plugins/owner.js' && /handler\.usage\s*=\s*\["المطور"\]/.test(s);
    if (!guarded && !publicContact) unguarded.push(f);
  }
  assert.deepEqual(unguarded, [], 'أوامر مطورين من غير حارس: ' + unguarded.join(', '));
});

check('الأوامر الأربعة اللي كانت مفتوحة بقت محروسة', () => {
  for (const f of ['plugins/owner/adddev.js', 'plugins/owner/bind.js', 'plugins/tools/stickers.js', 'plugins/admins/demote_text.js']) {
    assert.ok(/\.\s*owner\s*=\s*true/.test(fs.readFileSync(f, 'utf8')), f);
  }
});

const sent = [];
const cards = [];
const conn = {
  sendMessage: async (chat, payload) => { sent.push(payload.text); return { key: { id: 'x' } }; },
  msgUrl: async () => { cards.push(1); return {}; },
};
const mkMsg = () => ({ chat: '120@g.us', sender: '999@s.whatsapp.net', pushName: 'عضو', client: async () => conn });

check('غير المطور بياخد سطر واحد واضح والأمر مابيتنفذش', async () => {
  sent.length = 0; cards.length = 0;
  const r = await access(mkMsg(), 'owner');
  assert.equal(r, false, 'لازم يرجع false عشان الأمر مايتنفذش');
  assert.equal(sent.length, 1, 'لازم رسالة واحدة');
  assert.equal(sent[0], 'الأمر ده للمطورين بس 👑');
  assert.ok(!sent[0].includes('\n'), 'لازم سطر واحد');
  assert.equal(cards.length, 0, 'مفيش كارت طويل');
});

check('رسالة الحارس واحدة لأي أمر مطورين (نفس النص)', async () => {
  sent.length = 0;
  await access(mkMsg(), 'owner');
  await access(mkMsg(), 'owner');
  assert.deepEqual(sent, ['الأمر ده للمطورين بس 👑', 'الأمر ده للمطورين بس 👑']);
});

for (const [n, fn] of checks) {
  try { await fn(); pass++; } catch (e) { fail++; console.log('FAIL', n, '-', e.message); }
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
