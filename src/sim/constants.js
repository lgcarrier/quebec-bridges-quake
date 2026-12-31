import { REGIONS, narrowRoad } from './regions.js';
// Shared constants for the deterministic simulation (no DOM, no three.js).
export const DT = 1 / 120;
export const PL = { tower: 333.75, side: 186.5, anch: 520.25, hanger: 667.5 / 36 };
export const LANES_N = [2.725, 6.375, 10.025];
export const LANES_S = [-2.725, -6.375, -10.025];
export { BARRIER_IN, BARRIER_OUT } from './regions.js';
export const HANGER_T = 14.0;
export const DECK_HALF = 14.6;
export const T_QUAKE = 15.0;
export const T_HANDOFF = 21.5;
export const TIME_LIMIT = 100.0; // seconds after the handoff before the closing aftershock
export const START_S = -640;
export const WIN_S = PL.anch + 75;
export const G = 9.81;

// Deck elevation (m above the river) along the Pierre-Laporte axis. Mirrors tools/bake_world.py.
export function deckBaseY(s) {
  const a = Math.abs(s), T = PL.tower;
  if (a <= T) { const k = a / T; return 54 + 3 * (1 - k * k); }
  if (a <= PL.anch) return 54 - 7 * Math.min(1, (a - T) / PL.side);
  if (s > 0) return 47 + Math.min(300, Math.max(0, s - PL.anch - 45)) * 0.022;
  return 47 + Math.min(300, Math.max(0, -s - PL.anch - 125)) * 0.035;
}

const smooth = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const pulse = (t, t0, rise, hold, fall) => smooth(t0, t0 + rise, t) * (1 - smooth(t0 + rise + hold, t0 + rise + hold + fall, t));

// Shaking intensity, 0..~1.2, as a pure function of simulation time and the time the final aftershock is due.
export function quakeIntensity(time, limitAt = T_HANDOFF + TIME_LIMIT) {
  const q = T_QUAKE;
  let I = 0.12 * pulse(time, q - 2.5, 0.8, 1.2, 0.5);
  I += pulse(time, q, 1.6, 15, 14) * (0.86 + 0.14 * Math.sin(time * 1.7));
  I += 0.22 * smooth(q + 14, q + 20, time);
  I += 0.55 * pulse(time, q + 38, 1.0, 3.5, 4.0) + 0.6 * pulse(time, q + 64, 1.0, 3.0, 4.0);
  I += 1.0 * smooth(limitAt - 6, limitAt, time);
  return I;
}

// Mode shapes of the deck (vertical and lateral), 0 at anchorages.
export function envV(s) {
  const a = Math.abs(s), T = PL.tower;
  if (a < T) return Math.cos(Math.PI * s / (2 * T));
  if (a < PL.anch) return 0.45 * Math.sin(Math.PI * (a - T) / PL.side);
  return 0;
}
export function envL(s) {
  const a = Math.abs(s), T = PL.tower;
  if (a < T) return 0.3 + 0.7 * Math.cos(Math.PI * s / (2 * T));
  if (a < PL.anch) return 0.3 * (1 - (a - T) / PL.side);
  return 0;
}
// Settling of the north side span at the tower joint (m, negative = down); sPanel picks the side of the joint.
export function jointStep(sPanel, time) {
  return sPanel > PL.tower ? -0.32 * smooth(T_QUAKE + 3, T_QUAKE + 4.2, time) : 0;
}
// Deck displacement (dy up, dl lateral toward +t) at deck coordinates. GLSL twin: src/render/deckShader.js.
export function deckDisp(s, t, time, I, out) {
  const e = envV(s);
  const dy = I * e * (1.25 * Math.sin(0.02856 * s - 2.417 * time) + 0.55 * Math.sin(0.0698 * s + 3.696 * time + 1.3))
    + I * e * 0.035 * t * Math.sin(2.856 * time + s * 0.0125);
  const dl = I * envL(s) * 0.9 * Math.sin(2.027 * time + s * 0.0042);
  out.dy = dy + jointStep(s, time); out.dl = dl;
  return out;
}
export function deckY(s, t, time, I) {
  const o = deckDisp(s, t, time, I, { dy: 0, dl: 0 });
  return deckBaseY(s) + o.dy;
}

// Québec shares the road coordinates of the northbound carriageway. Its
// road origin lies 3 m west of the truss centre, alongside the railway.
export const QB_ROAD = { offset: -3, level: 48, start: -586, finish: 502 };
export function roadDisp(route, s, t, time, I, out) {
  if (!narrowRoad(route)) return deckDisp(s, t, time, I, out);
  const a = Math.abs(s);
  const env = a < 97.5 ? 1 : a < 274.5 ? .25 + .75 * (274.5 - a) / 177 : .15;
  out.dl = .38 * I * (.9 * env + .6 * 48 / 104) * Math.sin(1.83 * time + s * .006);
  out.dy = .38 * I * env * .9 * Math.sin(2.61 * time - s * .017 + .4);
  return out;
}
export const roadHeight = (route, s) => REGIONS[route]?.height(s) ?? (route === 'qb' ? QB_ROAD.level : deckBaseY(s));
export function roadY(route, s, t, time, I) {
  return roadHeight(route,s) + roadDisp(route,s,t,time,I,{}).dy;
}
