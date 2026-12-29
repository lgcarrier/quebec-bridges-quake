// Deterministic game simulation: SUV physics, traffic, hazards and rules. Pure data, fixed 120 Hz step.
import { DT, PL, LANES_N, LANES_S, BARRIER_IN, BARRIER_OUT, T_QUAKE, T_HANDOFF, TIME_LIMIT, START_S, WIN_S, G,
  deckBaseY, quakeIntensity, deckDisp } from './constants.js';

export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export const TYPES = {
  sedan: { len: 4.75, wid: 1.85, mass: 1500 }, suv: { len: 4.85, wid: 1.95, mass: 2000 }, hatch: { len: 4.25, wid: 1.8, mass: 1300 },
  pickup: { len: 5.8, wid: 2.05, mass: 2400 }, van: { len: 5.3, wid: 2.0, mass: 2300 }, bus: { len: 12.2, wid: 2.55, mass: 12000 },
  semi: { len: 16.8, wid: 2.6, mass: 20000 },
};
const TYPE_BAG = ['sedan', 'suv', 'suv', 'hatch', 'sedan', 'pickup', 'suv', 'van', 'sedan', 'hatch', 'suv', 'pickup', 'bus', 'semi', 'sedan', 'suv'];
export const PAINTS = [0xe9ecef, 0x1b1d22, 0x6f747b, 0xb9bec4, 0x23324f, 0x7a1f24, 0x2b4a3a, 0xc8b89a, 0x3d4652, 0xf2f2ee, 0x8c1c1c, 0x34556e, 0x111214, 0xa7aaa8, 0x5b3a29];

// Hazard layout (deck coordinates). Northbound lanes occupy t in [0.6, 13.2].
export function makeHazards() {
  const gaps = [ // rectangles snap to the deck panel grid (4 m along s, column edges in src/render/pl.js)
    { s0: -232, s1: -220, t0: 8.35, t1: 14.6, trig: 'time', at: T_QUAKE + 3.0 },
    { s0: -40, s1: -28, t0: 0.0, t1: 7.9, trig: 'near', d: 88 },
    { s0: 148, s1: 160, t0: 4.5, t1: 14.6, trig: 'near', d: 88 },
    { s0: 300, s1: 312, t0: 0.0, t1: 4.5, trig: 'near', d: 95 },
    { s0: 300, s1: 312, t0: 8.35, t1: 14.6, trig: 'near', d: 95 },
    { s0: 444, s1: 456, t0: 0.0, t1: 6.1, trig: 'near', d: 88 },
    { s0: -124, s1: -108, t0: -14.6, t1: -5.0, trig: 'time', at: T_QUAKE + 6.5 },
    { s0: 208, s1: 220, t0: -8.4, t1: 0.0, trig: 'time', at: T_QUAKE + 19 },
  ].map((g, i) => ({ ...g, id: i, open: -1 }));
  const h = PL.hanger, T = PL.tower;
  const hs = (k) => -T + k * h;
  const cables = [
    { s: hs(3), side: 1, len: 9.0, skew: 3.5, trig: 'near', d: 80 },
    { s: hs(12), side: 1, len: 7.0, skew: -3.0, trig: 'near', d: 72 },
    { s: hs(16), side: 1, len: 10.5, skew: 4.5, trig: 'near', d: 90 },
    { s: hs(23), side: 1, len: 8.0, skew: -4.0, trig: 'near', d: 76 },
    { s: hs(27), side: 1, len: 6.0, skew: 2.0, trig: 'near', d: 70 },
    { s: T + 4 * 18.65, side: 1, len: 8.5, skew: 3.0, trig: 'near', d: 82 },
    { s: hs(8), side: -1, len: 9.0, skew: -3.0, trig: 'time', at: T_QUAKE + 4.5 },
    { s: hs(20), side: -1, len: 7.5, skew: 3.0, trig: 'time', at: T_QUAKE + 11 },
    { s: hs(31), side: -1, len: 9.0, skew: 4.0, trig: 'time', at: T_QUAKE + 27 },
  ].map((c, i) => {
    const tA = c.side * 13.4, tB = c.side * (13.4 - c.len);
    return { ...c, id: i, open: -1, a: [c.s, tA], b: [c.s + c.skew, tB] };
  });
  return { gaps, cables };
}

