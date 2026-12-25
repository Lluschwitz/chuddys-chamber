// Named UI states, shared by the screenshot tests (tests/visual.spec.mjs)
// and the ad-hoc capture script (scripts/shots.mjs). Add a state here when
// you add a feature, so it is both checked and easy to look at.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

export const FIXED_NOW = new Date('2026-12-19T20:00:00');
export const VIEWPORTS = {
  desktop: { width: 1280, height: 860, isMobile: false, hasTouch: false },
  mobile: { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
};

export const CHROME = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  'C:/Program Files/Google/Chrome/Application/chrome.exe']
  .find((p) => fs.existsSync(p));

const FONT_CACHE = 'node_modules/.cache/test-fonts';

// Open the site in test mode with time frozen. Collects page errors.
export async function open(page, base) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('response', (r) => { if (r.status() >= 400 && !/favicon/.test(r.url())) errors.push(`${r.status()} ${r.url()}`); });
  // Card images come from Scryfall; use a local scan so tests do not depend on the network.
  await page.route('https://cards.scryfall.io/**', (r) => r.fulfill({ path: 'art/card/28828206.jpg', headers: { 'access-control-allow-origin': '*' } }));
  // The editor's decks change every night, so tests use one fixed copy.
  await page.route(/\/editor\/decks\//, (r) => /saved/.test(r.request().url()) ? r.fulfill({ json: {} }) : r.fulfill({ path: 'tests/fixtures/deck.json' }));
  await page.route(/\/js\/decks\.js/, (r) => r.fulfill({ path: 'tests/fixtures/decks.js' }));
  // Fonts are fetched once and kept in node_modules/.cache, so a slow font server cannot fail a test.
  await page.route(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/, async (r) => {
    const f = path.join(FONT_CACHE, createHash('sha1').update(r.request().url()).digest('hex'));
    if (!fs.existsSync(f + '.json')) {
      const res = await r.fetch({ timeout: 15000 }), h = res.headers();
      if (!res.ok()) return r.fulfill({ response: res });
      const tmp = f + '.' + process.pid;
      fs.mkdirSync(FONT_CACHE, { recursive: true });
      fs.writeFileSync(f, await res.body());
      fs.writeFileSync(tmp, JSON.stringify({ 'content-type': h['content-type'], 'access-control-allow-origin': '*' }));
      try { fs.renameSync(tmp, f + '.json'); } catch { /* another worker saved the same file first */ }
    }
    await r.fulfill({ body: fs.readFileSync(f), headers: JSON.parse(fs.readFileSync(f + '.json', 'utf8')) });
  });
  await page.clock.install({ time: FIXED_NOW });
  await page.goto(base + '/?test');
  await page.evaluate(() => { document.body.offsetWidth; return document.fonts.ready; }); // force layout so late stylesheets request their fonts
  // Let the intro burst on the hero card (fires at 900ms) finish before any state.
  await page.clock.runFor(4000);
  return errors;
}

const at = async (page, sel) => { await page.locator(sel).first().scrollIntoViewIfNeeded(); await page.clock.runFor(300); };

const toEditor = async (p) => { await p.locator('#heroDecks .dk-name').first().click({ force: true }); await p.clock.runFor(600); await p.locator('#seeCards').click(); await p.locator('.tile').first().waitFor(); await p.evaluate(() => document.fonts.ready); await p.clock.runFor(1500); };

