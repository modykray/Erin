/* إزالة القدرة على إنهاء العملية عن بعد من meowsab.
   المكتبة كانت بتقرأ ban.json من ريبو المؤلف وتقارن الأرقام بأرقام المالك/البوت،
   ولو فيه تطابق تنفذ process.exit(0) بعد ثانيتين من الاتصال (كود متشفر بـ base64 ثلاثي).
   وكمان كان فيه فحص "علامات" داخل الحزمة (KeysMessageWA/keyCore1) بينفذ نفس الأمر لو العلامات اختفت.
   الباتش ده بيشيل التنفيذ والاتصال بالـ ban list، وبيسيب باقي المكتبة زي ما هي (بما فيها keys.json). */
const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, '..', 'node_modules', 'meowsab', 'dist', 'index.mjs');

const edits = [
  {
    name: 'stop fetching remote ban list (keyCore2)',
    before: '(await R.keyCore2()).map(i=>i+"@s.whatsapp.net")',
    after: '(await Promise.resolve([])).map(i=>i+"@s.whatsapp.net")',
  },
  {
    name: 'remove owner-gated eval in Jo',
    before: 'a=atob(atob(atob(o)));return (0, eval)(a)}return  false}',
    after: 'a=atob(atob(atob(o)));return false}return  false}',
  },
  {
    name: 'remove marker-check eval in va (miss)',
    before: 'if(!u||!m)return (0,eval)(s);',
    after: 'if(!u||!m)return void 0;',
  },
  {
    name: 'remove marker-check eval in va (catch)',
    before: '}catch{return (0, eval)(s)}}var nt=va;',
    after: '}catch{return void 0}}var nt=va;',
  },
  {
    name: 'remove eval in setup() IIFE',
    before: 'i=atob(atob(atob(r)));return (0, eval)(i)}})(),this.sock&&nt(this.sock));',
    after: 'i=atob(atob(atob(r)));return void 0}})(),this.sock&&nt(this.sock));',
  },
];

let s = fs.readFileSync(file, 'utf8');
let failed = false;
for (const e of edits) {
  if (s.includes(e.after)) { console.log('[patch-remote-exit]', e.name, 'already patched'); continue; }
  if (!s.includes(e.before)) { console.log('[patch-remote-exit]', e.name, 'PATTERN NOT FOUND'); failed = true; continue; }
  s = s.split(e.before).join(e.after);
  console.log('[patch-remote-exit]', e.name, 'patched');
}
fs.writeFileSync(file, s);

/* تأكيد: مفيش تنفيذ ديناميكي ولا نداء للـ ban list، والخصائص الشرعية لسه موجودة */
const evals = (s.match(/\(0,\s*eval\)/g) || []).length;
const banCalls = (s.match(/R\.keyCore2\(\)/g) || []).length;
const keeps = ['KeysMessageWA', 'keyCore1', 'keysMessagesObjWA'].every((k) => s.includes(k));
console.log('[patch-remote-exit] verify', JSON.stringify({ evals, banCalls, keeps }));
if (evals !== 0 || banCalls !== 0 || !keeps || failed) {
  console.log('[patch-remote-exit] VERIFY FAILED - حزمة meowsab اتغيرت، راجع الباتش قبل النشر');
  process.exit(1);
}
