// Visual captures at named poses. Usage: node tests/shots.mjs [outDir]
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
const out = process.argv[2] || 'qa-out/shots';
fs.mkdirSync(out, { recursive: true });
const port = 8243;
const srv = spawn('node_modules/.bin/vite', ['preview', '--bypass-lock', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: 'ignore' });
for (let i = 0; i < 60; i++) { try { if ((await fetch('http://127.0.0.1:' + port + '/')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 250)); }
const q = process.env.Q || '2';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text().slice(0, 300)); });
page.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message));
await page.goto('http://127.0.0.1:' + port + '/?q=' + q + (process.env.EXTRA || '') + (process.env.LANG2 ? '&lang=' + process.env.LANG2 : ''));
await page.waitForFunction(() => window.GAME && (window.GAME.ready || window.GAME.error), null, { timeout: 240000 });
if (await page.evaluate(() => window.GAME.error)) { console.log('ERROR', await page.evaluate(() => window.GAME.error), errs); process.exit(1); }
const poses = (process.env.POSES || 'title,chase_intro,hood_quake,chase_control,driver_control').split(',');
const t0 = Date.now();
for (const p of poses) {
  await page.evaluate((p) => {
    const G = window.GAME;
    if (p === 'title') { G.freeze(true); return; }
    if (!G.started) { G.start(); G.started = true; }
    G.freeze(true);
    const [cam, when] = p.split('_');
    G.reset();
    const t = { intro: 9, quake: 18.6, cable: 24.9, gap: 36.6, approach: 39.4, hole: 37.6, late: 78.8 }[when];
    G.skipTo(t, 'win');
    G.setCam(cam);
  }, p);
  await page.waitForTimeout(p === 'title' ? 4000 : 2500);
  await page.screenshot({ timeout: 120000, path: out + '/' + p + '.png' });
  console.log(p, JSON.stringify(await page.evaluate(() => window.GAME.stats())), ((Date.now() - t0) / 1000).toFixed(0) + 's');
}
console.log('console:', [...new Set(errs)].slice(0, 12).join('\n'));
await browser.close(); srv.kill();