export const STATES = {
  'hero': async (p) => { await p.clock.runFor(1200); },
  'card-viewer': async (p) => { await p.locator('#heroDecks .dk-name').first().click({ force: true }); await p.clock.runFor(600); await p.locator('#modal [data-card]').click({ force: true }); await p.clock.runFor(2500); },
  'vault': async (p) => { await at(p, '#vault'); },
  'vault-all': async (p) => { await at(p, '#more'); await p.locator('#more').click({ force: true }); await p.clock.runFor(400); await at(p, '#vault'); },
  'deck-modal': async (p) => { await at(p, '#grid'); await p.locator('#grid [data-id]').first().click({ force: true }); await p.clock.runFor(1200); await p.clock.runFor(4000); },
  'art-viewer': async (p) => { await at(p, '#grid'); await p.locator('#grid [data-id]').first().click({ force: true }); await p.clock.runFor(800); await p.locator('#modal [data-art]').first().click({ force: true, position: { x: 40, y: 40 } }); await p.clock.runFor(800); },
  'editor': async (p) => { await toEditor(p); },
  'editor-guide': async (p) => { await toEditor(p); await p.locator('#help').click(); await p.locator('.guide').waitFor(); await p.clock.runFor(600); },
  'editor-size': async (p) => { await toEditor(p); await p.locator('#szb').click(); await p.clock.runFor(300); },
  'editor-list': async (p) => { await toEditor(p); await p.locator('#stats').scrollIntoViewIfNeeded(); await p.locator('.crv>button:not([disabled])').nth(2).click(); await p.clock.runFor(600); },
  'deck-pair': async (p) => { await p.evaluate(() => { document.body.insertAdjacentHTML('beforeend', '<button id="tpair" data-id="28509234"></button>'); document.querySelector('#tpair').click(); }); await p.clock.runFor(2500); },
  'editor-stats': async (p) => { await toEditor(p); await p.locator('#stats').scrollIntoViewIfNeeded(); await p.locator('.sbx').first().waitFor(); await p.evaluate(() => document.querySelector('#stats').scrollIntoView({ behavior: 'instant' })); await p.clock.runFor(1000); },
  'battles': async (p) => { await at(p, '#battles'); },
  'calendar': async (p) => { await at(p, '#cal'); },
  'table': async (p) => { await at(p, '#table'); await p.locator('#tbl').scrollIntoViewIfNeeded(); await p.clock.runFor(300); },
  'pack-closed': async (p) => { await at(p, '#fate'); await p.locator('#packc[data-ready]').waitFor(); await p.clock.runFor(500); },
  'pack-opened': async (p) => { await at(p, '#fate'); await p.locator('#packc[data-ready]').waitFor(); await p.locator('#pack').click({ force: true }); for (let i = 0; i < 85; i++) await p.clock.runFor(100); },
};

// Advance JS time (fake clock) and CSS animations/transitions together.
// CSS animations run on real time, so films pause them and step them by hand.
export async function step(page, ms) {
  await page.clock.runFor(ms);
  await page.evaluate((ms) => {
    for (const a of document.getAnimations()) {
      if (a.playState === 'finished') continue;
      a.pause();
      a.currentTime = (a.__t ?? 0) + ms; a.__t = a.currentTime;
    }
  }, ms);
}

// Frame sequences for animations. Each yields [label, stepMs] after setup.
export const FILMS = {
  'tap-sparks': { setup: async (p) => { const r = await p.locator('#heroDecks .dk-edge').nth(1).boundingBox(); await p.evaluate(([x, y]) => { FXL.tapFx(x, y, 'UR', null); }, [r.x + 14, r.y + 90]); }, frames: [60, 100, 120, 150, 200, 250, 300, 300] },
  'pack-opening': { setup: async (p) => { await at(p, '#fate'); await p.locator('#packc[data-ready]').waitFor(); await p.locator('#pack').click({ force: true }); }, frames: [0, 500, 350, 500, 400, 300, 200, 300, 300, 300, 300, 300, 300, 400, 400, 900, 500, 700] },
  'card-foil': { setup: async (p) => { await p.locator('#heroDecks .dk-name').first().click({ force: true }); await p.clock.runFor(600); await p.locator('#modal [data-card]').click({ force: true }); }, frames: [0, 200, 250, 250, 250, 250, 400] },
  'deck-fx': { setup: async (p) => { await at(p, '#grid'); await p.locator('#grid [data-id]').first().click({ force: true }); }, frames: [0, 150, 150, 150, 200, 300, 400] },
};

/* Wait until every picture on screen has loaded and is ready to draw, so no screenshot is taken half-loaded. */
export const settle = (page) => page.evaluate(() => Promise.all([...document.images].filter((i) => {
  const r = i.getBoundingClientRect();
  return r.width && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
}).map((i) => i.decode().catch(() => {}))));
