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
- The calendar shows exactly five weeks with the current week in the middle.
- Mana symbols on the top circle light up only while a deck box is hovered.
- Buttons are flat: `.btn` plain, `.btn.gold` filled violet for the main action. No outlines, stars or gold fills.
- Scroll bars share one style (top of `css/style.css`). Close buttons sit at the top of a window and scroll away with it.
- Menus stack: closing one goes back to the one under it.
- Only commanders are foil by default. Other cards are flat and still unless he picks a foil for them.
- Deck Picker: the pack holds commanders. They fan out, one is picked, and it drops into its deck box.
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
- `js/data.js`: `SHEET_ID`, `GAMES` snapshot, `RAW` deck list, `ART_META` (card name, artist).
- `js/cards.js` + `css/cards.css`: shared pieces: `UI.deck`, `UI.card`, `UI.timeline`, `UI.foil`.
- `js/fx.js`: color effects and tap spark (`FXL`).
- `lab/`: test pages for looks, foil, timeline, effects, sounds and layouts. Uses the same shared files as the site.
  `npm run lab`, then http://localhost:4174/lab/. Saves reload the page. One file per experiment in
  `lab/experiments/`; add it to `EXPS` in `lab/lab.js`. Try new ideas here before touching the site.
- `editor/`: the deck editor (`index.html`, `editor.js`, `editor.css`, `data.js`), opened by "View and edit cards" in a deck's window at
  `editor/?deck={id}`. Leaving it goes back to that window (`cc-deck` in sessionStorage). It is static: no relay, no database.
  Archidekt stays the home of every deck: he edits, copies the text back into its Import menu, and nothing is saved here.
  Archidekt blocks other sites from reading decks, so it opens last night's copy, `editor/decks/{id}.json`. "Import from clipboard"
  (or Ctrl+V) brings in a newer list he copied from Archidekt, puts his edits back on top, and is remembered on that device until a
  newer nightly copy exists. Class names must not clash with `css/style.css`, which it also loads.
- `.github/workflows/decks.yml`: runs `scripts/decks.mjs` every night and commits `editor/decks/`. **Run `git pull` before working.**
- `js/app.js`: everything else, in one block scope. Sections are marked with `/* ---------- NAME ---------- */`.
- `art/{id}.jpg` thumbnails, `art/hd/{id}.jpg` high-res art crops, `art/card/{id}.jpg` full card scans
  (from Scryfall), keyed by Archidekt deck id.
- `tests/states.mjs`: named UI states and animation films, shared by tests and screenshots.
- `tests/__screenshots__/`: approved baseline screenshots (desktop 1280x860, mobile 390x844 @2x).

## Data

- Games load live from the Google Sheet (`gviz` JSONP, tab "Magic win Data") when the site is not on
  claude.ai. `GAMES` in `js/data.js` is the fallback snapshot; refresh it now and then.
- Decks are a snapshot from Archidekt (owner's finished-decks folder). New decks need a new `RAW` row,
  `ART_META` entry, `npm run decks` (writes `editor/decks/{id}.json`, the cards the editor opens; GitHub also runs it every night;
  those card images load from Scryfall) and the three art files (Archidekt API `api/decks/{id}/` for the commander,
  Scryfall `cards/{id}` for `art_crop` and `png`; send a browser user agent).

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
