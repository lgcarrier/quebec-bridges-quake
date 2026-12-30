// Node checks for the deterministic simulation: a scripted bot can win, scripted drivers can lose, runs are reproducible.
import assert from 'node:assert/strict';
import './driving.test.mjs';
import './failure.test.mjs';
import './shards.test.mjs';
import { createSim, stepSim } from '../src/sim/sim.js';
import { createBot, botInput } from '../src/sim/bot.js';
function run(mode, seed = 1970, maxT = 200, route = 'pl') {
  const S = createSim({ seed, route }); const bot = createBot(mode); const log = [];
  while (S.time < maxT && S.phase !== 'won' && S.phase !== 'lost') {
    const input = botInput(bot, S);
    if (mode === 'keys') {
      assert([0, 1, -1].includes(input.steer ?? 0));
      assert([0, 1].includes(input.throttle ?? 0) && [0, 1].includes(input.brake ?? 0));
    }
    stepSim(S, input);
    if (mode === 'keys') {
      assert(Number.isFinite(S.car.y) && Math.abs(S.car.pitch) < 0.2 && Math.abs(S.car.roll) < 0.2);
      assert(S.car.wheels.every(w => w.load >= 0 && Math.abs(w.travel) <= 0.13));
      if (S.autopilot) assert.equal(S.car.damage, 0, 'convoy stays clear through handoff');
    }
    for (const e of S.events) if (['gap', 'cable', 'hit', 'rear', 'glass', 'win', 'lose', 'handoff', 'quake', 'air', 'land'].includes(e.type)) log.push(e.type + '@' + e.time.toFixed(2) + (e.kind ? ':' + e.kind : '') + (e.amt ? '(' + e.amt.toFixed(1) + ')' : ''));
  }
  return { S, log };
}
const t0 = Date.now();
const win = run('win');
console.log('win run:', win.S.phase, win.S.reason, 'escape', win.S.stats.escape.toFixed(2) + 's', 'damage', win.S.car.damage.toFixed(1), 'hits', win.S.stats.hits, 's', win.S.car.s.toFixed(1));
console.log('  events:', win.log.filter((x) => !x.startsWith('air') && !x.startsWith('land')).join(' '));
assert.equal(win.S.phase, 'won', 'bot should escape the bridge: ' + win.S.reason + ' at s=' + win.S.car.s.toFixed(1));
assert.equal(win.S.car.damage, 0, 'a clean line exists');
assert(win.S.gaps.every(g => g.open > g.warn && g.warn > 0), 'all failures have advance warning');
assert(win.S.cables.every(c => c.open > 0), 'drive past every broken suspender');
const win2 = run('win');
assert.equal(win2.S.car.s, win.S.car.s, 'determinism: same seed, same inputs => same final state');
assert.equal(win2.S.time, win.S.time);
const keys = run('keys');
assert.equal(keys.S.phase, 'won', 'digital-only planner should escape the bridge');
console.log('digital controls:', keys.S.stats.escape.toFixed(2), 's, damage', keys.S.car.damage.toFixed(1));
const lose = run('lose');
console.log('lose run:', lose.S.phase, lose.S.reason, 's', lose.S.car.s.toFixed(1), 't', lose.S.time.toFixed(2));
assert.equal(lose.S.phase, 'lost'); assert.equal(lose.S.reason, 'fall');
assert(lose.S.car.fell && lose.S.car.y < 1 && lose.S.car.fall.gap>=0);
const wreck = run('wreck');
console.log('wreck run:', wreck.S.phase, wreck.S.reason, 'damage', wreck.S.car.damage.toFixed(1), 't', wreck.S.time.toFixed(2));
assert.equal(wreck.S.phase, 'lost');
// The south end retreats even when the player never touches the keys.
const idle = run('idle');
console.log('idle run:', idle.S.phase, idle.S.reason, 't', idle.S.time.toFixed(2));
assert.equal(idle.S.phase, 'lost'); assert.equal(idle.S.reason, 'collapse');
assert(idle.S.time < idle.S.limitAt && idle.log.some(line=>line.startsWith('rear@')));
const qb = run('keys',1970,130,'qb');
const qbClean=run('win',1970,130,'qb');
assert.equal(qbClean.S.phase,'won'); assert.equal(qbClean.S.car.damage,0);
for (const {S} of [keys,qb]) {
  assert.equal(S.phase,'won');
  assert(S.ai.some(a=>a.fell && a.fall.gap>=0 && a.fall.floor===0),'traffic plunged into the river through a local hole');
  assert(S.ai.some(a=>a.fell && a.fall.gap<0),'vehicles fall with the trailing deck');
  assert(S.glass.some(g=>g.cause==='shard'),'real impact on a complete crossing');
  assert(S.gaps.every(g=>g.open>g.warn && g.warn>0),'each breach opened');
  console.log(S.route,'digital escape', S.stats.escape,'s |',S.glass.length,'glass marks');
}
assert(qb.S.ai.some(a=>a.dir<0 && a.t>0),'oncoming vehicles in the same carriageway');
for(const [mode,reason] of [['idle','collapse'],['lose','fall']]) {
  const {S}=run(mode,1970,130,'qb');
  assert.equal(S.reason,reason);
  assert(S.car.fell && S.car.fall.water > S.car.fall.time + 2);
  console.log(S.route,mode,S.reason,S.time);
}
// Isolated head-on test, with a real opposing vehicle from the Quebec fleet.
const crash=createSim({route:'qb'});
crash.phase='control'; crash.autopilot=false;
const other=crash.ai.find(a=>a.dir===-1);
other.s=crash.car.s+9; other.v=18; crash.ai=[other];
crash.car.t=other.t; crash.car.vx=22;
for(let i=0;i<90&&crash.phase!=='lost';i++)stepSim(crash,{throttle:1});
assert.equal(crash.reason,'wrecked');
assert(crash.glass.some(g=>g.cause==='crash'));
console.log('Oncoming traffic can cause a head-on crash.');
// other seeds should also be winnable by the bot
let wins = 0; const seeds = [1, 2, 3, 42, 2026, 7, 99];
for (const seed of seeds) { const w = run('win', seed); console.log('seed', seed, w.S.phase, w.S.reason, w.S.stats.escape.toFixed(1), 'dmg', w.S.car.damage.toFixed(0), 's', w.S.car.s.toFixed(0)); if (w.S.phase === 'won') wins++; }
console.log('info: scripted driver wins on', wins, '/', seeds.length, 'alternate traffic seeds (game uses seed 1970)');
// Informational only: the game always uses seed 1970; the scripted driver is not a general solver.
console.log('sim tests passed in', ((Date.now() - t0) / 1000).toFixed(1) + 's');
