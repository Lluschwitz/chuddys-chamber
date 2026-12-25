/* The rough table: draws G (game.js) and turns clicks, drags and keys into actions. A practice game runs on this device alone. In a game
   with others (the online part, near the end) actions also go through the relay (net.js). ME is your seat; boards are laid out starting from it. */
import { D, ZN, newGame, apply, botTurn, def, kind, permanent, wide, lastStep, LIFE } from './game.js';
import { TIP, KEYS } from './tips.js';
import { guide } from './guide.js';
import { connect } from './net.js';
import { fromArchidekt } from '../../editor/data.js';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const el = (t, c = '', h = '') => { const e = document.createElement(t); e.className = c; e.innerHTML = h; return e; };
const store = { get: (k) => { try { return JSON.parse(localStorage.getItem('cc-table-' + k)); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('cc-table-' + k, JSON.stringify(v)); } catch { /* storage full or blocked */ } } };
const still = matchMedia('(prefers-reduced-motion:reduce)'), seed = () => (Math.random() * 2 ** 32) >>> 0, wait = (ms) => new Promise((r) => setTimeout(r, ms));
let ME = 0, net = null, seats = [], playing = false; const time = () => (net ? net.now() : Date.now());
let G = null, mats = [], W = false, sel = new Set(), hot = null, busy = false, lastKey = '', lastAt = 0, lastG = 0;
let set = { mats: true, ...store.get('set') };
/* How the table is laid out, kept on this device: where the opponents (opp) and the card view (card) sit, their shares of the
   screen (os, cs), whether the hand is tucked away, whether the buttons are at the bottom (low), and on a phone whether your board comes last.
   eq makes all four boards the same size, with yours in one corner (corner). */
const LAY = { opp: 'top', os: 0.3, card: 'over', cs: 0.27, tuck: true, words: true, low: false, last: false, eq: true, corner: 'bl' };
let L = { ...LAY, ...store.get('layout2') }, up = false, hh = null, fan = {}, geo = {};
const relay = (o) => { Object.assign(L, o); store.set('layout2', L); draw(); };
const KW = ['flying', 'first-strike', 'double-strike', 'deathtouch', 'haste', 'hexproof', 'indestructible', 'lifelink', 'menace', 'reach', 'trample', 'vigilance', 'ward', 'defender'];
const COUNT = ['+1/+1', 'loyalty', 'charge', 'shield', 'stun', 'time'];

/* ---------- card pictures and facts ---------- */
const img = (uid, size, back) => `https://cards.scryfall.io/${size}/${back ? 'back' : 'front'}/${uid[0]}/${uid[1]}/${uid}.jpg`;
const other = (c) => { const t = (def(c).tline || '').split('//')[c.face ? 0 : 1] || ''; return ['Creature', 'Planeswalker', 'Battle', 'Land', 'Instant', 'Sorcery', 'Artifact', 'Enchantment'].find((k) => t.includes(k)); }; // the type on a card's other side
const src = (c, size) => img(def(c).uid, size, c.face && def(c).back);
const hidden = (c) => c.down || (c.z === 'hand' && c.o !== ME) || c.z === 'lib';
const pic = (c, size) => (hidden(c) ? '<div class="bk"></div>' : `<img src="${src(c, size)}" alt="" draggable="false">`);
const learn = (s) => {
  const f = s.card_faces || [], one = f[0] || s, tl = s.type_line || one.type_line || '', o = D[s.id] || {};
  D[s.id] = { ...o, uid: s.id, name: s.name, tline: tl, type: o.type || ['Creature', 'Planeswalker', 'Battle', 'Land', 'Instant', 'Sorcery', 'Artifact', 'Enchantment'].find((t) => tl.split('//')[0].includes(t)) || 'Other', mv: s.cmc || 0, text: s.oracle_text || f.map((x) => x.oracle_text).join('\n'), p: s.power ?? one.power, t: s.toughness ?? one.toughness, loy: s.loyalty ?? one.loyalty, back: !!f[1]?.image_uris, faces: f[1] ? f.map((x) => ({ p: x.power, t: x.toughness })) : 0, tokens: (s.all_parts || []).filter((x) => x.component === 'token').map((x) => x.id) };
};
const pinned = {}, pin = () => { for (const id in pinned) if (D[id]) Object.assign(D[id], pinned[id]); }; // in a game with others, what the actions depend on is the same for everyone
async function facts(ids) {
  const memo = store.get('facts') || {}, need = [...new Set(ids)].filter((id) => { if (memo[id]) { D[id] = { ...D[id], ...memo[id] }; return false; } return D[id]?.p === undefined && !D[id]?.seen; });
  for (let i = 0; i < need.length; i += 75) {
    try { const r = await fetch('https://api.scryfall.com/cards/collection', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ identifiers: need.slice(i, i + 75).map((id) => ({ id })) }) }); if (!r.ok) break; for (const s of (await r.json()).data) { learn(s); const d = D[s.id]; memo[s.id] = { uid: d.uid, name: d.name, tline: d.tline, type: d.type, mv: d.mv, p: d.p, t: d.t, loy: d.loy, back: d.back, faces: d.faces, tokens: d.tokens, seen: 1 }; } } catch { break; }
    pin(); if (G) draw(); await wait(110);
  }
  pin(); store.set('facts', memo);
}
const ptOf = (c) => { const d = def(c), f = d.faces?.[c.face ? 1 : 0] || d; if (c.down) return ['2', '2']; return f.p === undefined ? null : [f.p, f.t]; };

/* ---------- doing things ---------- */
const join = (a) => a.t === 'life' || a.t === 'pctr' || a.t === 'ctr' ? a.t + a.p + (a.ids || '') + (a.k || '') : '';
function act(a, quiet) {
  if (net && !playing) return; a = { p: ME, at: time(), ...a }; if (!quiet) a.by = ME; if (net) a.u = crypto.randomUUID(); if (a.t === 'token') a.def = D[a.d]; const k = join(a);
  if (k && k === lastKey && a.at - lastAt < 1500) a.g = lastG; else { lastG = net ? a.u : (G.seq || 0) + 1; if (net && k) a.g = lastG; }
  lastKey = quiet ? '' : k; lastAt = a.at; if (net) ahead(JSON.parse(JSON.stringify(a))); else { apply(G, a); rec?.acts.push(a); } draw(); keep();
}
/* Every game is saved on this device: who played what, and every action in order, so it can be replayed and counted later. */
let rec = null, kt; const db = (mode, fn) => new Promise((ok) => { try { const o = indexedDB.open('cc-table', 1); o.onupgradeneeded = () => o.result.createObjectStore('games', { keyPath: 'id' }); o.onerror = () => ok(null); o.onsuccess = () => { const q = fn(o.result.transaction('games', mode).objectStore('games')); q.onsuccess = () => { ok(q.result); o.result.close(); }; q.onerror = () => { ok(null); o.result.close(); }; }; } catch { ok(null); } });
const save = () => { clearTimeout(kt); kt = 0;
  if (!net) try { sessionStorage.setItem('cc-table2', JSON.stringify({ G, D, mats, rec })); } catch { /* too big to keep */ }
  if (rec && mine().kept) db('readwrite', (t) => t.put({ ...rec, end: Date.now(), turn: G.turn.n, first: G.first, log: G.log, P: G.P.map((P) => ({ name: P.name, life: P.life, st: P.st })) }));
}, keep = () => { clearTimeout(kt); kt = setTimeout(save, 400); };
addEventListener('pagehide', () => { if (kt && G) save(); });
/* Takes back your own last step and nobody else's. See the undo part of game.js. */
function undo() { if (net && pend.length) return void setTimeout(() => (net && pend.length ? toast('Still sending') : undo()), 400); const { ns, text, late } = lastStep(G, ME); if (!ns.length) return toast(late ? 'Someone has changed that since' : 'Nothing to undo'); sel.clear(); close(true); act({ t: 'undo', ns }); toast(`Undid: ${text}${late ? '. A newer step was changed by someone since.' : ''}`); }
const mine = () => G.P[ME];
const lift = (id) => (sel.has(id) ? [...sel] : [id]);
function play(id) { act({ t: 'move', ids: [id], to: { z: 'bf', b: G.cards[id].o } }); }
const send = (ids, z, at) => { act({ t: 'move', ids, to: { z, at } }); sel.clear(); };
function flick(id) { const c = G.cards[id]; if (!permanent(c)) return send([id], 'gy'); const ids = lift(id); act({ t: 'tap', ids, v: !c.tap }); }
async function endTurn() { if (busy || G.turn.p !== ME) return; act({ t: 'end', of: ME, no: G.turn.n }); await others(); }
/* The practice opponents take their turns until it is yours again. A new game started meanwhile stops them. */
async function others() {
  if (net || busy || G.turn.p === ME) return; busy = true; const g = G.id; draw();
  while (G.turn.p !== ME) { const p = G.turn.p; for (const a of botTurn(G, p, seed())) { await wait(still.matches ? 60 : 240); if (G.id !== g) return; if (G.turn.p !== p) break; if (a.ids && !a.ids.every((i) => G.cards[i])) continue; act({ ...a, at: Date.now() }, true); } await wait(200); if (G.id !== g) return; if (G.turn.p === p) act({ t: 'end', p, of: p, no: G.turn.n }, true); }
  busy = false; draw(); toast(`Your turn ${G.turn.n}`);
}

/* ---------- drawing ---------- */
const els = new Map(), zone = new Map();
const pc = (p) => `style="--pc:var(--p${p},#8d86ad)"`;
/* A heart is the player's color and empties from the top as life goes down from where it started. A sword is commander damage taken
   from one player, in that player's color, and fills from the hilt until it is full at 21. */
