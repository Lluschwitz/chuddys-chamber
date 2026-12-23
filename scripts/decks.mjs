// Saves a copy of every deck in RAW from Archidekt for the deck editor:  npm run decks  (or: node scripts/decks.mjs <deck id>...)
// GitHub runs this every night (.github/workflows/decks.yml). editor/decks/saved.json holds when each deck was last read.
import fs from 'node:fs';
import vm from 'node:vm';
import { fromArchidekt } from '../editor/data.js';
const DIR = 'editor/decks', SAVED = `${DIR}/saved.json`, ctx = {};
vm.runInNewContext(fs.readFileSync('js/data.js', 'utf8') + ';ids=RAW.map(r=>String(r[0]))', ctx);
const read = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const args = process.argv.slice(2), queue = args.length ? args : [...ctx.ids], saved = read(SAVED) || {};
// Prices move every day. They are only written on Sundays, or with a real change, so the history stays small.
const bare = (d) => JSON.stringify(d, (k, v) => (k === 'price' ? undefined : v)), sunday = new Date().getUTCDay() === 0;
fs.mkdirSync(DIR, { recursive: true });
let wrote = 0, failed = 0;
async function get(id) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(`https://archidekt.com/api/decks/${+id}/`, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error(r.status);
      const d = fromArchidekt(await r.json());
      if (!d.cards.length) throw new Error('no cards');
      return d;
    } catch (e) { if (i === 2) throw e; await new Promise((r) => setTimeout(r, 2000 * (i + 1))); }
  }
}
async function work() {
  for (let id; (id = queue.shift());) {
    try {
      const at = new Date().toISOString(), d = await get(id), f = `${DIR}/${id}.json`, old = read(f);
      if (sunday || !old || bare(old) !== bare(d)) { fs.writeFileSync(f, JSON.stringify(d)); wrote++; }
      saved[id] = at;
    } catch (e) { failed++; console.log('FAILED, kept the last copy:', id, e.message); }
  }
}
await Promise.all([work(), work(), work()]);
fs.writeFileSync(SAVED, JSON.stringify(Object.fromEntries(Object.entries(saved).filter(([id]) => ctx.ids.includes(id)).sort()), null, 1) + '\n');
console.log(`${wrote} deck files written, ${failed} failed`);
if (failed) process.exitCode = 1;
