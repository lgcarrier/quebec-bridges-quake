import { REGIONS } from './regions.js';
import { regionFloor } from './regionFloor.js';
// The trailing failure travels through the deck independently of the SUV.
// Heights and time in metres and seconds. Use the same unrounded front in
// the shader, sample road support at 4 m panel centres on the CPU and GPU.
import { DT, G, roadY, quakeIntensity } from './constants.js';

export function cascade(route) {
  const spec=REGIONS[route];
  if (spec) return { start: -spec.half+12, end:spec.half-12, speed:11.35,
    front:spec.min, section:-1, alerted:false };
  return { start: route === 'qb' ? -412 : -500, end: route === 'qb' ? 412 : 516,
    speed: route === 'qb' ? 10.1 : 11.3, front: -900, section: -1, alerted: false };
}

export function advanceCascade(S, emit) {
  const r = S.rear;
  if (S.time < S.handoffAt + 1.6) return;
  r.front = r.start + (S.time - S.handoffAt - 1.6) * r.speed;
  const index = Math.floor((r.front - r.start) / 12);
  if (index > r.section && r.front < r.end) {
    r.section = index;
    emit(S, 'slab', { s: r.start + 12 * index, t: 6.5 });
  }
  if (!r.alerted && !S.car.fall && S.car.s - r.front < 38 && S.car.s < r.end) {
    r.alerted = true;
    emit(S, 'rear');
  }
  if (S.car.s - r.front > 67) r.alerted = false;
}

export function inCascade(r, s) {
  return s >= r.start && s < r.end && 4 * Math.floor(s / 4) + 2 < r.front - .22 * r.speed;
}

// A vehicle tips through the opening and clips its far edge. The edge
// absorbs longitudinal speed, but never props the car up over empty space.
// Approximate top of the two banks and masonry piers under the approaches.
// A car cannot fall through dry rock to make a splash at sea level.
function floorAt(route,s,t) {
  const a=Math.abs(s);
  if (REGIONS[route]) return regionFloor(REGIONS[route],s,t);
  if (route==='qb') {
    if(Math.abs(a-274.5)<21) return 12.5;
    return s<0 ? Math.max(0,(a-299)*.083) : Math.max(0,(a-331)*.109);
  }
  if(Math.abs(a-333.75)<9) return 5;
  return Math.max(0,(a-319)*.055, (a-380)*(s<0?.12:.49));
}
export function startFall(S, a, g, emit) {
  const player = a === S.car;
  const dir = player ? 1 : a.dir;
  const speed = player ? a.vx * Math.cos(a.psi) - a.vy * Math.sin(a.psi) : a.v * dir;
  const y = player ? a.y : roadY(S.route, a.s, a.t, S.time, quakeIntensity(S.time,S.limitAt));
  const tilt = player ? a.pitch : 0;
  const away = !g || a.t < (g.t0 + g.t1) / 2 ? 1 : -1;
  a.fall = { time: S.time, y, vy: -.35, vs: speed, dir, tilt, roll: player ? a.roll : 0,
    spin: .55 + Math.min(1,Math.abs(speed)/18), side: away, impact: false,
    floor:floorAt(S.route,a.s,a.t), edge: g ? (speed >= 0 ? g.s1 - 2.5 : g.s0 + 2.5) : Infinity,
    gap: g?.id ?? -1, water: -1 };
  if (player) {
    a.air = true; a.throttle = a.brake = 0; a.ax = a.ay = 0;
    S.phase = 'falling';
  } else {
    a.hazard = 1; a.brake = 1; a.lat = 0;
  }
  emit(S,'fall',{ id: player ? -1 : a.id, player, s:a.s, t:a.t, gap:a.fall.gap });
}

export function descend(S, a, emit) {
  const f = a.fall, age = S.time - f.time, player = a === S.car;
  if (f.water < 0) {
    f.vy -= DT * G;
    f.y += f.vy * DT;
    a.s += f.vs * DT;
    if (f.gap >= 0 && !f.impact && (f.vs >= 0 ? a.s >= f.edge : a.s <= f.edge)) {
      f.impact = true;
      if (age < .87) {
        f.vs *= -.065;
        f.spin *= 1.45;
        emit(S,'lip',{ s:a.s,t:a.t,player });
      }
    }
    f.tilt -= DT * f.spin * Math.min(1, age * 5);
    f.roll += DT * f.side * Math.min(1, age * 2) * .46;
    a.psi += DT * f.side * .145;
    // Side contact with a tall pier should not lift a falling car onto its cap.
    f.floor=Math.min(Math.max(0,f.y),floorAt(S.route,a.s,a.t));
    if (f.y <= f.floor+1) {
      f.water = S.time;
      f.impactPitch = f.tilt; f.impactRoll = f.roll;
      f.impactY = f.y; f.vs = 0;
      emit(S,f.floor>1?'ground':'splash',{ y:f.floor, id: player ? -1 : a.id, player, s:a.s,t:a.t });
    }
  } else {
    if(f.floor<=1) f.y -= DT * 5.3;
    else {
      const t = S.time - f.water;
      const settle = Math.min(1,t/.67);
      const u = 1-(1-settle)**2;
      const side = Math.abs(f.impactRoll) > 1.21;
      // Rotate onto the side or roof, bounce once on a masonry pier or snow.
      const endPitch = side ? 0 : -Math.PI;
      f.tilt=f.impactPitch+(endPitch-f.impactPitch)*u;
      f.roll=f.impactRoll+((side ? f.side*1.57 : 0)-f.impactRoll)*u;
      f.y=f.impactY+(f.floor+(side ? 1.02 : 1.8)-f.impactY)*u
        +.58*Math.abs(Math.sin(9.4*t))*Math.exp(-3.1*t);
    }
    if (S.time - f.water > .85) {
      a.fell = true;
      if (player && S.phase === 'falling') {
        S.phase = 'lost';
        S.reason = f.gap < 0 ? 'collapse' : 'fall';
        emit(S,'lose',{ reason:S.reason });
      }
    }
  }
  if (player) {
    a.vx = f.vs; a.y = f.y; a.pitch = f.tilt; a.roll = f.roll;
  }
}
