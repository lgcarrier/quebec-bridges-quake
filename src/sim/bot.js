import { REGIONS } from './regions.js';
// Automated drives supply only steering and pedals to the normal vehicle.
// The escape driver reads the same road warning data as the optional HUD.
import { LANES_N, DT, PL } from './constants.js';
import { clearAhead } from './sim.js';
import { roadWarning } from './failure.js';

export function createBot(mode = 'win') {
  return { mode, target: LANES_N[1], hold: 0, rev: 0, stall: 0 };
}

export function botInput(bot, S) {
  if (S.phase !== 'control' || bot.mode === 'idle') return {};
  if (bot.mode !== 'keys') return plan(bot, S);
  if (S.step % Math.round(.2 / DT) === 0) {
    const input = plan(bot, S);
    bot.keys = {
      steer: Math.abs(input.steer) > .18 ? Math.sign(input.steer) : 0,
      throttle: input.throttle > .22 ? 1 : 0, brake: input.brake > .18 ? 1 : 0,
    };
  }
  return bot.keys || {};
}

function plan(bot, S) {
  const c = S.car, v = c.vx;
  if (bot.mode === 'wreck') return { throttle: 1, steer: Math.sin(S.time * 1.65) > 0 ? 1 : -1 };
  const side = c.vx * Math.sin(c.psi) + c.vy * Math.cos(c.psi);
  let speed = bot.mode === 'keys' ? 18 : S.route === 'qb' ? 18.8 : 17.5;
  if (bot.mode === 'lose') {
    bot.target = c.s < -PL.tower ? LANES_N[1] : 11.7;
    speed = 15;
  } else {
    const road = roadWarning(S);
    let best = -Infinity, aim = bot.target;
    for (let i = 0; i < 3; i++) {
      if (REGIONS[S.route] && !REGIONS[S.route].lanes.includes(i)) continue;
      if (S.route === 'qb' && i === 0) continue;
      if (road && road.mask & (1 << i)) continue;
      const t = LANES_N[i];
      const [d,kind,lead] = clearAhead(S, t, 1.13, 100, false);
      const score = (kind === 'car' ? Math.min(68, d + lead * 2.1) : 68)
        - Math.abs(t - c.t) * 1.75 + (bot.target === t ? 12 : 0);
      if (score > best) { best = score; aim = t; }
    }
    bot.target = aim;
    const diff = aim - c.t;
    const changing = Math.abs(diff) > 1.8;
    if (changing) speed = Math.min(speed, 16);
    // Follow the nearest bumper in the current and intended path.
    for (const a of S.ai) {
      if (a.fall || a.dir < 0) continue;
      const ds = a.s - c.s - a.hl - 2.43;
      if (ds < -a.hl * 2 - 3 || ds > 48) continue;
      const offset = (a.t - c.t) * Math.sign(diff);
      const here = Math.abs(a.t - c.t) < a.hw + 1.08;
      const crossing = changing && offset > 0 && offset < Math.abs(diff) + a.hw + 1.10;
      if (crossing && !here && ds < 5) {
        if (a.v > 2) { bot.target = c.t; speed = Math.min(speed, Math.max(0, a.v - 4)); }
        continue;
      }
      if (ds < -1.8 || !(here || crossing)) continue;
      speed = Math.min(speed, Math.max(0, a.v + (ds - 4 - a.v * .54) * .62));
    }
    if (changing && speed < 3 && v < 4) speed = 3;
  }
  const predict = bot.mode === 'keys' ? .385 : .22;
  const steer = Math.max(-1, Math.min(1, (bot.target - c.t - side * predict) * .43));
  const throttle = v < speed ? Math.min(1, .13 + (speed - v) * .48) : 0;
  const brake = Math.max(0, Math.min(1, (v - speed) * .33));
  return { steer, throttle, brake };
}
