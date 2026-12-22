/* Decks with their logged games, for the experiments. */
const norm=s=>String(s).toLowerCase().replace(/[^a-z0-9]/g,'');
export const DECKS=RAW.map(([id,name,col])=>{const games=GAMES.filter(g=>norm(g[1])===norm(name)).map(g=>({date:g[0],win:/^w/i.test(g[2]),place:+g[3],turns:+g[4],sat:g[5]||'',why:g[6]||''}));const w=games.filter(g=>g.win).length;return {id,name,col,games,w,l:games.length-w}}).sort((a,b)=>b.games.length-a.games.length);
export const deckOpts=DECKS.map(d=>[d.id,d.name]);
