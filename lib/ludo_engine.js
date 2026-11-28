// Server-authoritative Ludo engine. Piece pos: -1 base, 0..50 main track (relative), 51..55 home column, 56 finished.
export const START = { 1: 0, 2: 13, 3: 26, 4: 39 };
export const SAFE = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
export const absCell = (slot, rel) => (START[slot] + rel) % 52;
export function newGame(id, chat, lobbySlots) {
  const players = [1, 2, 3, 4].filter(i => lobbySlots[i]).map(i => ({
    slot: i, jid: lobbySlots[i].jid, name: lobbySlots[i].name, token: null,
    pieces: [-1, -1, -1, -1], out: false, timeouts: 0, place: 0,
  }));
  return { id, chat, players, turn: 0, roll: null, sixes: 0, phase: 'roll', finished: [], over: false, log: [], deadline: Date.now() + 60000, seq: 0, createdAt: Date.now() };
}
export const cur = (g) => g.players[g.turn];
export function legalMoves(g, p, roll) {
  const out = [];
  p.pieces.forEach((pos, i) => {
    if (pos === 56) return;
    if (pos === -1) { if (roll === 6) out.push(i); return; }
    if (pos + roll <= 56) out.push(i);
  });
  return out;
}
function nextTurn(g) {
  g.roll = null; g.sixes = 0; g.phase = 'roll';
  for (let k = 1; k <= g.players.length; k++) {
    const idx = (g.turn + k) % g.players.length;
    const p = g.players[idx];
    if (!p.out && p.place === 0) { g.turn = idx; break; }
  }
  g.deadline = Date.now() + 60000;
}
const push = (g, t) => { g.log.push(t); if (g.log.length > 30) g.log.shift(); g.seq++; };
const active = (g) => g.players.filter(p => !p.out && p.place === 0);
function checkOver(g) {
  const act = active(g);
  if (act.length <= 1) {
    if (act.length === 1 && g.players.length > 1) { act[0].place = g.finished.length + 1; g.finished.push(act[0].slot); }
    g.over = true; push(g, 'انتهت اللعبة');
    return true;
  }
  return false;
}
export function doRoll(g, slot, rng = () => 1 + Math.floor(Math.random() * 6)) {
  if (g.over) return { error: 'over' };
  const p = cur(g);
  if (p.slot !== slot) return { error: 'not_your_turn' };
  if (g.phase !== 'roll') return { error: 'must_move' };
  const r = rng();
  g.roll = r; g.lastRoll = { slot: p.slot, v: r, n: (g.lastRoll?.n || 0) + 1 }; p.timeouts = 0;
  if (r === 6) g.sixes++; else g.sixes = 0;
  if (g.sixes >= 3) { push(g, `${p.name} جاب 6 تلات مرات ورا بعض، الدور ضاع`); nextTurn(g); return { ok: true, roll: r, forfeited: true }; }
  const mv = legalMoves(g, p, r);
  if (!mv.length) { push(g, `${p.name} جاب ${r} ومفيش حركة`); const keep6 = false; nextTurn(g); return { ok: true, roll: r, none: true }; }
  g.phase = 'move'; g.deadline = Date.now() + 60000; g.seq++;
  return { ok: true, roll: r, moves: mv };
}
export function doMove(g, slot, pi) {
  if (g.over) return { error: 'over' };
  const p = cur(g);
  if (p.slot !== slot) return { error: 'not_your_turn' };
  if (g.phase !== 'move') return { error: 'roll_first' };
  const mv = legalMoves(g, p, g.roll);
  if (!mv.includes(pi)) return { error: 'illegal' };
  const r = g.roll;
  const from = p.pieces[pi];
  const to = from === -1 ? 0 : from + r;
  p.pieces[pi] = to;
  let bonus = r === 6, captured = 0, finishedPiece = false;
  if (to <= 50) {
    const cell = absCell(p.slot, to);
    if (!SAFE.has(cell)) {
      for (const o of g.players) {
        if (o === p) continue;
        o.pieces.forEach((op, oi) => { if (op >= 0 && op <= 50 && absCell(o.slot, op) === cell) { o.pieces[oi] = -1; captured++; } });
      }
    }
  }
  if (captured) { bonus = true; push(g, `${p.name} أكل ${captured} قطعة 💥`); }
  if (to === 56) { bonus = true; finishedPiece = true; push(g, `${p.name} وصل بقطعة للبيت 🏠`); }
  if (p.pieces.every(x => x === 56)) {
    p.place = g.finished.length + 1; g.finished.push(p.slot);
    push(g, `${p.name} خلّص وجاب المركز ${p.place} 🏆`);
    if (checkOver(g)) return { ok: true, captured, over: true };
    nextTurn(g); return { ok: true, captured, finished: true };
  }
  if (bonus) { g.roll = null; g.phase = 'roll'; g.deadline = Date.now() + 60000; g.seq++; }
  else { push(g, `${p.name} حرّك قطعة`); nextTurn(g); }
  return { ok: true, captured, extra: bonus, finishedPiece };
}
// timeout: auto-play for the current player; 3 consecutive timeouts removes them
export function onTimeout(g) {
  if (g.over) return;
  const p = cur(g);
  const t = p.timeouts + 1;
  p.timeouts = t;
  if (t >= 3) {
    p.out = true; push(g, `${p.name} اتشال من اللعبة (3 أدوار من غير رد)`);
    if (checkOver(g)) return;
    nextTurn(g); return;
  }
  if (g.phase === 'roll') doRoll(g, p.slot);
  p.timeouts = t;
  if (g.phase === 'move' && !g.over && cur(g) === p) {
    const mv = legalMoves(g, p, g.roll);
    // prefer: finish, capture-ish (furthest), else furthest piece
    mv.sort((a, b) => p.pieces[b] - p.pieces[a]);
    doMove(g, p.slot, mv[0]);
  }
  p.timeouts = t;
}
export function publicState(g) {
  return {
    id: g.id, over: g.over, turn: cur(g)?.slot, roll: g.roll, lastRoll: g.lastRoll || null, phase: g.phase, deadline: g.deadline, seq: g.seq, log: g.log.slice(-8),
    players: g.players.map(p => ({ slot: p.slot, name: p.name, pieces: p.pieces, out: p.out, place: p.place })),
  };
}
