// Saves a copy of every deck in RAW from Archidekt for the deck editor:  npm run decks  (or: node scripts/decks.mjs <deck id>...)
// It first adds decks that are new in his Archidekt folder: a row in js/decks.js and three pictures in art/.
// Subfolders are left out: they hold copies. A deck that leaves the folder stays on the site.
// GitHub runs this every night (.github/workflows/decks.yml). editor/decks/saved.json holds when each deck was last read.
import fs from 'node:fs';
import vm from 'node:vm';
import { fromArchidekt } from '../editor/data.js';
const FOLDER = 1533223, LIST = 'js/decks.js', DIR = 'editor/decks', SAVED = `${DIR}/saved.json`, ctx = {};
vm.runInNewContext(fs.readFileSync(LIST, 'utf8') + ';raw=RAW;ids=RAW.map(r=>String(r[0]))', ctx);
const read = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const args = process.argv.slice(2), queue = args.length ? args : [...ctx.ids], saved = read(SAVED) || {};
// Prices move every day. They are only written on Sundays, or with a real change, so the history stays small.
const bare = (d) => JSON.stringify(d, (k, v) => (k === 'price' ? undefined : v)), sunday = new Date().getUTCDay() === 0;
fs.mkdirSync(DIR, { recursive: true });
let wrote = 0, failed = 0;
const H = { headers: { 'User-Agent': 'Mozilla/5.0' } };
async function picture(kind, uid) {
  const r = await fetch(`https://cards.scryfall.io/${kind}/front/${uid[0]}/${uid[1]}/${uid}.jpg`, { ...H, signal: AbortSignal.timeout(30000) }), b = Buffer.from(await r.arrayBuffer());
  if (!r.ok || b.length < 5000) throw new Error(`no ${kind} picture`);
  return b;
}
// A new deck goes on the site only when everything it needs is there. Otherwise it is tried again the next night.
async function addNew() {
  const found = [];
  for (let u = `https://archidekt.com/api/decks/folders/${FOLDER}/`; u;) {
    const r = await fetch(u.replace('http://', 'https://'), { ...H, signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error('folder ' + r.status);
    const j = await r.json();
    found.push(...j.decks); u = j.next;
  }
  const fresh = found.filter((d) => !ctx.ids.includes(String(d.id)) && !d.private).sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  for (const { id } of fresh) {
    try {
      const d = await get(id), lead = d.cards.filter((c) => c.cats[0] === 'Commander'), [c, two] = lead;
      if (!c) throw new Error('no commander yet');
      const [crop, card] = await Promise.all([picture('art_crop', c.uid), picture('large', c.uid)]), pair = two && await Promise.all([picture('art_crop', two.uid), picture('large', two.uid)]);
      const col = [...'WUBRG'].filter((x) => lead.some((l) => l.ci.includes(x))).join('') || 'C';
      fs.writeFileSync(`art/${id}.jpg`, crop); fs.writeFileSync(`art/hd/${id}.jpg`, crop); fs.writeFileSync(`art/card/${id}.jpg`, card);
      if (pair) { fs.writeFileSync(`art/hd/${id}-2.jpg`, pair[0]); fs.writeFileSync(`art/card/${id}-2.jpg`, pair[1]); }
      ctx.raw.unshift([id, d.name.trim(), col, c.name.split(' // ')[0], c.artist || '', ...(two ? [two.name.split(' // ')[0], two.artist || ''] : [])]);
      queue.push(String(id)); ctx.ids.push(String(id));
      console.log('NEW DECK', id, d.name);
    } catch (e) { console.log('NOT ADDED YET', id, e.message); }
  }
  const s = fs.readFileSync(LIST, 'utf8'), a = s.indexOf('const RAW=['), z = s.indexOf('\n];', a);
  if (ctx.ids.length > queue0) fs.writeFileSync(LIST, s.slice(0, a) + 'const RAW=[\n' + ctx.raw.map((r) => JSON.stringify(r)).join(',\n') + s.slice(z));
}
const queue0 = ctx.ids.length;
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
if (!args.length) try { await addNew(); } catch (e) { failed++; console.log('FAILED to read the folder:', e.message); }
await Promise.all([work(), work(), work()]);
fs.writeFileSync(SAVED, JSON.stringify(Object.fromEntries(Object.entries(saved).filter(([id]) => ctx.ids.includes(id)).sort()), null, 1) + '\n');
console.log(`${wrote} deck files written, ${failed} failed`);
if (failed) process.exitCode = 1;
