import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import * as E from './ludo_engine.js';
import { publicBase } from './web.js';
const DATA_DIR = process.env.SESSION_PATH ? process.env.SESSION_PATH.replace(/\/[^/]*$/, '') : '.';
const FILE = DATA_DIR + '/erin_ludo.json';
const PAGE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'web', 'ludo.html');
const COLORS = { 1: '🔴 الأحمر', 2: '🟢 الأخضر', 3: '🟡 الأصفر', 4: '🔵 الأزرق' };
const numOf = (j) => (j || '').split(':')[0].split('@')[0];
if (!global.ludo) global.ludo = { lobbies: {}, onStart: null };
const L = global.ludo;
L.games ??= {};
L.clients ??= {};
const games = L.games;

const save = () => { try { fs.writeFileSync(FILE, JSON.stringify(Object.values(games).filter(g => !g.over))); } catch {} };
try { for (const g of JSON.parse(fs.readFileSync(FILE, 'utf8'))) if (Date.now() - g.createdAt < 3 * 3600e3) games[g.id] = g; } catch {}

const rnd = (n) => crypto.randomBytes(n).toString('hex');
const find = (id, t) => { const g = games[id]; if (!g || !t) return {}; const p = g.players.find(x => x.token === t); return p ? { g, p } : {}; };
const view = (g, p) => {
  const s = E.publicState(g);
  const legal = (!g.over && E.cur(g).slot === p.slot && g.phase === 'move') ? E.legalMoves(g, p, g.roll) : [];
  return { me: p.slot, state: s, legal, now: Date.now() };
};
const broadcast = (g) => {
  for (const c of (L.clients[g.id] || [])) {
    const p = g.players.find(x => x.slot === c.slot);
    try { c.res.write('data: ' + JSON.stringify(view(g, p)) + '\n\n'); } catch {}
  }
  save();
};
const say = async (g, text) => {
  try {
    const conn = L.conn; if (!conn) return;
    await conn.sendMessage(g.chat, { text, mentions: g.players.map(p => p.jid) });
  } catch (e) { console.log('[ludo] announce failed', e.message); }
};
const afterOver = (g) => {
  if (g.announced || !g.over) return; g.announced = true;
  const lines = g.finished.map((s, i) => { const p = g.players.find(x => x.slot === s); return `${['🥇', '🥈', '🥉', '4️⃣'][i]} ${COLORS[s]}: @${numOf(p.jid)}`; });
  say(g, `🎲🏆 *انتهت لعبة الليدو!*\n\n${lines.join('\n')}\n\nمبروك للفايز 🐦`);
  delete L.lobbies[g.chat];
  setTimeout(() => { delete games[g.id]; delete L.clients[g.id]; save(); }, 10 * 60 * 1000);
};

export function startGame(lb, m, conn) {
  L.conn = conn;
  const id = rnd(3);
  const g = E.newGame(id, lb.chat, lb.slots);
  g.players.forEach(p => { p.token = rnd(12); });
  games[id] = g; lb.state = 'started'; lb.game = id;
  save();
  return g;
}
export const linkFor = (g, p) => `${publicBase()}/ludo/g/${g.id}?t=${p.token}`;
export function gamesOf(jid, name) {
  const n = numOf(jid); const out = [];
  for (const g of Object.values(games)) { if (g.over) continue; const p = g.players.find(x => numOf(x.jid) === n); if (p) out.push({ g, p }); }
  return out;
}

setInterval(() => {
  for (const g of Object.values(games)) {
    if (g.over) continue;
    if (Date.now() > g.deadline) { E.onTimeout(g); broadcast(g); afterOver(g); }
  }
}, 1000).unref?.();

const hits = new Map();
const limited = (t) => { const now = Date.now(); const a = (hits.get(t) || []).filter(x => now - x < 5000); a.push(now); hits.set(t, a); return a.length > 25; };
const json = (res, code, o) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };

global.webRoutes = (global.webRoutes || []).filter(r => r.prefix !== '/ludo');
global.webRoutes.push({
  prefix: '/ludo', handler: async (req, res, url) => {
    const p = url.pathname;
    if (p.startsWith('/ludo/g/')) {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff' });
      return res.end(fs.readFileSync(PAGE));
    }
    const id = url.searchParams.get('g'), t = url.searchParams.get('t');
    const { g, p: me } = find(id, t);
    if (!g) return json(res, 403, { error: 'bad_link' });
    if (limited(t)) return json(res, 429, { error: 'slow_down' });
    if (p === '/ludo/api/state') return json(res, 200, view(g, me));
    if (p === '/ludo/api/events') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive', 'x-accel-buffering': 'no' });
      const c = { res, slot: me.slot };
      (L.clients[g.id] ??= new Set()).add(c);
      res.write('data: ' + JSON.stringify(view(g, me)) + '\n\n');
      const ka = setInterval(() => { try { res.write(': k\n\n'); } catch {} }, 20000);
      req.on('close', () => { clearInterval(ka); L.clients[g.id]?.delete(c); });
      return;
    }
    if (req.method !== 'POST') return json(res, 405, { error: 'post' });
    let r;
    if (p === '/ludo/api/roll') r = E.doRoll(g, me.slot);
    else if (p === '/ludo/api/move') r = E.doMove(g, me.slot, Number(url.searchParams.get('p')));
    else return json(res, 404, { error: 'nope' });
    if (!r.error) { broadcast(g); afterOver(g); }
    return json(res, r.error ? 400 : 200, { ...r, ...view(g, me) });
  },
});
