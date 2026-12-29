// Node checks for the deterministic simulation: a scripted bot can win, scripted drivers can lose, runs are reproducible.
import assert from 'node:assert/strict';
import { createSim, stepSim } from '../src/sim/sim.js';
import { createBot, botInput } from '../src/sim/bot.js';
function run(mode, seed = 1970, maxT = 200) {
  const S = createSim({ seed }); const bot = createBot(mode); const log = [];
  while (S.time < maxT && S.phase !== 'won' && S.phase !== 'lost') {
    stepSim(S, botInput(bot, S));
    for (const e of S.events) if (['gap', 'cable', 'hit', 'stuck', 'win', 'lose', 'handoff', 'quake', 'air', 'land'].includes(e.type)) log.push(e.type + '@' + e.time.toFixed(2) + (e.kind ? ':' + e.kind : '') + (e.amt ? '(' + e.amt.toFixed(1) + ')' : ''));
  }
  return { S, log };
}
const t0 = Date.now();
const win = run('win');
console.log('win run:', win.S.phase, win.S.reason, 'escape', win.S.stats.escape.toFixed(2) + 's', 'damage', win.S.car.damage.toFixed(1), 'hits', win.S.stats.hits, 's', win.S.car.s.toFixed(1));
console.log('  events:', win.log.filter((x) => !x.startsWith('air') && !x.startsWith('land')).join(' '));
assert.equal(win.S.phase, 'won', 'bot should escape the bridge: ' + win.S.reason + ' at s=' + win.S.car.s.toFixed(1));
const win2 = run('win');
assert.equal(win2.S.car.s, win.S.car.s, 'determinism: same seed, same inputs => same final state');
assert.equal(win2.S.time, win.S.time);
const lose = run('lose');
console.log('lose run:', lose.S.phase, lose.S.reason, 's', lose.S.car.s.toFixed(1), 't', lose.S.time.toFixed(2));
assert.equal(lose.S.phase, 'lost'); assert.equal(lose.S.reason, 'stuck');
const wreck = run('wreck');
console.log('wreck run:', wreck.S.phase, wreck.S.reason, 'damage', wreck.S.car.damage.toFixed(1), 't', wreck.S.time.toFixed(2));
assert.equal(wreck.S.phase, 'lost');
// idle player: time limit
const idle = run('idle');
console.log('idle run:', idle.S.phase, idle.S.reason, 't', idle.S.time.toFixed(2));
assert.equal(idle.S.phase, 'lost'); assert.equal(idle.S.reason, 'time');
// other seeds should also be winnable by the bot
let wins = 0; const seeds = [1, 2, 3, 42, 2026, 7, 99];
for (const seed of seeds) { const w = run('win', seed); console.log('seed', seed, w.S.phase, w.S.reason, w.S.stats.escape.toFixed(1), 'dmg', w.S.car.damage.toFixed(0), 's', w.S.car.s.toFixed(0)); if (w.S.phase === 'won') wins++; }
console.log('info: scripted driver wins on', wins, '/', seeds.length, 'alternate traffic seeds (game uses seed 1970)');
// Informational only: the game always uses seed 1970; the scripted driver is not a general solver.
console.log('sim tests passed in', ((Date.now() - t0) / 1000).toFixed(1) + 's');
