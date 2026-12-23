/* Turns Archidekt and Scryfall data into the editor's one card shape, and a deck back into Archidekt's text.
   Card: {k, name, uid, qty, foil, cats, type, tline, mv, cost, colors, ci, text, price, rarity, set, num, label, artist, makes, added}
   cats[0] is the main category. A card is in the deck unless its main category is one Archidekt leaves out, like Maybeboard. */
const TYPES = ['Creature', 'Planeswalker', 'Battle', 'Land', 'Instant', 'Sorcery', 'Artifact', 'Enchantment'];
const COL = { White: 'W', Blue: 'U', Black: 'B', Red: 'R', Green: 'G' };
const cols = (a) => (a || []).map((x) => COL[x] || x).filter((x) => 'WUBRG'.includes(x)).sort((a, b) => 'WUBRG'.indexOf(a) - 'WUBRG'.indexOf(b)).join('');
const typeOf = (line) => TYPES.find((t) => line.split('//')[0].includes(t)) || 'Other';

export function fromArchidekt(j) {
  const cards = j.cards.filter((c) => !c.deletedAt && c.card?.oracleCard).map((c) => {
    const o = c.card.oracleCard, f = o.faces || [], one = (x) => [...(x.superTypes || []), ...(x.types || [])].join(' ') + (x.subTypes?.length ? ' — ' + x.subTypes.join(' ') : '');
    const tline = o.types?.length ? one(o) : f.map(one).join(' // ');
    return { k: 'a' + c.id, name: o.name, uid: c.card.uid, qty: c.quantity, foil: c.modifier === 'Foil', cats: c.categories || [], type: typeOf(tline), tline, mv: o.cmc ?? 0,
      cost: o.manaCost || f[0]?.manaCost || '', colors: cols(o.colors?.length ? o.colors : f[0]?.colors), ci: cols(o.colorIdentity), text: o.text || f.map((x) => x.text).join('\n'),
      price: c.card.prices?.tcg || 0, rarity: c.card.rarity, set: c.card.edition?.editioncode || '', num: c.card.collectorNumber || '', label: c.label || '', artist: c.card.artist, makes: Object.entries(o.manaProduction || {}).filter((x) => x[1]).map((x) => x[0]).join(''), added: Date.parse(c.createdAt) || 0 };
  });
  const known = new Map((j.categories || []).map((c) => [c.name, { out: !c.includedInDeck, noPrice: !c.includedInPrice, top: !!c.isPremier }]));
  for (const n of ['Maybeboard', 'Sideboard']) known.set(n, { noPrice: true, ...known.get(n), out: true });
  return { id: j.id, name: j.name, updated: j.updatedAt, cats: Object.fromEntries(known), cards };
}
let n = 0;
export function fromScryfall(s) {
  const f = s.card_faces || [];
  return { k: 's' + Date.now().toString(36) + n++, name: s.name, uid: s.id, qty: 1, foil: false, cats: [], type: typeOf(s.type_line || f[0]?.type_line || ''), tline: s.type_line || '', mv: s.cmc || 0,
    cost: s.mana_cost || f[0]?.mana_cost || '', colors: cols(s.colors || f[0]?.colors), ci: cols(s.color_identity), text: s.oracle_text || f.map((x) => x.oracle_text).join('\n'),
    price: +(s.prices?.usd || s.prices?.usd_foil || 0), rarity: s.rarity, set: s.set, num: s.collector_number, label: '', artist: s.artist || '', makes: (s.produced_mana || []).filter((x) => 'WUBRGC'.includes(x)).join(''), added: Date.now() };
}
/* Archidekt's own line format: 1x Name (set) 123 *F* [Main,Other] ^label,#color^ */
export function toText(deck, cards) {
  const cat = (c) => c + (deck.cats[c]?.out ? '{noDeck}' : '') + (deck.cats[c]?.noPrice ? '{noPrice}' : '') + (deck.cats[c]?.top ? '{top}' : '');
  return cards.map((c) => `${c.qty}x ${c.name}${c.set ? ` (${c.set})${c.num ? ' ' + c.num : ''}` : ''}${c.foil ? ' *F*' : ''}${c.cats.length ? ` [${c.cats.map(cat).join(',')}]` : ''}${c.label && !c.label.startsWith(',') ? ` ^${c.label}^` : ''}`).join('\n');
}
/* Reads a decklist: Archidekt's own lines, or plain "1 Card Name" lines, with or without section names above them. */
const LINE = /^(\d+)\s*x?\s+(.+?)(?:\s+\(([A-Za-z0-9_]{2,8})\)(?:\s+([^\s[^*]+))?)?(?:\s+\*([A-Z]+)\*)?(?:\s+\[([^\]]*)\])?(?:\s+\^([^^]*)\^)?$/;
export function parseText(text) {
  const cards = [], bad = [];
  let side = '';
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim(), m = LINE.exec(line);
    if (!line) continue;
    if (!m) { const h = /^(?:\/\/\s*)?(deck|main ?deck|commander|maybeboard|sideboard)\b[\s:]*(?:\(\d+\))?$/i.exec(line); if (h) side = { c: 'Commander', s: 'Sideboard' }[h[1][0].toLowerCase()] || (/^maybe/i.test(h[1]) ? 'Maybeboard' : ''); else bad.push(line); continue; }
    const cats = (m[6] || side).split(',').map((x) => x.trim()).filter(Boolean).map((x) => ({ n: x.replace(/\{\w+\}/g, '').trim(), out: /\{noDeck\}/i.test(x), noPrice: /\{noPrice\}/i.test(x), top: /\{top\}/i.test(x) }));
    cards.push({ qty: +m[1], name: m[2], set: (m[3] || '').toLowerCase(), num: m[4] || '', foil: m[5] === 'F', cats, label: m[7] || '' });
  }
  return { cards, bad };
}
