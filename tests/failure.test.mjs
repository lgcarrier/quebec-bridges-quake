// Sweep both the motion and the stationary state of every fallen hanger.
// Include the long closing time at the lips of the two simultaneous breaks.
import assert from 'node:assert/strict';
import { CAR, createSim, makeHazards, stepSim } from '../src/sim/sim.js';
import { DT, LANES_N } from '../src/sim/constants.js';
import { roadWarning, hangerTip, fracture } from '../src/sim/failure.js';

const { cables, gaps } = makeHazards();
for (const c of cables.filter(k => k.side > 0)) {
  c.open = 0;
  for (let frame = 0; frame < 420; frame++) {
    const end = hangerTip(c, frame * DT);
    assert(end.t > LANES_N[1] + CAR.wid / 2 + .4, 'two full lanes clear of a swinging tail');
    if (frame * DT > 2.6) assert(end.t > 12.5, 'tail settles on shoulder');
    for (const g of gaps) {
      if (g.t1 < 0 || Math.min(c.s, end.s) > g.s1 + 6 || Math.max(c.s, end.s) < g.s0 - 6) continue;
      assert(LANES_N.some(t => t + CAR.wid / 2 + .3 < end.t &&
        (t - CAR.wid / 2 - .3 > g.t1 || t + CAR.wid / 2 + .3 < g.t0)),
      'room for the whole SUV where a hanger overlaps a broken panel');
    }
  }
}
const state = createSim();
const gap = state.gaps[1];
state.car.s = gap.s0 - 125;
state.time = state.handoffAt + 1;
const bus = state.ai.find(a => a.type === 'bus');
state.ai = [bus];
bus.s = gap.s1 + 5;
bus.t = 4;
function advance(n) {
  for (let i = 0; i < n; i++) {
    fracture(state, () => {});
    state.time += DT;
  }
}
advance(360);
assert.equal(roadWarning(state).mask, 3);
assert(gap.warn > 0 && gap.open < 0, 'rear of a bus holds the panel up');
bus.s += 18;
state.car.s = gap.s0 - 18;
advance(10);
assert(gap.open < 0, 'late clearance must not collapse beneath the driver');
state.car.s = gap.s1 + 12;
advance(10);
assert(gap.open > 0, 'the damaged panel can fall behind the SUV');
const contact = createSim();
contact.time = contact.handoffAt + 5;
contact.autopilot = false;
contact.phase = 'control';
contact.ai = [];
const k = contact.cables[0];
k.open = contact.time - .86;
contact.car.s = k.s + k.skew;
contact.car.t = LANES_N[2];
const speed = contact.car.vx;
stepSim(contact, {});
assert(k.hitDone && contact.events.some(e => e.type === 'bump'));
assert(contact.car.vx > speed * .94 && contact.car.damage === 0, 'loose cable is traversable');
console.log('Hanger clearance, timing, occupied panels and low cable contact passed.');
