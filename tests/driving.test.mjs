// Traffic-free SUV checks. The straight-line and steering tests use the level
// approach, followed by a crossing on the moving deck. sim.test adds traffic.
import assert from 'node:assert/strict';
import { createSUV, driveSUV } from '../src/sim/suv.js';
import { DT, LANES_N, START_S, WIN_S } from '../src/sim/constants.js';

function setup(vx, t = LANES_N[1]) {
  const car = createSUV(START_S, t);
  Object.assign(car, { vx, gear: vx > 18 ? 4 : vx ? 3 : 1, rpm: vx ? 2400 : 800 });
  return { car, time: 0 };
}

function hold(S, { steer = 0, throttle = 0, brake = 0, hand = 0 }, count = 1) {
  for (let i = 0; i < count; i++) {
    driveSUV(S, steer, throttle, brake, hand, true, () => {});
    S.time += DT;
  }
  return S.car;
}

const launch = setup(0);
hold(launch, { throttle: 1 }, 60);
const [fl, , rl] = launch.car.wheels;
assert(rl.load > fl.load && launch.car.pitch > 0, 'acceleration loads rear suspension');
while (launch.car.vx < 100 / 3.6 && launch.time < 10) hold(launch, { throttle: 1 });
assert(launch.time > 5 && launch.time < 9 && launch.car.gear >= 3, 'plausible AWD acceleration with upshifts');
assert(launch.car.rpm > 3000 && launch.car.rpm < 6200, 'engine remains coupled after shifting');

const cruise = setup(18.1);
let shifts = 0;
for (let i=0; i<12*120; i++) {
  const before = cruise.car.gear;
  hold(cruise, { throttle: i % 96 < 24 ? 1 : 0 });
  if (cruise.car.gear !== before) shifts++;
}
assert(shifts <= 3, 'brief throttle pulses should not make the transmission hunt');
hold(cruise, { throttle:1 }, 120);
assert(cruise.car.gear <= 3, 'sustained acceleration requests a lower gear');

function brakeTest(t) {
  const S = setup(80 / 3.6, t);
  const c = hold(S, { brake: 1 }, 60);
  assert(c.wheels[0].load > c.wheels[2].load && c.pitch < 0, 'braking loads front suspension');
  while (Math.hypot(c.vx, c.vy) > 0.02 && S.time < 10) hold(S, { brake: 1 });
  assert(S.time < 10 && Math.abs(c.psi) < 0.1 && !c.rev, 'straight stop before reverse');
  const distance = c.s - START_S;
  hold(S, { brake: 1 }, 100);
  assert(c.rev && c.gear === 'R' && c.vx < -0.5, 'brake held at rest engages reverse');
  hold(S, { throttle: 1 }, 150);
  assert(!c.rev && c.gear === 1 && c.vx > 0, 'throttle stops reverse before driving ahead');
  return distance;
}
const wet = brakeTest(LANES_N[1]);
const shoulder = brakeTest(12.18);
assert(wet > 27 && wet < 40 && shoulder > wet * 1.2, 'shoulder slush lengthens stopping distance');

const turn = hold(setup(14), { steer: 1 }, 84);
const slide = hold(setup(14), { steer: 1, hand: 1 }, 84);
assert(turn.roll > 0 && turn.wheels[0].load > turn.wheels[1].load, 'right turn settles onto left tires');
assert(turn.wheels[1].angle > turn.wheels[0].angle, 'inside front tire steers further');
assert(slide.r > turn.r && slide.slip > turn.slip, 'rear lock breaks traction');
assert(slide.wheels[2].spin === 0 && slide.wheels[0].spin > 0, 'only the rear wheels lock');
const slow = hold(setup(4), { steer: 1 }, 40);
const fast = hold(setup(22), { steer: 1 }, 40);
assert(slow.steer > 2 * fast.steer, 'steering lock tapers with speed');

// A released key must stop the lateral motion. Simply centring the front
// wheels leaves the SUV on a diagonal heading all the way to the barrier.
function pulse(speed, steer, throttle, duration) {
  const S = setup(speed);
  const c = S.car;
  let slip = 0;
  for (let i = 0; i < Math.round((duration + 1) / DT); i++) {
    hold(S, { steer: i * DT < duration ? steer : 0, throttle });
    slip = Math.max(slip, c.slip);
  }
  assert(slip < 0.2, 'ordinary steering stays below sustained tire slip');
  assert(Math.abs(c.psi) < 0.01 && Math.abs(c.r) < 0.05, 'parallel one second after release');
  const settled = c.t;
  hold(S, { throttle }, 120);
  assert(Math.abs(c.t - settled) < 0.06, 'less than 6 cm of drift during the following second');
  return (c.t - LANES_N[1]) * steer;
}

for (const speed of [14, 22, 32]) {
  for (const steer of [-1, 1]) for (const throttle of [0, 1]) {
    const tap = pulse(speed, steer, throttle, 0.1);
    const shift = pulse(speed, steer, throttle, 0.8);
    assert(tap > 0.04 && tap < 0.2, 'a short tap makes a fine adjustment');
    assert(shift > 3 && shift < 4, 'a sustained press changes one lane');
    if (steer === 1 && throttle) console.log('Steering at', (speed * 3.6).toFixed(1),
      'km/h. Tap', tap.toFixed(2), 'm. Lane change', shift.toFixed(2), 'm.');
  }

  // Combine a strong yaw impulse with a sideways kick in each direction.
  // The tires should recover even with the throttle pinned.
  for (const vy of [-3, 3]) {
    const S = setup(speed);
    Object.assign(S.car, { vy, r: 0.8 });
    for (let i = 0; i < 240; i++) {
      const c = hold(S, { throttle: 1 });
      assert(Math.abs(c.psi) < 0.18 && Math.abs(c.t - LANES_N[1]) < 1.7, 'catch a sideswipe');
    }
    assert(Math.abs(S.car.psi) < 0.01 && Math.abs(S.car.vy) < 0.05, 'settle after impact');
  }

  // Regulate speed without any steering input across the quake, aftershocks
  // and tower joints. The controller must not require a lane centre.
  const start = LANES_N[1] - 0.6;
  const S = setup(speed, start);
  let drift = 0;
  while (S.car.s < WIN_S && S.time < 100) {
    const c = hold(S, { throttle: Math.max(0, Math.min(1, 0.1 + 0.35 * (speed - S.car.vx))) });
    drift = Math.max(drift, Math.abs(c.t - start));
  }
  assert(S.car.s >= WIN_S && drift < 0.5, 'stay on the chosen line across deck motion');
  assert(S.car.maxAir < 0.2, 'the suspension follows the deck waves');
}

console.log('Handling checks passed. 0–100 km/h', launch.time.toFixed(2), 's. 80–0 km/h',
  wet.toFixed(1), 'm on wet asphalt,', shoulder.toFixed(1), 'm with right tires in slush.');
