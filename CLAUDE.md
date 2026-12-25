# Chuddy's Chamber: guide for Claude

A gift site celebrating one player's Magic: The Gathering Commander decks and game stats.
Claude does all implementation. The owner reviews on a phone and a laptop, so every change
must be checked visually on both before it is pushed.

Live site: https://lluschwitz.github.io/chuddys-chamber/ (GitHub Pages, deploys from `main`, root).

## Rules that must not be broken

- **Never use the player's real name** anywhere (code, copy, commits, file names). He is "Chuddy".
  The repo is public.
- **Copy addresses him as "you/your".** He is the reader.
- **Utilitarian text.** Show real stats; no flavor text, no hype, no "rare" labels, no telling him
  something is cool.
- **No card recommendations or suggestions** for his decks. The site celebrates his choices.
- **No outside art of real people, no WotC fonts.** Fonts are close free stand-ins (below).
- Keep it fast on phones: no frameworks, no build step, no new heavy libraries without asking.

## Look and feel

- Arcane night: deep violet-black ground, the five mana colors as light sources, gold for highlights.
- Fonts: **Eczar** (stand-in for Beleren: headings, card names, stat numbers), **Crimson Pro**
  (stand-in for MPlantin: rules text, battle reports), **Figtree** (UI).
- Mana symbols: `mana-font` (`<i class="ms ms-u ms-cost ms-shadow">`). They are centered with
  `.ms.ms-cost{display:inline-grid;place-items:center;line-height:1}`; keep that.
- Color effects (`MOTIF`, `MARK`, `braid` in `js/fx.js`): thin lines of light that always hug the edge of a frame, with small
  closed shapes growing from them. W suns, U curling waves, B thorns and moons, R flames, G vine and leaves, C facets.
  Several colors are braided strands whose marks take turns. The canvas is a child of the frame, so it moves with it.
- Gold (`--gold`) is the accent, and wins are gold (`--win`). Green only means green mana.
- Every date uses `UI.date()` (a small calendar tab). Every finish uses `UI.place()`. Never mention the number of players:
  some games have 3, and the sheet does not track it.
- Click sparks (`tapFx` in `js/fx.js`): they spiral outward, take the color of what they pass over, and follow frames, lines
  of text and the window edge. Quick clicking makes them last longer (0.2s to 4s). None on drags,
  none with prefers-reduced-motion. No drag effect.
- **A deck never looks like a single card.** Draw every deck with `UI.deck(d)` (a deck box) and nothing else.
  Use `UI.deck(d,{mini:true})` for a small box beside a deck's name. Any stat that names a deck shows one.
- **Every real card is clickable to view it bigger.** Draw every real card with `UI.card(id, colors)`, which handles
  the click (`data-card`) and the foil.
- Site text says "click", never "tap". It says "mana cost", never "mana value".
- The calendar shows exactly four weeks with the current week last. Today has no special look, and no day is outlined until one is clicked.
- A finish is shown by its place (1st, 2nd...), never with the words "Win" or "Loss". Draw a game with `UI.game(g)`: the timeline and the
  Game Logs share it. No running record beside a game.
- Only show numbers he records or that are counted from them. No scores guessed from his comments (there was a "fun rating"; it is gone).
- The links in the top bar match the section names: Decks, Game Logs, Deck Picker, Table. The Table section picks the name, deck and game, then opens `lab/table/`.
- The logo (`art/logo.svg` and the top bar) is a five-pointed star with a dot for each mana color, in order: W, U, B, R, G.
- The big title glows letter by letter as the page opens, only in its own gold. It never changes color on hover.
- A deck's colors are the colors of all its commanders. When there are two, the deck's window shows both cards and both names.
- Nothing stays focused after a click (`letGo` in `js/cards.js`): no gold frame, and Space or Enter must not press it again. Windows that
  open use `UI.focus(el)`, never `el.focus()`. Tab still shows a frame.
