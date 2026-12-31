// Real drive clocks, including late triggers and missed transmission windows.
import assert from 'node:assert/strict';
import { createSim, stepSim } from '../src/sim/sim.js';
import { createBot, botInput } from '../src/sim/bot.js';
import { stationsFor } from '../src/radio.js';
import { bulletinAt } from '../src/radioTraffic.js';
import { trafficReports } from '../src/regionalCaptions.js';

for (const [route, reports] of Object.entries(trafficReports)) {
  const state = createSim({ route });
  const driver = createBot('keys');
  const stations = stationsFor(route).filter(s => s.script);
  const heard = new Map();
  for (const { programme, script } of stations) {
    assert(script.at(-1)[1] >= state.limitAt - 1, programme + ' closing quake');
    for (const t of [16, 54, 80, state.limitAt - 4]) {
      assert(script.some(([start, end]) => start <= t && t < end), programme + ' quake at ' + t);
    }
  }
  while (state.time < state.limitAt && !['won', 'lost'].includes(state.phase)) {
    stepSim(state, botInput(driver, state));
    if (state.step % 12) continue;
    const cue = bulletinAt(state, stations[0].programme);
    if (!cue || heard.has(cue.take)) continue;
    if (cue.take === 2) assert(state.gaps[1].open >= 0 && state.gaps[1].open + .4 <= cue.start);
    if (route === 'cf' && cue.take >= 3) {
      const gap = state.gaps[cue.take === 3 ? 4 : 7];
      assert(gap.open >= 0 && gap.open + .4 <= cue.start);
    }
    assert(cue.end - cue.start <= 6.001);
    heard.set(cue.take, cue.start);
  }
  console.log(route, [...heard.values()]);
  assert.deepEqual([...heard.keys()], reports.map((_, i) => i), route);
}

const state = createSim({ route: 'jc' });
state.time = 34;
assert.equal(bulletinAt(state, 'mtl'), undefined);
state.gaps[1].open = 33.2;
assert.equal(bulletinAt(state, 'mtl'), undefined, 'wait for a whole sentence');
state.time = 40;
assert.equal(bulletinAt(state, 'mtl').take, 2);
state.time = 64;
state.gaps[3].open = 52;
assert.equal(bulletinAt(state, 'mtl'), undefined, 'single edge only');
state.gaps[4].open = 54;
assert.equal(bulletinAt(state, 'mtl').take, 3);
