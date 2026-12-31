import { REGIONS, leftEdge, regionCuts, regionTraffic, twoWay } from './regions.js';
// Deterministic game simulation: SUV physics, traffic, hazards and rules. Pure data, fixed 120 Hz step.
import { DT, PL, LANES_N, LANES_S, BARRIER_IN, BARRIER_OUT, T_QUAKE, T_HANDOFF, TIME_LIMIT, START_S, WIN_S,
  deckBaseY, quakeIntensity, QB_ROAD, roadDisp, roadHeight } from './constants.js';
import { CAR, createSUV, driveSUV } from './suv.js';
import { fracture, hangerTip } from './failure.js';
import { cascade, advanceCascade, inCascade, startFall, descend } from './collapse.js';
import { quebecGaps, quebecTraffic } from './quebec.js';
import { stepShards } from './shards.js';
export { CAR };

export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export const TYPES = {
  sedan: { len: 4.75, wid: 1.85, mass: 1500 }, suv: { len: 4.85, wid: 1.95, mass: 2000 }, hatch: { len: 4.25, wid: 1.8, mass: 1300 },
  pickup: { len: 5.8, wid: 2.05, mass: 2400 }, van: { len: 5.3, wid: 2.0, mass: 2300 }, bus: { len: 12.2, wid: 2.55, mass: 12000 },
  semi: { len: 16.8, wid: 2.6, mass: 20000 },
};
const TYPE_BAG = ['sedan', 'suv', 'suv', 'hatch', 'sedan', 'pickup', 'suv', 'van', 'sedan', 'hatch', 'suv', 'pickup', 'bus', 'semi', 'sedan', 'suv'];
export const PAINTS = [0xe9ecef, 0x1b1d22, 0x6f747b, 0xb9bec4, 0x23324f, 0x7a1f24, 0x2b4a3a, 0xc8b89a, 0x3d4652, 0xf2f2ee, 0x8c1c1c, 0x34556e, 0x111214, 0xa7aaa8, 0x5b3a29];

// Hazard layout (deck coordinates). Northbound lanes occupy t in [0.6, 13.2].
export function makeHazards(route) {
  const gaps = (REGIONS[route] ? regionCuts(REGIONS[route]) : route === 'qb' ? quebecGaps() : [ // rectangles snap to the deck panel grid (4 m along s, column edges in src/render/pl.js)
    { s0: -232, s1: -220, t0: 8.35, t1: 14.6, trig: 'time', at: T_QUAKE + 3.0 },
    { s0: -40, s1: -28, t0: 0.0, t1: 7.9, trig: 'near', d: 142 },
    { s0: 148, s1: 164, t0: 6.1, t1: 14.6, trig: 'near', d: 142 },
    { s0: 300, s1: 312, t0: 0.0, t1: 4.5, trig: 'near', d: 128 },
    { s0: 300, s1: 312, t0: 10.5, t1: 14.6, trig: 'near', d: 128 },
    { s0: 444, s1: 460, t0: 0.0, t1: 4.5, trig: 'near', d: 142 },
    { s0: -124, s1: -108, t0: -14.6, t1: -4.5, trig: 'time', at: T_QUAKE + 6.5 },
    { s0: 208, s1: 220, t0: -8.35, t1: 0.0, trig: 'time', at: T_QUAKE + 19 },
  ]).map((g, i) => ({
    ...g, id: i, open: -1, warn: -1, stress: 0,
    lanes: LANES_N.reduce((mask, t, lane) => t + 1 > g.t0 && t - 1 < g.t1 ? mask | (1 << lane) : mask, 0),
  }));
  if (route === 'qb' || REGIONS[route]) return { gaps, cables: [] };
  const h = PL.hanger, T = PL.tower;
  const hs = (k) => -T + k * h;
  const cables = [
    { s: hs(3), side: 1, skew: 3.5, trig: 'near', d: 80 },
    { s: hs(12), side: 1, skew: -3.0, trig: 'near', d: 72 },
    { s: hs(16), side: 1, skew: 4.5, trig: 'near', d: 90 },
    { s: hs(23), side: 1, skew: -4.0, trig: 'near', d: 76 },
    { s: hs(27), side: 1, skew: 2.0, trig: 'near', d: 70 },
    { s: T + 4 * 18.65, side: 1, skew: 3.0, trig: 'near', d: 82 },
    { s: hs(8), side: -1, skew: -3.0, trig: 'time', at: T_QUAKE + 4.5 },
    { s: hs(20), side: -1, skew: 3.0, trig: 'time', at: T_QUAKE + 11 },
    { s: hs(31), side: -1, skew: 4.0, trig: 'time', at: T_QUAKE + 27 },
  ].map((c, i) => {
    // No fallen hanger can span the escape lane of a nearby deck failure.
    const len = [3.65, 2.8, 1.05, 3.4, 2.35, 3.35, 4, 2.25, 4.5][i];
    const tA = c.side * 13.4, tB = c.side * (13.4 - len);
    return { ...c, len, id: i, open: -1, a: [c.s, tA], b: [c.s + c.skew, tB] };
  });
  return { gaps, cables };
}

