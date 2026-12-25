/* The table's game state and every action on it. No screen code here, so a relay can run the same file later.
   apply(G, action) changes G and returns nothing; what happened is added to G.log. Anything random comes from action.seed,
   so the same actions always give the same game. a.p is whose cards or numbers it is about, a.by who did it (if left out, the same player).
   Board positions are in quarters of a card: a card is 4 wide and 4 tall. A board of r rows is 4r tall and 9r wide, so it
   keeps its shape as it grows and shrinks. Drawings (G.ink) are in thousandths of a board's width. */
export const D = {};                       // card facts by Scryfall id: {name, uid, type, tline, mv, p, t, back, tokens}
export const PILES = ['cmd', 'lib', 'gy', 'ex', 'hand'];
export const ZN = { cmd: 'the command zone', lib: 'the library', gy: 'the graveyard', ex: 'exile', hand: 'hand', bf: 'the table' };
export const MINROWS = 4, MAXROWS = 9;
export const wide = (G, b) => G.rows[b] * 9;
export const def = (c) => D[c.d];
export const kind = (c) => c.k || def(c).type; // c.k is the type of the other side while a double-sided card shows it
export const named = (c) => (c.down ? 'a face-down card' : (c.face && def(c).name.split(' // ')[1]) || def(c).name);
export const permanent = (c) => c.down || !['Instant', 'Sorcery'].includes(kind(c));

export function rnd(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function shuffle(a, seed) { const r = rnd(seed); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } }

export const LIFE = 40; // everyone starts with this much
export function newGame(players, seed) {
  const G = { n: 0, cards: {}, P: [], turn: { p: 0, n: 1 }, first: 0, monarch: -1, rows: { 0: 4, 1: 4, 2: 4, 3: 4 }, ink: [], log: [] };
  players.forEach((q, o) => {
    const P = { name: q.name, life: LIFE, lib: [], hand: [], gy: [], ex: [], cmd: [], tax: {}, dmg: {}, ctr: {}, kept: false, hand7: 7, st: { draw: 0, land: 0, spell: 0, mill: 0, lost: 0, dealt: 0 } };
    const add = (d, z) => { const id = 'c' + ++G.n; G.cards[id] = { id, d, o, z, n: 0, ctr: {}, kw: [] }; P[z].push(id); };
    q.cmd.forEach((d) => add(d, 'cmd')); q.main.forEach((d) => add(d, 'lib'));
    shuffle(P.lib, seed + o * 7919); G.P.push(P);
  });
  return G;
}

/* ---------- where cards sit ---------- */
export const on = (G, b) => Object.values(G.cards).filter((c) => c.z === 'bf' && c.b === String(b));
const foot = (c) => (c.tap ? [c.x - 0.8, c.y + 0.57, 5.6, 2.86] : [c.x, c.y, 4, 4]);
const cell = (c) => [c.x, c.y, 4, 4];
const free = (cs, x, y, w, f = foot) => !cs.some((c) => { const [a, b, W, H] = f(c); return a < x + w - 0.01 && a + W > x + 0.01 && b < y + 3.99 && b + H > y + 0.01; });
function rowsFor(G, b, c) {
  const more = []; for (let y = 16; y < G.rows[b] * 4; y += 4) more.push(y);
  return c && kind(c) === 'Land' && !c.down ? [12, ...more, 8, 4, 0] : c && kind(c) === 'Creature' ? [0, 4, 8, ...more, 12] : [4, 8, 0, ...more, 12];
}
/* Cards other than lands keep a little room on both sides, so a tapped one does not cover its neighbor's numbers. */
function gap(G, b, c, cs, f) {
  const W = wide(G, b), rows = rowsFor(G, b, c); if (c && (c.down || kind(c) !== 'Land')) for (const y of rows.slice(0, -1)) for (let x = 0; x <= W - 4; x++) { const l = Math.max(0, x - 1); if (free(cs, l, y, Math.min(x + 5, W) - l, f)) return { x, y }; }
  for (const y of rows) for (let x = 0; x <= W - 4; x++) if (free(cs, x, y, 4, f)) return { x, y };
}
/* A sensible open spot: the same land or token overlaps the last one, anything else gets its own space. */
export function spot(G, b, c) {
  b = String(b); const cs = on(G, b).filter((o) => o.id !== c.id);
  if (!c.down && (c.tok || kind(c) === 'Land')) {
    const same = cs.filter((o) => def(o).name === def(c).name && !o.down).sort((p, q) => q.x - p.x)[0];
    if (same) { const run = cs.filter((o) => def(o).name === def(c).name && o.y === same.y), rest = cs.filter((o) => !run.includes(o)); if (run.length < 8 && same.x < wide(G, b) - 4 && free(rest, same.x + 1, same.y, 4)) return { x: same.x + 1, y: same.y }; }
  }
  const g = gap(G, b, c, cs) || gap(G, b, c, cs, cell); if (g) return g;
  if (G.rows[b] < MAXROWS) { G.rows[b]++; return gap(G, b, c, cs, cell); }
  return { x: (cs.length * 3) % (wide(G, b) - 4), y: (cs.length * 2) % (G.rows[b] * 4 - 4) };
}
/* A board always keeps one open spot, so it grows before it is full. It shrinks again once everything fits a smaller one with
   four spots to spare; cards that would be left outside move to the nearest open spot. Tapping never changes the size. */
