import { DT, quakeIntensity } from './constants.js';
// A suspender lets go at its lower splice. The tail arcs over the parapet,
// bounces, then slides back toward the rail under tension. Vehicle contacts
// and the rope renderer both consume this deck-space endpoint.
const smooth = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
export function hangerTip(c, time) {
  const age = Math.max(0, time - c.open);
  const down = smooth(age / .78);
  const pull = smooth((age - 1.08) / 1.45);
  const reach = c.len + (.48 - c.len) * pull;
  return {
    s: c.s + down * (c.skew + Math.sign(c.skew) * pull * .75),
    t: c.side * (13.4 - down * reach),
    lift: (1 - down * down) * c.len + .24 * Math.abs(Math.sin(13 * (age - .78))) * Math.exp(-3 * Math.max(0, age - .78)),
  };
}

// The first cracks, brake reaction and dashboard share the same warning.
// Only count the lanes lost to the deck, never moving traffic as a safe gap.
export function roadWarning(S) {
  let start = Infinity, end = 0, mask = 0;
  for (const g of S.gaps) {
    if (g.t1 <= 0 || g.warn < 0 || g.s1 < S.car.s - 2.5 || g.s0 > S.car.s + 165 || g.s0 > start) continue;
    if (g.s0 < start) { start = g.s0; end = g.s1; mask = 0; }
    mask |= g.lanes;
  }
  if (!mask) return null;
  return { mask, distance: Math.max(0, Math.round(start - S.car.s - 2.42)), end };
}

export function fracture(S, emit) {
  const cs = S.car.s;
  for (const g of S.gaps) {
    if (g.open >= 0) continue;
    const range = g.s0 - cs;
    if (g.warn < 0) {
      const ready = g.trig === 'time' ? S.time >= g.at - 1.55 : S.time >= S.handoffAt && range < g.d && range > 40;
      if (!ready) continue;
      g.warn = S.time;
      // The first car in a stream sometimes commits too late to avoid
      // the gap. Select by time to the lip, never spawn cars over holes.
      let late = null, best = 5;
      for (const a of S.ai) {
        if (a.fall || a.crashed || a.heavy || a.v < 7 || a.missed != null ||
            a.t < g.t0 + .5 || a.t > g.t1 - .5 || Math.abs(a.t-a.laneT)>.3) continue;
        const eta = (a.dir > 0 ? g.s0-a.s : a.s-g.s1)/a.v;
        if (eta > 2.15 && eta < best) { best=eta; late=a; }
      }
      if (late) late.missed = g.id;
      emit(S, 'crack', { id: g.id, s: g.s0, t: (g.t0 + g.t1) / 2 });
    }
    // Damage accumulates with the shaking and with axles crossing a cracked
    // panel. Wait for the very last axle, even on a long tractor-trailer.
    let occupied = false, load = 0;
    for (const a of S.ai) {
      if (a.fall || a.missed === g.id || a.s < g.s0 - a.hl - 1 || a.s > g.s1 + a.hl + 1) continue;
      const width = a.hw + a.hl * Math.abs(Math.sin(a.psi));
      if (a.t > g.t0 - width && a.t < g.t1 + width) {
        occupied = true;
        load += a.heavy ? 2 : .5;
      }
    }
    g.stress += DT * (.52 + .36 * quakeIntensity(S.time, S.limitAt) + .15 * load);
    if (g.stress < 1 || occupied) continue;
    // No last-instant trapdoors if a queue held up the collapse.
    if (g.t1 > 0 && range < Math.max(36, S.car.vx * 2.35) && cs < g.s1 + 6) continue;
    g.open = S.time;
    emit(S, 'gap', { id: g.id, s: (g.s0 + g.s1) / 2, t: (g.t0 + g.t1) / 2 });
  }
  for (const c of S.cables) {
    if (c.open >= 0) continue;
    if (c.trig === 'time' ? S.time >= c.at : S.time >= S.handoffAt && c.s - cs < c.d && c.s - cs > 22) {
      c.open = S.time;
      emit(S, 'cable', { id: c.id, s: c.s, t: c.a[1] });
    }
  }
}
