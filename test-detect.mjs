import { _detect } from './lib/numbers/telegram.js';

const cases = [
  { name: 'prefix card', n: { text: '🇪🇬 Egypt\n201🐋088\n✅ Prefix: 201551', copies: ['201551'], buttons: [] } },
  { name: 'numbers card', n: { text: '☑️ Number\n🇾🇪 Yemen', copies: ['+967781729791', '+96777674242'], buttons: [] } },
  { name: 'real code msg', n: { text: '🔐 كود التحقق الخاص بك\n4821', copies: [], buttons: [] } },
  { name: 'code in copy cell', n: { text: 'وصل كود جديد', copies: ['4821'], buttons: [] } },
  { name: 'bare digits no hint', n: { text: '201503', copies: [], buttons: [] } },
  { name: 'prefix word in arabic', n: { text: 'البادئة 967781\nكود 1234', copies: [], buttons: [] } },
];
for (const c of cases) console.log(c.name.padEnd(22), JSON.stringify(_detect(c.n)));
