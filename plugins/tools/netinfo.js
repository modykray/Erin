/* .ايب و .دومين — بيانات عامة من سجلات الإنترنت الرسمية بس.
   بناخد خرايط RDAP الرسمية من IANA (data.iana.org) ونسأل سيرفر السجل نفسه،
   مش وسيط مشترك، عشان نتجنب حدود المعدل. مفيش بيانات حساب ولا سكان ولا ثغرات. */
const UA = 'ErinBot/2.0 (public registry metadata)';
const TIMEOUT = 8000;
const BOOT_TTL = 6 * 3600 * 1000;
const boot = { ipv4: null, ipv6: null, dns: null, at: 0 };

const fetchJson = async (url) => {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT);
  try {
    const res = await fetch(url, { headers: { accept: 'application/rdap+json, application/json', 'user-agent': UA }, signal: ctrl.signal });
    if (!res.ok) return { status: res.status, data: null };
    return { status: res.status, data: await res.json() };
  } catch {
    return { status: 0, data: null };
  } finally {
    clearTimeout(t);
  }
};

const loadBoot = async () => {
  if (boot.at && Date.now() - boot.at < BOOT_TTL) return boot;
  const [v4, v6, dns] = await Promise.all([
    fetchJson('https://data.iana.org/rdap/ipv4.json'),
    fetchJson('https://data.iana.org/rdap/ipv6.json'),
    fetchJson('https://data.iana.org/rdap/dns.json'),
  ]);
  if (v4.data) boot.ipv4 = v4.data.services || [];
  if (v6.data) boot.ipv6 = v6.data.services || [];
  if (dns.data) boot.dns = dns.data.services || [];
  if (boot.ipv4 || boot.ipv6 || boot.dns) boot.at = Date.now();
  return boot;
};