const gone = (v) => `transform:translateY(${(100 * (1 - Math.max(0, Math.min(1, v)))).toFixed(1)}%)`, neg = (v) => String(v).replace('-', '−');
const ht = (p, v) => `<span class="ht" style="--pc:var(--p${p})"><span class="hs"><i style="${gone(v / LIFE)}"></i></span><b>${neg(v)}</b></span>`, sword = (p, n) => `<span class="ht swd${n ? '' : ' nil'}" style="--pc:var(--p${p})"><span class="hs"><i style="${gone(n / 21)}"></i></span><b>${n || ''}</b></span>`;
const fill = (n, v, max) => { const h = $('.ht', n); h.lastChild.textContent = neg(v); $('i', h).style.cssText = gone(v / max); }, heart = (n, v) => fill(n, v, LIFE);
function board(p) {
  const s = el('section', p === ME ? 'bd me' : 'bd'); s.dataset.b = p; s.style.setProperty('--pc', `var(--p${p})`);
  s.innerHTML = `<div class="bh"><button class="nm" data-a="player:${p}" data-tip="Life, counters and mat"></button><small></small><span class="sws">${G.P.map((q, i) => (i === p ? '' : `<button data-a="dmg:${p}:${i}">${sword(i, 0)}</button>`)).join('')}</span><button class="lf" data-a="player:${p}" data-tip="Life: click to change it">${ht(p, 0)}</button></div><div class="bg"><div class="mat"></div><div class="fl" data-drop="${p}"><div class="ln"></div></div><div class="pl">${['cmd', 'lib', 'gy', 'ex'].map((z) => `<div class="pi" role="button" tabindex="0" data-pile="${p}:${z}" data-drop="${p}:${z}"></div>`).join('')}</div><svg class="ik" viewBox="0 0 1000 540.5"></svg></div>`;
  return s;
}
const seatAt = (r) => (ME + r) % G.P.length; // seat r places after yours
function frame() {
  els.clear(); zone.clear(); $('#scr').replaceChildren(...G.P.map((_, r) => board(seatAt(r)))); $('#hand').replaceChildren();
  $('#chips').innerHTML = G.P.map((_, r) => seatAt(r)).map((p) => `<button data-a="jump:${p}" data-drop="chip:${p}" ${pc(p)}>${ht(p, 0)}<span></span></button>`).join('');
}
const at = (e, x, y) => { e.style.left = x.toFixed(1) + 'px'; e.style.top = y.toFixed(1) + 'px'; };
/* Works out where everything goes. geo.area keeps the rectangle of each part for the layout editor. */
function size() {
  const w = innerWidth, h = innerHeight, g = 10; W = w >= 900 && h >= 560; const C = document.body.classList; C.toggle('w', W); C.toggle('low', L.low); C.toggle('last', L.last); C.toggle('nowords', !L.words); C.toggle('eq', W && L.eq); if (!G) return;
  const cu = W ? Math.max(21, Math.min(31, h / 34)) : 17, bar = $('#bar').offsetHeight, T = L.low ? 0 : bar, foot = L.low ? bar : 0, tall = cu * 5.6, open = up || !mine().kept || !L.tuck, peek = W ? 48 : 56, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), RH = 23.24, HO = 32, HM = 42, N = G.P.length, seats = G.P.map((_, p) => p), rest = seats.slice(1), n = N - 1;
  fan = { c: fan.c, cu, cw: cu * 4, tall, open, vis: open ? tall - 4 : peek, x: 8, w: w - 16, base: foot }; const keepOut = L.tuck ? peek : tall; let u; const area = { bar: [0, L.low ? h - bar : 0, w, bar] };
  if (W) {
    const A = h - bar - keepOut - g * 2, cw = L.card === 'over' ? 0 : clamp(L.cs * w, 200, w * 0.5), M = w - 2 * g - (cw ? cw + g : 0), x0 = g + (cw && L.card === 'left' ? cw + g : 0), bd = (r) => $(`.bd[data-b="${seatAt(r)}"]`), flat = L.opp === 'top' || L.opp === 'bottom'; let mx = x0, mw = M, my = g, mh = A, line, v;
    if (L.eq) {
      // Two boards sit side by side or one above the other, whichever is larger. With three, yours has a row to itself. The others follow clockwise.
      const cw2 = (M - g) / 2, ch = (A - g) / 2, k = L.corner, low = k[0] === 'b', left = k[1] === 'l', fit = (cw, h2) => Math.min(cw / 43, (h2 - HO - 2) / RH), beside = N === 2 && fit(cw2, A) >= fit(M, ch), ring = ['bl', 'tl', 'tr', 'br'];
      const seat = (b) => { if (N === 2) return beside ? [(b === 0) === left ? 0 : 1, -1] : [-1, (b === 0) === low ? 1 : 0]; if (N === 3) return b ? [(b === 1) === low ? 0 : 1, low ? 0 : 1] : [-1, low ? 1 : 0]; const q = ring[(ring.indexOf(k) + b) % 4]; return [q[1] === 'l' ? 0 : 1, q[0] === 't' ? 0 : 1]; };
      const v2 = Math.max(4, N === 2 ? (beside ? fit(cw2, A) : fit(M, ch)) : fit(cw2, ch)); u = seats.map(() => v2);
      seats.forEach((b) => { const [c, r] = seat(b), cw = c < 0 ? M : cw2, rh = r < 0 ? A : ch, x = x0 + Math.max(0, c) * (cw2 + g), y = g + Math.max(0, r) * (ch + g); at(bd(b), c < 0 ? x + (cw - v2 * 43) / 2 : c ? x : x + cw - v2 * 43, y + (rh - v2 * RH - HO) / 2); if (!b) area.mine = [x, y + T, cw, rh]; }); fan.x = x0; fan.w = M; area.hand = [x0, h - foot - keepOut, M, keepOut];
    } else if (flat) {
      const oh = clamp(L.os * A, 110, A * 0.62); v = Math.max(4, Math.min((M - (n - 1) * g) / n / 43, (oh - HO) / RH)); const H = v * RH + HO, y = L.opp === 'top' ? g : g + A - H; rest.forEach((b) => at(bd(b), x0 + ((b - 1) * (M + g)) / n + ((M - (n - 1) * g) / n - v * 43) / 2, y));
      mh = A - H - g; if (L.opp === 'top') my = g + H + g; line = [x0, L.opp === 'top' ? y + H : y - g, M, g]; area.opp = [x0, y + T, M, H];
    } else {
      const eh = (A - (n - 1) * g) / n, ow = clamp(L.os * w, 160, M * 0.55); v = Math.max(4, Math.min(ow / 43, (eh - HO) / RH)); const X = v * 43, x = L.opp === 'left' ? x0 : x0 + M - X; rest.forEach((b) => at(bd(b), x, g + (b - 1) * (eh + g)));
      mw = M - X - g; if (L.opp === 'left') mx = x0 + X + g; line = [L.opp === 'left' ? mx - g : x - g, g, g, A]; area.opp = [x, g + T, X, A];
    }
    if (!L.eq) { const m = Math.max(6, Math.min(mw / 43, (mh - HM) / RH)); u = seats.map((b) => (b ? v : m)); at(bd(0), mx + (mw - m * 43) / 2, my); fan.x = mx; fan.w = mw; area.mine = [mx, my + T, mw, mh]; area.hand = [mx, h - foot - keepOut, mw, keepOut]; }
    const D0 = $('#dvo'); D0.hidden = L.eq; if (line) at(D0, line[0], line[1] + T); if (line) { D0.style.width = line[2] + 'px'; D0.style.height = line[3] + 'px'; } D0.style.cursor = flat ? 'row-resize' : 'col-resize';
    const cx = L.card === 'left' ? g : w - g - cw, P = $('#prev'), D1 = $('#dvc'), H = h - bar - 2 * g; D1.hidden = !cw; at(D1, L.card === 'left' ? cx + cw : cx - g, T + g); D1.style.height = H + 'px';
    const pw = cw ? Math.min(cw, H * 0.716) : Math.min(w * 0.42, H * 0.716); P.style.width = pw + 'px'; P._w = pw; P._h2 = H; P.style.top = T + g + 'px'; P.style.left = (cw ? cx + (cw - pw) / 2 : g) + 'px'; area.card = cw ? [cx, T + g, cw, H] : [w / 2 - 95, T + 20, 190, Math.max(80, h / 2 - 170 - T)];
    geo = { A, T, x0, M, w, g };
  } else {
    const x = Math.max(8, Math.min((w - 16) / 43, (h - 170) / 23.3)), H = h - T - foot, top = $('#chips').offsetHeight, y0 = T + top, a = (H - top - keepOut) * 0.36, b = H - top - keepOut - a - 8; u = seats.map(() => x); $('#scr').style.paddingBottom = keepOut + 14 + 'px'; $$('.bd').forEach((s) => (s.style.left = s.style.top = ''));
    area.mine = [8, L.last ? y0 + b + 8 : y0, w - 16, a]; area.opp = [8, L.last ? y0 : y0 + a + 8, w - 16, b]; area.hand = [8, h - foot - keepOut, w - 16, keepOut];
  }
  geo.area = area;
  for (const s of $$('.bd')) { const b = +s.dataset.b, v = u[(b - ME + N) % N]; s.style.setProperty('--v', v.toFixed(3) + 'px'); s.style.setProperty('--u', ((v * 16.6) / (G.rows[b] * 4 + 0.6)).toFixed(3) + 'px'); s.classList.toggle('sm', W && v < 6.5); }
  $('#hand').style.setProperty('--u', cu + 'px'); $('#hand').style.bottom = $('#hz').style.bottom = foot + 'px'; $('#hz').style.cssText += `;--u:${cu}px;height:${keepOut}px`; $('#keep').style.bottom = foot + tall + 26 + 'px';
}
/* The hand is a fan along the bottom edge. Only the tops show until a card is pointed at, or on a phone until the hand is touched. */
function fanOut() {
  const ids = mine().hand, n = ids.length, k = hh && ids.includes(hh) ? ids.indexOf(hh) : -1, step = n > 1 ? Math.min(fan.cw * (fan.open ? 0.92 : 0.8), (fan.w - fan.cw - 20) / (n - 1)) : 0, x0 = fan.x + (fan.w - fan.cw - step * (n - 1)) / 2; fan.c = [];
  ids.forEach((id, i) => {
    const e = els.get(id); if (!e) return; const t = n > 1 ? (2 * i) / (n - 1) - 1 : 0, hit = i === k, push = k < 0 || hit ? 0 : Math.sign(i - k) * Math.max(0, fan.cw * 1.12 - step) * (Math.abs(i - k) === 1 ? 0.8 : 0.5); fan.c.push(x0 + i * step + fan.cw / 2);
    e.style.cssText = `--hx:${(x0 + i * step + push).toFixed(1)}px;--hy:${(hit ? -fan.tall + 6 : -fan.vis + t * t * (fan.open && !W ? 6 : 13)).toFixed(1)}px;--hr:${hit ? 0 : (t * Math.min(9, n * 1.3)).toFixed(2)}deg;--hs:${hit ? 1.3 : 1};z-index:${hit ? 99 : i + 1}`; e.classList.toggle('hov', hit);
  });
}
function overHand(x, y) {
  if (!fan.c?.length) return null; const e = hh && els.get(hh), r = e?.getBoundingClientRect(); if (y > innerHeight - fan.base || (y < innerHeight - fan.base - fan.vis - 12 && !(r && x > r.left && x < r.right && y > r.top))) return null;
  const half = fan.cw / 2; if (x < fan.c[0] - half - 14 || x > fan.c.at(-1) + half + 14) return null; let b = 0; fan.c.forEach((c, i) => { if (Math.abs(c - x) < Math.abs(fan.c[b] - x)) b = i; }); return mine().hand[b];
}
function face(c) {
  const u = c.z === 'hand' ? 20 : W && +c.b !== ME ? 11 : 15, pt = c.z === 'bf' && ptOf(c), plus = c.ctr['+1/+1'] || 0; const h = `<div class="in">${pic(c, u > 13 && (W || devicePixelRatio > 2.5 || c.z === 'hand') ? 'normal' : 'small')}</div>`; let k = '', bt = '';
  if (pt) { const add = (v) => (/^-?\d+$/.test(v) ? +v + plus : plus ? `${v}+${plus}` : v); bt = `<b class="${plus ? 'up' : ''}">${add(pt[0])}/${add(pt[1])}</b>`; }
  const loy = !pt && c.ctr.loyalty, cs = Object.entries(c.ctr).filter(([k]) => (k !== '+1/+1' || !pt) && !(k === 'loyalty' && loy)); if (loy) bt = `<b><i class="ms ms-loyalty-up" style="padding:0;background:none"></i>${loy}</b>`;
  bt += cs.map(([k, v]) => `<i title="${esc(k)}">${v}${CI[k] ? ` <span class="ms ms-counter-${CI[k]}"></span>` : ' ' + esc(k.slice(0, 6))}</i>`).join('');
  k = c.kw.map((k) => `<i class="ms ms-ability-${k === 'frozen' ? 'cannot-untap' : k === 'goaded' ? 'goad' : k}"></i>`).join('') + (def(c).back && !hidden(c) ? `<i class="df ms ms-dfc-${c.face ? 'back' : 'front'}" title="Has two sides"></i>` : '');
  return h + (k || bt || c.note ? `<div class="tg"><div class="ks">${k}</div>${c.note ? `<span class="nt">${esc(c.note)}</span>` : ''}<div class="bt">${bt}</div></div>` : '');
}
/* Counters show their number and symbol. Power and toughness always sit bottom right; counters that do not fit beside them go up a line. */
const CI = { '+1/+1': 'plus', '-1/-1': 'minus', charge: 'charge', shield: 'shield', stun: 'stun', time: 'time', lore: 'lore', loyalty: 'loyalty', flood: 'flood', brick: 'brick', gold: 'gold', verse: 'verse', echo: 'echo', slime: 'slime', doom: 'doom', ki: 'ki', rad: 'rad', finality: 'finality', devotion: 'devotion', void: 'void' };
const mid = (r) => [r.left + r.width / 2, r.top + r.height / 2];
function draw() {
  if (!G) return; const seen = new Set(), was = new Map(), moved = []; for (const [id, e] of els) was.set(id, e.getBoundingClientRect());
  size();
  const show = (c, host) => {
    seen.add(c.id); let e = els.get(c.id); const from = was.get(c.id);
    if (!e) { e = el('div', 'cd'); e.dataset.id = c.id; e.tabIndex = 0; e.setAttribute('role', 'button'); els.set(c.id, e); }
    if (e.parentNode !== host) { const z = zone.get(c.id), src = from || (z && $(`[data-pile="${z}"]`)?.getBoundingClientRect()) || (z?.endsWith('hand') && $(`[data-b="${z[0]}"] .bh`)?.getBoundingClientRect()); host.append(e); if (src && src.width) moved.push([e, src, !from && z === `${ME}:lib` && c.z === 'hand']); }
    const h = face(c); if (e._h !== h) { e._h = h; e.innerHTML = h; } e.setAttribute('aria-label', hidden(c) ? 'Face-down card' : def(c).name + (c.tap ? ', tapped' : ''));
    e.classList.toggle('sel', sel.has(c.id)); e.classList.toggle('tp', !!c.tap && c.z === 'bf'); e.classList.toggle('stl', c.z === 'bf' && +c.b !== c.o); if (c.z === 'bf' && +c.b !== c.o) e.style.setProperty('--pc', `var(--p${c.o})`); return e;
  };
  for (const c of Object.values(G.cards)) if (c.z === 'bf') { const e = show(c, $(`.bd[data-b="${c.b}"] .fl`)); e.style.cssText += `;--x:${c.x};--y:${c.y};--rot:${c.tap ? 90 : 0}deg;z-index:${c.n}`; }
  const H = $('#hand'); if (hh && !mine().hand.includes(hh)) hh = null; mine().hand.forEach((id) => show(G.cards[id], H)); fanOut();
  for (const [id, e] of els) if (!seen.has(id)) { e.remove(); els.delete(id); sel.delete(id); }
  if (!still.matches) {
    moved.forEach(([e]) => (e.style.transition = 'none')); const to = moved.map(([e]) => e.getBoundingClientRect()); let i = 0;
    moved.forEach(([e, r, drew], k) => { const b = to[k], [x, y] = mid(r), [X, Y] = mid(b), s = Math.min(r.width, r.height) / Math.min(b.width, b.height) || 1, q = e.parentNode.getBoundingClientRect(), ox = q.left + e.offsetWidth / 2, oy = q.top + e.offsetHeight * (e.parentNode === H ? 1 : 0.5), o = drew ? { duration: 440, delay: 80 * i++, fill: 'backwards', easing: 'cubic-bezier(.3,.7,.25,1)' } : { duration: 260, easing: 'cubic-bezier(.25,.8,.3,1)' }; e.style.transition = '';
      e.animate([{ translate: `${x - ox - s * (X - ox)}px ${y - oy - s * (Y - oy)}px`, scale: String(s) }, { translate: '0 0', scale: '1' }], o); if (drew) { const v = el('div', 'bk fly'); e.append(v); v.animate([{ opacity: 1 }, { opacity: 1, offset: 0.45 }, { opacity: 0, offset: 0.7 }, { opacity: 0 }], o).onfinish = () => v.remove(); } });
    const drew = Object.values(G.cards).filter((c) => c.o !== ME && c.z === 'hand' && zone.get(c.id) === `${c.o}:lib`).slice(0, 3); for (const c of drew) { const a = $(`[data-pile="${c.o}:lib"]`).getBoundingClientRect(), b = $(`.bd[data-b="${c.o}"] small`).getBoundingClientRect(), v = el('div', 'bk fly'); v.style.cssText = `left:${mid(a)[0] - 16}px;top:${mid(a)[1] - 22}px`; document.body.append(v); v.animate([{ translate: '0 0', opacity: 1 }, { translate: `${mid(b)[0] - mid(a)[0]}px ${mid(b)[1] - mid(a)[1]}px`, scale: '.5', opacity: 0.2 }], { duration: 420, easing: 'ease-in-out' }).onfinish = () => v.remove(); }
  }
  for (const c of Object.values(G.cards)) zone.set(c.id, c.z === 'bf' ? '' : `${c.o}:${c.z}`);
  G.P.forEach((P, p) => {
    const s = $(`.bd[data-b="${p}"]`), now = G.turn.p === p; s.classList.toggle('now', now); $('.nm', s).innerHTML = `<span>${esc(P.name)}</span>${now ? `<em>Turn ${G.turn.n}</em>${set.timer ? `<em class="ck" data-clock>${clock(turns(G.log, time()).at(-1))}</em>` : ''}` : ''}${G.monarch === p ? `<em>${svg('crown')}</em>` : ''}${net && seats[p]?.on === false ? '<em class="aw">Away</em>' : ''}`;
    const ex = Object.entries(P.ctr).filter((x) => x[1]).map(([k, n]) => `<span data-tip="${n} ${k}. ${TIP[k] || ''}">${ico(PIC[k])}${n}</span>`);
    const h = (p === ME ? '' : `<span data-tip="${P.hand.length} cards in hand">${ico('hand')}${P.hand.length}</span>`) + ex.join(''), sm = $('small', s); if (sm._h !== h) { sm._h = h; sm.innerHTML = h; }
    for (const b of $$('.sws button', s)) { const i = b.dataset.a.split(':')[2], n = P.dmg[i] || 0; if (b._n !== n) { b._n = n; b.innerHTML = sword(i, n); } b.dataset.tip = `Commander damage from ${G.P[i].name}: ${n} of 21`; } heart($('.lf', s), P.life);
    const K = $('.ik', s), k = G.ink.filter((l) => +l.b === p).map(line).join(''); if (K._h !== k) { K._h = k; K.innerHTML = k; }
    const m = $('.mat', s), u = mats[p] ? `url("${mats[p].replace(/["\\\n]/g, encodeURIComponent)}")` : ''; if (m._u !== u) { m._u = u; m.style.backgroundImage = u; }
    for (const z of ['cmd', 'lib', 'gy', 'ex']) { const e = $(`[data-pile="${p}:${z}"]`), n = P[z].length, c = n && G.cards[P[z][0]], h = (c ? (z === 'lib' ? '<div class="bk"></div>' : pic(c, 'small')) : ico({ cmd: 'commander', lib: 'library', gy: 'graveyard', ex: 'exile' }[z])) + (n && z !== 'cmd' ? `<b>${n}</b>` : ''); if (e._h !== h) { e._h = h; e.innerHTML = h; } e.dataset.top = c ? c.id : ''; e.dataset.tip = z === 'lib' ? `Library, ${n} cards. Click to ${p === ME ? 'draw, scry, mill' : 'draw or mill'}` : `${ZN[z][0].toUpperCase() + ZN[z].slice(1)}, ${n} card${n === 1 ? '' : 's'}. Click to look`; e.setAttribute('aria-label', `${P.name}, ${ZN[z]}, ${n}`); }
    const b = $(`[data-a="jump:${p}"]`); b.classList.toggle('now', now); heart(b, P.life); b.children[1].textContent = P.name;
  });
  document.body.classList.toggle('nomats', !set.mats); buttons(); if (top()) paint(); peek(hot);
}
const ICON = { keys: '<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6.5 10h.01M10 10h.01M14 10h.01M17.5 10h.01M8 14h8"/>', crown: '<path d="M4 18.500h16M4 15.500 3 7l5 3.500L12 5l4 5.500L21 7l-1 8.500z"/>', play: '<rect x="7" y="3" width="10" height="13" rx="1.800"/><path d="M3 20.500h18M12 13V7M9.500 9.300 12 6.800l2.500 2.500"/>', flip: '<path d="M4 11a8 8 0 0 1 14.500-3.500M20 13a8 8 0 0 1-14.500 3.500M19 3.500v4.300h-4.300M5 20.500v-4.300h4.300"/>', hide: '<path d="M3 3l18 18M9.500 6.300A10 10 0 0 1 12 6c6 0 9.500 6 9.500 6a16 16 0 0 1-2.600 3.200M6 8a16 16 0 0 0-3.500 4S6 18 12 18a9.500 9.500 0 0 0 4-.900"/>', copy: '<rect x="8" y="7" width="11" height="14" rx="2"/><path d="M5 17V5a2 2 0 0 1 2-2h8"/>', label: '<path d="M3 12V4.500A1.500 1.500 0 0 1 4.500 3H12l9 9-9 9zM7.500 7.500h.01"/>', libtop: '<rect x="4" y="13" width="16" height="8" rx="1.800"/><path d="M12 2.500V10M8.800 7 12 10.200 15.200 7"/>', libbot: '<rect x="4" y="3" width="16" height="8" rx="1.800"/><path d="M12 21.500V14M8.800 17 12 13.800l3.200 3.200"/>', saved: '<path d="M4 5.500h6l2 2.500h8v11H4z"/>', mat: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 17 5-5 4 4 3-3 4 4M15.500 9h.01"/>', tidy: '<path d="M4 4h5v7H4zM11.500 4h5v7h-5zM4 14h5v6H4zM11.500 14h5v6h-5zM20 4v7M20 14v6"/>', add: '<rect x="4" y="3" width="12" height="16" rx="2"/><path d="M10 8v6M7 11h6M20 7v14H9"/>', fresh: '<path d="M5 3h9l5 5v13H5zM14 3v5h5"/>', clock: '<circle cx="12" cy="13" r="8"/><path d="M12 8.500V13l3 2M9.500 2h5"/>', plus: '<path d="M12 5v14M5 12h14"/>', big: '<path d="M3 4h5v4H3zM9.500 4h5v4h-5zM16 4h5v4h-5zM3 11h18v9H3z"/>', same: '<path d="M3 4h8v7H3zM13 4h8v7h-8zM3 13h8v7H3zM13 13h8v7h-8z"/>', heart: '<path d="M12 20C6 15.500 3 12.300 3 8.800A4.700 4.700 0 0 1 12 7a4.700 4.700 0 0 1 9 1.800c0 3.500-3 6.700-9 11.200z"/>', sword: '<path d="M12 2l2 3v11h-4V5zM7 16h10M12 16v5"/>', order: '<path d="M5 21V4h11l-2 4 2 4H5"/>', menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', undo: '<path d="M8 5 4 9l4 4M4 9h10a5 5 0 0 1 0 10h-4"/>', untap: '<path d="M19 12a7 7 0 1 1-2.2-5.1M19 4v4h-4"/>', draw: '<rect x="3.5" y="4" width="11" height="16" rx="2"/><path d="M19 8v8M16.2 13.2 19 16l2.800-2.800"/>', scry: '<path d="M2.500 12S6 6 12 6s9.500 6 9.500 6-3.500 6-9.500 6-9.500-6-9.500-6z"/><circle cx="12" cy="12" r="2.600"/>', mill: '<rect x="5" y="3" width="14" height="8" rx="1.800"/><path d="M12 14v7M8.500 17.500 12 21l3.500-3.500"/>', reveal: '<rect x="5.500" y="3" width="13" height="18" rx="2"/><path d="M8.500 6.500h7v5h-7zM8.500 15h7M8.500 17.800h4"/>', tokens: '<circle cx="12" cy="12" r="8.500"/><path d="M12 8v8M8 12h8"/>', dice: '<rect x="4" y="4" width="16" height="16" rx="3.500"/><path d="M8.500 8.500h.01M15.500 15.500h.01M12 12h.01M15.500 8.500h.01M8.500 15.500h.01"/>', guide: '<circle cx="12" cy="12" r="9"/><path d="M12 11.200v5.300M12 7.600h.01"/>', search: '<circle cx="10.500" cy="10.500" r="6.500"/><path d="m15.500 15.500 5 5"/>', shuffle: '<path d="M3 7h3.500c5 0 5.500 10 10.500 10H21M3 17h3.500c1.800 0 3-1.300 4-3M13.500 10c1-1.700 2-3 3.800-3H21M18 4l3 3-3 3M18 14l3 3-3 3"/>', until: '<rect x="3" y="5" width="9" height="13" rx="1.800"/><path d="M15 6v11M18.500 6v11M21.500 6v11"/>', log: '<path d="M4 12a8 8 0 1 0 2.600-5.900L4 8.500M4 4v4.500h4.500M12 8v4.300l3 1.800"/>', layout: '<rect x="3" y="4" width="18" height="16" rx="2.200"/><path d="M3 10h12M15 4v16"/>', end: '<path d="M4 12h14M13 6.500 18.500 12 13 17.500"/>', tap: '<rect x="3" y="7.500" width="18" height="11" rx="2"/>', no: '<path d="m6 6 12 12M18 6 6 18"/>', point: '<circle cx="12" cy="12" r="2.400"/><circle cx="12" cy="12" r="8"/><path d="M12 1.500V5M12 19v3.500M1.500 12H5M19 12h3.500"/>', pen: '<path d="M4 20l1-4.500L16.500 4a2.100 2.100 0 0 1 3 0l.500.500a2.100 2.100 0 0 1 0 3L8.500 19zM14.500 6l3.500 3.500"/>', wipe: '<path d="M8.500 19.500 3.800 14.800a1.500 1.500 0 0 1 0-2.100L12.500 4a1.500 1.500 0 0 1 2.100 0l5.400 5.400a1.500 1.500 0 0 1 0 2.100l-8 8zM8 8.500l7.500 7.500M8.500 19.500H20"/>' };
const svg = (a) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[a]}</svg>`;
/* A symbol: one of ours, or Magic's own from the mana font. */
const ico = (k) => (ICON[k] ? svg(k) : k ? `<i class="ms ms-${k}" aria-hidden="true"></i>` : ''), PIC = { poison: 'counter-skull', energy: 'e', experience: 'counter-lore' };
function buttons() {
  const b = (a, t, k = '', c = '', ic = a) => `<button data-a="${a}" class="${c}" data-tip="${t}: ${TIP[t] || ''}" data-key="${esc(k)}" aria-label="${t}"${c.includes('md') ? ` aria-pressed="${c.includes('act')}"` : ''}>${svg(ic)}<span>${t}</span></button>`, gr = (...x) => `<div class="g">${x.join('')}</div>`, n = sel.size, on = (t) => (tool === t ? 'md act' : 'md');
  const t = G.turn.p, end = net && t !== ME && seats[t]?.on === false ? b('skip', 'Skip turn', '', 'go', 'end') : (net ? t !== ME : busy) ? b('end', 'Waiting', '', 'go') : b('end', 'End turn', binds.end, 'go'), many = n > 1 ? gr(`<em>${n} selected</em>`, b('stap', 'Tap', binds.tap, '', 'tap'), b('sgy', 'Graveyard', binds.gy, '', 'mill'), b('sno', 'Deselect', 'Esc', '', 'no')) : '';
  const h = W ? gr(b('menu', 'Menu', '', 'ic'), b('undo', 'Undo', binds.undo)) + gr(b('tokens', 'Tokens', binds.tokens), b('dice', 'Dice', binds.dice)) + gr(b('point', 'Point', binds.point && 'hold ' + binds.point, on('point')), b('pen', 'Pen', binds.pen, on('pen')), tool === 'pen' || G.ink.length ? b('wipe', 'Erase') : '') + many + '<i class="sp"></i>' + gr(b('guide', 'Guide', binds.guide, 'ic'), b('keys', 'Hotkeys', '', 'ic'), b('log', 'Game log', binds.log, 'ic'), b('layout', 'Layout', '', 'ic')) + gr(end)
    : gr(b('menu', 'Menu'), b('undo', 'Undo'), b('tokens', 'Tokens'), b('dice', 'Dice'), tool === 'pen' ? b('pen', 'Pen', '', 'md act') : b('point', 'Point', '', on('point')), b('log', 'Log'), b('guide', 'Guide'), end.replace('<span>End turn', '<span>End'));
  const A = $('#bar'); if (A._h !== h || A._w !== innerWidth + String(L.words)) { A._h = h; A._w = innerWidth + String(L.words); A.innerHTML = h; A.classList.remove('tight'); A.classList.toggle('tight', W && A.scrollWidth > A.clientWidth); }
  const P = mine(), K = P.kept ? '' : `<button class="b" data-a="mull:7">Draw 7 again</button><button class="b" data-a="mull:less">Mulligan to ${P.hand7 - 1}</button><button class="b go" data-a="keep">Keep</button>`, E = $('#keep'); if (E._h !== K) { E._h = K; E.innerHTML = K; }
}
let pt, mX = 0; function peek(id) {
  const m = W && top()?.at ? top().card : 0; if (m) id = m;
  const P = $('#prev'), c = id && G?.cards[id], over = L.card === 'over'; clearTimeout(pt); if (!W || !c || (hidden(c) && !(c.down && c.z === 'bf' && c.o === ME))) { if (P._h) P.innerHTML = P._h = ''; return; }
  const w2 = def(c).back ? Math.min(P._w, P._h2 * 0.716 - Math.min(P._w, P._h2 * 0.52)) : 0, h = `<img src="${src(c, 'large')}" alt=""${w2 ? ` style="width:${Math.min(P._w, P._h2 * 0.52)}px;margin:0 auto"` : ''}>${w2 ? `<img src="${img(def(c).uid, 'large', !c.face)}" alt="" style="width:${w2 - 8}px">` : ''}` + (Object.keys(c.ctr).length || c.note ? `<p>${Object.entries(c.ctr).map(([k, v]) => `${v} ${esc(k)}`).concat(c.note ? esc(c.note) : []).join(', ')}</p>` : ''), go = () => { if (over) P.style.left = ((m ? top().side : mX > innerWidth / 2) ? 10 : innerWidth - P._w - 10) + 'px'; if (P._h !== h) { P._h = h; P.innerHTML = h; } }; over && !P._h && !m ? (pt = setTimeout(go, 160)) : go();
}
let tt; function toast(t, b, fn) { const T = $('#toast'); T.textContent = t; if (b) { const x = el('button', '', b); x.onclick = () => { T.hidden = true; fn(); }; T.append(x); } T.hidden = false; clearTimeout(tt); tt = setTimeout(() => (T.hidden = true), b ? 4500 : 1800); }

/* ---------- windows. Each is a function that returns its contents; closing one goes back to the one under it ---------- */
let stack = [], fns = []; const top = () => stack.at(-1);
const plain = (t) => String(t).replace(/<[^>]*>/g, '').replace(/ \d+$/, '').trim(), tip = (t) => (TIP[plain(t)] ? ` data-tip="${esc(TIP[plain(t)])}"` : ''), hook = (fn) => `data-f="${fns.push(fn) - 1}"`;
/* A button does something. A switch (sw) turns a setting on or off, seg picks one of a few, and tick marks what applies. They never look alike. */
const B = (t, fn, c = '') => `<button class="b ${c}" ${hook(fn)}${tip(t)}>${t}</button>`, I = (ic, t, fn, c = '') => `<button class="b ${c}" ${hook(fn)}${tip(t)}>${ico(ic)}${t}</button>`;
const sw = (t, on, at) => `<button class="sw" role="switch" aria-checked="${!!on}" ${at}${tip(t)}><span>${t}</span><i></i></button>`, SW = (t, on, fn) => sw(t, on, hook(fn));
const seg = (l) => `<div class="seg" role="radiogroup">${l.map(([t, on, at]) => `<button role="radio" aria-checked="${!!on}" ${at}${tip(t)}>${t}</button>`).join('')}</div>`, SEG = (l) => seg(l.map(([t, on, fn]) => [t, on, hook(fn)]));
const IO = (ic, t, fn, c = '') => `<button class="b io ${c}" ${hook(fn)} data-tip="${esc(t)}: ${esc(TIP[t] || '')}" aria-label="${esc(t)}">${ico(ic)}<span>${t}</span></button>`;
const tick = (t, on, fn) => `<button class="tk" role="checkbox" aria-checked="${!!on}" ${hook(fn)}${tip(t)}>${t}</button>`;
const S = (t, v, dn, up) => `<div class="st"><span${tip(t)}>${t}</span><button data-f="${fns.push(dn) - 1}" aria-label="${plain(t)}: less">−</button><b>${v}</b><button data-f="${fns.push(up) - 1}" aria-label="${plain(t)}: more">+</button></div>`;
function open(fn, at) { fn.at = at; fn.side = (at ? at[0] : 0) > innerWidth / 2; stack.push(fn); paint(); if (G) peek(hot); const s = $('#sheet'); s.scrollTop = 0; s.focus({ preventScroll: true }); }
function paint() {
  const s = $('#sheet'), t = top(); s.hidden = $('#shade').hidden = !t; if (!t) return; if (t.hold && t.done) return;
  fns = []; const h = t(); if (h === null) return close(); t.done = 1; const y = s.scrollTop; s.className = t.at && W ? 'pop' : t.cls || ''; if (tipOn && s.contains(tipOn)) noTip(); $('#shade').toggleAttribute('data-soft', !!(t.at && W)); s.style.cssText = ''; s.innerHTML = (t.firm ? '' : '<button class="x" data-f="x" aria-label="Close">×</button>') + h; s.scrollTop = y; t.after?.(s);
  if (t.at && W) { const r = s.getBoundingClientRect(); s.style.left = Math.max(8, Math.min(innerWidth - r.width - 8, t.at[0] + 8)) + 'px'; if (t.card && L.card === 'over') { const w = $('#prev')._w + 18, x = parseFloat(s.style.left); s.style.left = (t.side ? Math.max(x, w) : Math.min(x, innerWidth - w - r.width)) + 'px'; } s.style.top = Math.max(8, Math.min(innerHeight - r.height - 8, t.at[1] - 40)) + 'px'; }
}
function close(all) { if (all) stack = stack.filter((f) => f.firm); else { const f = stack.pop(); f?.onclose?.(); if (top()) top().done = 0; } paint(); if (G) peek(hot); }
const then = (fn) => () => { close(); fn(); };

function cardMenu(id) {
  let more = false; const f = () => {
    const c = G.cards[id]; if (!c || (hidden(c) && !c.down)) return null; const d = def(c), ids = c.z === 'bf' ? lift(id) : [id], n = ids.length, bf = c.z === 'bf', go = (z, ic, t, at) => (c.z === z && at === undefined ? '' : IO(ic, t, then(() => send(ids, z, at))));
    let h = `<h2>${n > 1 ? n + ' cards' : c.down ? 'Face-down card' : esc(d.name)}</h2><div class="big">${c.down && c.o !== ME ? '<div class="bk"></div>' : d.back ? `<div class="two"><img src="${src(c, 'large')}" alt=""><img src="${img(d.uid, 'large', !c.face)}" alt=""></div>` : `<img src="${src(c, 'large')}" alt="">`}<div>`;
    h += '<div class="bs">'; if (bf) h += I(c.tap ? 'untap' : 'tap', c.tap ? 'Untap' : 'Tap', then(() => act({ t: 'tap', ids, v: !c.tap })), 'go'); else h += I('play', c.z !== 'cmd' && permanent(c) ? 'Play' : 'Cast', then(() => play(id)), 'go') + (d.back && c.z !== 'bf' ? IO('flip', 'Play other side', then(() => act({ t: 'move', ids, to: { z: 'bf', b: c.o, face: 1, k: other(c) } }))) : '') + (c.z === 'hand' ? IO('hide', 'Play face down', then(() => act({ t: 'move', ids, to: { z: 'bf', b: ME, down: 1 } }))) : '');
    h += go('gy', 'graveyard', 'Graveyard') + go('ex', 'exile', 'Exile') + go('hand', 'hand', 'Hand') + go('lib', 'libtop', 'Library top') + go('lib', 'libbot', 'Library bottom', -1) + (Object.hasOwn(G.P[c.o].tax, id) || d.tline?.includes('Legendary') ? go('cmd', 'commander', 'Command zone') : '') + '</div>';
    if (bf) {
      h += '<h3>Counters</h3>'; for (const k of [...new Set([...(d.type === 'Planeswalker' ? ['loyalty'] : ['+1/+1']), ...Object.keys(c.ctr), ...(more ? COUNT : [])])]) h += S(k, c.ctr[k] || 0, () => act({ t: 'ctr', ids, k, n: -1 }), () => act({ t: 'ctr', ids, k, n: 1 }));
      h += `<div class="bs">${more ? '' : B('Other counter', () => { more = true; paint(); })}${more ? B('Name a new one', () => ask('Counter name', '', (v) => act({ t: 'ctr', ids, k: v, n: 1 }))) : ''}</div>`;
      h += `<h3>Card</h3><div class="bs">${IO('copy', 'Copy', then(() => act({ t: 'token', d: c.d, n: 1, copy: 1 })))}${d.back ? IO('flip', 'Turn over', () => act({ t: 'face', id, k: c.face ? undefined : other(c) })) : ''}${IO(c.down ? 'scry' : 'hide', c.down ? 'Face up' : 'Face down', () => act({ t: 'down', id }))}${IO('label', 'Label', () => ask('Label', c.note || '', (v) => act({ t: 'note', id, text: v }), true))}${d.tokens?.length ? IO('token', 'Make its token', () => tokens(d.tokens)) : ''}</div>`;
      h += `<h3>Keywords</h3><div class="bs">${[...KW, 'frozen', 'goaded'].map((k) => tick(`<i class="ms ms-ability-${k === 'frozen' ? 'cannot-untap' : k === 'goaded' ? 'goad' : k}"></i>${k.replace('-', ' ')}`, c.kw.includes(k), () => act({ t: 'kw', ids, k }))).join('')}</div>`;
      
    }
    return h + '</div></div>';
  }; f.card = id; return f;
}
function ask(title, val, fn, blank) { const f = () => `<h2>${title}</h2><div class="fd"><input type="text" maxlength="24" value="${esc(val)}" aria-label="${title}"></div>${B('Save', save, 'go')}`; const save = () => { const v = $('#sheet input').value.trim(); if (!v && !blank) return; close(); fn(v); }; f.hold = 1; f.after = (s) => { const i = $('input', s); i.focus(); i.onkeydown = (e) => { if (e.key === 'Enter') save(); }; }; open(f); }

/* Scry, surveil, reveal, cascade: look at cards from the top and choose where each goes. */
function look({ title, n = 1, shared = false, until = null, def0 = 'top', hit0, random }) {
  const L = mine().lib; if (!L.length) return toast('Your library is empty'); let ids = [], to = {};
  const more = () => { if (ids.length < L.length) { ids.push(L[ids.length]); to[ids.at(-1)] = def0; } };
  if (until) { do more(); while (ids.length < L.length && !until(G.cards[ids.at(-1)])); if (until(G.cards[ids.at(-1)])) to[ids.at(-1)] = hit0; } else for (let i = 0; i < n; i++) more();
  if (shared) act({ t: 'say', text: `${mine().name} revealed ${ids.length > 6 ? ids.length + ' cards, ending with ' + def(G.cards[ids.at(-1)]).name : ids.map((i) => def(G.cards[i]).name).join(', ')}`, c: ids.map((i) => G.cards[i].d) });
  const O = [['top', 'Top', 'libtop'], ['bottom', 'Bottom', 'libbot'], ['gy', 'Graveyard', 'graveyard'], ['hand', 'Hand', 'hand'], ['bf', 'Table', 'play'], ['ex', 'Exile', 'exile']];
  const f = () => { if (!ids.every((i) => G.cards[i]?.z === 'lib')) return null; return `<h2>${title}</h2><p>${shared ? 'Everyone sees these.' : 'Only you see these.'} The first card is the top of your library.</p><div class="bs" style="margin-bottom:12px">${B('Look at one more', () => { more(); if (shared) act({ t: 'say', text: `${mine().name} revealed ${def(G.cards[ids.at(-1)]).name}`, c: [G.cards[ids.at(-1)].d] }); paint(); })}${B('Done', finish, 'go')}</div><div class="gr lk">${ids.map((id, i) => `<div><img src="${src(G.cards[id], 'normal')}" alt="${esc(def(G.cards[id]).name)}"><div class="to">${O.map(([k, t, ic]) => `<button class="io" data-tip="${t}" aria-label="${t}" data-f="${fns.push(() => { to[id] = k; paint(); }) - 1}" role="radio" aria-checked="${to[id] === k}">${ico(ic)}<span>${t}</span></button>`).join('')}${i ? `<button style="grid-column:1/-1" data-f="${fns.push(() => { [ids[i - 1], ids[i]] = [ids[i], ids[i - 1]]; paint(); }) - 1}">Move earlier</button>` : ''}</div></div>`).join('')}</div>`; };
  const finish = () => { close(); act({ t: 'sort', cards: ids.map((id) => ({ id, to: to[id] })), open: shared, seed: random ? seed() : 0 }); }; open(f);
}
function untilMenu() {
  const T = ['Land', 'Creature', 'Artifact', 'Enchantment', 'Instant', 'Sorcery', 'Planeswalker'], run = (title, until, hit0, d0 = 'bottom') => then(() => look({ title, shared: true, until, def0: d0, hit0, random: d0 === 'bottom' }));
  open(() => `<h2>Reveal until</h2><p>The rest start on the bottom in a random order. You can change where each card goes.</p><div class="bs">${T.map((t) => B(t, run(`Reveal until: ${t.toLowerCase()}`, (c) => (def(c).tline || '').includes(t), 'hand'))).join('')}${B('Not a land', run('Reveal until: not a land', (c) => def(c).type !== 'Land', 'hand'))}</div><h3>Cascade: nonland that costs less than</h3><div class="bs">${[2, 3, 4, 5, 6, 7, 8, 9, 10].map((x) => B(x, run(`Cascade for less than ${x}`, (c) => def(c).type !== 'Land' && def(c).mv < x, 'bf'))).join('')}</div>`);
}
function pileMenu(p, z, at) {
  const P = G.P[p]; if (z !== 'lib') return browse(p, z);
  let n = 1; const own = p === ME, f = () => `<h2>${esc(P.name)}'s library</h2><p>${G.P[p].lib.length} cards</p>${S('How many', n, () => { n = Math.max(1, n - 1); paint(); }, () => { n++; paint(); })}<div class="bs two2">${I('draw', `Draw ${n}`, then(() => act({ t: 'draw', p, n })), 'go')}${I('mill', `Mill ${n}`, then(() => act({ t: 'mill', p, n })))}${own ? I('scry', `Scry ${n}`, then(() => look({ title: 'Scry', n }))) + I('reveal', `Reveal ${n}`, then(() => look({ title: 'Reveal', n, shared: true }))) + I('until', 'Reveal until', then(untilMenu)) + I('search', 'Search', then(() => browse(p, 'lib'))) : ''}${I('shuffle', 'Shuffle', then(() => act({ t: 'shuffle', p, seed: seed() })))}</div>`; open(f, at);
}
function browse(p, z) {
  let q = ''; const f = () => { const cs = G.P[p][z].map((id) => G.cards[id]), hit = q ? cs.filter((c) => (def(c).name + ' ' + def(c).tline).toLowerCase().includes(q)) : z === 'lib' ? [...cs].sort((a, b) => def(a).name.localeCompare(def(b).name)) : cs; const own = `<div class="gr">${hit.map((c) => `<button data-f="${fns.push(() => (z === 'lib' ? pick(c.id) : open(cardMenu(c.id)))) - 1}"><img src="${src(c, 'normal')}" alt="" loading="lazy"><small>${esc(def(c).name)}</small></button>`).join('')}</div>`; return `<h2>${esc(G.P[p].name)}, ${ZN[z]} (${cs.length})</h2>${cs.length > 12 ? `<div class="fd"><input type="text" value="${esc(q)}" placeholder="Name or type" aria-label="Filter"></div>` : ''}${cs.length ? own : '<p>No cards here.</p>'}`; };
  const pick = (id) => open(() => { const c = G.cards[id]; if (c?.z !== 'lib') return null; const go = (z2, at) => () => { close(); send([id], z2, at); }; return `<h2>${esc(def(c).name)}</h2><div class="big"><img src="${src(c, 'large')}" alt=""><div class="bs">${B('Hand', go('hand'), 'go')}${B('Play', () => { close(); play(id); })}${B('Graveyard', go('gy'))}${B('Exile', go('ex'))}</div></div>`; });
  f.after = (s) => { const i = $('input', s); if (i) i.oninput = () => { q = i.value.toLowerCase(); paint(); const j = $('#sheet input'); j.focus(); j.setSelectionRange(j.value.length, j.value.length); }; };
  if (z === 'lib') { act({ t: 'say', text: `${mine().name} searched the library` }); f.onclose = () => act({ t: 'shuffle', p, seed: seed() }); } open(f);
}
function tokens(ids) {
  let typed = '', inBox = false, n = 1, found = null, msg = '', who = ME, busy = true; const made = G.P.map((_, p) => [...new Set(Object.values(G.cards).filter((c) => c.o === p && !c.tok).flatMap((c) => def(c).tokens || []))]); let all = ids || made[ME]; facts(ids || made.flat()).then(() => (busy = false)).then(() => { f.done = 0; if (top() === f) paint(); });
  const f = () => { const l = (found || all).filter((id) => D[id]).filter((id, i, a) => found || a.findIndex((x) => D[x].name === D[id].name && D[x].p === D[id].p && D[x].t === D[id].t && D[x].text === D[id].text) === i); return `<h2>Tokens</h2>${S('How many', n, () => { n = Math.max(1, n - 1); f.done = 0; paint(); }, () => { n++; f.done = 0; paint(); })}<div class="fd"><input type="text" placeholder="Search all tokens, like Treasure" aria-label="Search all tokens" value="${esc(typed)}"></div>${ids ? '' : `<div style="margin-bottom:12px">${SEG(G.P.map((P, p) => [esc(P.name), !found && who === p, () => { who = p; all = made[p]; found = null; msg = ''; f.done = 0; paint(); }]))}</div>`}<p>${msg || (found ? 'Search results' : l.length ? `Tokens ${ids ? 'this card' : who === ME ? 'your deck' : esc(G.P[who].name) + "'s deck"} makes. They go on your board.` : busy ? 'Loading' : 'This deck makes no tokens')}</p><div class="gr">${l.map((id) => `<button data-f="${fns.push(() => { close(); act({ t: 'token', d: id, n }); }) - 1}"><img src="${img(id, 'normal')}" alt="" loading="lazy"><small>${esc(D[id].name)}${D[id].p !== undefined ? ` ${D[id].p}/${D[id].t}` : ''}</small></button>`).join('')}</div>`; };
  f.hold = 1; f.after = (s) => { const box = $('input', s); if (inBox) { box.focus(); box.setSelectionRange(typed.length, typed.length); } box.oninput = () => (typed = box.value); box.onfocus = () => (inBox = true); box.onblur = () => { if (box.isConnected) inBox = false; }; box.onkeydown = async (e) => { if (e.key !== 'Enter' || !e.target.value.trim()) return; const q = e.target.value.trim(), ask1 = () => fetch(`https://api.scryfall.com/cards/search?unique=art&q=${encodeURIComponent(`${q} (t:token or t:emblem)`)}`).catch(() => null), good = (r) => r && (r.ok || r.status === 404); msg = 'Searching'; f.done = 0; paint(); try { let r = await ask1(); if (!good(r)) { await wait(1200); r = await ask1(); } if (!good(r)) throw 0; const j = await r.json(); found = (j.data || []).slice(0, 40).map((x) => { learn(x); return x.id; }); msg = found.length ? '' : `No token called "${esc(q)}"`; } catch { msg = 'The card search did not answer. Try again in a moment.'; } f.done = 0; paint(); }; }; open(f);
}
const who = (P, i) => `<span class="pn" ${pc(i)}>${esc(P.name)}</span>`;
function playerMenu(p, at, by = -1) {
  let from = by >= 0 ? by : G.turn.p === p ? -1 : G.turn.p, chose = by >= 0, cmd = by >= 0; const hit = (n) => { const w = n < 0 || chose || cmd ? from : -1; act({ t: 'life', p, n, from: w, cmd: cmd && w >= 0 ? 1 : 0 }); }, pick = (i) => () => { from = i; chose = true; if (i < 0) cmd = false; paint(); };
  const f = () => { const P = G.P[p], L = (n) => B((n > 0 ? '+' : '−') + Math.abs(n), () => hit(n)), dm = Object.entries(P.dmg).filter((x) => x[1]);
    return `<h2 class="lh">${ht(p, P.life)}${esc(P.name)}</h2><div class="bs lb5">${[-5, -1, 1, 5].map(L).join('')}${B('Set', () => ask('Life', P.life, (v) => { if (/^-?\d+$/.test(v) && +v !== G.P[p].life) hit(v - G.P[p].life); }))}</div><h3>From</h3>${SEG([['No one', from < 0, pick(-1)], ...G.P.map((q, i) => [who(q, i), from === i, pick(i)]).filter((_, i) => i !== p)])}${from >= 0 ? SW(svg('sword') + 'Commander damage', cmd, () => { cmd = !cmd; paint(); }) : ''}${dm.length ? `<div class="dms">${dm.map(([i, n]) => `<span>${sword(i, n)}${esc(G.P[i].name)}</span>`).join('')}</div>` : ''}<h3>Counters</h3>${['poison', 'energy', 'experience'].map((k) => S(ico(PIC[k]) + k, P.ctr[k] || 0, () => act({ t: 'pctr', p, k, n: -1 }), () => act({ t: 'pctr', p, k, n: 1 }))).join('')}${SW(svg('crown') + 'Monarch', G.monarch === p, () => act({ t: 'monarch', p }))}${net && p !== ME ? '' : `<div class="bs" style="margin-top:10px">${I('mat', 'Change mat', () => matMenu(p))}</div>`}`; }; open(f, at);
}
/* When each turn began and ended, read from the log. A first turn begins once everyone has kept a hand. */
function turns(log, end) {
  const o = []; for (const l of log) { if (l.un) continue; if (l.key === 'turn' || l.t === 'first' || / goes first/.test(l.text)) { if (o.length) o.at(-1).end = l.at; o.push({ n: l.turn, p: l.of, at: l.at }); } else if (l.t === 'keep' && o.length === 1 && l.at > o[0].at) o[0].at = l.at; }
  if (o.length) o.at(-1).end = end; return o;
}
const clock = (t) => { const s = t ? Math.max(0, Math.round((typeof t === 'number' ? t : t.end - t.at) / 1000)) : 0, h = Math.floor(s / 3600), z = (n) => String(n).padStart(2, '0'); return h ? `${h}:${z(Math.floor(s / 60) % 60)}:${z(s % 60)}` : `${Math.floor(s / 60)}:${z(s % 60)}`; };
let tick1 = 0; const timing = () => { clearInterval(tick1); if (set.timer) tick1 = setInterval(() => { if (G && !document.hidden) for (const n of $$('[data-clock]')) n.textContent = clock(turns(G.log, time()).at(-1)); }, 1000); };
/* The symbol for a line of the log. */
const sign = (l) => { const t = l.text; if (l.t === 'move') return /graveyard$/.test(t) ? 'graveyard' : /exile$/.test(t) ? 'exile' : /hand$/.test(t) ? 'hand' : /library$/.test(t) ? 'library' : 'play'; if (l.t === 'say') return /searched/.test(t) ? 'search' : 'reveal'; if (l.t === 'pctr') return PIC[t.split(' ').at(-1)]; return { draw: 'draw', mill: 'mill', shuffle: 'shuffle', life: l.key?.endsWith('/1') ? 'sword' : 'heart', untap: 'untap', sort: 'scry', ctr: 'plus', token: 'token', face: 'flip', down: 'flip', keep: 'hand', mull: 'hand', first: 'order', monarch: 'crown', roll: 'dice', wipe: 'wipe', undo: 'undo' }[l.t] || ''; };
const rx = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/* A line of the log, with players in their colors and card names in bold. */
function words(l, P) { const names = new Map(); (l.c || []).forEach((d) => { const n = D[d.split('/')[0]]?.name; if (n) [n, ...n.split(' // ')].forEach((x) => names.set(esc(x), '')); }); P.forEach((q, i) => names.set(esc(q.name), ` style="color:var(--p${i})"`)); return esc(l.text).replace(new RegExp([...names.keys()].sort((a, b) => b.length - a.length).map(rx).join('|'), 'g'), (m) => `<b${names.get(m)}>${m}</b>`); }
function logMenu(S = null) {
  const big = new Map(), f = () => {
    const G = S || GG(), N = G.P.length, now = Date.now(), T = turns(G.log, S ? S.end : now), first = G.first ?? T[0]?.p ?? 0, ord = G.P.map((_, i) => (first + i) % N), g = [];
    for (const l of G.log) { if (!l.text && (l.key !== 'turn' || l.un)) continue; const k = l.turn + '/' + l.of; if (g.at(-1)?.k !== k) g.push({ k, n: l.turn, p: l.of, ls: [] }); if (l.text) g.at(-1).ls.unshift(l); }
    const avg = (p) => { const x = T.filter((t, i) => t.p === p && (S || i < T.length - 1)); return x.length ? clock(x.reduce((a, t) => a + t.end - t.at, 0) / x.length) : '–'; };
    const row = (ic, t, v) => `<tr><th>${ico(ic)}<span>${t}</span></th>${ord.map((p) => `<td>${v(p)}</td>`).join('')}</tr>`, st = (k) => (p) => G.P[p].st[k];
    const thumbs = (l) => { const m = new Map(); (l.c || []).forEach((d) => m.set(d, (m.get(d) || 0) + 1)); return [...m]; }, key = (l) => l.ns?.[0] + l.text;
    const line = (l) => { const c = thumbs(l), k = key(l), o = big.get(k); return `<div class="le${l.un ? ' un' : ''}" ${pc(l.p)}><span class="si">${ico(sign(l))}</span><span class="tx">${words(l, G.P)}</span>${l.t === 'life' && l.sum ? `<span class="df2">${l.sum > 0 ? '+' : '−'}${Math.abs(l.sum)}</span>` : ''}${c.length ? `<span class="th">${c.map(([d, n]) => { const [u, b] = d.split('/'); return `<button class="${o === d ? 'on' : ''}" ${hook(() => { o === d ? big.delete(k) : big.set(k, d); paint(); })} aria-label="${esc(D[u]?.name || 'Card')}"><img src="${img(u, 'small', b)}" alt="" loading="lazy">${n > 1 ? `<b>${n}</b>` : ''}</button>`; }).join('')}</span>` : ''}${o ? `<button class="xl" ${hook(() => { big.delete(k); paint(); })} aria-label="Make smaller"><img src="${img(o.split('/')[0], 'normal', o.split('/')[1])}" alt=""></button>` : ''}</div>`; };
    return `<h2>${S ? day(S.at) : 'Game log'}</h2><table class="tbl lt"><thead><tr><th>Turn order</th>${ord.map((p, i) => `<th ${pc(p)} class="${!S && G.turn.p === p ? 'now' : ''}"><small>${i + 1}</small>${ht(p, G.P[p].life)}<span>${esc(G.P[p].name)}</span></th>`).join('')}</tr></thead><tbody>${row('clock', 'Average turn', avg)}${row('draw', 'Cards drawn', st('draw'))}${row('land', 'Lands played', st('land'))}${row('instant', 'Spells played', st('spell'))}${row('mill', 'Cards milled', st('mill'))}${row('heart', 'Life lost', st('lost'))}${row('sword', 'Damage dealt', st('dealt'))}</tbody></table><p class="ln2">Damage counts only when you choose who it came from.</p>
<div class="lg">${g.reverse().map((x, i) => { const t = T.findLast((t) => t.n === x.n && t.p === x.p); return `<section ${pc(x.p)}><h4><b>Turn ${x.n}</b><span>${esc(G.P[x.p].name)}</span>${t ? `<em>${svg('clock')}<span${!S && !i && t === T.at(-1) ? ' data-clock' : ''}>${clock(t)}</span></em>` : ''}</h4>${x.ls.map(line).join('')}</section>`; }).join('')}</div>`; }; f.cls = 'log'; open(f);
}
const GG = () => G, day = (t) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) + ', ' + new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
async function savedMenu() { const l = ((await db('readonly', (t) => t.getAll())) || []).sort((a, b) => b.at - a.at); open(() => `<h2>Saved games</h2><p>${l.length ? 'Saved on this device only.' : 'No games saved yet.'}</p><div class="bs" style="display:grid">${l.map((g) => B(`${day(g.at)}<br><small style="color:var(--mute);font-weight:500">Turn ${g.turn}. ${g.P.map((P) => `${esc(P.name)} ${P.life}`).join(', ')}</small>`, () => logMenu(g), 'row')).join('')}</div>`); }
const showHand = () => act({ t: 'say', text: `${mine().name} revealed their hand: ${mine().hand.map((i) => def(G.cards[i]).name).join(', ')}`, c: mine().hand.map((i) => G.cards[i].d) });
/* On a computer everything with a button of its own stays out of the menu. A phone's bar is short, so the rest is here. */
function moreMenu() {
  open(() => `<h2>Menu</h2>${W ? '' : `<div class="bs">${I('untap', 'Untap all', then(DO.untap))}${I('layout', 'Layout', then(layoutMenu))}${I('pen', 'Pen', then(DO.pen))}${G.ink.length ? I('wipe', 'Erase drawings', then(DO.wipe)) : ''}</div><h3>Table</h3>`}<div class="bs">${I('saved', 'Saved games', savedMenu)}${I('tidy', 'Tidy my board', then(() => act({ t: 'tidy' })))}${I('reveal', 'Reveal my hand', then(showHand))}${I('mat', 'Change my mat', () => matMenu(ME))}</div>
<h3>Settings</h3>${SW("Show others' mats", set.mats, () => { set.mats = !set.mats; store.set('set', set); draw(); })}${SW('Turn timer', set.timer, () => { set.timer = !set.timer; store.set('set', set); timing(); draw(); })}
${net ? `<h3>Game ${net.code}</h3><div class="bs">${I('fresh', 'New game', againMenu)}${I('no', 'Leave', leave)}</div>` : `<h3>Practice tools</h3><div class="bs">${I('add', 'Add 10 cards to my board', then(() => { const ids = mine().lib.filter((i) => permanent(G.cards[i])).slice(0, 10); act({ t: 'move', ids, to: { z: 'bf', b: ME } }); }))}${I('fresh', 'New game', then(() => start()))}</div>`}<div class="bs" style="margin-top:14px"><a class="b" href="../../">Main site</a></div>`);
}
const below = (a) => { const r = $(`#bar [data-a="${a}"]`)?.getBoundingClientRect(); return r ? [r.left - 8, r.bottom + 48] : null; };
const DIE = { 2: '<circle cx="24" cy="24" r="20"/><circle cx="24" cy="24" r="15.500"/>', 4: '<path d="M24 4 45 42H3z"/>', 6: '<rect x="6" y="6" width="36" height="36" rx="5"/>', 8: '<path d="M24 3 44 24 24 45 4 24z"/>', 10: '<path d="M24 3 45 21v7L24 45 3 28v-7z"/>', 12: '<path d="M24 3 44 18 37 42H11L4 18z"/>', 20: '<path d="M24 3 43 13.500v21L24 45 5 34.500v-21z"/>' };
function diceMenu() { open(() => `<h2>Dice</h2><div class="bs">${[2, 4, 6, 8, 10, 12, 20].map((d) => `<button class="die" ${hook(() => roll(d))} aria-label="${d === 2 ? 'Coin' : 'd' + d}" data-tip="${d === 2 ? 'Flip a coin' : `Roll 1 to ${d}`}"><svg viewBox="0 0 48 48" aria-hidden="true">${DIE[d]}<text x="24" y="${d === 4 ? 36 : d === 2 ? 28 : 30}"${d === 2 ? ' style="font-size:11px"' : ''}>${d === 2 ? 'Coin' : d}</text></svg></button>`).join('')}</div>`, below('dice')); }
function revealMenu() { open(() => `<h2>Reveal</h2><div class="bs">${[1, 2, 3, 4, 5].map((n) => B(n === 1 ? 'Top card' : 'Top ' + n, then(() => look({ title: 'Reveal', shared: true, n })))).join('')}${B('Reveal until', then(untilMenu))}${I('reveal', 'Reveal my hand', then(showHand))}</div>`); }
/* ---------- moving the parts of the table around: each part is a block you drag to where you want it ---------- */
let laying = false; const PART = { opp: 'Opponents', mine: 'Your board', card: 'Card view', bar: 'Buttons', hand: 'Hand' };
function lay() { for (const n of $$('#lay .lb')) { const r = geo.area[n.dataset.lay]; n.hidden = !r; if (!r) continue; n.style.left = r[0] + 'px'; n.style.top = r[1] + 'px'; n.style.width = r[2] + 'px'; n.style.height = r[3] + 'px'; } $('[data-lay="card"]').textContent = L.card === 'over' ? 'Card view, over the table' : PART.card; const p = $('#lp'); const q = `<p>Drag ${W && L.eq ? 'your board to the side you want' : 'a part to where you want it'}.${W && (!L.eq || L.card !== 'over') ? ' Drag a gold line to resize.' : ''} Drag the hand up to keep it open.</p>${W ? `<div class="set"><span>Boards</span>${seg([[svg('big') + 'Yours bigger', !L.eq, 'data-a="layset:big"'], [svg('same') + 'All the same', L.eq, 'data-a="layset:eq"']])}</div>${sw('Words on buttons', L.words, 'data-a="layset:words"')}` : ''}<div class="bs"><button class="b" data-a="layset:reset" data-tip="${TIP.Reset}">Reset</button><button class="b go" data-a="layset:done">Done</button></div>`; if (p._h !== q) { p._h = q; p.innerHTML = q; } }
function layoutMenu() {
  if (!G) return; close(true); if (tool) pickTool(tool); hh = null; peek(null); laying = true; document.body.classList.add('lay'); const n = $('#lay'); n.hidden = false;
  n.innerHTML = Object.entries(PART).map(([k, t]) => `<div class="lb" data-lay="${k}">${t}</div>`).join('') + `<div id="lp"></div><div id="chip"></div>`;
  draw(); lay();
}
function layDone() { laying = false; document.body.classList.remove('lay'); $('#lay').hidden = true; store.set('layout2', L); draw(); home(); }
const home = () => { if (!W) $('#scr').scrollTop = L.last ? 1e6 : 0; }; // a phone opens on your own board
/* Where a part would go if it were let go at x, y. */
function layAt(k, x, y) {
  const w = innerWidth, h = innerHeight;
  if (k === 'bar') return { low: y > h / 2 }; if (k === 'hand') return { tuck: y > h - fan.base - fan.tall * 0.75 };
  if (k === 'card') return { card: x < w * 0.28 ? 'left' : x > w * 0.72 ? 'right' : 'over' };
  if (!W) return { last: (k === 'mine') === (y > h * 0.5) };
  const { x0, M, A, T } = geo; if (L.eq) return { corner: (y < T + A / 2 ? 't' : 'b') + (x < x0 + M / 2 ? 'l' : 'r') }; const d = { left: (x - x0) / M, right: (x0 + M - x) / M, top: (y - T) / A, bottom: (T + A - y) / A }, near = Object.keys(d).sort((a, b) => d[a] - d[b])[0]; return { opp: k === 'opp' ? near : { left: 'right', right: 'left', top: 'bottom', bottom: 'top' }[near] };
}
function layDrag(e) {
  const c = $('#chip'); c.textContent = PART[P0.lay]; c.style.transform = `translate(${e.clientX}px,${e.clientY}px) translate(-50%,-50%)`; const to = layAt(P0.lay, e.clientX, e.clientY); if (Object.entries(to).every(([k, v]) => L[k] === v)) return;
  const flat = (o) => o === 'top' || o === 'bottom'; if (to.opp && flat(to.opp) !== flat(L.opp)) L.os = flat(to.opp) ? 0.3 : 0.26;
  const ns = [...$$('.bd'), ...$$('.lb')], was = ns.map((n) => n.getBoundingClientRect()); Object.assign(L, to); size(); fanOut(); lay();
  if (!still.matches) ns.forEach((n, i) => { const a = was[i], b = n.getBoundingClientRect(); if (!a.width || !b.width || (Math.abs(a.left - b.left) < 1 && Math.abs(a.top - b.top) < 1 && Math.abs(a.width - b.width) < 1 && Math.abs(a.height - b.height) < 1)) return; n.animate([{ transformOrigin: '0 0', transform: `translate(${a.left - b.left}px,${a.top - b.top}px) scale(${a.width / b.width},${a.height / b.height})` }, { transformOrigin: '0 0', transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.25,.8,.3,1)' }); });
}
const roll = (d) => { act({ t: 'roll', d, seed: seed() }); toast(G.log.at(-1).text); };
/* ---------- hotkeys: each can be changed, and is kept on this device ---------- */
const ALLK = KEYS.flatMap((x) => x[1]), DEFK = Object.fromEntries(ALLK.map(([id, , k]) => [id, k])); let binds = { ...DEFK, ...store.get('keys') }; let hear = '', said = '';
const combo = (e) => { let k = e.key; if (['Control', 'Shift', 'Alt', 'Meta', 'Dead', 'CapsLock', 'AltGraph'].includes(k)) return ''; k = k === ' ' ? 'Space' : k === '=' ? '+' : k === '_' ? '-' : k.length === 1 ? k.toUpperCase() : k; return (e.ctrlKey || e.metaKey ? 'Ctrl+' : '') + (e.altKey ? 'Alt+' : '') + (e.shiftKey && (k.length > 1 || /[A-Z]/.test(k)) ? 'Shift+' : '') + k; };
const nameK = (id) => ALLK.find((x) => x[0] === id)[1];
function keysMenu() {
  hear = said = ''; const f = () => `<h2>Hotkeys</h2><p>${esc(said) || 'Click a key, then press the new one. Backspace removes it, Esc cancels.'}</p><div class="kg">${KEYS.map(([t, l]) => `<div><h3>${t}</h3>${t === 'Cards' ? '<p>For the card under the mouse, or every selected card.</p>' : ''}${l.map(([id, n]) => `<div class="kr"><span>${n}</span><button class="kx${hear === id ? ' wait' : ''}" ${hook(() => { hear = hear === id ? '' : id; said = ''; paint(); })} aria-label="Change the key for ${n}">${hear === id ? 'Press a key' : esc(binds[id]) || 'None'}</button></div>`).join('')}${t === 'Cards' ? '<h3>Mouse</h3><div class="kr"><span>Point</span><em>Hold the middle button</em></div><div class="kr"><span>Card menu</span><em>Right-click</em></div><div class="kr"><span>Select cards</span><em>Drag, or Shift+click</em></div>' : ''}</div>`).join('')}</div><div class="bs" style="margin-top:16px">${B('Reset hotkeys', () => { binds = { ...DEFK }; store.set('keys', binds); hear = ''; said = 'Hotkeys are back to the original ones.'; draw(); })}</div>`; f.onclose = () => { hear = ''; }; open(f);
}
addEventListener('keydown', (e) => {
  if (!hear) return; e.preventDefault(); e.stopImmediatePropagation(); const c = combo(e), id = hear; if (!c) return; if (c === 'Escape') { hear = ''; return paint(); } if (/(^|\+)(Tab|Enter)$/.test(c)) return;
  const had = c === 'Backspace' ? '' : Object.keys(binds).find((k) => k !== id && binds[k] === c); binds[id] = c === 'Backspace' ? '' : c; if (had) binds[had] = ''; hear = ''; store.set('keys', binds); said = had ? `${c} moved to "${nameK(id)}". "${nameK(had)}" has no key now.` : `${nameK(id)}: ${binds[id] || 'no key'}`; draw();
}, true);
/* ---------- the guide, and pointing at the real thing it talks about ---------- */
const TO = { lib: '.me [data-pile$=":lib"]', gy: '.me [data-pile$=":gy"]', life: '.bd.me .lf', dmg: '.bd.me .sws' };
function guideMenu() { const l = Object.values(G.cards).filter((c) => c.o === ME && !c.tok), pics = [...l.filter((c) => def(c).type === 'Creature'), ...l].slice(0, 7).map((c) => img(def(c).uid, 'normal')), f = () => guide({ pics, key: (id) => esc(binds[id]), touch: !matchMedia('(hover:hover)').matches, wide: W, icon: svg }); f.cls = 'guide'; open(f); }
function spot(id) {
  close(true); if (id === 'keys') return keysMenu(); const t = $(TO[id] || `#bar [data-a="${id}"]`); if (!t) return; if (!W && TO[id]) $('.bd.me').scrollIntoView({ block: 'start' });
  const r = t.getBoundingClientRect(), n = el('div', 'spot'), off = () => { n.remove(); removeEventListener('pointerdown', off, true); }; n.style.cssText = `left:${r.left - 5}px;top:${r.top - 5}px;width:${r.width + 10}px;height:${r.height + 10}px`; document.body.append(n); addEventListener('pointerdown', off, true);
  n.animate(still.matches ? [{ opacity: 1 }, { opacity: 1 }] : [{ opacity: 0, transform: 'scale(1.15)' }, { opacity: 1, transform: 'none', offset: 0.12 }, { opacity: 0.35, offset: 0.3 }, { opacity: 1, offset: 0.45 }, { opacity: 0.35, offset: 0.6 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }], { duration: 3000 }).onfinish = off;
}
/* ---------- tips: a few words when the mouse rests on a button ---------- */
let tipT = 0, tipOn = null, tipLast = 0; const noTip = () => { clearTimeout(tipT); if (!$('#tip').hidden) tipLast = performance.now(); $('#tip').hidden = true; tipOn = null; };
addEventListener('pointerover', (e) => {
  if (e.pointerType !== 'mouse' || !matchMedia('(hover:hover)').matches) return; const t = e.target.closest?.('[data-tip]'); if (t === tipOn) return; noTip(); if (!t || !t.dataset.tip || P0?.on) return; tipOn = t;
  tipT = setTimeout(() => { if (!t.isConnected) return; const n = $('#tip'), k = t.dataset.key; n.innerHTML = esc(t.dataset.tip) + (k ? `<span class="kx">${esc(k)}</span>` : ''); n.hidden = false; const r = t.getBoundingClientRect(), w = n.offsetWidth, h = n.offsetHeight, y = r.bottom + 7 + h > innerHeight - 4 ? r.top - h - 7 : r.bottom + 7; n.style.left = Math.max(6, Math.min(innerWidth - w - 6, r.left + r.width / 2 - w / 2)) + 'px'; n.style.top = y + 'px'; }, performance.now() - tipLast < 250 ? 60 : 420);
}); addEventListener('pointerdown', noTip, true); addEventListener('keydown', noTip, true); document.documentElement.addEventListener('pointerleave', noTip);
const setMat = async (p, u) => { mats[p] = u; if (p === ME) store.set('mat', u); draw(); keep(); if (net && p === ME) net.act({ t: 'mat', p, by: p, u: crypto.randomUUID(), at: time(), url: await matOut(u) }); };
function matMenu(p) {
  let found = [], msg = ''; const f = () => `<h2>Mat image</h2><div class="fd"><label for="mq">Search card art</label><input type="text" id="mq" placeholder="Card name"></div>${msg ? `<p>${msg}</p>` : ''}<div class="gr" style="grid-template-columns:repeat(auto-fill,minmax(140px,1fr));margin-bottom:14px">${found.map((s) => `<button data-f="${fns.push(() => { setMat(p, s.u); close(); }) - 1}"><img style="aspect-ratio:4/3;object-fit:cover" src="${esc(s.u)}" alt="${esc(s.n)}"><small>${esc(s.n)}, art by ${esc(s.a)}</small></button>`).join('')}</div><div class="fd"><label for="mu">Or paste an image link</label><input type="text" id="mu" placeholder="https://"></div><div class="bs">${B('Use link', link, 'go')}${B('Choose a photo', photo)}${B('No image', () => { setMat(p, ''); close(); })}</div>`;
  const link = () => { const u = $('#mu').value.trim(); if (!/^https?:\/\//.test(u)) return toast('Paste a link that starts with https://'); const i = new Image(); i.onload = () => { setMat(p, u); close(); }; i.onerror = () => toast('That link is not an image'); i.src = u; };
  const photo = () => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.onchange = async () => { try { const b = await createImageBitmap(i.files[0]), k = Math.min(1, 1400 / b.width), c = document.createElement('canvas'); c.width = b.width * k; c.height = b.height * k; c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); setMat(p, c.toDataURL('image/jpeg', 0.8)); close(); } catch { toast('That file is not an image'); } }; i.click(); };
  f.hold = 1; f.after = (s) => { $('#mq', s).onkeydown = async (e) => { if (e.key !== 'Enter' || !e.target.value.trim()) return; try { const r = await fetch('https://api.scryfall.com/cards/search?unique=art&q=' + encodeURIComponent(e.target.value.trim())), j = await r.json(); found = (j.data || []).slice(0, 12).map((x) => ({ u: (x.image_uris || x.card_faces?.[0].image_uris)?.art_crop, n: x.name, a: x.artist })).filter((x) => x.u); msg = found.length ? '' : 'No card found'; } catch { msg = 'Search needs an internet connection'; } f.done = 0; paint(); }; }; open(f);
}

/* ---------- pointing and drawing. Places are kept as thousandths of a board's width, so they match on every screen ---------- */
let tool = '', laser = false, mY = 0, ray = [], rings = [], rq = 0, rayAt = 0;
const line = (l) => `<polyline points="${l.pts.length > 2 ? l.pts.join(' ') : [...l.pts, ...l.pts].join(' ')}" stroke="var(--p${l.p})"/>`;
const pickTool = (t) => { tool = tool === t ? '' : t; document.body.classList.toggle('tool', !!tool); buttons(); if (tool) toast(tool === 'pen' ? 'Draw on any board. Click Pen again to stop.' : W ? `Hold the mouse button to point. Next time, hold ${binds.point || 'the middle button'}.` : 'Touch and drag to point'); };
const bgs = () => G.P.map((_, p) => $(`.bd[data-b="${p}"] .bg`)), place = (b, x, y) => { const r = bgs()[b].getBoundingClientRect(), k = 1000 / r.width; return [Math.round((x - r.left) * k), Math.round((y - r.top) * k)]; };
const boardAt = (x, y) => bgs().findIndex((n) => { const r = n.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; });
function shine(x, y, press) { const b = boardAt(x, y); if (b < 0) return; const [X, Y] = place(b, x, y), t = performance.now(), q = { p: ME, b, x: X, y: Y, t, press }; const id = press ? cardAt(document.elementFromPoint(x, y)) : null; ray.push(q); if (press) rings.push({ ...q, id }); if (net && (press || t - rayAt > 45)) { rayAt = t; net.send({ t: 'ray', q: [b, X, Y, press ? 1 : 0] }); } if (!rq) rq = requestAnimationFrame(glow); }
function glow() {
  const C = $('#ray'), k = Math.min(2, devicePixelRatio), t = performance.now(), g = C.getContext('2d'), w = innerWidth, h = innerHeight, R = bgs().map((n) => n.getBoundingClientRect()), xy = (q) => { const r = R[q.b]; return [r.left + (q.x * r.width) / 1000, r.top + (q.y * r.width) / 1000]; };
  if (C.width !== Math.round(w * k) || C.height !== Math.round(h * k)) { C.width = Math.round(w * k); C.height = Math.round(h * k); } C.hidden = false; g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h); g.lineCap = 'round';
  const css = getComputedStyle(document.body), ink = (p) => (g.strokeStyle = g.fillStyle = css.getPropertyValue('--p' + p)); rings = rings.filter((q) => t - q.t < 1300);
  const held = laser && ray.findLast((q) => q.p === ME); ray = ray.filter((q) => t - q.t < 600 || q === held); if (net && held && t - rayAt > 250) { rayAt = t; net.send({ t: 'ray', q: [held.b, held.x, held.y, 0] }); }
  for (const P of new Set(ray.map((q) => q.p))) { const own = ray.filter((q) => q.p === P); ink(P);
  for (let i = 1; i < own.length; i++) { if (own[i].press) continue; const a = xy(own[i - 1]), b = xy(own[i]), v = Math.max(0, 1 - (t - own[i].t) / 600); for (const [wd, al] of [[12, 0.22], [4, 0.95]]) { g.globalAlpha = al * v; g.lineWidth = wd * (0.35 + 0.65 * v); g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); } }
  const last = own.at(-1), p = xy(last), v = last === held ? 1 : Math.max(0, 1 - (t - last.t) / 600); g.globalAlpha = 0.3 * v; g.beginPath(); g.arc(...p, 13, 0, 7); g.fill(); g.globalAlpha = v; g.beginPath(); g.arc(...p, 6, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(...p, 2.5, 0, 7); g.fill(); }
  for (const q of rings) { ink(q.p); const v = (t - q.t) / 1300, n = q.id && els.get(q.id); if (n) { const r = (n.querySelector('.in') || n).getBoundingClientRect(); g.globalAlpha = Math.min(1, 2 - 2 * v); g.lineWidth = 4; g.beginPath(); g.roundRect(r.left - 3, r.top - 3, r.width + 6, r.height + 6, 6); g.stroke(); } if (!still.matches && v < 0.6) { g.globalAlpha = 1 - v / 0.6; g.lineWidth = 3; g.beginPath(); g.arc(...xy(q), 8 + 60 * v, 0, 7); g.stroke(); } }
  g.globalAlpha = 1; if (ray.length || rings.length) rq = requestAnimationFrame(glow); else { rq = 0; C.hidden = true; }
}

/* ---------- mouse, touch and keys ---------- */
let P0 = null, tapT = 0, tapId = '', holdT = 0, tapWait = 0;
const cardAt = (t) => t.closest?.('[data-id]')?.dataset.id;
addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); });
const inkNow = () => { let n = $('#wet'); if (!n) { $$('.ik')[P0.pen].insertAdjacentHTML('beforeend', line({ p: ME, pts: P0.pts }).replace('<polyline', '<polyline id="wet"')); n = $('#wet'); } n.setAttribute('points', P0.pts.join(' ')); };
addEventListener('pointerdown', (e) => {
  document.body.classList.remove('kbd'); if (e.target.closest('.dv')) { P0 = { dv: e.target.closest('.dv').id, pid: e.pointerId }; if (laying) document.body.classList.add('moving'); return; } if (laying) { const n = e.target.closest('.lb'); if (n) { P0 = { lay: n.dataset.lay, pid: e.pointerId }; n.classList.add('on'); document.body.classList.add('moving'); layDrag(e); } return; } if (!G || e.target.closest('#sheet,#shade,#toast')) return; const id = cardAt(e.target), pile = e.target.closest('[data-pile]'); if (e.button === 2) return;
  if ((tool || e.button === 1) && !e.target.closest('#bar,#chips,#keep') && (e.button === 1 || !e.target.closest('#hand'))) { const b = boardAt(e.clientX, e.clientY); if (b < 0) return; if (tool === 'pen' && e.button !== 1) { P0 = { pen: b, pid: e.pointerId, pts: place(b, e.clientX, e.clientY) }; inkNow(); } else { P0 = { ray: true, pid: e.pointerId }; laser = true; shine(e.clientX, e.clientY, 1); } return; }
  if (up && !e.target.closest('#hand')) { up = false; size(); fanOut(); }
  P0 = { x: e.clientX, y: e.clientY, id, pile: pile?.dataset.pile, touch: e.pointerType !== 'mouse', shift: e.shiftKey, pid: e.pointerId, t: e.target };
  if (id || pile?.dataset.top) { const n = id ? els.get(id) : pile, r = n.getBoundingClientRect(); P0.g = [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; P0.drag = id || pile.dataset.top; if (P0.touch) { clearTimeout(holdT); holdT = setTimeout(() => { if (P0 && !P0.on) { const q = P0; P0 = null; q.id ? open(cardMenu(q.id)) : pileMenu(+q.pile[0], q.pile.slice(2)); } }, 450); } }
  else if (!P0.touch && W && e.target.closest('.fl')) P0.box = true;
});
addEventListener('pointermove', (e) => {
  mX = e.clientX; mY = e.clientY; if (laying) return P0 && e.pointerId === P0.pid ? (P0.dv ? divide(e) : layDrag(e)) : undefined; if (laser && (!P0 || e.pointerId === P0.pid)) { shine(mX, mY); if (P0?.ray) return; }
  if (P0?.pen >= 0 && e.pointerId === P0.pid) { for (const q of e.getCoalescedEvents?.() || [e]) { const [x, y] = place(P0.pen, q.clientX, q.clientY), n = P0.pts.length; if (Math.hypot(x - P0.pts[n - 2], y - P0.pts[n - 1]) > 4) P0.pts.push(x, y); } return inkNow(); }
  if (!P0 && G && W && e.pointerType === 'mouse' && !top()) { const k = overHand(e.clientX, e.clientY); if (k !== hh) { hh = k; hot = k; fanOut(); peek(k); } return; }
  if (!P0 || e.pointerId !== P0.pid) return; if (P0.dv) return divide(e); const far = Math.hypot(e.clientX - P0.x, e.clientY - P0.y) > (P0.touch ? 9 : 5); P0.X = e.clientX; P0.Y = e.clientY;
  if (P0.box) { if (!far && !P0.on) return; P0.on = true; const L = $('#lasso'), a = [Math.min(P0.x, P0.X), Math.min(P0.y, P0.Y), Math.abs(P0.X - P0.x), Math.abs(P0.Y - P0.y)]; L.hidden = false; L.style.cssText = `left:${a[0]}px;top:${a[1]}px;width:${a[2]}px;height:${a[3]}px`; sel = new Set([...els].filter(([, n]) => { if (n.parentNode.id === 'hand') return false; const [x, y] = mid(n.getBoundingClientRect()); return x > a[0] && x < a[0] + a[2] && y > a[1] && y < a[1] + a[3]; }).map(([i]) => i)); for (const [i, n] of els) n.classList.toggle('sel', sel.has(i)); return; }
  if (!P0.drag) return; if (!P0.on) { if (!far) return; clearTimeout(holdT); lift0(); } moveGhost();
});
let dq; function divide(e) {
  const { A, T, x0, M, w, g } = geo, x = e.clientX, y = e.clientY, lim = (v, a, b) => Math.max(a, Math.min(b, v));
  if (P0.dv === 'dvc') L.cs = lim((L.card === 'left' ? x : w - x) / w, 0.14, 0.5); else L.os = lim(L.opp === 'top' ? (y - T - g) / A : L.opp === 'bottom' ? (T + g + A - y) / A : L.opp === 'left' ? (x - x0) / w : (x0 + M - x) / w, 0.12, 0.62);
  cancelAnimationFrame(dq); dq = requestAnimationFrame(() => { size(); fanOut(); if (laying) lay(); });
}
function lift0() {
  P0.on = true; hh = null; document.body.classList.add('dragging'); const id = P0.drag, c = G.cards[id]; P0.ids = P0.id && sel.has(id) && c.z === 'bf' ? [...sel] : [id]; const g = $('#ghost'); g.replaceChildren(); peek(null);
  P0.off = P0.ids.map((i) => { const k = G.cards[i]; return k.z === 'bf' && c.z === 'bf' && k.b === c.b ? [k.x - c.x, k.y - c.y] : [0, 0]; });
  P0.ids.forEach((i) => { const k = G.cards[i], n = el('div', 'cd', `<div class="in">${k.z === 'lib' ? '<div class="bk"></div>' : pic(k, 'normal')}</div>`); n.style.rotate = k.tap ? '90deg' : ''; g.append(n); els.get(i)?.classList.add('lift'); });
  if (P0.touch) { navigator.vibrate?.(8); edge(); }
}
function moveGhost() {
  const t = document.elementFromPoint(P0.X, P0.Y)?.closest('[data-drop]'), d = t?.dataset.drop || '', fl = t?.classList.contains('fl') ? t : null, u = fl ? parseFloat(getComputedStyle(fl).getPropertyValue('--u')) : d === 'hand' ? parseFloat(getComputedStyle(t).getPropertyValue('--u')) : P0.u || 12; P0.u = u; P0.drop = d;
  const x = P0.X - P0.g[0] * u * 4, y = P0.Y - P0.g[1] * u * 5.6, g = $('#ghost'); g.style.setProperty('--u', u + 'px');
  [...g.children].forEach((n, i) => (n.style.transform = `translate(${x + P0.off[i][0] * u}px,${y + P0.off[i][1] * u * 1.4}px)`)); $$('.over').forEach((n) => n.classList.remove('over')); $$('#chips .to').forEach((n) => n.classList.remove('to')); $$('.mk').forEach((n) => n.remove());
  if (d.startsWith('chip')) t.classList.add('to'); else if (d.includes(':')) t.classList.add('over');
  if (fl) { const r = fl.getBoundingClientRect(), W0 = wide(G, d), rows = G.rows[d] * 4 - 4; P0.at = {}; P0.ids.forEach((id, i) => { const X = Math.max(0, Math.min(W0 - 4, Math.round((x - r.left) / u - 1) + P0.off[i][0])), Y = Math.max(0, Math.min(rows, Math.round((y - r.top) / u / 1.4 - 0.3) + P0.off[i][1])); P0.at[id] = { x: X, y: Y }; const m = el('div', 'mk'); m.style.cssText = `--x:${X};--y:${Y};z-index:${G.n + 9}`; if (G.cards[id].tap) m.style.rotate = '0deg'; fl.append(m); }); }
}
/* Near the top or bottom of the boards, a drag on a phone scrolls them. */
function edge() { if (!P0?.on || W) return; const r = $('#scr').getBoundingClientRect(), y = P0.Y, v = y > r.top - 4 && y < r.top + 46 ? -7 : y < r.bottom - 50 && y > r.bottom - 100 ? 7 : 0; if (v) { $('#scr').scrollTop += v; moveGhost(); } requestAnimationFrame(edge); }
function dropEnd() { document.body.classList.remove('dragging'); $('#ghost').replaceChildren(); $$('.mk').forEach((n) => n.remove()); $$('.over,.lift,.to').forEach((n) => n.classList.remove('over', 'lift', 'to')); $('#lasso').hidden = true; clearTimeout(holdT); }
addEventListener('pointercancel', () => { document.body.classList.remove('moving'); dropEnd(); P0 = null; laser = false; $('#wet')?.remove(); if (laying) { $('#chip').textContent = ''; $$('.lb.on').forEach((n) => n.classList.remove('on')); } });
addEventListener('blur', () => { laser = false; }); addEventListener('keyup', (e) => { if (e.code === heldP) { laser = false; heldP = ''; } }); let heldP = '';
addEventListener('pointerup', (e) => {
  document.body.classList.remove('moving');
  if (!P0 || e.pointerId !== P0.pid) return; const q = P0; P0 = null; if (q.lay) { $('#chip').textContent = ''; $$('.lb.on').forEach((n) => n.classList.remove('on')); return void store.set('layout2', L); } if (q.ray) { laser = false; if (tool === 'point') { tool = ''; document.body.classList.remove('tool'); buttons(); } return; } if (q.pen >= 0) { $('#wet')?.remove(); return act({ t: 'ink', b: q.pen, pts: q.pts }); } if (q.dv) { store.set('layout2', L); draw(); return laying ? lay() : undefined; } const ghosts = q.on && q.drag ? [...$('#ghost').children].map((n) => n.getBoundingClientRect()) : []; dropEnd();
  if (q.box) { if (!q.on && sel.size) sel.clear(); return draw(); }
  if (q.on) return drop(q, ghosts);
  if (q.id) return press(q, e); if (q.pile) { if (q.touch) skip = performance.now(); return pileMenu(+q.pile[0], q.pile.slice(2), [e.clientX, e.clientY]); }
});
function drop(q, rects) {
  const d = q.drop || ''; q.ids.forEach((id, i) => { const n = els.get(id); if (n) { n.style.transition = 'none'; n.getBoundingClientRect = () => rects[i]; } });
  const free = () => q.ids.forEach((id) => { const n = els.get(id); if (n) { delete n.getBoundingClientRect; requestAnimationFrame(() => (n.style.transition = '')); } });
  const c = G.cards[q.ids[0]]; if (!d || (d === 'hand' && c.z === 'hand' && q.ids.length > 1)) { free(); return draw(); }
  if (d === 'hand') { const xs = mine().hand.filter((i) => i !== q.ids[0]).map((i) => mid(Element.prototype.getBoundingClientRect.call(els.get(i)))[0]), at = xs.filter((x) => x < q.X).length; free(); act({ t: 'move', ids: q.ids, to: { z: 'hand', at: c.o === ME ? at : undefined } }); }
  else if (d.startsWith('chip')) { free(); act({ t: 'move', ids: q.ids, to: { z: 'bf', b: d[5] } }); toast(`Moved to ${G.P[d[5]].name}'s board`); }
  else if (d.includes(':')) { free(); const z = d.slice(2), id = q.ids[0]; act({ t: 'move', ids: q.ids, to: { z } }); if (z === 'lib' && q.ids.length === 1 && G.cards[id]) toast('On top of the library', 'Bottom instead', () => act({ t: 'move', ids: [id], to: { z: 'lib', at: -1 } })); }
  else { free(); act({ t: 'move', ids: q.ids, to: { z: 'bf', b: d }, at: q.at }); }
  up = false; sel.clear(); draw();
}
function press(q, e) {
  const id = q.id, c = G.cards[id]; if (!c) return; const now = performance.now(), dbl = tapId === id && now - tapT < 320; tapId = id; tapT = now;
  if (!q.touch) { if (q.shift && c.z === 'bf') { sel.has(id) ? sel.delete(id) : sel.add(id); return draw(); } if (c.z === 'hand') return void (dbl && play(id)); if (dbl) return; return flick(id); }
  clearTimeout(tapWait); if (c.z === 'hand' && !fan.open && !dbl) { up = true; size(); fanOut(); return; } if (dbl) { tapId = ''; up = false; return c.z === 'hand' ? play(id) : flick(id); } tapWait = setTimeout(() => G.cards[id] && open(cardMenu(id)), 250);
}
addEventListener('contextmenu', (e) => { if (!G || e.target.closest('input')) return; e.preventDefault(); if (e.pointerType === 'touch' || top()) return; const id = cardAt(e.target), p = e.target.closest('[data-pile]'); if (id) open(cardMenu(id), [e.clientX, e.clientY]); else if (p) pileMenu(+p.dataset.pile[0], p.dataset.pile.slice(2), [e.clientX, e.clientY]); });
addEventListener('pointerover', (e) => { if (e.pointerType !== 'mouse' || P0?.on || !G || hh || laying) return; const id = cardAt(e.target) || (!e.target.closest('[data-pile$=":lib"]') && e.target.closest('[data-pile]')?.dataset.top) || null; if (id === hot || mine().hand.includes(id)) return; els.get(hot)?.classList.remove('hov'); hot = id; els.get(hot)?.classList.add('hov'); peek(hot); });
const DO = {
  guide: guideMenu, until: untilMenu, untap: () => act({ t: 'untap' }), draw: () => act({ t: 'draw', n: 1 }), mill: () => act({ t: 'mill', n: 1 }), scry: () => look({ title: 'Scry' }), undo, menu: moreMenu, layout: layoutMenu, dice: diceMenu, reveal: revealMenu, tokens: () => tokens(), layset: (k) => { if (k === 'done') return layDone(); if (k === 'reset') Object.assign(L, LAY); else if (k === 'words') L.words = !L.words; else L.eq = k === 'eq'; store.set('layout2', L); draw(); lay(); }, log: () => logMenu(), end: endTurn, skip: () => { if (net && G.turn.p !== ME) act({ t: 'end', of: G.turn.p, no: G.turn.n }); }, point: () => pickTool('point'), pen: () => pickTool('pen'), wipe: () => { if (G.ink.length) act({ t: 'wipe' }); },
  keep: () => { act({ t: 'keep' }); others(); }, mull: (n) => act({ t: 'mull', n: n === '7' ? 7 : Math.max(1, mine().hand7 - 1), seed: seed() }), stap: () => { const ids = [...sel]; act({ t: 'tap', ids, v: !ids.every((i) => G.cards[i].tap) }); }, sgy: () => send([...sel], 'gy'), sno: () => { sel.clear(); draw(); },
  life: (p, n) => act({ t: 'life', p: +p, n: +n }), keys: () => keysMenu(), dmg: (p, i, e) => playerMenu(+p, e.detail ? [e.clientX, e.clientY] : null, +i), player: (p, _, e) => playerMenu(+p, e.detail ? [e.clientX, e.clientY] : null), jump: (p) => $(`.bd[data-b="${p}"]`).scrollIntoView({ behavior: still.matches ? 'auto' : 'smooth', block: 'start' }),
};
let skip = -1e4; // a touch that opens a pile is followed by a click, which would land on the window that just opened
/* Right after a drag, a phone can leave out the click of a touch, so the layout window goes by the finger being lifted. */
document.addEventListener('pointerup', (e) => {
  const b = e.pointerType === 'touch' && e.target.closest?.('#lp [data-a]'); if (!b || document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-a]') !== b) return;
  const [k, x] = b.dataset.a.split(':'); skip = performance.now(); DO[k]?.(x, undefined, e);
});
document.addEventListener('click', (e) => {
  if (performance.now() - skip < 350) { skip = -1e4; return; }
  if (e.target.id === 'shade') return top()?.firm ? 0 : close(); const g = e.target.closest('[data-show]'); if (g) return spot(g.dataset.show); const f = e.target.closest('[data-f]'); if (f) { f.blur(); return f.dataset.f === 'x' ? close() : fns[+f.dataset.f]?.(); }
  const a = e.target.closest('[data-a]'); if (a && G) { a.blur(); const [k, x, y] = a.dataset.a.split(':'); up = false; DO[k]?.(x, y, e); }
});
addEventListener('keydown', (e) => {
  if (e.key === 'Tab') document.body.classList.add('kbd'); if (laying) return e.key === 'Escape' ? layDone() : undefined; if (e.key === 'Escape') return top() && !top().firm ? close() : (sel.clear(), tool && pickTool(tool), draw()); if (!G || e.target.matches('input,select') || top()) return;
  const foc = document.activeElement; if ((e.key === 'Enter' || e.key === ' ') && foc.matches('[data-id],[data-pile]')) { e.preventDefault(); return foc.dataset.id ? open(cardMenu(foc.dataset.id)) : pileMenu(+foc.dataset.pile[0], foc.dataset.pile.slice(2)); }
  const co = combo(e), a = co && Object.keys(binds).find((k) => binds[k] === co); if (!a) return; e.preventDefault(); if (e.repeat && !['plus', 'minus', 'draw', 'mill', 'undo'].includes(a)) return;
  if (a === 'point') { laser = true; heldP = e.code; return shine(mX, mY, 1); } if (KEYS[0][1].some((x) => x[0] === a)) return mine().kept || ['log', 'guide', 'pen', 'dice', 'undo'].includes(a) ? DO[a]() : toast('Keep your hand first');
  const c = hot && G.cards[hot]; if (!c || hidden(c)) return; const id = hot, bf = c.z === 'bf', ids = bf ? lift(id) : [id], plus = (n) => bf && act({ t: 'ctr', ids, k: '+1/+1', n });
  ({ gy: () => send(ids, 'gy'), ex: () => send(ids, 'ex'), bottom: () => send(ids, 'lib', -1), hand: () => send(ids, 'hand'), tap: () => bf && flick(id), copy: () => bf && act({ t: 'token', d: c.d, n: 1, copy: 1 }), flip: () => bf && act(def(c).back ? { t: 'face', id, k: c.face ? undefined : other(c) } : { t: 'down', id }), plus: () => plus(1), minus: () => plus(-1) })[a]();
});
let rs; addEventListener('resize', () => { hh = null; cancelAnimationFrame(rs); rs = requestAnimationFrame(() => { draw(); if (laying) (W === !!$('#dvo').offsetWidth ? lay() : layoutMenu()); }); });

/* ---------- starting a game ---------- */
async function deck(id) {
  const j = await (await fetch(`../../editor/decks/${id}.json`)).json(), d = j.cats && j.cards?.[0]?.uid ? j : fromArchidekt(j), inn = d.cards.filter((c) => !d.cats[c.cats[0]]?.out), isC = (c) => c.cats[0] === 'Commander', many = (l) => l.flatMap((c) => Array(c.qty).fill(c.uid));
  for (const c of inn) D[c.uid] = { uid: c.uid, name: c.name, type: c.type, tline: c.tline, mv: c.mv, text: c.text, ...D[c.uid] }; return { id, cmd: many(inn.filter(isC)), main: many(inn.filter((c) => !isC(c))) };
}
function start(code, note) {
  const names = store.get('names') || []; let going = false, many = store.get('many') || 4;
  const f = () => `<h2>${code ? `Join game ${code}` : 'Commander table'}</h2><p>${note || (code ? 'Choose a name and a deck.' : 'A practice game. The other players take simple turns by themselves.')}</p><div class="fd"><label for="nm">Your name</label><input type="text" id="nm" maxlength="16" list="nms" autocomplete="off" value="${esc(names[0] || '')}"><datalist id="nms">${names.map((n) => `<option value="${esc(n)}">`).join('')}</datalist></div><div class="fd"><label for="dk">Deck</label><select id="dk">${RAW.map((r) => `<option value="${r[0]}"${String(r[0]) === String(store.get('deck')) ? ' selected' : ''}>${esc(r[1])}</option>`).join('')}</select></div>${code ? '' : `<div class="fd"><label>Players</label>${SEG([2, 3, 4].map((n) => [n, n === many, () => { many = n; $$('#sheet .seg button').forEach((b, i) => b.setAttribute('aria-checked', i === n - 2)); }]))}</div>`}${B(code ? 'Join' : 'Start', go, 'go')} <a class="b" href="../../">Main site</a>`;
  const go = async () => {
    const name = $('#nm').value.trim(), id = +$('#dk').value; if (!name) { $('#nm').focus(); return toast('Type a name first'); } if (going) return; going = true; $('#sheet .go').textContent = code ? 'Joining' : 'Shuffling';
    store.set('names', [name, ...names.filter((n) => n !== name)].slice(0, 8)); store.set('deck', id); store.set('many', many);
    if (code) return online(code); try { await begin(name, id, many); } catch (e) { console.error(e); going = false; toast('That deck could not be loaded'); f.done = 0; paint(); }
  };
  f.firm = f.hold = 1; f.after = (s) => { $('#nm', s).onkeydown = (e) => { if (e.key === 'Enter') go(); }; }; stack = []; open(f);
}
async function begin(name, id, many) {
  const s = seed(), pool = RAW.map((r) => r[0]).filter((x) => x !== id).sort((a, b) => ((a * s) % 997) - ((b * s) % 997)).slice(0, many - 1), decks = await Promise.all([id, ...pool].map(deck));
  await Promise.race([facts(decks.flatMap((d) => [...d.cmd, ...d.main])), wait(6000)]);
  const N = newGame(decks.map((d, i) => ({ ...d, name: i ? `Player ${i + 1}` : name })), s); mats = decks.map((d, i) => (i === ME && store.get('mat')) || `../../art/hd/${d.id}.jpg`);
  const acts = [], go = (a) => { apply(N, a); acts.push(a); };
  for (let p = 0; p < many; p++) { go({ t: 'mull', p, n: 7, seed: s + p, first: 1, at: 0 }); if (p) go({ t: 'keep', p, at: 0 }); }
  for (let r = 0; r < 4; r++) for (let p = 1; p < many; p++) for (const a of botTurn(N, p, s + r * 9 + p)) if (a.t !== 'life') go(a);
  for (const P of N.P) P.st = { draw: 0, land: 0, spell: 0, mill: 0, lost: 0, dealt: 0 }; N.log = []; const setup = acts.length; go({ t: 'first', p: -1, who: Math.floor(Math.random() * many), at: Date.now() });
  ME = 0; N.id = s; rec = { id: s, at: Date.now(), players: decks.map((d, i) => ({ name: N.P[i].name, deck: d.id, cmd: d.cmd, main: d.main })), setup, acts }; tool = ''; document.body.classList.remove('tool'); G = N; busy = false; sel.clear(); stack = []; paint(); frame(); buttons(); draw(); keep(); toast(G.log.at(-1).text); home();
}
/* ---------- playing with others ----------
   The relay puts every action in one order, and that order is the game. Your own actions show at once (ahead) and are kept in pend until the
   relay sends them back. If someone else's came in between, the game goes back to the last settled point (base) and all of it is played again in order. */
let pend = [], base = '', acked = [], sure = null, story = null; const safe = (g, a, light) => { try { apply(g, a, light); } catch (e) { console.warn('left out', a.t, e); } };
function ahead(a) { if (!pend.length) { base = JSON.stringify(G); acked = []; } pend.push(a); safe(G, a); net.act(a); }
const MATOK = /^(https?:\/\/[^\s"\\]+|data:image\/(jpeg|png|webp);base64,[\w+/=]+)$/, matIn = (p, u) => (u === 'none' ? '' : MATOK.test(u) ? u : `../../art/hd/${rec.players[p].deck}.jpg`);
/* A photo is made small enough to send. */
async function matOut(u) {
  if (u === '') return 'none'; if (!u || !u.startsWith('data:') || u.length < 15e4) return u || '';
  try { const b = await createImageBitmap(await (await fetch(u)).blob()); for (const [w, q] of [[900, 0.7], [640, 0.6], [420, 0.5]]) { const k = Math.min(1, w / b.width), c = document.createElement('canvas'); c.width = b.width * k; c.height = b.height * k; c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); const o = c.toDataURL('image/jpeg', q); if (o.length < 15e4) return o; } } catch { /* the deck's art is shown instead */ } return '';
}
function settle(a) {
  if (a.t === 'mat') { mats[a.p] = matIn(a.p, a.url); return true; } rec.acts.push(a);
  if (!sure && pend.length && pend[0].u === a.u && JSON.stringify(pend[0]) === JSON.stringify(a)) { pend.shift(); acked.push(a); if (!pend.length) { base = ''; acked = []; } return false; }
  if (!pend.length) { safe(G, a); return true; }
  if (!sure) { sure = JSON.parse(base); for (const x of acked) safe(sure, x); acked = []; } safe(sure, a); pend = pend.filter((x) => x.u !== a.u); return true;
}
function arrive(l) { const t = G.turn.p; let change = false; for (const a of l) change = settle(a) || change; if (sure) { G = sure; sure = null; base = pend.length ? JSON.stringify(G) : ''; for (const x of pend) safe(G, x); } if (!change) return; draw(); keep(); if (t !== ME && G.turn.p === ME) toast(`Your turn ${G.turn.n}`); }
function deal(m) {
  ME = m.you; pend = []; sure = null; base = ''; acked = []; lastKey = ''; for (const id in pinned) delete pinned[id];
  for (const q of m.players) for (const [id, c] of Object.entries(q.core)) { D[id] = { ...D[id], uid: id, ...c }; pinned[id] = { type: c.type, text: c.text }; }
  const N = newGame(m.players, m.seed), acts = [], go = (a) => { apply(N, a); acts.push(a); }; m.players.forEach((_, p) => go({ t: 'mull', p, n: 7, seed: m.seed + p, first: 1, at: 0 }));
  for (const P of N.P) P.st = { draw: 0, land: 0, spell: 0, mill: 0, lost: 0, dealt: 0 }; N.log = []; const setup = acts.length; go({ t: 'first', p: -1, who: m.first, at: m.at }); N.id = m.id;
  rec = { id: m.id, at: m.at, code: net.code, players: m.players.map(({ name, deck, cmd, main }) => ({ name, deck, cmd, main })), setup, acts }; mats = m.players.map((q, p) => matIn(p, q.mat));
  G = N; playing = true; busy = false; tool = ''; document.body.classList.remove('tool'); sel.clear(); hot = hh = null; if (m.n) { story = []; return; } show(true);
}
function show(fresh) { stack = []; paint(); frame(); buttons(); draw(); keep(); home(); if (fresh) toast(G.log.at(-1).text); facts([...Object.keys(pinned)]).then(() => G && draw()); }
/* Coming back to a game: everything so far is played again. Only steps that can still be undone need the slower way. */
function replay() {
  const l = story.filter((a) => a.t !== 'mat' || settle(a) === null), undone = new Set(l.filter((a) => a.t === 'undo').flatMap((a) => a.ns)), full = new Set(), n = {}, s0 = G.seq; story = null;
  for (let i = l.length - 1; i >= 0; i--) if ((n[l[i].by] = (n[l[i].by] || 0) + 1) <= 120) full.add(i); l.forEach((a, i) => { rec.acts.push(a); safe(G, a, !full.has(i) && !undone.has(s0 + i + 1)); }); show();
}
const tokens4 = (code) => { try { return sessionStorage.getItem('cc-token-' + code); } catch { return null; } };
async function online(code, how) {
  net?.end(); net = null; playing = false; const name = store.get('names')?.[0], id = store.get('deck') || RAW[0][0]; if (!name) return start(code);
  let d; try { d = await deckOut(id); } catch { return start(code, 'That deck could not be loaded. Try again.'); }
  const all = store.get('tokens') || {}, own = how === 'new' ? null : tokens4(code), old = how === 'new' ? null : all[code], token = own || old || crypto.randomUUID(); delete all[code]; all[code] = token; store.set('tokens', Object.fromEntries(Object.entries(all).slice(-12))); try { sessionStorage.setItem('cc-token-' + code, token); sessionStorage.removeItem('cc-table2'); } catch { /* not kept after a refresh */ }
  history.replaceState(null, '', '?room=' + code); store.set('room', { code, at: Date.now() });
  net = connect(RELAY, code, { token, name, ...d, soft: !own && old && how !== 'here' ? 1 : 0 }, {
    room(m) { seats = m.seats; ME = m.playing && G ? ME : m.you; if (m.playing) return G && !story && draw(); playing = false; lobby(); },
    start: deal, acts(m) { if (!story) return arrive(m.l); story.push(...m.l); if (m.i >= m.n) replay(); }, act: (m) => (story ? story.push(m.a) : arrive([m.a])),
    ray(m) { if (!G || !playing || m.q[0] >= G.P.length) return; const [b, x, y, press] = m.q, q = { p: m.p, b, x, y, t: performance.now(), press }; ray.push(q); if (press) rings.push(q); if (!rq) rq = requestAnimationFrame(glow); },
    line(on, final) { $('#line').hidden = on || !!final; }, err: (why) => gone4(code, why),
  });
}
async function deckOut(id) { const d = await deck(id), core = {}; for (const u of new Set([...d.cmd, ...d.main])) { const { name, type, tline, mv, text } = D[u]; core[u] = { name, type, tline, mv, text }; } return { deck: +id, cmd: d.cmd, main: d.main, core, mat: await matOut(store.get('mat')) }; }
const WHY = { none: 'No game has that code. Check it and try again.', started: 'That game has already started.', full: 'That game already has four players.', name: 'Someone in that game already has this name. Choose another.', out: 'You were removed from that game.', bad: 'That game could not be joined. Try again.' };
function gone4(code, why) {
  net = null; playing = false; if (why === 'here' || why === 'moved') { const f = () => `<h2>Game ${code}</h2><p>${why === 'here' ? 'You are already in this game in another tab.' : 'This game is now open in another tab.'}</p><div class="bs">${B('Play here', () => { online(code, 'here'); }, 'go')}${why === 'here' ? B('Join as another player', () => { online(code, 'new'); }) : ''}<a class="b" href="../../#table">Main site</a></div>`; f.firm = 1; stack = []; return open(f); }
  store.set('room', null); if (why === 'name') return start(code, WHY.name); G = null; history.replaceState(null, '', location.pathname); start(null, WHY[why] || WHY.bad); const s = $('#sheet p'); if (s) s.style.color = 'var(--gold)';
}
const leave = () => { net.send({ t: 'leave' }); store.set('room', null); setTimeout(() => { net?.end(); location.href = '../../#table'; }, 150); };
const againMenu = () => open(() => `<h2>New game</h2><p>This ends the game for everyone and goes back to the lobby, where decks can be changed.</p><div class="bs">${B('End this game', () => { close(true); net.send({ t: 'again' }); }, 'go')}${B('Cancel', () => close())}</div>`);
const lobbyF = () => {
  const host = ME === 0 || !seats[0]?.on, name = (id) => RAW.find((r) => r[0] === id)?.[1] || 'Another deck', n = seats.length;
  return `<h2>Game code</h2><div class="code"><b>${net.code}</b><button class="b" data-f="${fns.push(share) - 1}">${navigator.share && !W ? 'Send link' : 'Copy link'}</button></div>
<ul class="seats">${seats.map((s, p) => `<li ${pc(p)}><span><b>${esc(s.name)}${p === ME ? ' (you)' : ''}</b><small>${esc(name(s.deck))}${s.on ? '' : ', away'}</small></span>${host && p !== ME ? `<button class="b" data-f="${fns.push(() => net.send({ t: 'kick', p })) - 1}">Remove</button>` : ''}</li>`).join('')}${n < 4 ? `<li class="none"><span>${n < 2 ? 'Waiting for someone to join' : 'Room for ' + (4 - n) + ' more'}</span></li>` : ''}</ul>
<div class="fd"><label for="dk">Your deck</label><select id="dk">${RAW.map((r) => `<option value="${r[0]}"${r[0] === seats[ME]?.deck ? ' selected' : ''}>${esc(r[1])}</option>`).join('')}</select></div>
<div class="bs">${host ? (n > 1 ? B('Start game', () => net.send({ t: 'start' }), 'go') : '') : `<p style="flex:1 1 100%">${esc(seats[0].name)} starts the game.</p>`}${B('Leave', leave)}</div>`;
};
lobbyF.firm = lobbyF.hold = 1; lobbyF.after = (s) => { $('#dk', s).onchange = async (e) => { const id = +e.target.value; store.set('deck', id); try { const d = await deckOut(id); Object.assign(net.me, d); net.send({ t: 'deck', ...d }); } catch { toast('That deck could not be loaded'); lobby(); } }; };
function lobby() { lobbyF.done = 0; if (top() === lobbyF) paint(); else { stack = []; open(lobbyF); } }
async function share() { const url = `${location.origin}${location.pathname}?room=${net.code}`; if (navigator.share && !W) return navigator.share({ url }).catch(() => {}); try { await navigator.clipboard.writeText(url); toast('Link copied'); } catch { toast(url); } }
async function hostGame() { const f = () => '<h2>Commander table</h2><p>Opening a game</p>'; f.firm = 1; stack = []; open(f); try { const r = await fetch(RELAY + '/new', { method: 'POST' }); if (!r.ok) throw 0; await online((await r.json()).code); } catch { start(null, 'A game could not be opened. Check your connection and try again.'); } }

/* ---------- opening the page: ?practice, ?host and ?room=CODE come from the Table section of the main page ---------- */
const q0 = new URLSearchParams(location.search), room0 = RELAY && (q0.get('room') || '').toUpperCase(), solo = q0.has('practice') && store.get('names')?.[0], host0 = RELAY && q0.has('host') && store.get('names')?.[0]; if (location.search) history.replaceState(null, '', location.pathname);
if (!room0 && !solo && !host0) try { const s = JSON.parse(sessionStorage.getItem('cc-table2')); if (s?.G) { Object.assign(D, s.D); G = s.G; mats = s.mats; rec = s.rec; frame(); buttons(); draw(); home(); if (mine().kept) others(); } } catch { G = null; }
size(); timing(); if (/^[A-Z]{4}$/.test(room0)) online(room0); else if (host0) hostGame(); else if (solo) begin(solo, store.get('deck') || RAW[0][0], store.get('many') || 4).catch(() => start()); else if (!G) start();
if (/^(localhost|127\.)/.test(location.hostname)) { window.TABLE = { get G() { return G; }, get rec() { return rec; }, act, D, newGame, apply, db, get net() { return net; }, get ME() { return ME; }, get pend() { return pend; } }; }
