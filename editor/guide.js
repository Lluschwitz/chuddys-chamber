/* The guide behind the "i" button: short steps with small pictures, drawn from the deck that is open and the hotkeys he has set.
   "Show me" closes the guide and points at the real button (show() in editor.js). */
export function guide({ cards, shot, esc, key, touch, wide }) {
  const pic = (i) => { const c = cards[i % (cards.length || 1)]; return c ? `<img alt="" src="${shot(c)}">` : '<i></i>'; };
  const k = (id) => `<span class="k">${esc(key(id) || 'no key')}</span>`, show = (id, t = 'Show me') => `<button class="btn" data-show="${id}">${t}</button>`;
  const lines = (cls) => `<span class="g-txt ${cls}">${[82, 64, 90, 71, 58].map((w) => `<i style="width:${w}%"></i>`).join('')}</span>`;
  const win = (name, body) => `<div class="g-win"><b>${name}</b>${body}</div>`, btn = (t) => `<span class="g-btn">${t}</span>`, ico = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const step = (p, t) => `<li><div class="g-pic" aria-hidden="true">${p}</div><p>${t}</p></li>`, tile = (p, h, t) => `<div class="g-t"><div class="g-pic" aria-hidden="true">${p}</div><h4>${h}</h4><p>${t}</p></div>`;
  const to = '<svg class="g-to" viewBox="0 0 40 24"><path d="M4 12h30m-8-7 8 7-8 7"/></svg>', here = 'This editor', there = 'Archidekt';
  const three = `<span class="g-cards">${pic(0)}${pic(1)}${pic(2)}</span>`;
  return `<h2>How the editor works</h2>
  <p class="tl2">Your decks live on Archidekt. You change them here, then copy the list back. Nothing here changes Archidekt by itself.</p>
  <section class="g-main"><h3>1. Bring in your current list</h3><ol class="g-steps">
   ${step(win(there, lines('sel') + btn('Copy')), 'On Archidekt, open <b>Import</b>, select all the text and copy it.')}
   ${step(win(here, btn('Import from clipboard')), `Here, click <b>Import from clipboard</b>${touch ? '' : ', or press Ctrl+V'}.`)}
   ${step(win(here, three), 'The deck now matches Archidekt. Changes you already made here stay on top.')}</ol>
   <p>The editor opens with a copy saved each night, so you only need this if the deck changed on Archidekt since the date shown.</p>${show('fresh')}</section>
  <section class="g-main"><h3>2. Take your changes back</h3><ol class="g-steps">
   ${step(win(here, btn('Done') + btn('Copy decklist')), 'Click <b>Done</b>, then <b>Copy decklist</b>.')}
   ${step(win(there, lines('new') + btn('Paste')), 'On Archidekt, open <b>Import</b> and replace all the text with the copy.')}
   ${step(win(there, btn('Save')), 'Save there. Your deck on Archidekt has the changes, with its categories.')}</ol>
   <p>Copy before you close the editor. Changes you have not copied are lost when you leave.</p>${show('done')}</section>
  <h3>Change the deck</h3><div class="g-g">
   ${tile(`${pic(3)}${to}<span class="g-box">Maybe</span>`, 'Move to Maybe and back', touch ? 'Swipe a card sideways.' : `Point at a card and press ${k('move')}, or drag it.`)}
   ${tile(`${pic(4)}${to}<span class="g-box">Ramp</span>`, 'File under a category', touch ? 'Click a card, then click a category.' : `Drag a card onto a group, or point at it and press ${k('cat1')} to ${k('cat9')}.`)}
   ${tile(`<span class="g-cards on">${pic(5)}${pic(6)}${pic(7)}</span>`, 'Several at once', touch ? 'Hold a card to select it, then click others.' : 'Ctrl+click cards to select them. Keys and dragging then act on all of them.')}
   ${tile(ico('<path d="M4 12a8 8 0 1 0 2.6-5.9L4 8.5M4 4v4.5h4.5M12 8v4.3l3 1.8"/>'), 'See and undo changes', `Every change is listed, and you can go back to any point.${touch ? '' : ` ${k('undo')} undoes the last one.`} ${show('log')}`)}
  </div>
  <h3>Look at the deck</h3><div class="g-g">
   ${tile('<span class="g-opt"><sup>1</sup>Category</span><span class="g-opt"><sup>2</sup>Type</span>', 'Group and sort by several things', `Click more than one. The numbers show which comes first. Hold one to use only that one. ${show('vopts')}`)}
   ${tile(`<span class="g-size">${pic(0)}${pic(0)}${pic(0)}</span>`, 'Card size', `Click the cards button at the top${touch ? '' : `, or press ${k('small')} and ${k('big')}`}. ${show('szb')}`)}
   ${touch ? '' : tile(`<span class="g-peek">${pic(1)}${pic(1)}</span>`, 'See a card large', `Hold ${k('peek')} and move over the cards.`)}
   ${tile('<span class="g-bars"><i></i><i></i><i></i><i></i><i></i></span>', 'Stats', `Below the cards. Click any bar or number to see its cards. ${show('stats')}`)}
  </div>
  <h3>Find new cards</h3><div class="g-g">
   ${tile(`<span class="g-find">${ico('<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>')}draw a card</span>`, 'Search', `Search a name, or words from the card.${touch ? '' : ' Typing any letter starts a search.'} ${show(wide ? 'q' : 'go')}`)}
   ${tile('<span class="g-say">Draw a card.</span>', 'Search from a card', 'Click a card, then click a phrase in its text to find others that say the same.')}
  </div>${touch ? '' : '<p class="g-end"><button class="btn" data-keysheet>See and change the hotkeys</button></p>'}`;
}