function makeTraffic(r) {
  const ai = [];
  const add = (dir, lane, s, v0) => {
    let type = TYPE_BAG[Math.floor(r() * TYPE_BAG.length)];
    const lanes = dir > 0 ? LANES_N : LANES_S;
    // Keep the original lane assignment so long bodies never overlap at spawn.
    if ((type === 'semi' || type === 'bus') && lane === 0) { r(); type = 'sedan'; }
    ai.push({ type, dir, lane, laneT: lanes[lane], s, t: lanes[lane], psi: 0, v: v0, v0, mode: 'drive', timer: 0,
      paint: PAINTS[Math.floor(r() * PAINTS.length)], brake: 0, hazard: 0, crashed: false, react: 0.3 + r() * 1.4, plan: r() });
  };
  // northbound, avoiding the player's start slot
  for (let lane = 0; lane < 3; lane++) {
    let s = -980 + r() * 25;
    while (s < 700) {
      if (!(lane === 1 && Math.abs(s - START_S) < 34)) add(1, lane, s, 12.2 + r() * 2.5 - lane * 0.6);
      s += 44 + r() * 50 + (lane === 2 ? 10 : 0);
    }
  }
  for (let lane = 0; lane < 3; lane++) {
    let s = 760 - r() * 20;
    while (s > -900) { add(-1, lane, s, 12.5 + r() * 2.5 - lane * 0.5); s -= 34 + r() * 40; }
  }
  // Keep a tight six-car formation around the SUV at rush hour. Reserve its
  // start slot on every seed, then let the same traffic AI handle the quake.
  const convoy = [
    [0,  11.6, 'sedan',  0xd5d7d7, 0.94],
    [1,  14.5, 'suv',    0x313a48, 0.90],
    [2,  19.5, 'sedan',  0x4b6974, 0.72],
    [0, -12.5, 'pickup', 0xa7a59d, 0.29],
    [1, -11.0, 'sedan',  0x354255, 0.24],
    [2, -15.0, 'hatch',  0x863832, 0.19],
  ];
  const group = ai.filter(a => a.dir < 0 || Math.abs(a.s - START_S) >= 34);
  for (const [lane, offset, type, paint, plan] of convoy) {
    const t = LANES_N[lane];
    group.push({ type, paint, dir: 1, lane, laneT: t, t, s: START_S + offset,
      psi: 0, v: 13.2, v0: 13.2 + (lane - 1) * 0.11, mode: 'drive', timer: 0, brake: 0, hazard: 0,
      crashed: false, react: 0.5 + r() * 0.6, plan, convoy: true });
  }
  // Stagger incoming vehicles on the far approach so the opposing stream
  // stays active throughout the escape.
  for (let lane = 0; lane < 3; lane++) {
    for (let s = 832 + lane * 26; s < 2060; s += 68 + r() * 45) {
      add(-1, lane, s, 12.5 + r() * 2.5);
      group.push(ai.at(-1));
    }
  }
  group.forEach((a, i) => {
    const ty = TYPES[a.type];
    a.id = i; a.hl = ty.len / 2; a.hw = ty.wid / 2; a.heavy = ty.mass > 6000;
    a.lat = 0; a.acc = 0; a.mergeAfter = 0;
  });
  return group;
}

