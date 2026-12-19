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
- Per-color effects (`SPAWN` in `js/app.js`): W radiant rays (no feathers), U ripples, B smoke,
  R stylized flame tongues, G vines and leaves, C prisms.
- Tap effect: small gold ring and star on any tap (deck colors on deck art). None on drags,
  none with prefers-reduced-motion. No drag effect.
- The MTG card frame (hero card, pack card) uses container query units (`cqw`) on `.face`.
  Card flips hide the far face with a `visibility` swap; without it the back shows mirrored text.

## Files

- `index.html`: markup only.
- `css/style.css`: all styles.
- `js/data.js`: `SHEET_ID`, `GAMES` snapshot, `RAW` deck list, `ART_META` (card name, artist).
- `js/app.js`: everything else, in one block scope. Sections are marked with `/* ---------- NAME ---------- */`.
- `art/{id}.jpg` thumbnails, `art/hd/{id}.jpg` high-res art crops, `art/card/{id}.jpg` full card scans
  (from Scryfall), keyed by Archidekt deck id.
- `tests/states.mjs`: named UI states and animation films, shared by tests and screenshots.
- `tests/__screenshots__/`: approved baseline screenshots (desktop 1280x860, mobile 390x844 @2x).

## Data

- Games load live from the Google Sheet (`gviz` JSONP, tab "Magic win Data") when the site is not on
  claude.ai. `GAMES` in `js/data.js` is the fallback snapshot; refresh it now and then.
- Decks are a snapshot from Archidekt (owner's finished-decks folder). New decks need a new `RAW` row,
  `ART_META` entry and the three art files (Archidekt API `api/decks/{id}/` for the commander,
  Scryfall `cards/{id}` for `art_crop` and `png`; send a browser user agent).

## How to work (every change)

1. `npm install` once per session (uses system Chrome at /usr/bin/google-chrome if present).
2. Make the change.
3. `npm run check` (syntax).
4. **Look at it.** `npm run shots -- <state...>` writes JPEGs to `shots/` for both viewports;
   open them with the Read tool and actually inspect them. For motion, film it:
   `npm run shots -- --film pack-opening --mobile` (films: `pack-opening`, `hero-flip`, `deck-fx`).
   Films step the fake clock and CSS animations together, so frames show real timing.
   Add a state or film to `tests/states.mjs` for anything new.
5. `npm test` runs the screenshot comparisons. If a diff is an intended change, look at
   `test-results/**/-diff.png` first, then `npm run test:update` and look at the new baselines.
   The script fails on any page error or failed request; fix those, never ignore them.
6. Commit with a plain message and push to `main`. Pages redeploys in about a minute; then
   `npm run shots -- hero --url https://lluschwitz.github.io/chuddys-chamber` to check the live site.

`?test` in the URL seeds randomness and skips the live sheet, so renders repeat exactly.
Baselines hide the `#fx` canvas (tests/screenshot.css); effects are checked with films.

## Easter egg

Chud Mode: type "chud", the Konami code, or tap the logo 5 times. Retitles the page and rains cabbages.
Keep it working when you change the header or hero.
