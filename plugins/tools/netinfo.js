/* .ايب و .دومين — بيانات عامة من سجلات الإنترنت الرسمية بس (RDAP + DNS over HTTPS).
   مفيش أي بيانات حساب، ولا سكان بورتات، ولا أي حاجة عن ثغرات. */
const UA = 'ErinBot/2.0 (+public metadata lookup)';
const TIMEOUT = 8000;

const fetchJson = async (url, redirects = 0) => {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT);
  try {
    const res = await fetch(url, {
      headers: { accept: 'application/rdap+json, application/json', 'user-agent': UA },
      redirect: 'manual',
      signal: ctrl.signal,
    });
    if (res.status >= 300 && res.status < 400 && redirects < 3) {
      const loc = res.headers.get('location');
      if (!loc) return null;
      const next = new URL(loc, url);
      if (next.protocol !== 'https:') return null;
      clearTimeout(t);
      return fetchJson(next.toString(), redirects + 1);
    }
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
};

const isIp = (s) => /^(\d{1,3}\.){3}\d{1,3}$/.test(s) || /^[0-9a-f:]{2,45}$/i.test(s) && s.includes(':');
const isHost = (s) => /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/i.test(s);

const dnsA = async (name) => {
  const r = await fetchJson(`https://dns.google/resolve?name=${encodeURIComponent(name)}&type=A`);
  return (r?.Answer || []).filter((a) => a.type === 1).map((a) => a.data);
};

const short = (v, n = 60) => String(v ?? '').slice(0, n);

const ipHandler = async (m, { args }) => {
  const q = String((args || [])[0] || '').trim();
  if (!q) return m.reply('*اكتب IP أو اسم موقع*\n> مثال: *.ايب 8.8.8.8* أو *.ايب google.com*');
  let ip = q;
  let resolvedFrom = '';
  if (!isIp(q)) {
    if (!isHost(q)) return m.reply('*ده مش IP ولا اسم موقع صحيح*');
    const list = await dnsA(q);
    if (!list.length) return m.reply('*مالقيتش عنوان IP للاسم ده*');
    ip = list[0];
    resolvedFrom = `\n> ${q} → ${list.slice(0, 3).join(', ')}`;
  }
  const d = await fetchJson(`https://rdap.org/ip/${encodeURIComponent(ip)}`);
  if (!d) return m.reply('*مقدرتش أجيب بيانات السجل للـIP ده دلوقتي*');
  const range = d.startAddress && d.endAddress ? `${d.startAddress} - ${d.endAddress}` : '';
  const text = `🌐 *بيانات IP عامة*\n\n*العنوان:* ${short(ip, 45)}${resolvedFrom}
*الشبكة:* ${short(d.name || '—', 60)}
*المدى:* ${short(range || '—', 70)}
*الدولة:* ${short(d.country || '—', 40)}
*النوع:* ${short(d.type || '—', 20)}
*السجل:* ${short(d.handle || '—', 40)}

> من سجلات RDAP الرسمية. بيانات عامة، مفيش أي حاجة عن الأجهزة أو الثغرات.`;
  return m.reply(text);
};

const domainHandler = async (m, { args }) => {
  const q = String((args || [])[0] || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (!q) return m.reply('*اكتب اسم الدومين*\n> مثال: *.دومين example.com*');
  if (!isHost(q)) return m.reply('*ده مش اسم دومين صحيح*');
  const d = await fetchJson(`https://rdap.org/domain/${encodeURIComponent(q)}`);
  if (!d) return m.reply('*مقدرتش أجيب بيانات الدومين ده دلوقتي*');
  const ev = (name) => (d.events || []).find((e) => e.eventAction === name)?.eventDate || '';
  const registrar = (d.entities || [])
    .filter((e) => (e.roles || []).includes('registrar'))
    .map((e) => (e.vcardArray?.[1] || []).find((x) => x[0] === 'fn')?.[3])
    .filter(Boolean)[0] || '';
  const ns = (d.nameservers || []).map((n) => n.ldhName).filter(Boolean).slice(0, 4).join(', ');
  const ips = await dnsA(q);
  const fmt = (s) => (s ? String(s).slice(0, 10) : '—');
  const text = `🔎 *بيانات دومين*\n\n*الدومين:* ${short(String(d.ldhName || q).toLowerCase(), 60)}
*المسجّل:* ${short(registrar || '—', 60)}
*تاريخ التسجيل:* ${fmt(ev('registration'))}
*آخر تحديث:* ${fmt(ev('last changed'))}
*الانتهاء:* ${fmt(ev('expiration'))}
*الحالة:* ${short((d.status || []).join(', ') || '—', 80)}
*سيرفرات الأسماء:* ${short(ns || '—', 90)}
*عناوين A:* ${short(ips.slice(0, 3).join(', ') || '—', 60)}

> من سجلات RDAP الرسمية + DNS عام. بيانات تسجيل عامة، مفيش أي حاجة عن صاحب الموقع.`;
  return m.reply(text);
};

ipHandler.usage = ['ايب 8.8.8.8'];
ipHandler.category = 'other';
ipHandler.command = ['ايب', 'ip'];

domainHandler.usage = ['دومين example.com'];
domainHandler.category = 'other';
domainHandler.command = ['دومين', 'domain'];

export default [ipHandler, domainHandler];
