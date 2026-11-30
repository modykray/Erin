/* بعض المستخدمين بيبعتوا رسايل ايديها بتبدأ بـ 3EB0 (زي 3EB036FA3FBA14362F6144).
   المكتبة كانت بتتجاهل أي ايدي بيبدأ بـ 3EB0، فكانت رسايل الناس دي بتضيع قبل ما توصل لأي كود.
   الحل: نتجاهل بس ايدي البوت الحقيقي (3EB0 وطوله 12). */
const fs = require('fs');
const path = require('path');
const file = path.join(__dirname, '..', 'node_modules', 'meowsab', 'dist', 'index.mjs');
const before = 'ignore:t=>t?.key?.id?.startsWith("3EB0")||false';
const after = 'ignore:t=>!!(t?.key?.id?.startsWith("3EB0")&&String(t.key.id).length===12)';
try {
  let s = fs.readFileSync(file, 'utf8');
  if (s.includes(after)) console.log('[patch] meowsab ignore already patched');
  else if (s.includes(before)) { fs.writeFileSync(file, s.replace(before, after)); console.log('[patch] meowsab ignore patched'); }
  else console.log('[patch] meowsab ignore pattern not found, skipped');
} catch (e) { console.log('[patch] meowsab patch failed:', e && e.message); }