/* ===== تحويل العناوين ===== */
const ipv4ToInt = (ip) => {
  const p = String(ip).split('.').map(Number);
  if (p.length !== 4 || p.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return ((p[0] * 256 + p[1]) * 256 + p[2]) * 256 + p[3];
};

const ipv6ToBig = (ip) => {
  let s = String(ip).toLowerCase();
  if (!s.includes(':')) return null;
  s = s.replace(/%.*$/, '');
  const dbl = s.split('::');
  if (dbl.length > 2) return null;
  const head = dbl[0] ? dbl[0].split(':') : [];
  const tail = dbl[1] !== undefined && dbl[1] ? dbl[1].split(':') : [];
  const fill = 8 - head.length - tail.length;
  if (fill < 0 || (dbl.length === 1 && fill !== 0)) return null;
  const parts = [...head, ...Array(dbl.length === 2 ? fill : 0).fill('0'), ...tail];
  if (parts.length !== 8 || parts.some((h) => !/^[0-9a-f]{1,4}$/.test(h))) return null;
  return parts.reduce((acc, h) => (acc << 16n) + BigInt(parseInt(h, 16)), 0n);
};

const isIpv4 = (s) => ipv4ToInt(s) !== null;
const isIpv6 = (s) => String(s).includes(':') && ipv6ToBig(s) !== null;
const isHost = (s) => /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/i.test(s);

const dnsA = async (name) => {
  const r = await fetchJson(`https://dns.google/resolve?name=${encodeURIComponent(name)}&type=A`);
  return (r.data?.Answer || []).filter((a) => a.type === 1).map((a) => a.data);
};

/* ===== اختيار سيرفر السجل ===== */
const pickIpService = async (ip) => {
  const b = await loadBoot();
  const v4 = isIpv4(ip);
  const services = v4 ? b.ipv4 : b.ipv6;
  if (!services) return null;
  const value = v4 ? ipv4ToInt(ip) : ipv6ToBig(ip);
  const bits = v4 ? 32 : 128;
  for (const [ranges, urls] of services) {
    for (const range of ranges || []) {
      const [net, prefixRaw] = String(range).split('/');
      const prefix = Number(prefixRaw);
      const netVal = v4 ? ipv4ToInt(net) : ipv6ToBig(net);
      if (netVal === null || !Number.isFinite(prefix)) continue;
      const hostBits = BigInt(bits - prefix);
      const mask = hostBits === 0n ? (1n << BigInt(bits)) - 1n : ((1n << BigInt(bits)) - 1n) ^ ((1n << hostBits) - 1n);
      if ((BigInt(value) & mask) === (BigInt(netVal) & mask)) return urls?.[0] || null;
    }
  }
  return null;
};

const pickDnsService = async (domain) => {
  const b = await loadBoot();
  if (!b.dns) return null;
  const tld = String(domain).split('.').pop();
  for (const [tlds, urls] of b.dns) {
    if ((tlds || []).includes(tld)) return urls?.[0] || null;
  }
  return null;
};

const short = (v, n = 70) => String(v ?? '').slice(0, n);
const card = (title, lines, note) =>
  `${title}\n\n${lines.filter(Boolean).join('\n')}\n\n> ${note}`;

/* ===== .ايب ===== */
const ipHandler = async (m, { args }) => {
  const q = String((args || [])[0] || '').trim();
  if (!q) return m.reply('*اكتب IP أو اسم موقع*\n> مثال: *.ايب 8.8.8.8* أو *.ايب google.com*');

  let ip = q;
  let from = '';
  if (!isIpv4(q) && !isIpv6(q)) {
    if (!isHost(q)) return m.reply('*ده مش IP ولا اسم موقع صحيح*');
    const list = await dnsA(q);
    if (!list.length) return m.reply('*مالقيتش عنوان IP للاسم ده*');
    ip = list[0];
    from = `*الاسم:* ${short(q, 60)}\n*عناوين A:* ${short(list.slice(0, 3).join(', '), 70)}`;
  }

  const base = await pickIpService(ip);
  if (!base) return m.reply('*مفيش سجل RDAP معروف للنطاق ده*');
  const url = base.endsWith('/') ? `${base}ip/${ip}` : `${base}/ip/${ip}`;
  const { status, data } = await fetchJson(url);
  if (!data) {
    console.log('[ERIN-NET] ip-lookup-fail', JSON.stringify({ status, host: (() => { try { return new URL(base).host; } catch { return ''; } })() }));
    return m.reply(status === 404 ? '*الـIP ده مش موجود في السجل*' : '*سيرفر السجل مش رادّ دلوقتي. جرّب تاني*');
  }
  const range = data.startAddress && data.endAddress ? `${data.startAddress} - ${data.endAddress}` : '';
  const text = card('🌐 *بيانات IP عامة*', [
    `*العنوان:* ${short(ip, 45)}`,
    from,
    `*الشبكة:* ${short(data.name || '—', 60)}`,
    `*المدى:* ${short(range || '—', 70)}`,
    `*الدولة:* ${short(data.country || '—', 40)}`,
    `*النوع:* ${short(data.type || '—', 20)}`,
    `*السجل:* ${short(data.handle || '—', 40)}`,
  ], 'من سجلات RDAP الرسمية. بيانات عامة، مفيش أي حاجة عن الأجهزة أو الثغرات.');
  return m.reply(text);
};

/* ===== .دومين ===== */
const domainHandler = async (m, { args }) => {
  const q = String((args || [])[0] || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (!q) return m.reply('*اكتب اسم الدومين*\n> مثال: *.دومين example.com*');
  if (!isHost(q)) return m.reply('*ده مش اسم دومين صحيح*');

  const base = await pickDnsService(q);
  if (!base) return m.reply('*مفيش سجل RDAP معروف للامتداد ده*');
  const url = base.endsWith('/') ? `${base}domain/${q}` : `${base}/domain/${q}`;
  const { status, data } = await fetchJson(url);
  if (!data) {
    console.log('[ERIN-NET] domain-lookup-fail', JSON.stringify({ status, domain: q }));
    return m.reply(status === 404 ? '*الدومين ده مش مسجل أو مش موجود في السجل*' : '*سيرفر السجل مش رادّ دلوقتي. جرّب تاني*');
  }

  const ev = (name) => (data.events || []).find((e) => e.eventAction === name)?.eventDate || '';
  const registrar = (data.entities || [])
    .filter((e) => (e.roles || []).includes('registrar'))
    .map((e) => (e.vcardArray?.[1] || []).find((x) => x[0] === 'fn')?.[3])
    .filter(Boolean)[0] || '';
  const ns = (data.nameservers || []).map((n) => n.ldhName).filter(Boolean).slice(0, 4).join(', ');
  const ips = await dnsA(q);
  const fmt = (s) => (s ? String(s).slice(0, 10) : '—');

  const text = card('🔎 *بيانات دومين*', [
    `*الدومين:* ${short(String(data.ldhName || q).toLowerCase(), 60)}`,
    `*المسجّل:* ${short(registrar || '—', 60)}`,
    `*تاريخ التسجيل:* ${fmt(ev('registration'))}`,
    `*آخر تحديث:* ${fmt(ev('last changed'))}`,
    `*الانتهاء:* ${fmt(ev('expiration'))}`,
    `*الحالة:* ${short((data.status || []).join(', ') || '—', 90)}`,
    `*سيرفرات الأسماء:* ${short(ns || '—', 90)}`,
    `*عناوين A:* ${short(ips.slice(0, 3).join(', ') || '—', 60)}`,
  ], 'من سجلات RDAP الرسمية + DNS عام. بيانات تسجيل عامة، مفيش أي حاجة عن صاحب الموقع.');
  return m.reply(text);
};

ipHandler.usage = ['ايب 8.8.8.8'];
ipHandler.category = 'other';
ipHandler.command = ['ايب', 'ip'];

domainHandler.usage = ['دومين example.com'];
domainHandler.category = 'other';
domainHandler.command = ['دومين', 'domain'];

export default [ipHandler, domainHandler];
