// Refresh the card lists shown in the deck view: npm run lists
// Reads every deck in RAW from Archidekt and writes js/lists/{deck id}.json, loaded only when a deck's cards are opened.
// Row: [name, Scryfall id, copies, type, mana cost, colors, his category, artist]. The commander comes first.
import fs from 'node:fs';
import vm from 'node:vm';
const ctx = {};
vm.runInNewContext(fs.readFileSync('js/data.js', 'utf8') + ';out=RAW.map(r=>[r[0],r[1]])', ctx);
const TYPES = ['Creature', 'Planeswalker', 'Battle', 'Land', 'Instant', 'Sorcery', 'Artifact', 'Enchantment'];
const COL = { White: 'W', Blue: 'U', Black: 'B', Red: 'R', Green: 'G' };
fs.mkdirSync('js/lists', { recursive: true });
const queue = [...ctx.out];
async function work() {
  for (let d; (d = queue.shift());) {
    const [id, name] = d;
    const r = await fetch(`https://archidekt.com/api/decks/${id}/`, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) { console.log('FAILED', id, name, r.status); process.exitCode = 1; continue; }
    const j = await r.json(), cat = Object.fromEntries((j.categories || []).map((c) => [c.name, c]));
    const rows = j.cards.filter((c) => !c.deletedAt && !(c.categories || []).some((n) => n === 'Sideboard' || cat[n]?.includedInDeck === false)).map((c) => {
      const o = c.card.oracleCard, first = c.categories?.[0] || '';
      const t = TYPES.find((x) => (o.types.length ? o.types : o.faces?.[0]?.types || []).includes(x)) || 'Other';
      const cols = (o.colors.length ? o.colors : o.faces?.[0]?.colors || []).map((x) => COL[x] || '').join('');
      return [c.card.displayName || o.name, c.card.uid, c.quantity, first === 'Commander' ? 'Commander' : t, o.cmc ?? 0, cols, first.replace(/^z+(?=[A-Z])/, '') || 'Other', c.card.artist];
    }).sort((a, b) => (b[3] === 'Commander') - (a[3] === 'Commander') || a[4] - b[4] || a[0].localeCompare(b[0]));
    fs.writeFileSync(`js/lists/${id}.json`, '[\n' + rows.map((x) => JSON.stringify(x)).join(',\n') + '\n]\n');
    console.log(rows.reduce((n, x) => n + x[2], 0), 'cards', rows.filter((x) => x[3] === 'Commander').length, 'cmdr', rows.filter((x) => x[3] === 'Other').map((x) => x[0]).join('|'), id, name);
  }
}
await Promise.all([work(), work(), work(), work()]);
