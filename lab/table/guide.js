/* The guide behind the "i" button: short steps with small pictures from the deck in play and the hotkeys he has set.
   "Show me" closes the guide and points at the real thing (spot() in table.js). Keep it true when a feature changes. */
export function guide({ pics, key, touch, wide, icon }) {
  const pic = (i, c = '') => `<img alt="" class="${c}" src="${pics[i % pics.length]}">`, k = (id) => `<span class="kx">${key(id) || 'no key'}</span>`, show = (id) => `<button class="b" data-show="${id}">Show me</button>`;
  const zone = (z) => `<span class="g-bd"><i class="ms ms-${z}"></i></span>`, step = (p, t) => `<li><div class="g-pic" aria-hidden="true">${p}</div><p>${t}</p></li>`, tile = (p, h, t, s) => `<div class="g-t"><div class="g-pic" aria-hidden="true">${p}</div><h4>${h}</h4><p>${t}</p>${s ? show(s) : ''}</div>`;
  const to = '<svg class="g-to" viewBox="0 0 40 24"><path d="M4 12h30m-8-7 8 7-8 7"/></svg>', bd = (n, c = '') => `<span class="g-bd ${c}">${n}</span>`, heart = (n, c, d) => `<span class="ht" style="--pc:var(--p${c})"><span class="hs"><i style="transform:translateY(${d}%)"></i></span><b>${n}</b></span>`, sword = (n, c, d) => heart(n, c, d).replace('"ht"', '"ht swd"');
  return `<h2>How this table works</h2><p>It moves the cards and keeps count. You and the other players handle the rules, as at a real table.</p>
  <section class="g-main"><h3>A turn</h3><ol class="g-steps">
   ${step(`${pic(0)}${to}${bd('Your board')}`, `<b>Play a card.</b> ${touch ? 'Drag it from your hand to your board. Click your hand first to raise it.' : 'Drag it from your hand to your board, or double-click it.'}`)}
   ${step(`${pic(1)}${to}${pic(1, 'g-tap')}`, `<b>Tap a card.</b> ${touch ? 'Double-click it. Do it again to untap.' : `Click it. Click again to untap, or press ${k('untap')} to untap everything.`}`)}
   ${step(`<span class="g-go">End turn</span>`, `<b>End your turn.</b> Click End turn${touch ? '' : ` or press ${k('end')}`}. Untapping and drawing at the start of a turn are up to you.`)}</ol></section>
  <h3>Cards</h3><div class="g-g">
   ${tile(`${pic(2, 'g-sm')}${pic(2)}`, 'Read a card', touch ? 'Click any card to see it large.' : 'Point at any card to see it large.')}
   ${tile(`${pic(3)}<span class="g-list"><i>Counters</i><i>Copy</i><i>Keywords</i></span>`, 'Everything else', `${touch ? 'Hold a card' : 'Right-click a card'} for counters, copies, keywords, and moving it anywhere.`)}
   ${touch ? tile(`${pic(4)}${to}${zone('graveyard')}`, 'Move a card', "Drag it to a pile, to another spot, or to a player's name at the top.") : tile(`<span class="g-sel">${pic(4)}${pic(5)}${pic(6)}</span>`, 'Several at once', 'Drag across empty space to select cards. Clicking, dragging and keys then act on all of them.')}
   ${tile(`${icon('undo')}`, 'Undo', `Takes back your own steps, never anyone else's.${touch ? '' : ` ${k('undo')}`}`, 'undo')}
  </div>
  <h3>Your library and piles</h3><div class="g-g">
   ${tile(`<span class="bk g-bk"></span><span class="g-list"><i>Draw</i><i>Scry</i><i>Mill</i></span>`, 'Library', `Click it to draw, scry, mill, reveal, search or shuffle.${touch ? '' : ` ${k('draw')} draws a card.`}`, 'lib')}
   ${tile(`${zone('graveyard')}${zone('exile')}`, 'Graveyard and exile', 'Drag cards onto them. Click one to look through it.', 'gy')}
   ${tile(icon('tokens'), 'Tokens', 'Lists the tokens each deck makes. You can also search for any other.', 'tokens')}
   ${tile(icon('dice'), 'Dice and coins', 'Everyone sees the result in the game log.', touch ? 'menu' : 'dice')}
  </div>
  <h3>Life</h3><div class="g-g">
   ${tile(heart(40, 0, 0) + heart(22, 1, 45) + heart(6, 2, 85), 'Life', 'Click a heart to change it. It empties as life goes down.', 'life')}
   ${tile(sword(5, 1, 76) + sword(14, 2, 33) + sword(21, 3, 0), 'Commander damage', 'Each sword is damage taken from one player\'s commander, in that player\'s color. It is full at 21, which loses the game. Click a sword to add damage.', 'dmg')}
   ${tile('<span class="g-list"><i>Poison</i><i>Energy</i><i>Monarch</i></span>', 'Player counters', 'They are in the life window too.')}
   ${tile(icon('log'), 'Game log', 'Every step, newest first, with the turn order, the time of each turn and stats. Click a card in it to see it larger.', touch ? 'menu' : 'log')}
  </div>
  <h3>Show the others, and set it up</h3><div class="g-g">
   ${tile(icon('point'), 'Point', touch ? 'Click Point, then touch a board. Everyone sees it.' : `Hold ${k('point')} and move the mouse. Everyone sees it.`, 'point')}
   ${tile(icon('pen'), 'Draw', `Turn on the pen and draw on any board.${touch ? ' It is in the menu.' : ''}`, touch ? 'menu' : 'pen')}
   ${tile(wide ? '<span class="g-lay"><i></i><i></i><i></i><i></i></span>' : icon('layout'), 'Layout', wide ? 'Drag the parts of the table where you want them, or make all boards the same size.' : 'Put your board first or last, and the buttons at the top or bottom.', touch ? 'menu' : 'layout')}
   ${tile(icon('menu'), 'Menu', `Change your mat, open saved games or turn on the turn timer.`, 'menu')}
  </div>${RELAY ? `<h3>Playing with others</h3><div class="g-g">
   ${tile(bd('CODE'), 'Join', 'One player hosts and shares the code or the link. Up to four can play.')}
   ${tile(`<span class="g-go">Skip turn</span>`, 'Turns', 'The button says Waiting until it is your turn. If the player whose turn it is has gone, anyone can skip that turn.')}
   ${tile('<span class="g-list"><i>Away</i><i>Reconnecting</i></span>', 'Lost connection', 'Your game is kept. Open the link again, or use the button in the Table section of the main site. A code works for 7 days after its last use.')}
   ${tile(icon('menu'), 'New game', 'In the menu. It ends the game for everyone and goes back to the lobby, where decks can be changed.', 'menu')}
  </div>` : ''}${touch ? '' : '<p style="margin-top:20px"><button class="b" data-show="keys">See and change the hotkeys</button></p>'}`;
}
