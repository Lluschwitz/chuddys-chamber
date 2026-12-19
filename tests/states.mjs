// Named UI states, shared by the screenshot tests (tests/visual.spec.mjs)
// and the ad-hoc capture script (scripts/shots.mjs). Add a state here when
// you add a feature, so it is both checked and easy to look at.
import fs from 'node:fs';

export const FIXED_NOW = new Date('2026-12-19T20:00:00');
export const VIEWPORTS = {
  desktop: { width: 1280, height: 860, isMobile: false, hasTouch: false },
  mobile: { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
};

export const CHROME = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser']
  .find((p) => fs.existsSync(p));

// Open the site in test mode with time frozen. Collects page errors.
export async function open(page, base) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('response', (r) => { if (r.status() >= 400 && !/favicon/.test(r.url())) errors.push(`${r.status()} ${r.url()}`); });
  await page.clock.install({ time: FIXED_NOW });
  await page.goto(base + '/?test');
  await page.evaluate(() => document.fonts.ready);
  // Let the intro burst on the hero card (fires at 900ms) finish before any state.
  await page.clock.runFor(4000);
  return errors;
}

const at = async (page, sel) => { await page.locator(sel).first().scrollIntoViewIfNeeded(); await page.clock.runFor(300); };

export const STATES = {
  'hero': async (p) => { await p.clock.runFor(1200); },
  'hero-flipped': async (p) => { await p.locator('#holoCard').click({ position: { x: 20, y: 20 }, force: true }); await p.clock.runFor(1500); },
  'vault': async (p) => { await at(p, '#vault'); },
  'vault-all': async (p) => { await at(p, '#more'); await p.locator('#more').click({ force: true }); await p.clock.runFor(400); await at(p, '#vault'); },
  'deck-modal': async (p) => { await at(p, '#grid'); await p.locator('#grid [data-id]').first().click({ force: true }); await p.clock.runFor(1200); },
  'art-viewer': async (p) => { await at(p, '#grid'); await p.locator('#grid [data-id]').first().click({ force: true }); await p.clock.runFor(800); await p.locator('#modal [data-art]').first().click({ force: true }); await p.clock.runFor(800); },
  'battles': async (p) => { await at(p, '#battles'); },
  'calendar': async (p) => { await at(p, '#cal'); },
  'pack-closed': async (p) => { await at(p, '#fate'); },
  'pack-opened': async (p) => { await at(p, '#fate'); await p.locator('#pack').click({ force: true }); await p.clock.runFor(3200); },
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
  'pack-opening': { setup: async (p) => { await at(p, '#fate'); await p.locator('#pack').click({ force: true }); }, frames: [0, 260, 260, 430, 300, 300, 300, 300, 300, 600] },
  'hero-flip': { setup: async (p) => { await p.locator('#holoCard').click({ position: { x: 20, y: 20 }, force: true }); }, frames: [0, 120, 120, 120, 120, 200, 400] },
  'deck-fx': { setup: async (p) => { await at(p, '#grid'); await p.locator('#grid [data-id]').first().click({ force: true }); }, frames: [0, 150, 150, 150, 200, 300, 400] },
};
