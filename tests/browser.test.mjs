// Browser smoke test: loads the build, checks UI language toggle, runs a scripted escape and a retry.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
const port = 8244;
const srv = spawn('node_modules/.bin/vite', ['preview', '--bypass-lock', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: 'ignore' });
for (let i = 0; i < 60; i++) { try { if ((await fetch('http://127.0.0.1:' + port + '/')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 250)); }
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  await page.goto('http://127.0.0.1:' + port + '/?q=1');
  await page.waitForFunction(() => window.GAME && (window.GAME.ready || window.GAME.error), null, { timeout: 240000 });
  ok(!(await page.evaluate(() => window.GAME.error)), 'world loads');
  ok((await page.textContent('#b-play')) === 'Jouer', 'French UI by default');
  await page.click('#b-lang'); ok((await page.textContent('#b-play')) === 'Play', 'English toggle');
  await page.click('#b-lang');
  await page.click('#b-play');
  ok(await page.isVisible('#hud'), 'HUD after Play');
  await page.keyboard.press('KeyC'); ok((await page.textContent('#camname')) === 'Capot', 'camera cycles to hood');
  const r = await page.evaluate(() => { const G = window.GAME; G.freeze(true); G.reset(); G.skipTo(200, 'win'); return { phase: G.S.phase, esc: G.S.stats.escape, dmg: G.S.car.damage }; });
  ok(r.phase === 'won', 'scripted driver escapes the bridge (' + JSON.stringify(r) + ')');
  await page.waitForTimeout(2500);
  ok(await page.isVisible('#end'), 'end screen shown');
  await page.click('#b-retry');
  const r2 = await page.evaluate(() => ({ phase: window.GAME.S.phase, t: window.GAME.S.time }));
  ok(r2.phase === 'intro' && r2.t < 1, 'retry resets to the intro');
  const r3 = await page.evaluate(() => { const G = window.GAME; G.reset(); G.skipTo(200, 'lose'); return G.S.phase + '/' + G.S.reason; });
  ok(r3.startsWith('lost'), 'careless driver loses (' + r3 + ')');
  await page.close();
  // touch controls
  const tp = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await tp.goto('http://127.0.0.1:' + port + '/?q=1&touch=1', { timeout: 120000 });
  await tp.waitForFunction(() => window.GAME && window.GAME.ready, null, { timeout: 240000 });
  await tp.click('#b-play');
  ok(await tp.isVisible('#touch .gas'), 'touch buttons visible on phone layout');
  ok(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
} finally { await browser.close(); srv.kill(); }
process.exit(fail ? 1 : 0);