export function createSim(opts = {}) {
  const spec = REGIONS[opts.route];
  const seed = opts.seed ?? spec?.seed ?? 1970;
  const r = rng(seed);
  const qb = opts.route === 'qb', route = spec?.id ?? (qb ? 'qb' : 'pl');
  const hz = makeHazards(route);
  const S = {
    route, winS: spec?.finish ?? (qb ? QB_ROAD.finish : WIN_S), indicators: false, rear: cascade(route),
    seed, time: 0, step: 0, phase: 'intro', reason: '', limitAt: T_HANDOFF + (spec?.limit ?? TIME_LIMIT), handoffAt: T_HANDOFF,
    autopilot: true, events: [],
    car: createSUV(spec?.start ?? (qb ? QB_ROAD.start : START_S), LANES_N[qb ? 2 : 1], route),
    ai: spec ? regionTraffic(spec,r,TYPES,PAINTS,LANES_N) : qb ? quebecTraffic(r,TYPES,PAINTS) : makeTraffic(r), gaps: hz.gaps, cables: hz.cables,
    stats: { escape: 0, hits: 0, nearMiss: 0, maxKmh: 0 },
  };
  return S;
}

const tmpD = { dy: 0, dl: 0 };

export function surfaceY(S, s, t) {
  const I = quakeIntensity(S.time, S.limitAt);
  roadDisp(S.route, s, t, S.time, I, tmpD);
  return roadHeight(S.route,s) + tmpD.dy;
}
export function gapAt(S, s, t, margin = 0) {
  for (const g of S.gaps) {
    if (g.open < 0 || S.time - g.open < .29 + .055 * (4 * Math.floor(s/4) + 2 - g.s0)) continue;
    if (s > g.s0 + margin && s < g.s1 - margin && t > g.t0 + margin && t < g.t1 - margin) return g;
  }
  return null;
}
function emit(S, type, data = {}) { S.events.push({ type, time: S.time, ...data }); }