function makeTraffic(r) {
  const ai = []; let id = 0;
  const add = (dir, lane, s, v0) => {
    const type = TYPE_BAG[Math.floor(r() * TYPE_BAG.length)];
    const lanes = dir > 0 ? LANES_N : LANES_S;
    if ((type === 'semi' || type === 'bus') && lane === 0) lane = 1 + Math.floor(r() * 2);
    ai.push({ id: id++, type, dir, lane, laneT: lanes[lane], s, t: lanes[lane], psi: 0, v: v0, v0, mode: 'drive', timer: 0,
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
  return ai;
}

export function createSim(opts = {}) {
  const seed = opts.seed ?? 1970;
  const r = rng(seed);
  const hz = makeHazards();
  const S = {
    seed, time: 0, step: 0, phase: 'intro', reason: '', limitAt: T_HANDOFF + TIME_LIMIT, handoffAt: T_HANDOFF,
    autopilot: true, events: [],
    car: { s: START_S, t: LANES_N[1], psi: 0, vx: 13.2, vy: 0, r: 0, y: deckBaseY(START_S), vyv: 0, air: false, steer: 0, steerIn: 0,
      throttle: 0, brake: 0, hand: 0, damage: 0, rev: false, stuck: 0, pitch: 0, roll: 0, prevSurfV: 0, prevSurfY: deckBaseY(START_S), wheelSpin: 0,
      lastHit: -10, airTime: 0, maxAir: 0, scrape: 0 },
    ai: makeTraffic(r), gaps: hz.gaps, cables: hz.cables,
    stats: { escape: 0, hits: 0, nearMiss: 0, maxKmh: 0 },
    rngState: Math.floor(r() * 1e9),
  };
  return S;
}

export const CAR = { mass: 2050, a: 1.38, b: 1.47, len: 4.85, wid: 1.96, Iz: 3600, cf: 92000, cr: 105000, mu: 0.92 };
const L = CAR.a + CAR.b;
const tmpD = { dy: 0, dl: 0 };

export function surfaceY(S, s, t) {
  const I = quakeIntensity(S.time, S.limitAt);
  deckDisp(s, t, S.time, I, tmpD);
  return deckBaseY(s) + tmpD.dy;
}
export function gapAt(S, s, t, margin = 0) {
  for (const g of S.gaps) {
    if (g.open < 0 || S.time - g.open < 0.35) continue;
    if (s > g.s0 + margin && s < g.s1 - margin && t > g.t0 + margin && t < g.t1 - margin) return g;
  }
  return null;
}
function emit(S, type, data = {}) { S.events.push({ type, time: S.time, ...data }); }

function updateHazards(S) {
  const cs = S.car.s, control = S.time >= S.handoffAt;
  for (const g of S.gaps) {
    if (g.open >= 0) continue;
    const ready = g.trig === 'time' ? S.time >= g.at : (control && g.s0 - cs < g.d && g.s0 - cs > 18);
    if (!ready) continue;
    // never open under a vehicle
    let blocked = false;
    for (const a of S.ai) if (a.s > g.s0 - 4 && a.s < g.s1 + 4 && a.t > g.t0 - 1.5 && a.t < g.t1 + 1.5) { blocked = true; break; }
    if (S.car.s > g.s0 - 4 && S.car.s < g.s1 + 4 && S.car.t > g.t0 - 1.5 && S.car.t < g.t1 + 1.5) blocked = true;
    if (!blocked) { g.open = S.time; emit(S, 'gap', { id: g.id, s: (g.s0 + g.s1) / 2, t: (g.t0 + g.t1) / 2 }); }
  }
  for (const c of S.cables) {
    if (c.open >= 0) continue;
    const ready = c.trig === 'time' ? S.time >= c.at : (control && c.s - cs < c.d && c.s - cs > 22);
    if (ready) { c.open = S.time; emit(S, 'cable', { id: c.id, s: c.s, t: c.a[1] }); }
  }
}

// ---- traffic ----
function laneOf(t, dir) { const lanes = dir > 0 ? LANES_N : LANES_S; let best = 0; for (let i = 1; i < 3; i++) if (Math.abs(lanes[i] - t) < Math.abs(lanes[best] - t)) best = i; return best; }
function obstacleAhead(S, a, t, halfW) {
  // distance to the nearest blocking thing ahead of AI a in strip around t
  let best = 1e9, bestV = 0;
  const dir = a.dir, hl = TYPES[a.type].len / 2;
  for (const b of S.ai) {
    if (b === a || b.dir !== dir && !b.crashed) continue;
    if (Math.abs(b.t - t) > halfW + TYPES[b.type].wid / 2) continue;
    const d = (b.s - a.s) * dir - hl - TYPES[b.type].len / 2;
    if (d > -1 && d < best) { best = d; bestV = b.crashed ? 0 : b.v; }
  }
  const c = S.car;
  if (Math.abs(c.t - t) < halfW + 1.1) { const d = (c.s - a.s) * dir - hl - CAR.len / 2; if (d > -1 && d < best) { best = d; bestV = Math.max(0, c.vx * Math.cos(c.psi) * dir); } }
  for (const g of S.gaps) {
    if (g.open < 0) continue;
    if (t + halfW < g.t0 || t - halfW > g.t1) continue;
    const edge = dir > 0 ? g.s0 : g.s1; const d = (edge - a.s) * dir - hl;
    if (d > -2 && d < best) { best = d; bestV = 0; }
  }
  for (const k of S.cables) {
    if (k.open < 0 || S.time - k.open < 0.8) continue;
    const tm = Math.min(k.a[1], k.b[1]), tx = Math.max(k.a[1], k.b[1]);
    if (t + halfW < tm || t - halfW > tx) continue;
    const d = (Math.min(k.a[0], k.b[0]) - a.s) * dir - hl - 1; if (d > -2 && d < 14 && a.v > 5) a.v -= 6 * DT;
  }
  return [best, bestV];
}
function updateAI(S, r) {
  const quake = S.time >= T_QUAKE;
  for (const a of S.ai) {
    const ty = TYPES[a.type];
    if (a.crashed) { a.v *= 0.9; a.s += a.v * DT * a.dir; a.brake = 1; a.hazard = 1; continue; }
    if (quake && a.mode === 'drive' && S.time > T_QUAKE + a.react) {
      const nearGap = S.gaps.some((g) => (g.t0 + g.t1) * a.dir > 0 && a.s * a.dir > (a.dir > 0 ? g.s0 - 170 : -g.s1 - 170) && a.s * a.dir < (a.dir > 0 ? g.s1 + 25 : -g.s0 + 25));
      const p = a.plan;
      if (p < 0.13 && !nearGap && Math.abs(a.s) < PL.anch && Math.abs(a.s - S.car.s) > 45) {
        a.mode = 'swerve'; a.timer = 1.6 + p * 6; a.swerveDir = (p * 100 % 2 < 1) ? 1 : -1; emit(S, 'skid', { id: a.id, s: a.s, t: a.t });
      } else if (p < 0.5) { a.mode = 'panicStop'; a.timer = 1.5 + p * 6; }
      else { a.mode = 'flee'; a.v0 = 15 + (p - 0.55) * 18; }
      if (p > 0.3 && p < 0.45) emit(S, 'horn', { id: a.id, s: a.s, t: a.t, dur: 0.4 + p * 2 });
    }
    let vDes = a.v0;
    if (a.mode === 'panicStop') { vDes = 0; a.timer -= DT; a.hazard = 1; if (a.timer <= 0 && S.time > T_QUAKE + 4) { a.mode = 'flee'; a.v0 = 12 + a.plan * 9; } }
    if (a.mode === 'swerve') {
      a.timer -= DT; vDes = Math.max(0, a.v - 7 * DT);
      const lim = a.dir > 0 ? [BARRIER_IN + ty.wid / 2 + 0.1, BARRIER_OUT - ty.wid / 2 - 0.1] : [-BARRIER_OUT + ty.wid / 2 + 0.1, -BARRIER_IN - ty.wid / 2 - 0.1];
      a.psi += a.swerveDir * 0.55 * DT * Math.min(1, a.v / 6);
      a.t = Math.min(lim[1], Math.max(lim[0], a.t + Math.sin(a.psi) * a.v * DT * a.dir));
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
    acc = Math.max(-8, Math.min(amax, acc));
    a.v = Math.max(0, a.v + acc * DT);
    a.brake = acc < -0.6 ? Math.min(1, -acc / 4) : 0;
    // lane change when blocked
    if (quake && gap < 22 && (a.mode === 'flee' || a.mode === 'drive' || a.mode === 'panicStop' && a.timer < 0.5) && Math.abs(a.t - a.laneT) < 0.2) {
      const lanes = a.dir > 0 ? LANES_N : LANES_S;
      for (const dl of (a.plan > 0.5 ? [1, -1] : [-1, 1])) {
        const nl = a.lane + dl; if (nl < 0 || nl > 2) continue;
        const save = a.t; const [g2] = obstacleAhead(S, a, lanes[nl], ty.wid / 2 + 0.3);
        let behindOk = true;
        for (const b of S.ai) {
          if (b === a || b.dir !== a.dir || Math.abs(b.t - lanes[nl]) > 2.2) continue;
          const ds = (a.s - b.s) * a.dir, need = (ty.len + TYPES[b.type].len) / 2;
          const slack = a.v < 2 ? 1.2 : 4 + b.v * 0.8;
          if (ds > -need - 2.5 && ds < need + slack) behindOk = false;
        }
        { const c2 = S.car; const ds = (a.s - c2.s) * a.dir; const cv = c2.vx * a.dir - a.v;
          if (Math.abs(c2.t - lanes[nl]) < 2.6 && ds > -ty.len && ds < 8 + Math.max(0, cv) * 2.8) behindOk = false; }
        if (g2 > gap + (a.v < 2 ? 4 : 10) && behindOk) { a.lane = nl; a.laneT = lanes[nl]; break; }
        a.t = save;
      }
    }
    const dt_ = a.laneT - a.t; const lat = Math.max(-1.4, Math.min(1.4, dt_ * 1.2)) * Math.max(0.45, Math.min(1, a.v / 4));
    let fwd = a.v, latK = 1;
    if (Math.abs(dt_) > 0.15 && a.v < 1.5) { // merging from a standstill: creep forward if there is room, else edge over
      const [gT] = obstacleAhead(S, a, a.laneT, ty.wid / 2);
      if (gap > 2.5 && gT > 2.5) fwd = Math.max(a.v, 1.6); else latK = 0.45;
    }
    a.t += lat * DT * latK; a.psi = Math.atan2(lat, Math.max(1, fwd)) * a.dir;
    a.s += fwd * DT * a.dir;
    if (a.mode !== 'panicStop') a.hazard = quake && a.v < 3 ? 1 : 0;
  }
}

// ---- player car ----
function obb(s, t, psi, hl, hw) {
  const c = Math.cos(psi), sn = Math.sin(psi);
  return { s, t, ax: [c, sn], ay: [-sn, c], hl, hw };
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
  const c = S.car; const r = rng((S.rngState + S.step * 7919) >>> 0);
  const prevPhase = S.phase;
  if (S.phase === 'intro' && S.time >= T_QUAKE) { S.phase = 'quake'; emit(S, 'quake'); }
  if (S.phase === 'quake' && S.time >= S.handoffAt) { S.phase = 'control'; S.autopilot = false; emit(S, 'handoff'); }
  if (prevPhase !== 'control' && S.phase === 'control') S.handoffState = null;
  const over = S.phase === 'won' || S.phase === 'lost';
  updateHazards(S);
  updateAI(S, r);

  // inputs
  let steerIn = 0, thr = 0, brk = 0, hand = 0;
  if (S.autopilot && !over) {
    const target = S.phase === 'intro' ? 13.2 : Math.max(5.5, 13.2 - (S.time - T_QUAKE) * 2.5);
    const [gap] = obstacleAheadCar(S, c.t, 1.1);
    const vT = Math.min(target, Math.max(0, (gap - 8) * 0.55));
    const v = c.vx;
    thr = Math.max(0, Math.min(1, (vT - v) * 0.5)); brk = Math.max(0, Math.min(1, (v - vT) * 0.35));
    const psiD = Math.max(-0.12, Math.min(0.12, (LANES_N[1] - c.t) * 0.08));
    steerIn = Math.max(-1, Math.min(1, (psiD - c.psi) * 4 - c.r * 0.6));
  } else if (!over) {
    steerIn = input.steer || 0; thr = input.throttle || 0; brk = input.brake || 0; hand = input.hand ? 1 : 0;
  } else { brk = 1; }

  // steering rate limit and speed-sensitive lock
  const spd = Math.hypot(c.vx, c.vy);
  const rate = steerIn === 0 ? 3.2 : 2.4;
  c.steerIn += Math.max(-rate * DT, Math.min(rate * DT, steerIn - c.steerIn));
  const maxLock = 0.58 / (1 + spd * spd / 260);
  c.steer = c.steerIn * maxLock;

  // reverse logic: brake held while (nearly) stopped engages reverse
  if (!S.autopilot && !over) {
    if (brk > 0.5 && c.vx < 0.4 && thr < 0.1) c.rev = true;
    if (thr > 0.1 && c.vx > -0.4) c.rev = false;
  }
  const stuck = c.stuck > 0;
  const broken = c.damage >= 100;
  let Fx = 0;
  const grounded = !c.air;
  if (!stuck && !broken && grounded) {
    if (c.rev) { Fx = -brk * 6500 * Math.max(0, 1 - (-c.vx) / 9); if (c.vx > 0.3) Fx = -brk * 14000; if (thr > 0.1 && c.vx < 0) Fx = Math.min(14000, -c.vx * 9000) * thr; brk = c.vx > 0.3 ? brk : 0; }
    else if (c.vx < -0.3) { Fx = 0; brk = Math.max(brk, thr); }
    else { const v = Math.max(0, c.vx); const P = 190000 * (1 - c.damage / 260); Fx = thr * Math.min(9800, P / Math.max(4, v)); }
  }
  // brakes
  let Fb = 0;
  if (grounded && (!c.rev || c.vx > 0.3)) Fb = brk * 15500;
  if (over) Fb = 15500;
  const drag = 0.42 * c.vx * Math.abs(c.vx) + 38 * c.vx;
  const m = CAR.mass;
  if (grounded) {
    const vxs = Math.abs(c.vx) < 0.05 ? 0.05 : c.vx;
    const af = Math.atan2(c.vy + CAR.a * c.r, Math.abs(vxs)) - c.steer * Math.sign(vxs);
    const ar = Math.atan2(c.vy - CAR.b * c.r, Math.abs(vxs));
    const Fzf = m * G * CAR.b / L, Fzr = m * G * CAR.a / L;
    const mu = CAR.mu * (stuck ? 0.2 : 1);
    let Fyf = -CAR.cf * af; Fyf = Math.max(-mu * Fzf, Math.min(mu * Fzf, Fyf));
    const rearMu = mu * (hand ? 0.38 : 1);
    let Fyr = -CAR.cr * ar; const lim = Math.sqrt(Math.max(0, (rearMu * Fzr) ** 2 - (Fx * 0.6) ** 2)); Fyr = Math.max(-lim, Math.min(lim, Fyr));
    let brakeF = Fb * Math.sign(c.vx) * (Math.abs(c.vx) > 0.2 ? 1 : Math.abs(c.vx) / 0.2);
    if (hand) brakeF += 5200 * Math.sign(c.vx) * Math.min(1, Math.abs(c.vx) / 0.5);
    const ax = (Fx - brakeF - drag - Fyf * Math.sin(c.steer)) / m + c.vy * c.r;
    const ay = (Fyr + Fyf * Math.cos(c.steer)) / m - c.vx * c.r;
    const rdot = (CAR.a * Fyf * Math.cos(c.steer) - CAR.b * Fyr) / CAR.Iz;
    c.vx += ax * DT; c.vy += ay * DT; c.r += rdot * DT;
    if (Math.abs(c.vx) < 1.8) { // kinematic blend at walking pace
      const k = 1 - Math.abs(c.vx) / 1.8;
      c.r = c.r * (1 - k) + (c.vx * Math.tan(c.steer) / L) * k; c.vy *= (1 - k * 0.5);
    }
    if (stuck) { c.vx *= 0.9; c.vy *= 0.9; c.r *= 0.9; }
    c.scrapeSlip = Math.abs(ar) > 0.12 || hand ? Math.min(1, spd / 15) : 0;
  } else {
    c.vx -= (drag / m) * DT * 0.5;
  }
  if (Math.abs(c.vx) < 0.02 && thr === 0 && !c.rev) c.vx = 0;
  c.psi += c.r * DT;
  const cs = Math.cos(c.psi), sn = Math.sin(c.psi);
  c.s += (c.vx * cs - c.vy * sn) * DT;
  c.t += (c.vx * sn + c.vy * cs) * DT;
  c.wheelSpin += c.vx * DT / 0.38;

  // vertical: follow the moving deck, leave it when it drops faster than gravity
  const sy = surfaceY(S, c.s, c.t);
  const sv = (sy - c.prevSurfY) / DT;
  if (!c.air) {
    const need = (sv - c.prevSurfV) / DT;
    if (need < -G * 1.05 && spd > 3) { c.air = true; c.vyv = c.prevSurfV; c.airTime = 0; emit(S, 'air'); }
    else { c.y = sy; c.vyv = sv; }
  }
  if (c.air) {
    c.vyv -= G * DT; c.y += c.vyv * DT; c.airTime += DT;
    if (c.y <= sy) {
      const impact = sv - c.vyv; c.y = sy; c.air = false; c.maxAir = Math.max(c.maxAir, c.airTime);
      emit(S, 'land', { k: Math.min(1, impact / 8) });
      if (impact > 6.5) damage(S, (impact - 6.5) * 3.5, 'land');
    }
  }
  c.prevSurfY = sy; c.prevSurfV = c.air ? sv : sv;
  // body attitude from the deck plane
  const ds = 2.0;
  const yf = surfaceY(S, c.s + cs * ds, c.t + sn * ds), yb = surfaceY(S, c.s - cs * ds, c.t - sn * ds);
  const yl = surfaceY(S, c.s + sn * 0.9, c.t - cs * 0.9), yr = surfaceY(S, c.s - sn * 0.9, c.t + cs * 0.9);
  const tp = Math.atan2(yf - yb, 2 * ds), tr = Math.atan2(yr - yl, 1.8);
  c.pitch += (tp - c.pitch) * Math.min(1, DT * (c.air ? 1 : 12));
  c.roll += (tr - c.roll) * Math.min(1, DT * (c.air ? 1 : 12));

  // collisions: barriers
  const A = obb(c.s, c.t, c.psi, CAR.len / 2, CAR.wid / 2);
  let tmin = 1e9, tmax = -1e9;
  for (const sx of [-1, 1]) for (const sy2 of [-1, 1]) { const tt = A.t + A.ax[1] * A.hl * sx + A.ay[1] * A.hw * sy2; tmin = Math.min(tmin, tt); tmax = Math.max(tmax, tt); }
  const onDeckStretch = c.s > -PL.anch - 300 && c.s < PL.anch + 300;
  const lo = BARRIER_IN, hi = BARRIER_OUT + (onDeckStretch ? 0 : 1.2);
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
  }
  // collisions: traffic
  for (const a of S.ai) {
    if (Math.abs(a.s - c.s) > 20 || Math.abs(a.t - c.t) > 5) continue;
    const ty = TYPES[a.type];
    const B = obb(a.s, a.t, a.dir > 0 ? a.psi : Math.PI + a.psi, ty.len / 2, ty.wid / 2);
    const o = satOverlap(A, B);
    if (!o) continue;
    const [depth, nx, ny] = o; const mA = CAR.mass, mB = ty.mass;
    const wA = mB / (mA + mB);
    c.s -= nx * depth * wA; c.t -= ny * depth * wA;
    if (!a.crashed) { a.s += nx * depth * (1 - wA) * 1.0; a.t += ny * depth * (1 - wA); }
    const vS = c.vx * cs - c.vy * sn, vT = c.vx * sn + c.vy * cs;
    const avS = a.crashed ? 0 : a.v * a.dir;
    const rel = (vS - avS) * nx + vT * ny;
    if (rel > 0) {
      const e = 0.25, j = (1 + e) * rel / (1 / mA + 1 / mB);
      const nvS = vS - j / mA * nx, nvT = vT - j / mA * ny;
      c.vx = nvS * cs + nvT * sn; c.vy = -nvS * sn + nvT * cs;
      if (!a.crashed) a.v = Math.max(0, a.v - Math.min(a.v, rel * mA / (mA + mB) * 1.2));
      if (rel > 1.5 && S.time - c.lastHit > 0.25) {
        c.r += (r() - 0.5) * Math.min(rel, 10) * 0.06;
        damage(S, Math.min(45, (rel - 1.5) * 4.6), 'car', { s: (a.s + c.s) / 2, t: (a.t + c.t) / 2, k: Math.min(1, rel / 12), id: a.id });
        S.stats.hits++; c.lastHit = S.time;
        if (!a.crashed && mB < 6000) { a.crashed = true; a.mode = 'crashed'; a.v = Math.max(0, a.v * 0.3); a.psi += (r() - 0.5) * 0.5; }
        else if (!a.crashed) a.v = Math.max(0, a.v - j / mB * 0.5);
      }
    }
  }
  // collisions: fallen cables (run over = damage + drag)
  for (const k of S.cables) {
    if (k.open < 0 || S.time - k.open < 0.9 || k.hitDone) continue;
    if (segIntersectsOBB(A, k.a, k.b)) {
      k.hitDone = true; const v = Math.abs(c.vx);
      damage(S, 4 + v * 0.6, 'cable', { s: c.s, t: c.t, k: Math.min(1, v / 20) }); c.vx *= 0.55; S.stats.hits++;
      if (!c.air) { c.air = true; c.vyv = 1.2 + v * 0.05; c.airTime = 0; }
    }
  }
  // fall-through gaps: front wheels over the void => stuck
  if (!stuck && !over) {
    for (const w of [[CAR.a, 0.8], [CAR.a, -0.8], [-CAR.b, 0.8], [-CAR.b, -0.8]]) {
      const ws = c.s + cs * w[0] - sn * w[1], wt = c.t + sn * w[0] + cs * w[1];
      const g = gapAt(S, ws, wt, 0.25);
      if (g) { c.stuck = 1; c.vx *= 0.15; c.vy = 0; c.r = 0; c.stuckGap = g.id; c.stuckFront = w[0] > 0; emit(S, 'stuck', { id: g.id }); break; }
    }
  }
  if (stuck) { c.stuck += DT; c.vx *= 0.9; c.pitch += ((c.stuckFront ? -0.32 : 0.28) - c.pitch) * DT * 3; }

  // rules
  if (!over && S.phase === 'control') {
    S.stats.maxKmh = Math.max(S.stats.maxKmh, c.vx * 3.6);
    if (c.s >= WIN_S && c.damage < 100) { S.phase = 'won'; S.stats.escape = S.time - S.handoffAt; emit(S, 'win'); }
    else if (c.damage >= 100) { S.phase = 'lost'; S.reason = 'wrecked'; emit(S, 'lose', { reason: S.reason }); }
    else if (c.stuck > 0.9) { S.phase = 'lost'; S.reason = 'stuck'; emit(S, 'lose', { reason: S.reason }); }
    else if (S.time >= S.limitAt) { S.phase = 'lost'; S.reason = 'time'; emit(S, 'lose', { reason: S.reason }); }
  }
  if (over) S.overT = (S.overT || 0) + DT;
  S.time += DT; S.step++;
  return S;
}

function obstacleAheadCar(S, t, halfW) {
  const c = S.car; let best = 1e9, v = 0;
  for (const b of S.ai) {
    if (b.dir < 0 && !b.crashed) continue;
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
    if (b.dir < 0 && !b.crashed) continue;
    const bt0 = Math.min(b.t, b.laneT), bt1 = Math.max(b.t, b.laneT);
    if (t + halfW < bt0 - ty.wid / 2 - 0.2 || t - halfW > bt1 + ty.wid / 2 + 0.2) continue;
    const d = b.s - c.s - CAR.len / 2 - ty.len / 2;
    if (d < -2) continue;
    const closing = c.vx - (b.crashed ? 0 : b.v);
    if (b.crashed || b.v < 6 || closing > 1) { if (d < best) { best = Math.max(0, d); kind = 'car'; lead = b.crashed ? 0 : b.v; } }
  }
  for (const g of S.gaps) {
    if (!knowSchedule && g.open < 0) continue;
    if (t + halfW < g.t0 - 0.3 || t - halfW > g.t1 + 0.3) continue;
    const d = g.s0 - c.s - CAR.len / 2; if (g.s1 < c.s - 3) continue;
    if (d < best) { best = Math.max(0, d); kind = 'gap'; lead = 0; }
  }
  for (const k of S.cables) {
    if (!knowSchedule && k.open < 0) continue; if (k.hitDone) continue;
    const tm = Math.min(k.a[1], k.b[1]), tx = Math.max(k.a[1], k.b[1]);
    if (t + halfW < tm - 0.2 || t - halfW > tx + 0.2) continue;
    const d = Math.min(k.a[0], k.b[0]) - c.s - CAR.len / 2 - 1; if (Math.max(k.a[0], k.b[0]) < c.s - 3) continue;
    if (d < best) { best = Math.max(0, d); kind = 'cable'; lead = 0; }
  }
  return [best, kind, lead];
}

// Snapshot helpers for retry / replay
export function cloneSim(S) { return structuredClone(S); }
export { quakeIntensity, deckBaseY };
