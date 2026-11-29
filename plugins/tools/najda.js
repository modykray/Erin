/* نجدة: أقرب مستشفى/صيدلية/قسم شرطة/سوبر ماركت/مطعم + أرقام الطوارئ الرسمية */
const UA = 'ErinBot/1.0 (WhatsApp bot)';
const RADIUS = 2500;
const MAX_D = 2500;

const EMERGENCY = [
  ['🚓 شرطة النجدة', '122'],
  ['🚑 الإسعاف', '123'],
  ['🚒 الحماية المدنية (مطافي)', '180'],
  ['🛡️ الأمن العام', '115'],
  ['💻 جرائم تقنية المعلومات', '108'],
];

const CATS = [
  { label: '🏥 مستشفيات', q: 'مستشفى', am: 'hospital' },
  { label: '💊 صيدليات', q: 'صيدلية', am: 'pharmacy' },
  { label: '🚓 أقسام شرطة', q: 'قسم شرطة', am: 'police' },
  { label: '🛒 سوبر ماركت', q: 'سوبر ماركت', am: 'supermarket' },
  { label: '🍽️ مطاعم', q: 'مطعم', am: 'restaurant' },
];

const norm = (t) => (t || '').replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).trim();

const geo = async (q) => {
  const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=jsonv2&limit=1&countrycodes=eg&accept-language=ar`;
  const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20000) });
  const j = await r.json();
  if (!Array.isArray(j) || !j.length) return null;
  return { lat: parseFloat(j[0].lat), lon: parseFloat(j[0].lon), name: j[0].display_name };
};

const dist = (a, b, c, d) => {
  const R = 6371000, rad = (x) => (x * Math.PI) / 180;
  const dLat = rad(c - a), dLon = rad(d - b);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a)) * Math.cos(rad(c)) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
};

const overpass = async (lat, lon) => {
  const body = `[out:json][timeout:20];(` +
    CATS.map((c) => `node(around:${RADIUS},${lat},${lon})[amenity="${c.am}"];`).join('') +
    `node(around:${RADIUS},${lat},${lon})[shop="supermarket"];node(around:${RADIUS},${lat},${lon})[shop="convenience"];` +
    `);out center 60;`;
  const r = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'data=' + encodeURIComponent(body),
    signal: AbortSignal.timeout(25000),
  });
  const j = await r.json();
  const els = (j?.elements || []).filter((e) => e.tags?.name);
  const out = {};
  for (const e of els) {
    const am = e.tags.amenity || (e.tags.shop === 'supermarket' || e.tags.shop === 'convenience' ? 'supermarket' : '');
    const cat = CATS.find((c) => c.am === am);
    if (!cat) continue;
    (out[cat.am] ||= []).push({
      name: e.tags.name,
      d: dist(lat, lon, e.lat ?? e.center?.lat, e.lon ?? e.center?.lon),
      phone: e.tags.phone || e.tags['contact:phone'] || '',
    });
  }
  return out;
};

const nominatimPlaces = async (lat, lon) => {
  const out = {};
  const d = 0.045;
  for (const c of CATS) {
    try {
      const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(c.q)}&format=jsonv2&limit=4&bounded=1&countrycodes=eg&accept-language=ar` +
        `&viewbox=${lon - d},${lat - d},${lon + d},${lat + d}`;
      const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(15000) });
      const j = await r.json();
      if (Array.isArray(j) && j.length) {
        const kw = c.q.replace(' ', '');
        out[c.am] = j
          .filter((p) => p.name && p.name.replace(/\s/g, '').includes(kw.slice(0, 4)))
          .map((p) => ({ name: p.name, d: dist(lat, lon, parseFloat(p.lat), parseFloat(p.lon)), phone: '' }));
      }
      await new Promise((res) => setTimeout(res, 1100));
    } catch {}
  }
  return out;
};

const render = (place, data) => {
  let txt = `*🆘 نجدة — ${place.name.split(',').slice(0, 2).join(', ')}*\n\n`;
  let any = false;
  for (const c of CATS) {
    const list = (data[c.am] || []).filter((x) => x.name && x.d <= MAX_D).sort((a, b) => a.d - b.d).slice(0, 3);
    if (!list.length) continue;
    any = true;
    txt += `*${c.label}*\n` + list.map((x) => `• ${x.name} — ${x.d} متر${x.phone ? `\n  📞 ${x.phone}` : ''}`).join('\n') + '\n\n';
  }
  if (!any) txt += `_مفيش أماكن موثقة على الخريطة في حدود ${MAX_D} متر من المكان ده. جرب اسم منطقة أو شارع أوضح._\n\n`;
  txt += `*☎️ أرقام الطوارئ الرسمية*\n` + EMERGENCY.map(([n, v]) => `• ${n}: ${v}`).join('\n');
  txt += `\n\n_المصدر: خريطة OpenStreetMap المفتوحة، والأرقام من وزارة الداخلية ووزارة الصحة. مش بختارع أرقام ولا عناوين._`;
  return txt;
};

const handler = async (m, { text }) => {
  const q = norm(text).replace(/^(في|ف)\s+/, '');
  if (!q) return m.reply('*🆘 اكتب المكان*\nمثال: .نجدة القاهرة شارع الجيش');
  const place = await geo(q).catch(() => null);
  if (!place) return m.reply(`*❌ مش لاقي "${q}" على الخريطة*\nجرب: .نجدة القاهرة مدينة نصر\n\n*☎️ أرقام الطوارئ:*\n` + EMERGENCY.map(([n, v]) => `• ${n}: ${v}`).join('\n'));
  let data = {};
  try { data = await overpass(place.lat, place.lon); } catch (e) { console.log('[NAJDA] overpass failed', e?.message); }
  const count = Object.values(data).reduce((a, b) => a + b.length, 0);
  if (!count) { try { data = await nominatimPlaces(place.lat, place.lon); } catch (e) { console.log('[NAJDA] nominatim failed', e?.message); } }
  console.log('[NAJDA] q=', q, 'overpass=', count, 'cats=', Object.keys(data).length);
  return m.reply(render(place, data));
};
handler.usage = ['نجدة'];
handler.category = 'tools';
handler.command = ['نجدة', 'النجدة', 'نجده'];
export default handler;