function open(r, cs, need) { let n = 0; for (let y = 0; y < r * 4; y += 4) for (let x = 0; x <= r * 9 - 4; x++) if (free(cs, x, y, 4, cell)) { if (++n >= need) return true; x += 3; } return false; }
function near(r, cs, c) { for (const step of [4, 1]) { let best = null, far = 1e9; for (let y = 0; y <= r * 4 - 4; y += step) for (let x = 0; x <= r * 9 - 4; x++) { const d = Math.abs(x - c.x) + 2 * Math.abs(y - c.y); if (d < far && free(cs, x, y, 4, cell)) { far = d; best = { x, y }; } } if (best) return best; } }
function smaller(G, b, cs) {
  const r = G.rows[b] - 1, fits = (c) => c.x <= r * 9 - 4 && c.y <= r * 4 - 4, at = cs.filter(fits), moved = [];
  for (const c of cs.filter((k) => !fits(k)).sort((p, q) => p.n - q.n)) { const s = near(r, at, c); if (!s) return false; at.push(s); moved.push([c, s]); }
  if (!open(r, at, 4)) return false; moved.forEach(([c, s]) => Object.assign(c, s)); G.rows[b] = r; return true;
}
function room(G) { for (const b of '0123') { const cs = on(G, b); while (G.rows[b] < MAXROWS && !open(G.rows[b], cs, 1)) G.rows[b]++; while (G.rows[b] > MINROWS && smaller(G, b, cs)); } }

/* ---------- moving ---------- */
function put(G, id, to) {
  const c = G.cards[id], P = G.P[c.o], was = { z: c.z, b: c.b };
  if (c.z !== 'bf') P[c.z].splice(P[c.z].indexOf(id), 1);
  if (to.z !== 'bf') {
    if (c.tok) { delete G.cards[id]; return was; }
    G.cards[id] = { id, d: c.d, o: c.o, z: to.z, n: 0, ctr: {}, kw: [] };
    const A = P[to.z]; to.at === undefined ? (to.z === 'hand' ? A.push(id) : A.unshift(id)) : A.splice(to.at < 0 ? A.length : to.at, 0, id);
    return was;
  }
  c.z = 'bf'; c.b = String(to.b); c.n = ++G.n; if (to.down) c.down = 1; if (to.face) { c.face = 1; c.k = to.k; }
  const s = to.x === undefined ? spot(G, c.b, c) : to;
  c.x = Math.max(0, Math.min(wide(G, c.b) - 4, s.x)); c.y = Math.max(0, Math.min(G.rows[c.b] * 4 - 4, s.y));
  if (was.z !== 'bf') { const st = G.P[c.o].st; if (was.z === 'hand' || was.z === 'cmd') kind(c) === 'Land' ? st.land++ : st.spell++; }
  if (was.z === 'cmd') P.tax[id] = (P.tax[id] || 0) + 1;
  return was;
}
const list = (a) => { const m = new Map(); a.forEach((x) => m.set(x, (m.get(x) || 0) + 1)); const s = [...m].map(([k, n]) => (n > 1 ? `${n} ${k}` : k)); return s.length > 5 ? `${a.length} cards` : s.length > 1 ? s.slice(0, -1).join(', ') + ' and ' + s.at(-1) : s[0]; };
const cardsN = (n) => (n === 1 ? 'a card' : n + ' cards');

