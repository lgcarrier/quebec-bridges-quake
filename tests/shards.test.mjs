// Isolated spall, impact, interruption and reset checks. The end-to-end
// bridge tests separately cover driving, collision and deck support.
import assert from 'node:assert/strict';
import { DT } from '../src/sim/constants.js';
import { createSim, surfaceY, cloneSim } from '../src/sim/sim.js';
import { stepShards } from '../src/sim/shards.js';

function emit(S,type,event){ S.events.push({ type, ...event }); }

function drive(route, speed) {
  const S = createSim({ route }), c = S.car, g = S.gaps[0];
  S.time = 24; S.phase = 'control'; S.autopilot = false;
  g.open = S.time;
  c.s = g.s0 - 110; c.t = route === 'pl' ? 2.7 : 10; c.vx = speed;
  S.events.push({ type:'gap', id:g.id });
  let emitted = 0, peak = 0;
  for (let i = 0; i < 1440; i++) {
    c.y = surfaceY(S, c.s, c.t);
    const previous = [c.s,c.t,c.vx,c.damage];
    stepShards(S, emit, surfaceY);
    assert.deepEqual([c.s,c.t,c.vx,c.damage],previous,'chips cannot prop up or stop a vehicle');
    peak = Math.max(peak, S.shards.length);
    for (const e of S.events) if (e.type === 'glass') {
      assert.equal(e.cause,'shard'); assert.equal(e.source,g.id);
      assert(e.u > 0 && e.u < 1 && e.v > 0 && e.v < 1);
      assert(e.strength > 0 && e.strength <= 1);
      assert.equal(e.id,emitted++);
    }
    S.events.length = 0; S.time += DT; S.step++; c.s += speed * DT;
  }
  assert(peak > 0);
  assert.equal(S.glass.length,emitted);
  assert.equal(S.shards.length,0,'expired fragments recycled');
  return S;
}

for (const route of ['pl','qb']) {
  const speed = route === 'pl' ? 18 : 13;
  const hit = drive(route,speed);
  assert(hit.glass.length > 0, route + ' moving SUV intersects the chip fan');
  assert.deepEqual(drive(route,speed).glass,hit.glass,'deterministic impacts');
  assert.equal(drive(route,0).glass.length,0,'no automatic glass damage on a break');
  const retry = cloneSim(hit);
  const old = retry.glass.length;
  retry.events.push({type:'hit',kind:'car',amt:24,t:retry.car.t-.8});
  stepShards(retry,emit,surfaceY);
  assert.equal(retry.glass.length, old + 1);
  assert.equal(retry.glass.at(-1).cause,'crash');
  assert.equal(hit.glass.length,old);
  const fresh = createSim({route});
  stepShards(fresh,emit,surfaceY);
  assert.equal(fresh.glass.length,0);
}
console.log('Glass contact, deterministic ejection, clearance and reset passed on both roads.');