// ---- traffic ----
// Broad phase for traffic look-ahead. Cache one-metre lateral strips for
// this tick, padded for a wide truck, a lane-change probe and 1/120 s of
// sideways motion. The exact footprint test below still decides each gap.
const strips = Array.from({ length: 33 }, () => []);
const strip = t => Math.max(0, Math.min(strips.length - 1, Math.floor(t) + 16));
function indexTraffic(ai) {
  for (const bucket of strips) bucket.length = 0;
  for (const a of ai) {
    if (a.fall) continue;
    const margin = TYPES[a.type].wid * 0.5 + 1.9;
    const end = strip(a.t + margin);
    for (let i = strip(a.t - margin); i <= end; i++) strips[i].push(a);
  }
}
function obstacleAhead(S, a, t, halfW) {
  // distance to the nearest blocking thing ahead of AI a in strip around t
  let best = 1e9, bestV = 0;
  const dir = a.dir, hl = TYPES[a.type].len / 2;
  for (const b of strips[strip(t)]) {
    if (b === a || b.dir !== dir && !b.crashed && !twoWay(S.route)) continue;
    if (Math.abs(b.t - t) > halfW + TYPES[b.type].wid / 2) continue;
    const d = (b.s - a.s) * dir - hl - TYPES[b.type].len / 2;
    if (d > -1 && d < best) { best = d; bestV = b.crashed ? 0 : b.v; }
  }
  const c = S.car;
  if (!c.fall && Math.abs(c.t - t) < halfW + 1.1) { const d = (c.s - a.s) * dir - hl - CAR.len / 2; if (d > -1 && d < best) { best = d; bestV = Math.max(0, c.vx * Math.cos(c.psi) * dir); } }
  for (const g of S.gaps) {
    if (g.warn < 0 || a.missed === g.id) continue;
    if (t + halfW < g.t0 || t - halfW > g.t1) continue;
    const edge = dir > 0 ? g.s0 : g.s1; const d = (edge - a.s) * dir - hl;
    if ((d > 0 || g.open >= 0 && d > -2) && d < best) { best = d; bestV = 0; }
  }
  return [best, bestV];
}
function updateAI(S) {
  indexTraffic(S.ai);
  const quake = S.time >= T_QUAKE;
  for (const a of S.ai) {
    if (a.fall) continue;
    const ty = TYPES[a.type];
    if (a.crashed) {
      // A disabled vehicle still has inertia. It can be nudged clear at
      // walking pace without turning every new push into another collision.
      const [room] = obstacleAhead(S, a, a.t, a.hw);
      a.v = Math.max(0, Math.min(a.v - DT * (1.25 + .2 * a.v), Math.max(0, room - .25) / DT));
      a.s += a.v * DT * a.dir;
      a.brake = 1; a.hazard = 1; continue;
    }
    if (quake && a.mode === 'drive' && S.time > T_QUAKE + a.react) {
      const nearGap = S.gaps.some((g) => (g.t0 + g.t1) * a.dir > 0 && a.s * a.dir > (a.dir > 0 ? g.s0 - 170 : -g.s1 - 170) && a.s * a.dir < (a.dir > 0 ? g.s1 + 25 : -g.s0 + 25));
      const p = a.plan;
      if (p < 0.13 && !a.heavy && !nearGap && Math.abs(a.s) < PL.anch && Math.abs(a.s - S.car.s) > 45) {
        a.mode = 'swerve'; a.timer = 1.6 + p * 6; a.swerveDir = (p * 100 % 2 < 1) ? 1 : -1; emit(S, 'skid', { id: a.id, s: a.s, t: a.t });
      } else if (p < 0.5) { a.mode = 'panicStop'; a.timer = 1.5 + p * 6; }
      else { a.mode = 'flee'; a.v0 = 15 + (p - 0.55) * 18; }
      if (p > 0.3 && p < 0.45) emit(S, 'horn', { id: a.id, s: a.s, t: a.t, dur: 0.4 + p * 2 });
    }
    let vDes = a.v0;
    if (a.lane === 2 && quake) {
      for (const k of S.cables) {
        if (k.side !== a.dir || k.open < 0 || S.time - k.open > 2.5) continue;
        const distance = (k.s - a.s) * a.dir - a.hl;
        if (distance > -2 && distance < 19 && a.v > 6 && Math.abs(a.t) + a.hw >= Math.abs(k.b[1])) {
          vDes = Math.min(vDes, 8);
        }
      }
    }
    if (a.mode === 'panicStop') { vDes = 0; a.timer -= DT; a.hazard = 1; if (a.timer <= 0 && S.time > T_QUAKE + 4) { a.mode = 'flee'; a.v0 = 12 + a.plan * 9; } }
    if (a.mode === 'swerve') {
      a.timer -= DT; vDes = Math.max(0, a.v - 7 * DT);
      const sameRoad = a.dir > 0 || twoWay(S.route);
      const lo = sameRoad ? leftEdge(S.route) : -BARRIER_OUT;
      const hi = sameRoad ? BARRIER_OUT : -BARRIER_IN;
      const margin = ty.wid / 2 + .1;
      a.psi += a.swerveDir * 0.32 * DT * Math.min(1, a.v / 6);
      a.t = Math.min(hi-margin, Math.max(lo+margin, a.t + Math.sin(a.psi) * a.v * DT * a.dir));
      a.s += Math.cos(a.psi) * a.v * DT * a.dir; a.v = vDes; a.brake = 1; a.hazard = 1;
      if (a.v < 0.3 || a.timer <= 0) { a.crashed = true; a.mode = 'crashed'; a.v = 0; emit(S, 'bump', { s: a.s, t: a.t, k: 0.5 }); }
      continue;
    }
    // lane keeping + IDM car following
    const [gap, lv] = obstacleAhead(S, a, a.t, ty.wid / 2);
    const s0 = 3.2, Th = 1.25, amax = a.type === 'semi' || a.type === 'bus' ? 1.1 : 2.0, bdec = 3.2;
    const dv = a.v - lv;
    const sStar = s0 + Math.max(0, a.v * Th + a.v * dv / (2 * Math.sqrt(amax * bdec)));
    let acc = amax * (1 - Math.pow(a.v / Math.max(0.1, vDes), 4) - Math.pow(sStar / Math.max(0.5, gap), 2));
    if (a.convoy && !quake) {
      // Match the lead car and brake when our short opening headway closes.
      acc = Math.min((vDes - a.v) * 1.5, (gap - 1.6 - a.v * 0.32) * 0.75 - dv * 1.4);
    }
    acc = Math.max(-8, Math.min(amax, acc));
    a.v = Math.max(0, a.v + acc * DT);
    a.brake = acc < -0.6 ? Math.min(1, -acc / 4) : 0;
    // lane change when blocked
    if (quake && a.missed == null && gap < (lv === 0 ? 76 : 22) && S.time >= a.mergeAfter && (a.mode === 'flee' || a.mode === 'drive' || a.mode === 'panicStop' && a.timer < 0.5) && Math.abs(a.t - a.laneT) < 0.2) {
      const spec = REGIONS[S.route];
      const lanes = S.route === 'qb' || a.dir > 0 ? LANES_N : spec?.opposite ?? LANES_S;
      for (const dl of (a.plan > 0.5 ? [1, -1] : [-1, 1])) {
        const nl = a.lane + dl; if (nl < 0 || nl >= lanes.length || (spec && a.dir>0 && !spec.lanes.includes(nl))) continue;
        if (S.route === 'qb' && (a.dir < 0 ? nl > 1 : nl < 1)) continue;
        const save = a.t; const [g2] = obstacleAhead(S, a, lanes[nl], ty.wid / 2 + 0.3);
        let behindOk = true;
        for (const b of strips[strip(lanes[nl])]) {
          if (b === a || b.dir !== a.dir || Math.abs(b.t - lanes[nl]) > 2.2) continue;
          const ds = (a.s - b.s) * a.dir, need = (ty.len + TYPES[b.type].len) / 2;
          const slack = a.v < 2 ? 1.2 : 4 + b.v * 0.8;
          if (ds > -need - 2.5 && ds < need + slack) behindOk = false;
        }
        { const c2 = S.car; const ds = (a.s - c2.s) * a.dir; const cv = c2.vx * a.dir - a.v;
          if (Math.abs(c2.t - lanes[nl]) < 2.6 && ds > -ty.len && ds < 8 + Math.max(0, cv) * 2.8) behindOk = false; }
        const away = S.gaps.some(g => g.warn >= 0 && a.dir * (g.t0 + g.t1) > 0 &&
          (a.dir > 0 ? g.s0 - a.s : a.s - g.s1) > 0 && (a.dir > 0 ? g.s0 - a.s : a.s - g.s1) < 95 &&
          Math.abs(lanes[nl] - (g.t0 + g.t1) / 2) > Math.abs(a.t - (g.t0 + g.t1) / 2) &&
          a.t + ty.wid / 2 > g.t0 && a.t - ty.wid / 2 < g.t1);
        if ((g2 > gap + (a.v < 2 ? 4 : 10) || away && g2 >= Math.max(5,gap-3)) && behindOk) {
          a.lane = nl; a.laneT = lanes[nl]; a.mergeAfter = S.time + 2.4;
          emit(S, 'merge', {id:a.id,s:a.s,t:a.t});
          break;
        }
        a.t = save;
      }
    }
    const dt_ = a.laneT - a.t; const lat = Math.max(-2.35, Math.min(2.35, dt_ * 2.1)) * Math.max(0.45, Math.min(1, a.v / 4));
    let fwd = a.v, latK = 1;
    if (Math.abs(dt_) > 0.15 && a.v < 1.5) { // merging from a standstill: creep forward if there is room, else edge over
      const [gT] = obstacleAhead(S, a, a.laneT, ty.wid / 2);
      if (gap > 2.5 && gT > 2.5) fwd = Math.max(a.v, 1.6); else latK = 0.45;
    }
    a.lat += Math.max(-3.6 * DT, Math.min(3.6 * DT, lat * latK - a.lat));
    a.t += a.lat * DT;
    a.psi = Math.atan2(a.lat, Math.max(a.heavy ? 7 : 3.5, fwd)) * a.dir;
    a.acc += (acc - a.acc) * DT * 6;
    a.s += fwd * DT * a.dir;
    if (a.mode !== 'panicStop') a.hazard = S.time < a.startledUntil || quake && (a.v < 3 || a.brake > .7) ? 1 : 0;
  }
}