- Mana symbols on the top circle light up only while a deck box is hovered.
- Buttons are flat: `.btn` plain, `.btn.gold` filled violet for the main action. No outlines, stars or gold fills.
- Scroll bars share one style (top of `css/style.css`). Close buttons sit at the top of a window and scroll away with it.
- Menus stack: closing one goes back to the one under it.
- Only commanders are foil by default. Other cards are flat and still unless he picks a foil for them.
- Deck Picker: the pack holds one commander. A click or a drag across the top rips it, light in the commander's colors leaks out,
  the card rises as a dark shape, lights up, and drops into its deck box.
- Deck art and card scans only: no made-up card frames.

## Performance rules

- Nothing on the page moves while idle. Loops must stop once they settle.
- Animate only `transform` and `opacity`. No `filter`, `backdrop-filter`, `background-position` or canvas
  `shadowBlur` animations, and no CSS variables on large containers that change on mouse move.
- No `backdrop-filter` behind full-screen layers: it made opening a deck stutter. Use a darker background.
- Foil is one small WebGL canvas that moves to the active card. Do not add a canvas per card.

## Files

- `index.html`: markup only.
- `css/style.css`: all styles.
- `js/data.js`: `SHEET_ID`, `GAMES` snapshot.
- `js/decks.js`: `RAW` deck list and `ART_META` (card name, artist). Written by `scripts/decks.mjs`. Tests use a fixed copy,
  `tests/fixtures/decks.js`, so a new deck does not change the screenshots.
- `js/pack.js`: the Deck Picker's pack (`PACK`), drawn on one canvas: foil, tear, light, card.
- `js/cards.js` + `css/cards.css`: shared pieces: `UI.deck`, `UI.card`, `UI.timeline`, `UI.foil`.
- `js/fx.js`: color effects and tap spark (`FXL`).
- `lab/`: test pages for looks, foil, timeline, effects, sounds and layouts. Uses the same shared files as the site.
  `npm run lab`, then http://localhost:4174/lab/. Saves reload the page. One file per experiment in
  `lab/experiments/`; add it to `EXPS` in `lab/lab.js`. Try new ideas here before touching the site.
- Editor graphs: each card type keeps one muted color everywhere (`KIND` in `editor/editor.js`). Chances are shown as plain percentages, never as
  games or little cards. Anything that moves when he changes a setting slides from its old place.
- `lab/table/`: Commander table: games with others through the relay, or practice games against simple opponents. `game.js` holds the state and every action and has no screen code, so a
  relay can run it later; `table.js` draws it and handles mouse, touch and keys. Board positions are in quarters of a card.
  Every board keeps one shape (43 by 23.24) and holds more by making its cards smaller. Drawings are in thousandths of a board's width. Every game is
  saved on the device (IndexedDB `cc-table`) as its decks, seed and actions, and replays exactly, so any change to an action must keep old games working.
  Undo never rolls the game back: it is an action of its own that reverses only that player's step (undo part of `game.js`), and the log only grows.
  Hidden cards show the official card back. A two-sided card shows both sides in the card view. Numbers on a card are upright and never overlap;
  power and toughness stay bottom right. A button does something; settings are switches (`SW`), choices sit in a dark well (`SEG`) and tick boxes (`tick`) mark
  what applies. None of them are gold. `tips.js` holds a very short tip for every button (by its label) and the hotkeys, which he can change. `guide.js` is the
  "i" button; keep both true when a feature changes. A button in the top bar is not repeated in the menu, and library actions are only in the library's window.
  Prefer a symbol to a word: ours (`ICON`) or the mana font's (`ico`), with a tip on a computer and the word beside it on a phone. Life is a heart and commander
  damage a sword, both in the player's color. A log line stores its kind (`t`) and only the cards everyone can see (`c`); turn times are read from the log.
  A game has 2 to 4 players: count `G.P`, never assume four.
  Playing with others is the online part near the end of `table.js`, with `net.js` as the line to the relay. Your own actions show at once and the relay's order
  decides, so an action may only depend on the game and on what it carries (no clock, no random, no card facts that are not `pinned`), and must skip cards that are gone.
  `ME` is your seat, which can be any number. Hidden cards are only hidden on screen: every device holds the whole game.
