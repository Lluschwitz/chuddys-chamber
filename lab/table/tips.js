/* What every button says when the mouse rests on it, by the button's own label, and the hotkeys he can change. Keep tips very short. */
export const TIP = {
  /* top bar */
  Menu: 'Saved games, mats, turn timer', Undo: 'Take back your last step', Dice: 'Roll dice or flip a coin', Tokens: 'Make tokens',
  Point: 'Show everyone where you mean', Pen: 'Draw on the boards', Erase: 'Remove all drawings', 'Erase drawings': 'Remove all drawings', Guide: 'How this table works', 'Game log': 'Everything that happened, and stats', Log: 'Everything that happened, and stats',
  Layout: 'Move and resize parts of the table', 'End turn': 'Pass to the next player', Waiting: 'Other players are taking their turns', Deselect: 'Let go of the selected cards',
  /* cards */
  Tap: 'Turn sideways', Untap: 'Turn upright', Play: 'Put on your board', Cast: 'Put on your board', 'Play other side': 'Put on your board, other side up', 'Play face down': 'Put on your board, hidden',
  Graveyard: 'Move to the graveyard', Exile: 'Move to exile', Hand: 'Move to hand', 'Library top': 'Put on top of the library', 'Library bottom': 'Put under the library', 'Command zone': 'Return to the command zone',
  Copy: 'Make a token copy', 'Turn over': 'Show the other side', 'Face up': 'Show the card', 'Face down': 'Hide the card', Label: 'Write a note on the card', 'Other counter': 'More kinds of counters', 'Name a new one': 'Type your own counter', 'Make its token': 'Tokens this card makes',
  /* library */
  Draw: 'Top cards to hand', Mill: 'Top cards to the graveyard', Scry: 'Look at the top cards, then place them', Reveal: 'Show everyone the top cards', 'Reveal until': 'Flip cards until you hit a type', Search: 'Find a card, then shuffle', Shuffle: 'Mix the library',
  'Draw 7 again': 'New hand of 7', Keep: 'Start with this hand',
  /* life */
  Set: 'Type a life total', 'No one': 'Nobody caused it', 'Commander damage': 'Also count it toward 21 from one commander', Monarch: 'The monarch draws an extra card each turn', 'Change mat': "Picture behind this player's board",
  poison: '10 poison counters lose the game', energy: 'Spent on energy abilities', experience: 'Counted by some commanders',
  /* menu */
  'Saved games': 'Logs and stats of past games', 'Tidy my board': 'Line up your cards by type', 'Change my mat': 'Picture behind your board', 'Reveal my hand': 'List your hand in the game log', Hotkeys: 'See and change the keys', 'Untap all': 'Turn all your cards upright',
  'Turn timer': 'Time of this turn, next to the turn number', "Show others' mats": "Pictures behind other players' boards", 'Add 10 cards to my board': 'For trying out a full board', 'New game': 'Leave this game and start another', 'Words on buttons': 'Names next to the icons in the bar', 'Reset hotkeys': 'Back to the original keys',
  'Skip turn': 'This player is away: go on to the next turn', Leave: 'Leave this game. You can come back with its code', 'Yours bigger': 'A large board for you, small ones for the others', 'All the same': 'Every board the same size', Reset: 'Back to the original layout',
  /* counters and keywords */
  '+1/+1': 'Adds to power and toughness', loyalty: 'Planeswalker life', charge: 'Used by the card it is on', shield: 'Lost instead of being destroyed or damaged', stun: 'Lost instead of untapping', time: 'One less each turn',
  flying: 'Blocked only by flying or reach', 'first strike': 'Deals its damage first', 'double strike': 'Deals damage first, then again', deathtouch: 'Any damage destroys a creature', haste: 'Can attack right away', hexproof: "Opponents can't target it", indestructible: "Damage and destroy effects don't kill it",
  lifelink: 'Its damage gains you life', menace: 'Needs two or more blockers', reach: 'Can block flying', trample: 'Extra damage goes through blockers', vigilance: 'Attacks without tapping', ward: 'Costs extra to target', defender: "Can't attack", frozen: 'Stays tapped when you untap', goaded: 'Must attack someone else',
};
/* id, what it does, original key. The second list acts on the card under the mouse, or on every selected card. */
export const KEYS = [
  ['Table', [['untap', 'Untap all your cards', '1'], ['draw', 'Draw', '2'], ['scry', 'Scry', '3'], ['mill', 'Mill', '4'], ['reveal', 'Reveal', '5'], ['until', 'Reveal until', '6'], ['end', 'End turn', '0'], ['undo', 'Undo', 'Ctrl+Z'], ['tokens', 'Tokens', 'K'], ['dice', 'Dice', 'R'], ['point', 'Point (hold)', 'P'], ['pen', 'Pen on or off', 'D'], ['log', 'Game log', 'L'], ['guide', 'Guide', 'G']]],
  ['Cards', [['tap', 'Tap or untap', 'T'], ['gy', 'To graveyard', '7'], ['ex', 'To exile', '8'], ['bottom', 'To library bottom', '9'], ['hand', 'To hand', 'H'], ['plus', 'Add a +1/+1 counter', '+'], ['minus', 'Remove a +1/+1 counter', '-'], ['copy', 'Copy', 'C'], ['flip', 'Turn over', 'F']]],
];
