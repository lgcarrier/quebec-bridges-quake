import { rendererInfo } from './renderer-info.mjs';
// Run after npm run build. Optional argv[2] is an alternate build directory.
// Generate held key changes in Node and replay through Chrome's real handlers.
// The game owns its 120 Hz clock, collisions and complete route. Only browser
// frame timestamps are controlled, so this is not an FPS or reaction test.
import { strict as assert } from 'node:assert';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { DT } from '../src/sim/constants.js';
import { createSim, stepSim } from '../src/sim/sim.js';
import { createBot, botInput } from '../src/sim/bot.js';
import { REGIONS } from '../src/sim/regions.js';

for(const route of (process.env.ROUTES || 'pl,qb').split(',')) {
  assert(route==='pl'||route==='qb'||REGIONS[route],'unknown bridge');
  await cross(route);
}
async function cross(route) {
const dir = process.env.DRIVE_OUT || 'qa-out/drive-keys';
const out=dir+'/'+route;
const frameMs = 50;
const frameTicks = Math.round(frameMs / (1000 * DT));
const snapshots = [22, 32, 40, 46, 56, 65, 71, 81];
const signs = [];
const sim = createSim({route}), planner = createBot('keys');
const changes = new Map();
let previous = '';
while (sim.time < sim.limitAt + 1 && sim.phase !== 'won' && sim.phase !== 'lost') {
  const input = botInput(planner, sim);
  const keys = (input.steer < 0 ? 'A' : input.steer > 0 ? 'D' : '') + (input.throttle ? 'W' : input.brake ? 'S' : '');
  if (keys !== previous) {
    assert.equal(sim.step % frameTicks, 0, 'key change must align with browser frame');
    changes.set(sim.step, keys);
    previous = keys;
  }
  stepSim(sim, input);
}
assert.equal(sim.phase, 'won', 'expected a winning digital trajectory in Node');
const endTick = Math.ceil(sim.step / frameTicks) * frameTicks;
const report = {
  route,frameMs, seed: sim.seed, changes: [...changes], samples: {},
  node: { escape: sim.stats.escape, damage: sim.car.damage, s: sim.car.s, step: sim.step },
};
console.log('Node trajectory', report.node, 'held-key changes', changes.size);
await mkdir(out, { recursive: true });
const server = await preview({
  build: { outDir: process.argv[2] || 'dist' },
  preview: { host: '127.0.0.1', port: 8272 },
});
let browser;
try {
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome', args: ['--mute-audio', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 500)); });
  await page.addInitScript(() => {
    localStorage.setItem('ponts.introSeen', '1'); // Compare the direct start with the simulated handoff.
    const callbacks = new Map();
    let id = 0, time; const real=performance.now.bind(performance); performance.now=()=>time??real();
    window.requestAnimationFrame = cb => { callbacks.set(++id, cb); return id; };
    window.cancelAnimationFrame = id => callbacks.delete(id);
    window.renderFrame = dt => {
      time ??= Math.ceil(performance.now());
      time += dt;
      const pending = [...callbacks.values()];
      callbacks.clear();
      for (const cb of pending) cb(time);
    };
  });
  await page.goto(server.resolvedUrls.local[0] + '?q=1&fixed=1&camera=driver&bridge='+route+'&renderer='+(process.env.RENDERER || 'auto'));
  await page.waitForFunction(() => window.GAME?.ready || window.GAME?.error, null, { polling: 100, timeout: 120000 });
  report.renderer = await page.evaluate(rendererInfo);
  console.log(report.renderer);
  const bundle = await page.evaluate(() => {
    if (GAME.error) throw Error(GAME.error);
    renderFrame(0); // establish a known timestamp while the title is showing
    return document.querySelector('script[type="module"]').src;
  });
  report.bundle = bundle;
  await page.keyboard.press('Enter');
  assert(await page.isVisible('#hud'), 'Enter starts the game');

  const start = await page.evaluate(()=>[GAME.S.route,GAME.S.phase,GAME.S.step,GAME.S.indicators]);
  assert.deepEqual(start,[route,'control',Math.round(sim.handoffAt/DT),false]);
  let step=start[2], held='';
  // Pausing on the first frame must preserve every simulation and train tick.
  await page.keyboard.press('Escape');
  await page.evaluate(()=>renderFrame(50));
  assert(await page.isVisible('#pause'));
  assert.equal(await page.evaluate(()=>GAME.S.step),step);
  if (route==='pl') await page.locator('#opt-deck').press('Space');
  await page.keyboard.press('Escape');
  assert(!await page.isVisible('#pause'));
  await page.evaluate(()=>{ renderFrame(0); });
  assert.equal(await page.evaluate(()=>GAME.S.step),step);
  while (step < endTick) {
    if (changes.has(step)) {
      const wanted = changes.get(step);
      for (const k of held) if (!wanted.includes(k)) await page.keyboard.up('Key' + k);
      for (const k of wanted) if (!held.includes(k)) await page.keyboard.down('Key' + k);
      held = wanted;
    }
    // Yield to Chromium at least every 200 ms of game time. Every frame still
    // goes through the application's normal update, input, rendering and HUD path.
    let until = step + frameTicks;
    while (until < endTick && !changes.has(until) && until % 24) until += frameTicks;
    const state = await page.evaluate(({ count, ms }) => {
      for (let i = 0; i < count; i++) renderFrame(ms);
      const S = GAME.S;
      const sign = document.getElementById('lanes');
      const mask = sign.hidden ? 0 : [...sign.querySelectorAll('i')].reduce((bits, el, i) =>
        bits | (el.classList.contains('closed') ? 1 << i : 0), 0);
      return { mask, glass:S.glass.length, step: S.step, phase: S.phase, s: S.car.s, damage: S.car.damage, escape: S.stats.escape };
    }, { count: (until - step) / frameTicks, ms: frameMs });
    assert.equal(state.step, until, 'exact keyboard timing');
    assert.notEqual(state.phase, 'lost', JSON.stringify(state));
    if (errors.length) throw Error(errors.join('\n'));
    step = until;
    const seconds = step * DT;
    if (state.mask && state.mask !== signs.at(-1)) signs.push(state.mask);
    if (snapshots.includes(seconds)) {
      report.samples[seconds] = state;
      console.log(seconds, state);
      await page.screenshot({ path: out + '/drive-' + seconds + '.png' });
    }
    if (step === endTick) report.browser = state;
  }
  for (const k of held) await page.keyboard.up('Key' + k);
  assert.equal(report.browser.phase, 'won');
  assert(Math.abs(report.browser.escape - sim.stats.escape) < DT, 'same crossing time as Node');
  assert(Math.abs(report.browser.damage - sim.car.damage) < 0.01, 'same damage as Node');
  await page.waitForFunction(() => !document.getElementById('end').classList.contains('hidden'), null, { polling: 100 });
  await page.screenshot({ path: out + '/finish.png' });
  await page.keyboard.press('KeyR');
  report.retry = await page.evaluate(() => ({ phase: GAME.S.phase, step: GAME.S.step, damage: GAME.S.car.damage }));
  assert.equal(report.retry.phase, 'control');
  assert.equal(report.retry.damage, 0);
  assert(Math.abs(report.retry.step * DT - sim.handoffAt) < .05);
  report.signs = signs;
  assert.deepEqual(signs,route==='pl' ? [4,3,6,5,1] : []);
  if(!REGIONS[route]) assert(report.browser.glass>0);
  assert.equal(await page.evaluate(()=>GAME.S.glass.length),0);
  await page.keyboard.press('Shift+KeyR');
  report.restart = await page.evaluate(() => ({ phase: GAME.S.phase, step: GAME.S.step, damage: GAME.S.car.damage }));
  assert.deepEqual(report.restart, { phase: 'intro', step: 0, damage: 0 });
  assert.deepEqual(errors, []);
  await writeFile(out + '/report.json', JSON.stringify(report, null, 2));
  console.log('Keyboard win and retry passed', report.browser);
} finally {
  await browser?.close();
  await server.close();
}

}
