/* The table's relay, a Cloudflare Worker. One Room (a Durable Object) per game code.
   A room knows nothing about Magic. It keeps who is seated and every action in the order it arrived, and passes each one on. Every player's
   device plays the same actions in the same order (lab/table/game.js), so they all see the same game, and anyone who drops out catches up.
   Messages are JSON with a type t. From a player: hi, deck, start, act, ray, again, kick, leave. To a player: room, start, acts, act, ray, err. */
import { DurableObject } from 'cloudflare:workers';

const SITE = /^(https:\/\/lluschwitz\.github\.io|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?)$/;
const ABC = 'BCDFGHJKLMNPQRSTVWXZ'; // no vowels, so a code never spells a word
const DAY = 864e5, KEEP = 7 * DAY, SEATS = 4, MAXACTS = 20000;
const TYPES = new Set(['move', 'tap', 'untap', 'draw', 'mill', 'shuffle', 'sort', 'say', 'life', 'pctr', 'ctr', 'kw', 'note', 'face', 'down', 'token', 'mull', 'keep', 'end', 'monarch', 'roll', 'ink', 'wipe', 'tidy', 'undo', 'mat']);
const OWN = new Set(['keep', 'mull', 'undo', 'mat']); // only for yourself
const ID = /^[0-9a-f-]{36}$/;
const rand = () => crypto.getRandomValues(new Uint32Array(1))[0];

