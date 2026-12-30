// Debris is integrated once at simulation rate. A flying chip can scar the
// glass but can never become a rigid roadblock, even when the car is stopped.
import { DT, G } from './constants.js';

// Same sloped pane as the salt film in render/cockpit.js, in SUV coordinates.
export const PANE = { width: 1.75, height: 1.08, pitch: .808, up: 1.542, forward: .776 };
const si = Math.sin(PANE.pitch), co = Math.cos(PANE.pitch);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Independent stream. Launch velocities are sampled at fracture time,
// never steered or corrected in flight.
export function fragmentRandom(seed) {
  let z = seed | 0;
  return () => ((z = Math.imul(z, 1664525) + 1013904223 >>> 0) / 4294967296);
}

function shed(S, g, surface, secondary) {
  const rand = fragmentRandom(S.seed * 113 + g.id * 1009 + (secondary ? 179 : 47));
  const width = g.t1 - g.t0;
  const dir = g.t1 + g.t0 > 13.8 ? -1 : 1;
  const edge = dir < 0 ? g.t0 : g.t1;
  const n = secondary ? 32 : 48;
  for (let i = 0; i < n; i++) {
    const s = g.s0 + rand() * (secondary ? 1.1 : g.s1 - g.s0);
    const t = secondary ? edge - dir * rand() * Math.min(2.4, width) : g.t0 + width * rand();
    S.shards.push({
      id: i + (secondary ? 100 : 0), source: g.id, born: S.time + (secondary ? i * .006 : (s - g.s0) * .055),
      radius: .018 + rand() ** 2 * (secondary ? .055 : .13),
      s, t, y: surface(S, s, t) + .1,
      vs: secondary ? -7 - rand() * 12 : rand() * 16 - 9,
      vt: secondary ? dir * (.4 + 5.8 * rand()) : rand() * 13 - 6.5,
      vy: secondary ? 4.6 + rand() * 5.6 : 2.7 + rand() * 12.8,
      spin: (rand() - .5) * 22, bounced: false,
    });
  }
}

function mark(S, emit, cause, u, v, strength, source) {
  // A shower makes a single impact rosette. Keep the sight line usable
  // after a pile-up and leave capacity for a later hard collision.
  if (S.time - (S.glass.at(-1)?.time ?? -1) < .32 || S.glass.length >= 6) return;
  const id = S.glass.length;
  const impact = { cause, u, v, strength, source, id, time: S.time,
    seed: (S.seed ^ Math.imul(9311, S.step + id + 17)) >>> 0 };
  S.glass.push(impact);
  emit(S, 'glass', impact);
}

// Inverse of the SUV's YXZ pose. Intersect the swept path, including the
// relative motion of the roofline during pitch and roll, at the outer face.
function strike(S, p, emit) {
  const c = S.car, ds = p.s - c.s, dt = p.t - c.t, dy = p.y - c.y;
  if (Math.abs(ds) > 3 || Math.abs(dt) > 2 || Math.abs(dy) > 3) return false;
  const cp = Math.cos(c.psi), sp = Math.sin(c.psi);
  const f = ds * cp + dt * sp, r = dt * cp - ds * sp;
  const forward = f * Math.cos(c.pitch) + dy * Math.sin(c.pitch) - PANE.forward;
  const h = dy * Math.cos(c.pitch) - f * Math.sin(c.pitch);
  const up = h * Math.cos(c.roll) - r * Math.sin(c.roll) - PANE.up;
  const x = r * Math.cos(c.roll) + h * Math.sin(c.roll);
  const dist = forward * co + up * si - p.radius;
  const u = x / PANE.width + .5, v = (up * co - forward * si) / PANE.height + .5;
  if (p.dist > 0 && dist <= 0) {
    const k = p.dist / (p.dist - dist);
    const ix = p.u + (u - p.u) * k, iy = p.v + (v - p.v) * k;
    if (ix > .035 && ix < .965 && iy > .016 && iy < .97) {
      const closing = (p.dist - dist) / DT;
      const power = clamp((closing - 4) * p.radius * .59, 0, 1);
      if (power > .1) mark(S, emit, 'shard', ix, iy, power, p.source);
      return true;
    }
  }
  p.u = u; p.v = v; p.dist = dist;
  return false;
}

export function stepShards(S, emit, surface) {
  const c = S.car;
  S.glass ??= [];
  S.shards ??= [];
  const driving = S.phase === 'control' && !c.fall;
  for (const e of S.events) {
    if (e.type === 'gap') shed(S, S.gaps[e.id], surface, false);
    if (driving && e.type === 'hit' && e.amt > 9) {
      // Chassis deformation at the mounting edge can split the laminate.
      const dir = Math.sign((e.t ?? c.t) - c.t) || (S.step % 2 ? 1 : -1);
      const r = fragmentRandom(S.step * 579 + S.seed);
      mark(S, emit, 'crash', .43 + dir * (.17 + .15 * r()), .06 + r() * .23,
        Math.min(1, .22 + e.amt / 45), e.kind);
    }
  }
  for (const g of S.gaps) {
    // A wheel load entering the last intact bay can dislodge the fractured
    // corner of the deck. Slowing down lowers the risk of meeting the spray.
    const ahead = g.s0 - c.s;
    if (g.open < 0 || g.spall != null || g.t1 <= 0 || ahead > 40 || ahead < 12 ||
        !driving || c.air || c.vx < 5 || S.time - g.open < .85) continue;
    g.spall = S.time;
    shed(S, g, surface, true);
  }

  let count = 0;
  for (const p of S.shards) {
    const age = S.time - p.born;
    if (age < 0) { S.shards[count++] = p; continue; }
    if (age > 4.8) continue;
    p.s += p.vs * DT; p.t += p.vt * DT;
    p.y += (p.vy - G * DT * .5) * DT; p.vy -= G * DT;
    if (driving && strike(S, p, emit)) continue;
    if (p.vy < 0 && !p.drop) {
      const floor = surface(S, p.s, p.t) + p.radius;
      if (p.y <= floor) {
        if (Math.abs(p.t) > 13.4 || S.gaps.some(g => g.open >= 0 && p.s >= g.s0 &&
            p.s <= g.s1 && p.t >= g.t0 && p.t <= g.t1)) {
          p.drop = true;
        } else {
          if (p.bounced) continue;
          p.bounced = true;
          p.y = floor; p.vy *= -.28; p.vs *= .68; p.vt *= .68;
        }
      }
    }
    S.shards[count++] = p;
  }
  S.shards.length = count;
}
