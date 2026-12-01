/* باتشات على meowsab بعد التنصيب */
const fs = require('fs');
const path = require('path');
const file = path.join(__dirname, '..', 'node_modules', 'meowsab', 'dist', 'index.mjs');

const edits = [
  {
    name: 'ignore 3EB0 ids',
    before: 'ignore:t=>t?.key?.id?.startsWith("3EB0")||false',
    after: 'ignore:t=>!!(t?.key?.id?.startsWith("3EB0")&&String(t.key.id).length===12)',
  },
  {
    name: 'import live WA web version helper',
    before: 'useMultiFileAuthState}from\'@whiskeysockets/baileys\'',
    after: 'useMultiFileAuthState,fetchLatestWaWebVersion}from\'@whiskeysockets/baileys\'',
  },
  {
    /* الكلاينت الأساسي بس: نسخة واتساب الحقيقية بدل نسخة ريبو بايليز (405 قبل البيرنق) */
    name: 'main client uses live WA web version',
    before: 'let{version:n}=await fetchLatestBaileysVersion(),{state:s,saveCreds:r}=await useMultiFileAuthState(this.config.sessionPath);this.credsSaver=r;',
    after: 'let{version:n,isLatest:L,error:E}=await fetchLatestWaWebVersion(),{state:s,saveCreds:r}=await useMultiFileAuthState(this.config.sessionPath);this.credsSaver=r;console.log("[ERIN-WAVER]",JSON.stringify({v:Array.isArray(n)?n.slice(0,3):null,latest:!!L,err:!!E,src:L?"live":"fallback"}));',
  },
];

try {
  let s = fs.readFileSync(file, 'utf8');
  for (const e of edits) {
    if (s.includes(e.after)) { console.log('[patch] meowsab', e.name, 'already patched'); continue; }
    if (!s.includes(e.before)) { console.log('[patch] meowsab', e.name, 'pattern not found, skipped'); continue; }
    s = s.replace(e.before, e.after);
    console.log('[patch] meowsab', e.name, 'patched');
  }
  fs.writeFileSync(file, s);
} catch (e) { console.log('[patch] meowsab patch failed:', e && e.message); }