export default {
  async fetch(req, env) {
    const u = new URL(req.url), from = req.headers.get('origin') || '', cors = { 'access-control-allow-origin': from, vary: 'origin' };
    if (!SITE.test(from)) return new Response('This only works from the site', { status: 403 });
    if (u.pathname === '/new' && req.method === 'POST') {
      for (let i = 0; i < 12; i++) { const code = Array.from({ length: 4 }, () => ABC[rand() % ABC.length]).join(''); if (await env.ROOM.getByName(code).claim()) return Response.json({ code }, { headers: cors }); }
      return new Response('No free code', { status: 503, headers: cors });
    }
    const m = u.pathname.match(/^\/room\/([A-Z]{4})$/);
    if (m && req.headers.get('upgrade') === 'websocket') return env.ROOM.getByName(m[1]).fetch(req);
    return new Response('Not found', { status: 404, headers: cors });
  },
};

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.sql = ctx.storage.sql; ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); this.load();
  }
  load() {
    this.sql.exec('CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT)'); this.sql.exec('CREATE TABLE IF NOT EXISTS seats(o INTEGER PRIMARY KEY, token TEXT, v TEXT)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS acts(i INTEGER PRIMARY KEY, u TEXT UNIQUE, v TEXT)');
    const get = (k) => { const r = this.sql.exec('SELECT v FROM meta WHERE k=?', k).toArray()[0]; return r ? JSON.parse(r.v) : null; };
    this.made = get('made'); this.game = get('game'); this.seats = this.sql.exec('SELECT o, token, v FROM seats ORDER BY o').toArray().map((r) => ({ o: r.o, token: r.token, ...JSON.parse(r.v) }));
    this.n = this.sql.exec('SELECT COALESCE(MAX(i),0) AS n FROM acts').one().n;
  }
  put(k, v) { this.sql.exec('INSERT OR REPLACE INTO meta VALUES(?,?)', k, JSON.stringify(v)); }
  async claim() { if (this.made) return false; this.made = Date.now(); this.put('made', this.made); await this.ctx.storage.setAlarm(Date.now() + KEEP); return true; }
  /* A room nobody has opened for a week is deleted. */
  async alarm() {
    const left = Math.max(this.made || 0, this.used()) + KEEP - Date.now(); if (this.ctx.getWebSockets().length || left > 0) return this.ctx.storage.setAlarm(Date.now() + Math.max(left, DAY));
    await this.ctx.storage.deleteAll(); this.load();
  }
  used() { const r = this.sql.exec("SELECT v FROM meta WHERE k='used'").toArray()[0]; return r ? +r.v : 0; }

  async fetch() {
    const [a, b] = Object.values(new WebSocketPair()); this.ctx.acceptWebSocket(b);
    if (!this.made) { this.to(b, { t: 'err', why: 'none' }); b.close(4000, 'none'); }
    return new Response(null, { status: 101, webSocket: a });
  }
  to(ws, m) { try { ws.send(typeof m === 'string' ? m : JSON.stringify(m)); } catch { /* already gone */ } }
  who(ws) { return ws.deserializeAttachment()?.token; }
  live(token, not) { return this.ctx.getWebSockets().filter((w) => w !== not && w.readyState === 1 && this.who(w) === token); }
  all(m, not) { const s = JSON.stringify(m); for (const w of this.ctx.getWebSockets()) if (w !== not && this.who(w)) this.to(w, s); }
  /* Everyone gets the list of seats, each with their own place in it. */
  room(gone) {
    const l = this.seats.map((s) => ({ name: s.name, deck: s.deck, on: this.live(s.token, gone).length > 0 }));
    for (const w of this.ctx.getWebSockets()) { const you = this.seats.findIndex((s) => s.token === this.who(w)); if (you >= 0 && w !== gone) this.to(w, { t: 'room', seats: l, you, playing: !!this.game }); }
  }
  deal(ws) {
    const you = this.seats.findIndex((s) => s.token === this.who(ws)); this.to(ws, { t: 'start', ...this.game, you, now: Date.now(), n: this.n, players: this.seats.map(({ token, o, ...s }) => s) });
  }
  /* The actions after number i, in pieces small enough to send. */
  catchUp(ws, i) { for (let l = [], size = 0, at = i; at < this.n; ) { for (const r of this.sql.exec('SELECT i, v FROM acts WHERE i>? ORDER BY i LIMIT 200', at)) { l.push(r.v); size += r.v.length; at = r.i; if (size > 3e5) break; } this.to(ws, `{"t":"acts","i":${at},"n":${this.n},"l":[${l.join(',')}]}`); l = []; size = 0; } }
  save(s) { this.sql.exec('INSERT OR REPLACE INTO seats VALUES(?,?,?)', s.o, s.token, JSON.stringify({ name: s.name, deck: s.deck, mat: s.mat, cmd: s.cmd, main: s.main, core: s.core })); }
  drop(s) { this.sql.exec('DELETE FROM seats WHERE o=?', s.o); this.seats = this.seats.filter((x) => x !== s); }

  webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > 4e5) return; let m; try { m = JSON.parse(raw); } catch { return; } if (!m || typeof m !== 'object') return;
    if (m.t === 'hi') return this.hi(ws, m);
    const token = this.who(ws), p = this.seats.findIndex((s) => s.token === token), me = this.seats[p]; if (!me) return;
    if (m.t === 'act') return this.act(ws, p, m.a);
    if (m.t === 'ray') return Array.isArray(m.q) && raw.length < 200 && m.q.slice(0, 4).every(Number.isFinite) ? this.all({ t: 'ray', p, q: m.q }, ws) : undefined;
    const host = p === 0 || !this.live(this.seats[0].token).length; // if whoever hosts is gone, the others can carry on
    if (m.t === 'deck' && !this.game) { const d = deckOf(m); if (d) { Object.assign(me, d); this.save(me); this.room(); } }
    else if (m.t === 'start' && host && !this.game && this.seats.length > 1) { this.game = { id: rand(), seed: rand(), first: rand() % this.seats.length, at: Date.now() }; this.put('game', this.game); for (const w of this.ctx.getWebSockets()) if (this.who(w)) this.deal(w); this.room(); }
    else if (m.t === 'again' && host && this.game) { this.game = null; this.n = 0; this.sql.exec("DELETE FROM meta WHERE k='game'"); this.sql.exec('DELETE FROM acts'); for (const s of [...this.seats]) if (!this.live(s.token).length) this.drop(s); this.room(); }
    else if (m.t === 'kick' && host && !this.game && this.seats[m.p] && m.p !== p) { const s = this.seats[m.p]; this.drop(s); for (const w of this.live(s.token)) { this.to(w, { t: 'err', why: 'out' }); w.serializeAttachment(null); w.close(4000, 'out'); } this.room(); }
    else if (m.t === 'leave') { if (!this.game) this.drop(me); ws.serializeAttachment(null); ws.close(4000, 'bye'); this.room(ws); }
  }
  hi(ws, m) {
    const no = (why) => { this.to(ws, { t: 'err', why }); ws.close(4000, why); }; if (!this.made) return no('none');
    const token = String(m.token || ''); if (!/^[0-9a-f-]{36}$/.test(token)) return no('bad'); let s = this.seats.find((x) => x.token === token);
    const name = String(m.name || '').replace(/[<>"&]/g, '').trim().slice(0, 16), d = deckOf(m), here = this.live(token, ws);
    if (s && here.length) { if (m.soft) return no('here'); for (const w of here) { this.to(w, { t: 'err', why: 'moved' }); w.serializeAttachment(null); w.close(4000, 'moved'); } } // the seat is open in another tab
    if (!s) {
      if (this.game) return no('started'); if (this.seats.length >= SEATS) return no('full'); if (!name || !d) return no('bad'); if (this.seats.some((x) => x.name.toLowerCase() === name.toLowerCase())) return no('name');
      s = { o: (this.seats.at(-1)?.o || 0) + 1, token, name, ...d }; this.seats.push(s); this.save(s);
    }
    ws.serializeAttachment({ token }); this.put('used', Date.now());
    if (this.game) { const have = m.game === this.game.id && m.have >= 0 && m.have <= this.n ? m.have : -1; if (have < 0) this.deal(ws); this.catchUp(ws, Math.max(0, have)); }
    this.room();
  }
  act(ws, p, a) {
    if (!this.game || !a || !TYPES.has(a.t) || typeof a.u !== 'string' || a.u.length > 40 || !clean(a)) return; const max = this.seats.length; if (!Number.isInteger(a.p) || a.p < 0 || a.p >= max || (OWN.has(a.t) && a.p !== p) || this.n >= MAXACTS) return;
    a.by = p; const now = Date.now(); if (!(Math.abs(a.at - now) < 5000)) a.at = now; const v = JSON.stringify(a); if (v.length > 2e5) return;
    if (this.sql.exec('SELECT 1 FROM acts WHERE u=?', a.u).toArray().length) return; // sent twice around a lost connection
    this.sql.exec('INSERT INTO acts VALUES(?,?,?)', ++this.n, a.u, v); this.all({ t: 'act', i: this.n, a });
  }
  webSocketClose(ws) { if (this.who(ws)) this.room(ws); try { ws.close(); } catch { /* already closed */ } }
  webSocketError(ws) { if (this.who(ws)) this.room(ws); }
}

/* A deck as a player sends it: card ids, and the few facts about each card that the rules of the table depend on. */
function deckOf(m) {
  const ids = (l, max) => Array.isArray(l) && l.length <= max && l.every((x) => ID.test(x)); if (!Number.isInteger(m.deck) || !ids(m.cmd, 6) || !ids(m.main, 400) || !m.core || typeof m.core !== 'object') return null;
  const core = {}; for (const id of new Set([...m.cmd, ...m.main])) { const c = m.core[id]; if (!c) return null; core[id] = { name: String(c.name).slice(0, 200), type: String(c.type).replace(/[^A-Za-z]/g, ''), tline: String(c.tline || '').slice(0, 200), mv: +c.mv || 0, text: String(c.text || '').slice(0, 1500) }; }
  const mat = String(m.mat || ''); return { deck: m.deck, cmd: m.cmd, main: m.main, core, mat: mat.length < 2e5 ? mat : '' };
}
/* Nothing in an action may carry markup, apart from texts that are always shown as plain text. */
function clean(o, deep = 0) {
  if (deep > 6) return false; if (typeof o === 'string') return o.length < 300 && !/[<>"'&\\]/.test(o); if (!o || typeof o !== 'object') return true;
  return Object.entries(o).every(([k, v]) => (Array.isArray(o) || clean(k, deep + 1)) && (k === 'text' || k === 'url' ? typeof v === 'string' : k === 'def' ? ID.test(v?.uid) : clean(v, deep + 1)));
}