function moveText(G, a, was, name, who) {
  const to = a.to, f = was.z, P = G.P;
  if (to.z === 'bf') {
    if (f === 'bf') return was.b === String(to.b) ? '' : `${who} moved ${name} to ${P[to.b].name}'s board`;
    const where = +to.b === a.p ? '' : ` on ${P[to.b].name}'s board`;
    return f === 'cmd' ? `${who} cast ${name} from the command zone${where}` : f === 'hand' ? `${who} played ${name}${where}` : `${who} put ${name} into play from ${ZN[f]}${where}`;
  }
  const at = to.z === 'lib' ? (to.at === -1 ? 'the bottom of the library' : 'the top of the library') : ZN[to.z];
  return `${who} put ${name} ${to.z === 'hand' ? 'into' : to.z === 'lib' ? 'on' : 'into'} ${at}`;
}

/* ---------- actions ----------
   In a game with others a card can be gone by the time an action on it arrives, so every action skips cards that are not there. */
const A = {
  move(G, a, say) {
    const ids = a.ids.filter((id) => G.cards[id]); if (!ids.length) return;
    const groups = new Map();
    for (const id of ids) {
      const c = G.cards[id], hid = (c.z === 'hand' || c.z === 'lib') && (a.to.z === 'hand' || a.to.z === 'lib'), nm = hid ? 'a card' : a.to.down ? 'a face-down card' : named(a.to.face ? { ...c, face: 1 } : c);
      const at = a.at?.[id], was = put(G, id, { ...a.to, ...(at || {}) }), t = moveText(G, a, was, '\u0001', G.P[a.p].name);
      if (t) { const e = groups.get(t) || [[], []]; e[0].push(nm); if (!hid && !a.to.down) e[1].push(c.d + (a.to.face ? '/back' : '')); groups.set(t, e); }
    }
    for (const [t, [ns, cs]] of groups) say(t.replace('\u0001', ns.every((x) => x === 'a card') ? cardsN(ns.length) : list(ns)), 0, 0, cs);
  },
  tap(G, a) { a.ids.forEach((id) => { const c = G.cards[id]; if (c?.z === 'bf') c.tap = a.v ? 1 : 0; }); },
  untap(G, a, say) {
    let held = 0; for (const c of on(G, a.p)) { if (!c.tap) continue; if (c.ctr.stun) { c.ctr.stun--; if (!c.ctr.stun) delete c.ctr.stun; held++; } else if (c.kw.includes('frozen') || /doesn.t untap during your untap step/i.test(def(c).text || '')) held++; else c.tap = 0; }
    say(`${G.P[a.p].name} untapped${held ? `, ${held} stayed tapped` : ''}`);
  },
  draw(G, a, say) { const P = G.P[a.p], n = Math.min(a.n, P.lib.length); for (let i = 0; i < n; i++) put(G, P.lib[0], { z: 'hand' }); P.st.draw += n; say(n ? `${P.name} drew ${cardsN(n)}` : `${P.name} has no cards left to draw`, 'draw' + a.p); },
  mill(G, a, say) { const P = G.P[a.p], ns = [], cs = []; for (let i = 0; i < a.n && P.lib.length; i++) { ns.push(def(G.cards[P.lib[0]]).name); cs.push(G.cards[P.lib[0]].d); put(G, P.lib[0], { z: 'gy' }); } P.st.mill += ns.length; if (ns.length) say(`${P.name} milled ${list(ns)}`, 0, 0, cs); },
  shuffle(G, a, say) { shuffle(G.P[a.p].lib, a.seed); say(`${G.P[a.p].name} shuffled`); },
  /* The end of a scry, surveil, cascade or reveal: each card looked at goes somewhere. */
  sort(G, a, say) {
    a = { ...a, cards: a.cards.filter((x) => G.cards[x.id]?.z === 'lib') }; if (!a.cards.length) return; // someone may have moved one meanwhile
    const P = G.P[a.p], by = (z) => a.cards.filter((x) => x.to === z).map((x) => x.id), n = {}, cs = ['bf', 'gy', 'ex'].flatMap(by).map((id) => G.cards[id].d);
    by('top').reverse().forEach((id) => put(G, id, { z: 'lib' }));
    const bot = by('bottom'); if (a.seed) shuffle(bot, a.seed); bot.forEach((id) => put(G, id, { z: 'lib', at: -1 }));
    for (const z of ['hand', 'gy', 'ex']) by(z).forEach((id) => put(G, id, { z })); by('bf').forEach((id) => put(G, id, { z: 'bf', b: a.p }));
    a.cards.forEach((x) => (n[x.to] = (n[x.to] || 0) + 1));
    const w = { top: 'on top', bottom: 'on the bottom', hand: 'to hand', gy: 'to the graveyard', ex: 'to exile', bf: 'into play' };
    say(`${P.name} ${a.open ? 'put' : 'looked at ' + cardsN(a.cards.length) + ':'} ${Object.entries(n).map(([z, k]) => k + ' ' + w[z]).join(', ')}`, 0, 0, cs);
  },
  say(G, a, say) { say(a.text, 0, 0, a.c); },
  life(G, a, say) {
    const P = G.P[a.p]; P.life += a.n; if (a.n < 0) { P.st.lost -= a.n; if (a.from >= 0 && a.from !== a.p) G.P[a.from].st.dealt -= a.n; }
    if (a.cmd && a.from >= 0) P.dmg[a.from] = Math.max(0, (P.dmg[a.from] || 0) - a.n);
    const last = G.log.at(-1), key = `life${a.p}/${a.from ?? ''}/${a.cmd ? 1 : 0}`, same = last?.key === key && !last.un && a.at - last.at < 4000, sum = same ? last.sum + a.n : a.n; if (same) { G.joined = last.ns; G.log.pop(); }
    say(`${P.name} ${sum < 0 ? 'lost' : 'gained'} ${Math.abs(sum)} life${a.from >= 0 ? ` from ${G.P[a.from].name}${a.cmd ? "'s commander" : ''}` : ''}, now ${P.life}`, key, sum);
  },
  pctr(G, a, say) { const P = G.P[a.p]; P.ctr[a.k] = Math.max(0, (P.ctr[a.k] || 0) + a.n); say(`${P.name} has ${P.ctr[a.k]} ${a.k}`, 'pc' + a.p + a.k); },
  ctr(G, a, say) { a = { ...a, ids: a.ids.filter((id) => G.cards[id]) }; if (!a.ids.length) return; for (const id of a.ids) { const c = G.cards[id]; const v = (c.ctr[a.k] || 0) + a.n; if (v > 0 || (a.k === '+1/+1' && v)) c.ctr[a.k] = v; else delete c.ctr[a.k]; } const c = G.cards[a.ids[0]]; say(`${a.ids.length > 1 ? a.ids.length + ' cards' : named(c)}: ${a.n > 0 ? '+' : '−'}${Math.abs(a.n)} ${a.k} counter`, 'ct' + a.ids + a.k, 0, a.ids.map((i) => G.cards[i]).filter((x) => x && !x.down).map((x) => x.d)); },
  kw(G, a) { for (const id of a.ids) { const c = G.cards[id]; if (!c) continue; c.kw = c.kw.includes(a.k) ? c.kw.filter((x) => x !== a.k) : [...c.kw, a.k]; } },
  note(G, a) { if (G.cards[a.id]) G.cards[a.id].note = a.text.slice(0, 24); },
  face(G, a, say) { const c = G.cards[a.id]; if (!c) return; c.face = c.face ? 0 : 1; if (c.face && a.k) c.k = a.k; else delete c.k; say(`${def(c).name} turned over`, 0, 0, [c.d + (c.face ? '/back' : '')]); },
  down(G, a, say) { const c = G.cards[a.id]; if (!c) return; c.down = c.down ? 0 : 1; say(c.down ? `${G.P[a.p].name} turned a card face down` : `${def(c).name} was turned face up`, 0, 0, c.down ? [] : [c.d]); },
  token(G, a, say) { if (a.def) D[a.d] ??= a.def; for (let i = 0; i < a.n; i++) { const id = 'c' + ++G.n, c = (G.cards[id] = { id, d: a.d, o: a.p, z: 'bf', b: String(a.p), n: G.n, x: -99, y: 0, ctr: {}, kw: [], tok: 1 }); Object.assign(c, spot(G, a.p, c)); } say(`${G.P[a.p].name} made ${a.n > 1 ? a.n + ' ' : ''}${D[a.d].name}${a.copy ? ' (copy)' : ' token' + (a.n > 1 ? 's' : '')}`, 0, 0, [a.d]); },
  mull(G, a, say) { const P = G.P[a.p]; [...P.hand].forEach((id) => put(G, id, { z: 'lib' })); shuffle(P.lib, a.seed); P.hand7 = a.n; for (let i = 0; i < a.n; i++) put(G, P.lib[0], { z: 'hand' }); say(a.first ? `${P.name} drew ${a.n} cards` : `${P.name} took a mulligan to ${a.n}`); },
  keep(G, a, say) { G.P[a.p].kept = true; say(`${G.P[a.p].name} kept ${G.P[a.p].hand.length} cards`); },
  first(G, a, say) { G.first = G.turn.p = a.who; const o = G.P.map((_, i) => G.P[(a.who + i) % G.P.length].name); say(`${o[0]} goes first, then ${[o.slice(1, -1).join(', '), o.at(-1)].filter(Boolean).join(' and ')}`); },
  end(G, a, say) { if (a.of >= 0 && (a.of !== G.turn.p || a.no !== G.turn.n)) return; G.turn.p = (G.turn.p + 1) % G.P.length; if (G.turn.p === G.first) G.turn.n++; say('', 'turn'); },
  monarch(G, a, say) { G.monarch = G.monarch === a.p ? -1 : a.p; say(G.monarch < 0 ? 'No one is the monarch' : `${G.P[a.p].name} is the monarch`); },
  roll(G, a, say) { const v = 1 + Math.floor(rnd(a.seed)() * a.d); say(`${G.P[a.p].name} ${a.d === 2 ? 'flipped a coin: ' + (v === 1 ? 'heads' : 'tails') : `rolled a d${a.d}: ${v}`}`); },
  ink(G, a) { G.ink.push({ n: G.seq, p: a.p, b: String(a.b), pts: a.pts }); if (G.ink.length > 80) G.ink.shift(); },
  wipe(G, a, say) { G.ink = []; say(`${G.P[a.p].name} erased the drawings`); },
  tidy(G, a) {
    const cs = on(G, a.p), rank = (c) => (c.down ? 1 : kind(c) === 'Creature' ? 0 : kind(c) === 'Land' ? 2 : 1); cs.forEach((c) => { c.z = 'x'; }); G.rows[a.p] = MINROWS;
    for (const c of cs.sort((p, q) => rank(p) - rank(q) || def(p).name.localeCompare(def(q).name, 'en') || p.n - q.n)) { Object.assign(c, spot(G, a.p, c)); c.z = 'bf'; c.n = ++G.n; }
  },
};
A.undo = (G, a, say) => {
  const es = a.ns.map((n) => G.un[n]).filter((e) => e?.p === a.p).sort((x, y) => y.n - x.n); if (!es.length) return;
  const t = JSON.parse(JSON.stringify(G)); if (!es.every((e) => back(t, e))) return; es.forEach((e) => back(G, e));
  for (const e of es) { delete G.un[e.n]; for (const l of G.log) if (l.ns?.includes(e.n)) l.un = 1; }
  const x = es.find((e) => e.text); if (x) say(`${G.P[a.p].name} undid: ${es.length > 1 && x.t === 'life' ? 'a life change' : x.text}`, 0, 0, G.log.find((l) => l.ns?.includes(x.n))?.c);
};
/* light leaves out the undo note, which is most of the work: for old steps while a long game is replayed. */
export function apply(G, a, light) {
  G.seq = (G.seq || 0) + 1; G.un ??= {}; G.by ??= []; const n = G.seq, by = a.by ?? a.p, was = !light && by >= 0 && !FIXED.has(a.t) ? copy(G) : null; let text = '';
  A[a.t](G, a, (t, key, sum, c) => {
    key ||= undefined;
    let ns = [n]; const l = G.log.at(-1); if (key && l?.key === key && !l.un && key !== 'turn' && a.at - l.at < 1500 && !key.startsWith('draw') && !key.startsWith('life')) { ns = [...(l.ns || []), n]; G.log.pop(); }
    if (key?.startsWith('life') && G.joined) { ns = [...G.joined, n]; } delete G.joined;
    text = t; G.log.push({ p: a.p, turn: G.turn.n, of: G.turn.p, text: t, at: a.at || 0, key, sum, ns, t: a.t, ...(c?.length ? { c: c.slice(0, 60) } : {}) }); if (G.log.length > 800) G.log.shift();
  });
  if (was) { const e = diff(was, G); if (e) { G.un[n] = { n, p: by, t: a.t, g: a.g || n, text: (text || SOFT[a.t] || '').replace(G.P[a.p].name + ' ', ''), ...e }; const mine = Object.values(G.un).filter((x) => x.p === by); if (mine.length > 30) delete G.un[mine[0].n]; } }
  if (by >= 0) G.by[by] = n; room(G);
}