// ---- player car ----
function obb(s, t, psi, hl, hw) {
  const c = Math.cos(psi), sn = Math.sin(psi);
  return { s, t, ax: [c, sn], ay: [-sn, c], hl, hw };
}
function tangentExtent(box, nx, ny) {
  return box.hl * Math.abs(nx * box.ax[1] - ny * box.ax[0])
    + box.hw * Math.abs(nx * box.ay[1] - ny * box.ay[0]);
}
function satOverlap(A, B) {
  // returns [depth, nx, ny] (normal from A to B) or null
  let best = 1e9, bn = null;
  const axes = [A.ax, A.ay, B.ax, B.ay];
  const d = [B.s - A.s, B.t - A.t];
  for (const ax of axes) {
    const ra = A.hl * Math.abs(A.ax[0] * ax[0] + A.ax[1] * ax[1]) + A.hw * Math.abs(A.ay[0] * ax[0] + A.ay[1] * ax[1]);
    const rb = B.hl * Math.abs(B.ax[0] * ax[0] + B.ax[1] * ax[1]) + B.hw * Math.abs(B.ay[0] * ax[0] + B.ay[1] * ax[1]);
    const p = d[0] * ax[0] + d[1] * ax[1];
    const o = ra + rb - Math.abs(p);
    if (o <= 0) return null;
    if (o < best) { best = o; bn = p < 0 ? [-ax[0], -ax[1]] : [ax[0], ax[1]]; }
  }
  return [best, bn[0], bn[1]];
}
function segIntersectsOBB(A, p, q) {
  // sample-based test, cheap enough for a handful of cables
  for (let i = 0; i <= 12; i++) {
    const k = i / 12, x = p[0] + (q[0] - p[0]) * k, y = p[1] + (q[1] - p[1]) * k;
    const dx = x - A.s, dy = y - A.t;
    if (Math.abs(dx * A.ax[0] + dy * A.ax[1]) < A.hl && Math.abs(dx * A.ay[0] + dy * A.ay[1]) < A.hw) return true;
  }
  return false;
}

