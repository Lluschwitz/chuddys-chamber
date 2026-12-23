// Saves sample decks for the editor prototype (lab/editor), for when no relay is running:  node scripts/editor-decks.mjs [deck id...]
import fs from 'node:fs';
import { fromArchidekt } from '../lab/editor/data.js';
const ids = process.argv.slice(2).length ? process.argv.slice(2) : ['18695723', '19005230', '28554959', '28306730'];
await Promise.all(ids.map(async (id) => {
  const r = await fetch(`https://archidekt.com/api/decks/${+id}/`, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) { console.log('FAILED', id, r.status); process.exitCode = 1; return; }
  const d = fromArchidekt(await r.json());
  fs.writeFileSync(`lab/editor/decks/${id}.json`, JSON.stringify(d));
  console.log(id, d.name, d.cards.length, 'cards');
}));