/* ---------- undo ----------
   Nothing is ever rolled back. Every action keeps a note of just what it changed (G.un), and undoing is a new action that puts those
   things back, so what the other players did since stays and the log stays in order. If someone has changed the same thing since,
   that step cannot be undone. Life, counters and other numbers are taken back as amounts, so they never clash. */
const FIXED = new Set(['keep', 'mull', 'first', 'undo']), SOFT = { tap: 'tapping', kw: 'a keyword', note: 'a label', ink: 'a drawing', tidy: 'tidying the board', down: 'a face-down card' }, LOOSE = new Set(['x', 'y', 'n']);
const NUMS = ['st', 'dmg', 'ctr', 'tax'], S = JSON.stringify, copy = (G) => JSON.parse(S({ cards: G.cards, P: G.P, turn: G.turn, monarch: G.monarch, ink: G.ink }));
function diff(b, G) {
  const e = { c: {}, z: [], d: [] }; let any = false; const hit = () => (any = true);
  for (const id of new Set([...Object.keys(b.cards), ...Object.keys(G.cards)])) {
    const x = b.cards[id], y = G.cards[id]; if (S(x) === S(y)) continue; hit(); if (!x || !y) { e.c[id] = [x ? x : 0, y ? JSON.parse(S(y)) : 0]; continue; }
    const f = {}; for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) if (S(x[k]) !== S(y[k])) f[k] = [x[k] ?? null, y[k] === undefined ? null : JSON.parse(S(y[k]))]; e.c[id] = { f };
  }
  b.P.forEach((x, p) => {
    const y = G.P[p]; for (const z of PILES) if (S(x[z]) !== S(y[z])) { hit(); e.z.push([p, z, x[z], [...y[z]]]); }
    if (x.life !== y.life) { hit(); e.d.push([p, '', 'life', y.life - x.life]); }
    for (const o of NUMS) for (const k of new Set([...Object.keys(x[o]), ...Object.keys(y[o])])) { const v = (y[o][k] || 0) - (x[o][k] || 0); if (v) { hit(); e.d.push([p, o, k, v]); } }
  });
  if (S(b.turn) !== S(G.turn)) { hit(); e.turn = [b.turn, { ...G.turn }]; } if (b.monarch !== G.monarch) { hit(); e.mon = [b.monarch, G.monarch]; }
  const i0 = new Set(b.ink.map(S)), i1 = new Set(G.ink.map(S)), add = G.ink.map(S).filter((x) => !i0.has(x)), del = b.ink.filter((x) => !i1.has(S(x))); if (add.length || del.length) { hit(); e.ink = [add, del]; }
  return any ? e : null;
}
/* Puts back one action. Returns false, before changing anything, if it cannot. */
function back(G, e) {
  const bare = (c) => S({ ...c, x: 0, y: 0, n: 0 });
  for (const [id, v] of Object.entries(e.c)) { const c = G.cards[id]; if (v.f) { if (!c || Object.entries(v.f).some(([k, [, y]]) => !LOOSE.has(k) && S(c[k] ?? null) !== S(y))) return false; } else if (v[1] ? !c || bare(c) !== bare(v[1]) : c) return false; }
  if (e.z.some(([p, z, , y]) => S(G.P[p][z]) !== S(y)) || (e.mon && G.monarch !== e.mon[1])) return false;
  if (e.turn && (S(G.turn) !== S(e.turn[1]) || G.by.some((n, p) => p !== e.p && n > e.n))) return false;
  const seen = [];
  for (const [id, v] of Object.entries(e.c)) {
    if (v.f) { const c = G.cards[id]; for (const [k, [x]] of Object.entries(v.f)) if (x === null) delete c[k]; else c[k] = JSON.parse(S(x)); seen.push(c); } else if (v[0]) seen.push((G.cards[id] = JSON.parse(S(v[0])))); else delete G.cards[id];
  }
  for (const [p, z, x] of e.z) G.P[p][z] = [...x];
  for (const [p, o, k, v] of e.d) { const t = o ? G.P[p][o] : G.P[p]; t[k] = (t[k] || 0) - v; if (o && o !== 'st' && t[k] <= 0) delete t[k]; }
  if (e.turn) G.turn = { ...e.turn[0] }; if (e.mon) G.monarch = e.mon[0]; if (e.ink) G.ink = [...G.ink.filter((x) => !e.ink[0].includes(S(x))), ...e.ink[1]];
  for (const c of seen) if (c.z === 'bf' && (c.x > wide(G, c.b) - 4 || c.y > G.rows[c.b] * 4 - 4)) Object.assign(c, spot(G, c.b, c)); // the board has shrunk since
  return true;
}
/* The newest step of player p that can still be undone. late: a newer one was passed over because someone changed it since. */
export function lastStep(G, p) {
  const es = Object.values(G.un || {}).filter((e) => e.p === p).sort((a, b) => b.n - a.n); let late = false;
  for (let i = 0; i < es.length;) { let j = i; while (j < es.length && es[j].g === es[i].g) j++; const g = es.slice(i, j), t = JSON.parse(S(G)); if (g.every((e) => back(t, e))) return { ns: g.map((e) => e.n), text: g[0].t === 'life' && g.length > 1 ? 'a life change' : g[0].text, late }; if (g[0].t !== 'end') late = true; i = j; }
  return { ns: [], late };
}

