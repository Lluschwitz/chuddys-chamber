// Take screenshots so Claude (or you) can look at the real render.
//   node scripts/shots.mjs                 all states, both viewports
//   node scripts/shots.mjs hero deck-modal only these states
//   node scripts/shots.mjs --film pack-opening   frame-by-frame filmstrip
//   --mobile / --desktop to pick one viewport, --url <base> for the live site
// Output goes to shots/ (git-ignored). Exits 1 if the page logs errors.
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { open, step, STATES, FILMS, VIEWPORTS, CHROME } from '../tests/states.mjs';

const args = process.argv.slice(2);
const flag = (f) => args.includes(f);
const val = (f) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : null; };
const film = val('--film');
let base = val('--url');
const names = args.filter((a, i) => !a.startsWith('--') && !['--film', '--url'].includes(args[i - 1]));
const views = Object.entries(VIEWPORTS).filter(([n]) => (!flag('--mobile') && !flag('--desktop')) || flag('--' + n));

let server;
if (!base) {
  base = 'http://127.0.0.1:4175';
  server = spawn(process.execPath, ['scripts/lab.mjs'], { stdio: 'ignore', env: { ...process.env, PORT: '4175' } });
  await new Promise((r) => setTimeout(r, 700));
}
fs.mkdirSync('shots', { recursive: true });
const browser = await chromium.launch(CHROME ? { executablePath: CHROME } : {});
let bad = 0;
try {
  for (const [vn, v] of views) {
    const ctx = await browser.newContext({ viewport: { width: v.width, height: v.height }, isMobile: v.isMobile, hasTouch: v.hasTouch, deviceScaleFactor: v.deviceScaleFactor || 1 });
    const jobs = film ? [[film, null]] : Object.entries(STATES).filter(([n]) => !names.length || names.includes(n));
    for (const [n, go] of jobs) {
      const page = await ctx.newPage();
      const errors = await open(page, base);
      if (film) {
        const f = FILMS[film];
        if (!f) throw new Error('No film ' + film + '. Films: ' + Object.keys(FILMS).join(', '));
        await page.evaluate(() => document.getAnimations().forEach((a) => a.pause()));
        await f.setup(page);
        let t = 0;
        for (const [i, ms] of f.frames.entries()) {
          await step(page, ms); t += ms;
          const out = `shots/${vn}-${film}-${String(i).padStart(2, '0')}-${t}ms.jpg`;
          await page.screenshot({ path: out, type: 'jpeg', quality: 80 });
          console.log(out);
        }
      } else {
        await go(page);
        const out = `shots/${vn}-${n}.jpg`;
        await page.screenshot({ path: out, type: 'jpeg', quality: 80 });
        console.log(out);
      }
      if (errors.length) { bad++; console.error(`ERRORS in ${vn}/${n}:\n  ` + errors.join('\n  ')); }
      await page.close();
    }
    await ctx.close();
  }
} finally {
  await browser.close();
  server?.kill();
}
process.exit(bad ? 1 : 0);