- `relay/`: the relay, a Cloudflare Worker with one Durable Object per game code (free plan). It stores each game's actions for 7 days and knows nothing about
  Magic. Its own `package.json`, so the site stays free of it. `cd relay && npm install && npm run dev` runs it on this computer; `js/relay.js` says how the lab
  uses that, and holds the live address. A new kind of action must be added to `TYPES` in `worker.js` and deployed (`npm run deploy`) before the site uses it.
- `editor/`: the deck editor (`index.html`, `editor.js`, `editor.css`, `data.js`, and `guide.js`, the pictures and steps behind the "i" button;
  keep it true when a feature changes), opened by "View and edit cards" in a deck's window at
  `editor/?deck={id}`. Leaving it goes back to that window (`cc-deck` in sessionStorage). It is static: no relay, no database.
  Archidekt stays the home of every deck: he edits, copies the text back into its Import menu, and nothing is saved here.
  Archidekt blocks other sites from reading decks, so it opens last night's copy, `editor/decks/{id}.json`. "Import from clipboard"
  (or Ctrl+V) brings in a newer list he copied from Archidekt, puts his edits back on top, and is remembered on that device until a
  newer nightly copy exists. Class names must not clash with `css/style.css`, which it also loads.
- `.github/workflows/decks.yml`: runs `scripts/decks.mjs` every night and adds new decks, and commits `editor/decks/`, `js/decks.js`
  and `art/`. **Run `git pull` before working.**
- `js/app.js`: everything else, in one block scope. Sections are marked with `/* ---------- NAME ---------- */`.
- `art/{id}.jpg` thumbnails, `art/hd/{id}.jpg` high-res art crops, `art/card/{id}.jpg` full card scans
  (from Scryfall), keyed by Archidekt deck id.
- `tests/states.mjs`: named UI states and animation films, shared by tests and screenshots.
- `tests/__screenshots__/`: approved baseline screenshots (desktop 1280x860, mobile 390x844 @2x).

## Data

- Games load live from the Google Sheet (`gviz` JSONP, tab "Magic win Data") when the site is not on
  claude.ai. `GAMES` in `js/data.js` is the fallback snapshot; refresh it now and then.
- Decks come from the owner's "Finished Decks" folder on Archidekt. Each night GitHub runs `npm run decks`, which adds any new deck in that
  folder (row in `js/decks.js`, three art files from Scryfall, and `editor/decks/{id}.json`). It skips private decks, decks without a
  commander and subfolders. A deck that leaves the folder stays on the site.

## How to work (every change)

1. `npm install` once per session (uses system Chrome if present).
2. Make the change.
3. `npm run check` (syntax).
4. **Look at it.** `npm run shots -- <state...>` writes JPEGs to `shots/` for both viewports;
   open them with the Read tool and actually inspect them. For motion, film it:
   `npm run shots -- --film pack-opening --mobile` (films: `pack-opening`, `card-foil`, `deck-fx`).
   Films step the fake clock and CSS animations together, so frames show real timing.
   Add a state or film to `tests/states.mjs` for anything new.
5. `npm test` runs the screenshot comparisons. If a diff is an intended change, look at
   `test-results/**/-diff.png` first, then `npm run test:update` and look at the new baselines.
   The script fails on any page error or failed request; fix those, never ignore them.
6. Commit with a plain message and push to `main`. Pages redeploys in about a minute; then
   `npm run shots -- hero --url https://lluschwitz.github.io/chuddys-chamber` to check the live site.

`?test` in the URL seeds randomness and skips the live sheet, so renders repeat exactly.
Baselines hide the effect canvases (`#fx`, `.fxc`) (tests/screenshot.css); effects are checked with films.