/* ---------- practice opponent: a list of actions for one simple turn ---------- */
export function botTurn(G, p, seed) {
  const r = rnd(seed), P = G.P[p], out = [], do1 = (x) => { const a = { p, at: 0, ...x }; out.push(a); }, hand = P.hand.map((id) => G.cards[id]);
  do1({ t: 'untap' }); do1({ t: 'draw', n: 1 }); const next = P.lib[0] && G.cards[P.lib[0]]; if (next) hand.push(next);
  const lands = on(G, p).filter((c) => def(c).type === 'Land' && !c.down), land = hand.find((c) => def(c).type === 'Land'); if (land) { do1({ t: 'move', ids: [land.id], to: { z: 'bf', b: p } }); lands.push(land); }
  let mana = lands.length + on(G, p).filter((c) => def(c).type === 'Artifact' && /Add /.test(def(c).text || '')).length, spent = 0;
  const opts = [...P.cmd.map((id) => G.cards[id]), ...hand.filter((c) => def(c).type !== 'Land')].sort((a, b) => def(b).mv - def(a).mv);
  for (const c of opts) { const cost = def(c).mv + (c.z === 'cmd' ? 2 * (P.tax[c.id] || 0) : 0); if (cost > mana - spent) continue; spent += cost; if (permanent(c)) do1({ t: 'move', ids: [c.id], to: { z: 'bf', b: p } }); else { do1({ t: 'move', ids: [c.id], to: { z: 'bf', b: p } }); do1({ t: 'move', ids: [c.id], to: { z: 'gy' } }); } }
  if (spent) do1({ t: 'tap', ids: lands.slice(0, spent).map((c) => c.id), v: 1 });
  const men = on(G, p).filter((c) => def(c).type === 'Creature' && !c.down && +def(c).p > 0);
  if (men.length && r() < 0.6) { const c = men[Math.floor(r() * men.length)], who = (p + 1 + Math.floor(r() * (G.P.length - 1))) % G.P.length; do1({ t: 'tap', ids: [c.id], v: 1 }); do1({ t: 'life', who, n: -(+def(c).p + (c.ctr['+1/+1'] || 0)), from: p, cmd: c.o === p && P.tax[c.id] ? 1 : 0 }); }
  return out.map((a) => (a.t === 'life' ? { ...a, p: a.who } : a));
}