function damage(S, amt, kind, data = {}) {
  if (amt <= 0) return;
  S.car.damage = Math.min(100, S.car.damage + amt);
  emit(S, 'hit', { kind, amt, ...data });
}

export function stepSim(S, input) {
  S.events.length = 0;
  const c = S.car;
  if (S.phase === 'intro' && S.time >= T_QUAKE) { S.phase = 'quake'; emit(S, 'quake'); }
  const over = S.phase === 'won' || S.phase === 'lost';
  fracture(S, emit);
  advanceCascade(S,emit);
  updateAI(S);
  for (const a of S.ai) {
    if (a.fell) continue;
    if (a.fall) { descend(S,a,emit); continue; }
    const gap = gapAt(S,a.s,a.t,.12);
    if (gap || (a.dir>0 || !['vi','hm'].includes(S.route)) && inCascade(S.rear,a.s)) startFall(S,a,gap,emit);
  }
  if (c.fall) {
    if (!c.fell) descend(S,c,emit);
    stepShards(S,emit,surfaceY);
    S.time += DT; S.step++;
    return S;
  }

  // inputs
  let steerIn = 0, thr = 0, brk = 0, hand = 0;
  if (S.autopilot && !over) {
    const target = S.phase === 'intro' ? 13.2 : Math.max(5.5, 13.2 - (S.time - T_QUAKE) * 2.5);
    const [gap, lead] = obstacleAheadCar(S, c.t, 1.1);
    const vT = Math.min(target, Math.max(0, lead + (gap - 2 - 0.55 * c.vx) * 0.7));
    const v = c.vx;
    thr = Math.max(0, Math.min(1, 0.12 + Math.max(0, c.pitch) * 3.3 + (vT - v) * 0.5)); brk = Math.max(0, Math.min(1, (v - vT) * 0.35));
    const psiD = Math.max(-0.12, Math.min(0.12, (LANES_N[S.route === 'qb' ? 2 : 1] - c.t) * 0.08));
    steerIn = Math.max(-1, Math.min(1, (psiD - c.psi) * 4 - c.r * 0.6));
  } else if (!over) {
    steerIn = input.steer || 0; thr = input.throttle || 0; brk = input.brake || 0; hand = input.hand ? 1 : 0;
  } else { brk = 1; }

  const landing = driveSUV(S, steerIn, thr, brk, hand, !S.autopilot && !over, emit);
  if (landing) damage(S, landing, 'land');
  let cs = Math.cos(c.psi), sn = Math.sin(c.psi);

  // collisions: barriers
  let A = obb(c.s, c.t, c.psi, CAR.len / 2, CAR.wid / 2);
  c.scrape = Math.max(0, c.scrape - 6 * DT);
  let tmin = 1e9, tmax = -1e9;
  for (const sx of [-1, 1]) for (const sy2 of [-1, 1]) { const tt = A.t + A.ax[1] * A.hl * sx + A.ay[1] * A.hw * sy2; tmin = Math.min(tmin, tt); tmax = Math.max(tmax, tt); }
  const onDeckStretch = REGIONS[S.route] || c.s > -PL.anch - 300 && c.s < PL.anch + 300;
  const lo = leftEdge(S.route), hi = BARRIER_OUT + (onDeckStretch ? 0 : 1.2);
  for (const [pen, dir] of [[lo - tmin, 1], [tmax - hi, -1]]) {
    if (pen <= 0) continue;
    c.t += pen * dir;
    const wvT = (c.vx * sn + c.vy * cs); // lateral velocity in deck frame
    if (wvT * dir < 0) {
      const wvS = c.vx * cs - c.vy * sn; const newT = -wvT * 0.18;
      const fr = Math.max(0.85, 1 - Math.abs(wvT) * 0.06);
      const nS = wvS * fr; c.vx = nS * cs + newT * sn; c.vy = -nS * sn + newT * cs;
      c.r *= 0.6; c.psi -= Math.sign(c.psi) * Math.min(Math.abs(c.psi), 0.04 * Math.abs(wvT));
      const hit = Math.abs(wvT);
      if (hit > 1.2) { damage(S, Math.min(24, (hit - 1.0) * 4.0), 'barrier', { s: c.s, t: c.t + (dir > 0 ? -1 : 1), k: Math.min(1, hit / 8) }); S.stats.hits++; }
    }
    c.scrape = Math.min(1, Math.abs(c.vx) / 12);
    A = obb(c.s, c.t, c.psi, CAR.len / 2, CAR.wid / 2);
    [cs, sn] = A.ax;
  }
  // collisions: traffic
  for (const a of S.ai) {
    if (a.fall || Math.abs(a.s - c.s) > 20 || Math.abs(a.t - c.t) > 5) continue;
    const ty = TYPES[a.type];
    const B = obb(a.s, a.t, a.dir > 0 ? a.psi : Math.PI + a.psi, ty.len / 2, ty.wid / 2);
    const o = satOverlap(A, B);
    if (!o) continue;
    const [depth, nx, ny] = o;
    // The midpoint of the overlapping bumper interval gives the signed lever
    // arms. A straight rear-end hit has no yaw impulse. Striking a corner does.
    const armA = tangentExtent(A, nx, ny), armB = tangentExtent(B, nx, ny);
    const offset = nx * (a.t - c.t) - ny * (a.s - c.s);
    const lever = (Math.max(-armA, offset - armB) + Math.min(armA, offset + armB)) * 0.5;
    const wA = ty.mass / (CAR.mass + ty.mass);
    c.s -= nx * depth * wA; c.t -= ny * depth * wA;
    a.s += nx * depth * (1 - wA); a.t += ny * depth * (1 - wA);
    A.s = c.s; A.t = c.t;
    const vS = c.vx * cs - c.vy * sn, vT = c.vx * sn + c.vy * cs;
    const avS = a.v * B.ax[0], avT = a.v * B.ax[1];
    const rel = (vS - avS) * nx + (vT - avT) * ny - c.r * lever;
    if (rel <= 0) continue;
    const impulse = 1.15 * rel / (1 / CAR.mass + 1 / ty.mass + lever ** 2 / CAR.Iz);
    const nvS = vS - impulse / CAR.mass * nx, nvT = vT - impulse / CAR.mass * ny;
    c.vx = nvS * cs + nvT * sn; c.vy = -nvS * sn + nvT * cs;
    c.r += Math.max(-0.39, Math.min(0.39, impulse * lever / CAR.Iz));
    a.v = Math.max(0, a.v + impulse / ty.mass * (nx * B.ax[0] + ny * B.ax[1]));
    if (rel > 3 && !a.crashed) {
      a.startledUntil = S.time + .82;
      a.hazard = 1;
    }
    if (rel > 1.5 && S.time - c.lastHit > 0.25) {
      damage(S, a.dir < 0 && rel > 23 ? Math.min(100, rel * 3.6) : Math.min(42, (rel - 1.5) * 2.9), 'car', { s: (a.s + c.s) / 2, t: (a.t + c.t) / 2, k: Math.min(1, rel / 12), id: a.id });
      S.stats.hits++; c.lastHit = S.time;
      if (!a.crashed && ty.mass < 6000 && rel > 14.5) {
        a.crashed = true; a.mode = 'crashed';
        a.psi += Math.max(-0.25, Math.min(0.25, impulse * (offset - lever) / (ty.mass * ty.len)));
      }
    }
  }
  // Crossing a loose tail is a small single bump, never a hard stop.
  for (const k of S.cables) {
    if (k.side < 0 || k.open < 0 || S.time - k.open < .78 || k.hitDone || Math.abs(k.s - c.s) > 10) continue;
    const tip = hangerTip(k, S.time);
    if (segIntersectsOBB(A, k.a, [tip.s, tip.t])) {
      k.hitDone = true;
      const strength = Math.min(1, Math.abs(c.vx) / 22);
      c.vx *= 1 - strength * .04;
      if (!c.air) c.vyv += .28 * strength;
      emit(S, 'bump', { s: c.s, t: c.t, k: strength });
    }
  }
  // Lose support when the axle pair or the centre of mass has cleared
  // the edge. Grazing the lip with one tire does not glue the SUV to it.
  if (!over && !S.autopilot) {
    const open = gapAt(S,c.s,c.t,.04);
    const axle = c.wheels.filter(w => gapAt(S,w.s,w.t,.08)).length;
    if ((open && (axle >= 2 || Math.abs(c.vx) < .6)) || inCascade(S.rear,c.s)) {
      startFall(S,c,open,emit);
    }
  }

  stepShards(S,emit,surfaceY);
  // rules
  if (!over && S.phase === 'control') {
    S.stats.maxKmh = Math.max(S.stats.maxKmh, c.vx * 3.6);
    if (c.s >= S.winS && c.damage < 100) { S.phase = 'won'; S.stats.escape = S.time - S.handoffAt; emit(S, 'win'); }
    else if (c.damage >= 100) { S.phase = 'lost'; S.reason = 'wrecked'; emit(S, 'lose', { reason: S.reason }); }
    else if (S.time >= S.limitAt) { S.phase = 'lost'; S.reason = 'time'; emit(S, 'lose', { reason: S.reason }); }
  }
  if (over) S.overT = (S.overT || 0) + DT;
  S.time += DT; S.step++;
  if (S.phase === 'quake' && S.step >= Math.round(S.handoffAt/DT)) {
    S.time = S.handoffAt;
    S.phase='control';
    S.autopilot=false;
    emit(S,'handoff');
  }
  return S;
}

