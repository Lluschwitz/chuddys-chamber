/* The line to the relay (relay/worker.js). It stays connected: a lost connection is tried again, what was not sent yet is sent then, and what was
   missed is caught up on. on: room, start, acts, act, ray, err, line (true while connected). */
export function connect(base, code, me, on) {
  let ws = null, dead = false, tries = 0, beat = 0, late = 0, again = 0, soft = me.soft; const out = []; // out: actions the relay has not confirmed
  const N = { code, have: 0, game: 0, skew: 0, open: false, now: () => Date.now() + N.skew };
  const raw = (m) => ws?.readyState === 1 && ws.send(JSON.stringify(m));
  function lost() { clearInterval(beat); clearTimeout(late); if (N.open) { N.open = false; on.line(false); } const w = ws; ws = null; try { w?.close(); } catch { /* already closed */ } if (dead) return; clearTimeout(again); again = setTimeout(dial, Math.min(8000, 300 * 2 ** tries++) * (0.7 + Math.random() * 0.6)); }
  const ping = () => { if (ws?.readyState !== 1) return; ws.send('ping'); clearTimeout(late); late = setTimeout(lost, 6000); };
  function dial() {
    if (dead || ws) return; clearTimeout(again); const w = (ws = new WebSocket(base.replace(/^http/, 'ws') + '/room/' + code)), giveUp = setTimeout(() => ws === w && !N.open && lost(), 10000);
    w.onopen = () => { raw({ t: 'hi', ...me, soft, game: N.game, have: N.have }); };
    w.onmessage = (e) => {
      if (ws !== w) return; clearTimeout(late); if (e.data === 'pong') return; const m = JSON.parse(e.data);
      if (m.t === 'err') { dead = true; clearTimeout(giveUp); ws = null; clearInterval(beat); on.line(false, 1); w.close(); return on.err(m.why); }
      if (!N.open && m.t === 'room') { clearTimeout(giveUp); N.open = true; tries = 0; soft = 0; clearInterval(beat); beat = setInterval(ping, 20000); on.line(true); for (const a of out) raw({ t: 'act', a }); }
      if (m.t === 'start') { N.skew = m.now - Date.now(); N.game = m.id; N.have = 0; out.length = 0; }
      if (m.t === 'act') { if (m.i <= N.have) return; if (m.i !== N.have + 1) return lost(); N.have = m.i; sent(m.a.u); } // a gap means something was missed: connect again
      if (m.t === 'acts') { m.l = m.l.slice(Math.max(0, m.l.length - (m.i - N.have))); N.have = m.i; for (const a of m.l) sent(a.u); }
      if (m.t === 'room' && !m.playing) { N.game = 0; N.have = 0; out.length = 0; }
      on[m.t]?.(m);
    };
    w.onclose = w.onerror = () => { if (ws === w) { clearTimeout(giveUp); lost(); } };
  }
  const sent = (u) => { const i = out.findIndex((a) => a.u === u); if (i >= 0) out.splice(i, 1); };
  const wake = () => { if (dead || document.hidden) return; if (!ws) { tries = 0; dial(); } else ping(); }; document.addEventListener('visibilitychange', wake); addEventListener('online', wake);
  N.act = (a) => { out.push(a); if (N.open) raw({ t: 'act', a }); };
  N.send = raw; N.me = me;
  N.end = () => { dead = true; clearTimeout(again); clearTimeout(late); clearInterval(beat); document.removeEventListener('visibilitychange', wake); removeEventListener('online', wake); const w = ws; ws = null; try { w?.close(); } catch { /* already closed */ } };
  dial(); return N;
}
