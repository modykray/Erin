import { parsePost, keysOf, matches } from './lib/numbers/otp.js';

const T = (s) => ({ _: 'textPlain', text: s });
const P = (s) => ({ _: 'pageBlockParagraph', text: T(s) });
const btnCell = (label, copy) => ({ text: { _: 'textButton', text: T(label), type: { _: 'textAnchor', copyText: copy } } });
const txtCell = (s) => ({ text: T(s) });

const rich = (id, head, row1, prefix, code) => ({
  id, date: new Date('2026-12-06T15:13:45Z'),
  raw: { richMessage: { blocks: [
    P(head),
    { _: 'pageBlockTable', rows: [
      { cells: [txtCell(row1), txtCell('🤟 #AR')] },
      { cells: [btnCell('✅ 𝐏𝐫𝐞𝐟𝐢𝐱', prefix), btnCell(`🛡 ${code}`, code)] },
    ] },
  ] } },
});

let fail = 0;
const eq = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) { fail++; console.log('FAIL', name, 'got', JSON.stringify(got), 'want', JSON.stringify(want)); }
  else console.log('ok  ', name, JSON.stringify(got));
};

const p1 = parsePost(rich(214202, '📞 𝐄𝐠𝐲𝐩𝐭 🇪🇬', '#EG 201🐋551', '201557', '226182'));
eq('cc', p1.cc, 'EG');
eq('head3', p1.head3, '201');
eq('tail', p1.tail, '551');
eq('prefix', p1.prefix, '201557');
eq('code', p1.code, '226182');
eq('status', p1.status, '📞');
eq('id', p1.id, 214202);

/* كود ٤ أرقام (🚫) */
const p2 = parsePost(rich(214215, '🚫 𝐆𝐮𝐢𝐧𝐞𝐚-𝐁𝐢𝐬𝐬𝐚𝐮 🇬🇼', '#GW 245🐋683', '245969', '3689'));
eq('short code', p2.code, '3689');
eq('short tail', p2.tail, '683');

/* بوست نص عادي (مفيش بريفكس) → مش هيطابق */
const plain = parsePost({ id: 214193, date: new Date(), raw: { richMessage: null }, text: '│ 🇬🇼 #GW 245📱3340 #EN 📱' });
eq('plain prefix', plain.prefix, null);
eq('plain tail', plain.tail, '3340');
eq('plain match blocked', matches(plain, keysOf('245969123340')), false);

/* المطابقة */
const n = '201557123551';
eq('keys', keysOf(n), { number: n, head3: '201', prefix6: '201557', tail3: '551' });
eq('match same number', matches(p1, keysOf(n)), true);
eq('no match other tail', matches(p1, keysOf('201557123552')), false);
eq('no match other prefix', matches(p1, keysOf('201555123551')), false);

/* نفس آخر ٣ ببريفكس تاني (اللي شفناه في القناة كتير) */
eq('tail collision blocked', matches(p1, keysOf('967782123551')), false);

console.log(fail ? `\n${fail} FAILED` : '\nall parse tests passed');
process.exit(fail ? 1 : 0);