function obstacleAheadCar(S, t, halfW) {
  const c = S.car; let best = 1e9, v = 0;
  for (const b of S.ai) {
    if (b.fall || b.dir < 0 && !twoWay(S.route) && !b.crashed) continue;
    if (Math.abs(b.t - t) > halfW + TYPES[b.type].wid / 2) continue;
    const d = b.s - c.s - CAR.len / 2 - TYPES[b.type].len / 2;
    if (d > -1 && d < best) { best = d; v = b.v; }
  }
  return [best, v];
}

// Info for the HUD/bot: blocking distance per candidate lateral line.
export function clearAhead(S, t, halfW, horizon = 140, knowSchedule = true) {
  const c = S.car; let best = horizon; let kind = ''; let lead = 0;
  for (const b of S.ai) {
    const ty = TYPES[b.type];
    if (b.fall || b.dir < 0 && !twoWay(S.route) && !b.crashed) continue;
    const bt0 = Math.min(b.t, b.laneT), bt1 = Math.max(b.t, b.laneT);
    if (t + halfW < bt0 - ty.wid / 2 - 0.2 || t - halfW > bt1 + ty.wid / 2 + 0.2) continue;
    const d = b.s - c.s - CAR.len / 2 - ty.len / 2;
    if (d < -2) continue;
    const closing = c.vx - (b.crashed ? 0 : b.dir * b.v);
    if (b.crashed || b.v < 6 || closing > 1) { if (d < best) { best = Math.max(0, d); kind = 'car'; lead = b.crashed ? 0 : b.dir * b.v; } }
  }
  for (const g of S.gaps) {
    if (!knowSchedule && g.warn < 0) continue;
    if (t + halfW < g.t0 - 0.3 || t - halfW > g.t1 + 0.3) continue;
    const d = g.s0 - c.s - CAR.len / 2; if (g.s1 < c.s - 3) continue;
    if (d < best) { best = Math.max(0, d); kind = 'gap'; lead = 0; }
  }
  return [best, kind, lead];
}

// Snapshot helpers for retry / replay
export function cloneSim(S) { return structuredClone(S); }
export { quakeIntensity, deckBaseY };
