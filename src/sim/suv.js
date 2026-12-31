// Four contact patches, sprung body and a six-speed AWD driveline. SI units.
// Body x points forward, y to the right. Positive pitch raises the nose,
// positive roll raises the right sill, positive yaw turns right.
import { DT, G, PL, roadDisp, roadHeight, quakeIntensity } from './constants.js';
import { leftEdge } from './regions.js';

export const CAR = {
  mass: 2050, a: 1.38, b: 1.47, len: 4.85, wid: 1.96, halfTrack: 0.8, radius: 0.38,
  Iz: 3600, Iroll: 1160, Ipitch: 3520, cgHeight: 0.59,
  cf: 169000, cr: 208000, mu: 1.02,
};
const L = CAR.a + CAR.b;
const gears = [3.42, 4.50, 2.87, 1.84, 1.38, 1.00, 0.77]; // reverse, 1–6
const finalDrive = 3.52;
const shaftRPM = 60 * finalDrive / (2 * Math.PI * CAR.radius);
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const towards = (a, b, rate) => a + clamp(b - a, -rate * DT, rate * DT);

export function createSUV(s, t, route) {
  const vx = 13.2;
  const wheels = [];
  for (const x of [CAR.a, -CAR.b]) for (const y of [-CAR.halfTrack, CAR.halfTrack]) {
    const load = CAR.mass * G * (x > 0 ? CAR.b : CAR.a) / (2 * L);
    wheels.push({ x, y, restLoad: load, load, travel: 0, s: s + x, t: t + y, roadY: roadHeight(route, s + x), roadV: 0, spin: 0, angle: 0, slip: 0 });
  }
  return {
    s, t, psi: 0, vx, vy: 0, r: 0, ax: 0, ay: 0, y: roadHeight(route, s), vyv: 0,
    pitch: 0, roll: 0, pitchRate: 0, rollRate: 0, air: false, airTime: 0, maxAir: 0,
    steer: 0, steerIn: 0, throttle: 0, brake: 0, hand: 0,
    rev: false, reverseHold: 0, gear: 3, shiftLoad: 0, rpm: vx * gears[3] * shaftRPM, shift: 0,
    wheels, wheelSpin: 0, slip: 0, damage: 0, fall: null, lastHit: -10, scrape: 0, lastDeckV: 0,
  };
}

function steerRack(c, steer, hand) {
  const speed = Math.abs(c.vx);
  // A tap makes a fine adjustment, with quicker unwinding and opposite lock.
  const winding = steer * c.steerIn >= 0 && Math.abs(steer) > Math.abs(c.steerIn);
  const rate = winding ? 3.3 + Math.abs(c.steerIn) * 1.5 : 11;
  c.steerIn = towards(c.steerIn, clamp(steer, -1, 1), rate);
  const lock = 0.565 / (1 + speed * speed / 82) + 0.015;
  const demand = c.steerIn * (0.84 + 0.16 * Math.abs(c.steerIn));
  const free = lock * demand;
  // The driver asks for a heading relative to the straight bridge.
  // Aim for a similar lateral speed at all
  // cruising speeds. Releasing the key winds back toward parallel through
  // the front tires. No lateral position or lane data enters this control.
  // Retain ordinary parking and reverse steering.
  const assist = c.rev ? 0 : clamp((c.vx - 0.5) / 2.5, 0, 1);
  const target = demand * (Math.atan2(4.65, Math.hypot(speed, 5)) + (hand ? 0.14 : 0));
  const current = c.psi - Math.round(c.psi / (2 * Math.PI)) * 2 * Math.PI;
  const yaw = clamp((target - current) * 6.0, -0.8, 0.8);
  // Convert desired yaw rate to road-wheel angle with bicycle geometry,
  // a mild understeer gradient and feedback to damp reversals. Limit
  // scrub relative to the velocity at the front axle during a quick flick.
  const ratio = L / Math.max(speed, 1) + 0.00145 * speed;
  const guided = (yaw + 0.5 * (yaw - c.r)) * ratio;
  const ahead = Math.atan2(c.vy + c.r * CAR.a, Math.max(speed, 1.5));
  const limit = 0.095 + Math.max(0, 9 - speed) * 0.006;
  // Retain extra countersteering travel after a collision. With locked
  // rear tires steer into the slide and meter the remaining yaw rate.
  const recovery = hand ? 0.56 : Math.min(0.58, lock + clamp(Math.abs(ahead) - 0.045, 0, 0.28));
  const lockAim = ahead + clamp((yaw - c.r) * 0.11, -0.085, 0.085);
  const limited = clamp(hand ? lockAim : clamp(guided, ahead - limit, ahead + limit), -recovery, recovery);
  c.steer = towards(c.steer, free + (limited - free) * assist, hand ? 3.8 : 1.65 + lock * 3);
}

function controls(c, steer, gas, brake, hand, canReverse) {
  steerRack(c, steer, hand);
  const speed = Math.abs(c.vx);
  // A full stop and a brief hold are required to change direction. Lifting
  // the brake after a stop should never surprise the driver with reverse.
  if (canReverse && !c.rev && brake > 0.5 && gas < 0.1 && speed < 0.16 && !hand) {
    c.reverseHold += DT;
    if (c.reverseHold >= 0.32) c.rev = true;
  } else c.reverseHold = 0;
  if (c.rev && gas > 0.1 && c.vx >= -0.18) c.rev = false;
  let drive = c.rev ? brake : gas;
  let stop = c.rev ? gas : brake;
  if (!canReverse && c.rev) { stop = brake; drive = 0; }
  if (stop > 0.05 || hand || c.damage >= 100) drive = 0;
  c.throttle = towards(c.throttle, clamp(drive, 0, 1), drive > c.throttle ? 6 : 12);
  c.brake = towards(c.brake, clamp(stop, 0, 1), 12);
  c.hand = hand;
}

function drivetrain(c) {
  const speed = Math.abs(c.vx);
  const shaft = speed * shaftRPM;
  let gear = c.rev ? 0 : c.gear === 'R' ? 1 : c.gear;
  c.shift = Math.max(0, c.shift - DT);
  // Torque responds to the pedal immediately. Choose a gear from sustained
  // load so short key presses at cruising speed don't cause repeated kickdowns.
  const lag = c.throttle > c.shiftLoad ? .27 : .62;
  c.shiftLoad += (c.throttle - c.shiftLoad) * (1 - Math.exp(-DT / lag));
  if (gear && !c.shift && !c.air) {
    const rpm = shaft * gears[gear];
    const up = 2550 + 3300 * c.shiftLoad;
    const down = 1050 + 1750 * c.shiftLoad * c.shiftLoad;
    if (gear < 6 && rpm > up && !c.brake) gear++;
    else if (gear > 1 && rpm < down && shaft * gears[gear - 1] < up - 120) gear--;
    if (gear !== c.gear && c.gear !== 'R') c.shift = 0.29;
  }
  c.gear = gear || 'R';
  const coupled = shaft * gears[gear];
  const launch = 800 + 1050 * c.throttle;
  const rpm = c.air ? 800 + c.throttle * 5400 : Math.max(launch, coupled);
  c.rpm += (Math.min(6200, rpm) - c.rpm) * (1 - Math.exp(-DT * (c.shift ? 13 : 20)));
  // Torque converter launch, torque reduction during clutch exchange, and
  // a closed-throttle coast drag coupled to the selected ratio.
  const torque = 367 - 0.000008 * (c.rpm - 3600) ** 2;
  const dip = 1 - 0.63 * Math.sin(Math.PI * c.shift / 0.29);
  const pedal = c.throttle * dip * (1 - c.damage / 230);
  const limiter = c.rev ? -0.78 * Math.max(0, 1 - speed / 9) : clamp((6200 - coupled) / 320, 0, 1);
  const coast = Math.sign(c.vx) * (1 - c.throttle) * clamp((coupled - 850) / 1700, 0, 1) * 33;
  return (torque * pedal * limiter - coast) * gears[gear] * finalDrive * 0.89 / CAR.radius;
}

// Same slush bands and expansion joints as the deck material. Normal load
// matters twice: an unloaded tire has less grip, an overloaded one less per N.
function grip(s, t, loadRatio, left) {
  const slush = clamp((t - 12) / 0.6, 0, 1) + clamp((left + .35 - t) / 0.4, 0, 1);
  const joint = Math.min(Math.abs(Math.abs(s) - PL.anch), Math.abs(Math.abs(s) - PL.tower)) < 0.35;
  return CAR.mu * (1 - 0.4 * slush) * (joint ? 0.88 : 1) * clamp(1.07 - 0.07 * loadRatio, 0.84, 1.04);
}

const deck = { dy: 0, dl: 0 };
export function driveSUV(S, steer, gas, brake, hand, canReverse, emit) {
  const c = S.car, m = CAR.mass;
  controls(c, steer, gas, brake, hand, canReverse);
  const drive = drivetrain(c);
  const cs = Math.cos(c.psi), sn = Math.sin(c.psi);
  const I = quakeIntensity(S.time, S.limitAt);
  const left = leftEdge(S.route);
  let normal = 0, nose = 0, bank = 0, fx = 0, fy = 0, yaw = 0, slip = 0, roadSpeed = 0;
  let frontLoad = 0;

  for (const w of c.wheels) {
    const s = c.s + cs * w.x - sn * w.y;
    const t = c.t + sn * w.x + cs * w.y;
    const surface = roadHeight(S.route, s) + roadDisp(S.route, s, t, S.time, I, deck).dy;
    const roadV = (surface - w.roadY) / DT;
    w.roadY = surface;
    w.roadV = roadV;
    w.s = s; w.t = t;
    roadSpeed += roadV * 0.25;
  }
  // Ride the long vertical waves in a partially deck-relative frame.
  // Following the common acceleration keeps the quake from launching
  // the car repeatedly. The four springs still see pitch, roll and
  // sharp edges (e.g. the one-tick step down at the north tower).
  const heave = Math.abs(roadSpeed) < 8 ? roadSpeed : 0;
  c.vyv += 0.72 * (heave - c.lastDeckV);
  c.lastDeckV = heave;
  for (const w of c.wheels) {
    const roadV = w.roadV;
    const travel = w.roadY - c.y - w.x * c.pitch - w.y * c.roll;
    const speed = roadV - c.vyv - w.x * c.pitchRate - w.y * c.rollRate;
    // Spring, velocity-sensitive damper and progressive bump stop. No tensile
    // contact force, even when the moving road drops away under one axle.
    const spring = w.restLoad + 46000 * travel + 155000 * Math.max(0, travel - 0.092);
    w.travel = clamp(travel, -0.13, 0.13);
    const damper = (speed > 0 ? 4750 : 5450) * clamp(speed, -5, 5);
    w.load = travel < -0.13 ? 0 : clamp(spring + damper, 0, 6 * w.restLoad);
    w.mu = grip(w.s, w.t, w.load / w.restLoad, left);
    normal += w.load;
    if (w.x > 0) frontLoad += w.load;
    nose += w.load * w.x;
    bank += w.load * w.y;
  }
  const [fl, fr, rl, rr] = c.wheels;
  const grade = (fl.roadY + fr.roadY - rl.roadY - rr.roadY) / (2 * L);
  const camber = (fr.roadY + rr.roadY - fl.roadY - rl.roadY) / (4 * CAR.halfTrack);
  const brakeBias = clamp(0.05 + frontLoad / Math.max(1, normal), 0.50, 0.82);

  for (const w of c.wheels) {
    const front = w.x > 0;
    // Ackermann correction makes the inside wheel steer a little further.
    const tangent = Math.tan(c.steer);
    w.angle = front ? Math.atan2(L * tangent, L - w.y * tangent) : 0;
    const co = Math.cos(w.angle), si = Math.sin(w.angle);
    const u = c.vx - w.y * c.r, v = c.vy + w.x * c.r;
    const along = u * co + v * si, across = v * co - u * si;
    const locked = !front && c.hand;
    if (!locked) w.spin += along * DT / CAR.radius;
    if (!w.load) { w.slip = 0; continue; }
    const maxForce = w.mu * Math.min(w.load, 2.5 * w.restLoad);
    const angle = Math.atan2(across, Math.max(1.45, Math.abs(along)));
    const stiffness = (front ? CAR.cf : CAR.cr) * 0.5 * Math.sqrt(w.load / w.restLoad);
    // Split-friction braking: when one side enters the slush, reduce
    // pressure on its opposite partner to limit the pull on the rack.
    const mate = front ? (w === fl ? fr : fl) : (w === rl ? rr : rl);
    const requested = 9200 * c.brake * (front ? brakeBias : 1 - brakeBias);
    const brakeForce = Math.abs(w.mu - mate.mu) > 0.1
      ? Math.min(requested, 0.95 * mate.mu * mate.load, 0.95 * maxForce)
      : requested;
    const rolling = 0.014 * w.load;
    const stopping = Math.min(brakeForce + rolling, Math.abs(along) * m / (4 * DT));
    let tx = drive * (front ? 0.22 : 0.28) - Math.sign(along) * stopping;
    let ty = -maxForce * Math.tanh(stiffness * angle / maxForce);
    if (locked) {
      // Sliding friction opposes the actual velocity of each locked rear tire.
      const friction = 0.78 * maxForce / Math.max(0.45, Math.hypot(along, across));
      tx = -along * friction;
      ty = -across * friction;
    } else {
      // ABS and traction control trim torque to preserve cornering grip.
      const allowance = Math.sqrt(Math.max(0, maxForce ** 2 - ty ** 2));
      tx = clamp(tx, -allowance, allowance);
    }
    const x = co * tx - si * ty;
    const y = si * tx + co * ty;
    fx += x; fy += y; yaw += w.x * y - w.y * x;
    w.slip = locked ? 1 : clamp((Math.abs(angle) - 0.085) * 5, 0, 1);
    slip = Math.max(slip, w.slip);
  }

  c.slip = slip * Math.min(1, Math.hypot(c.vx, c.vy) / 6);
  c.ax += (fx / m - c.ax) * 0.12;
  c.ay += (fy / m - c.ay) * 0.12;
  // Transmit part of the lateral mode to the tires. The camera and road
  // still move with the full deck displacement.
  const sway = 0.4 * 2.027 ** 2 * roadDisp(S.route, c.s, c.t, S.time, I, deck).dl;
  const drag = 0.52 * c.vx * Math.abs(c.vx);
  c.vx += ((fx - drag) / m + sway * sn - grade * normal / m) * DT;
  c.vy += (fy / m + sway * cs - camber * normal / m) * DT;
  c.r += yaw / CAR.Iz * DT;
  // Hill hold keeps an automatic SUV from rolling backwards indefinitely
  // after a stop on the approach. A tire still needs a contact patch.
  if (normal && !c.throttle && Math.abs(c.vx) < 0.02 && Math.abs(c.vy) < 0.2) c.vx = 0;
  c.s += (cs * c.vx - sn * c.vy) * DT;
  c.t += (sn * c.vx + cs * c.vy) * DT;
  const da = c.r * DT, vx = c.vx;
  c.psi += da;
  c.vx = Math.cos(da) * vx + Math.sin(da) * c.vy;
  c.vy = Math.cos(da) * c.vy - Math.sin(da) * vx;
  c.wheelSpin += c.vx * DT / CAR.radius;

  let damage = 0;
  if (!normal && !c.air) { c.air = true; c.airTime = 0; emit(S, 'air'); }
  if (c.air) {
    c.airTime += DT;
    if (normal) {
      const impact = Math.max(0, roadSpeed - c.vyv);
      c.air = false;
      c.maxAir = Math.max(c.maxAir, c.airTime);
      if (c.airTime > 0.04) emit(S, 'land', { k: Math.min(1, impact / 8) });
      if (impact > 6.5) damage = (impact - 6.5) * 3.5;
    }
  }

  c.vyv += (normal / CAR.mass - G) * DT;
  c.y += c.vyv * DT;
  c.pitchRate += (nose + fx * CAR.cgHeight) / CAR.Ipitch * DT;
  c.rollRate += (bank + fy * CAR.cgHeight) / CAR.Iroll * DT;
  // Small-angle chassis approximation. Beyond suspension travel, blend in
  // a critically damped attitude limit instead of simulating full rollovers.
  c.pitchRate = boundRate(c.pitch, c.pitchRate);
  c.rollRate = boundRate(c.roll, c.rollRate);
  c.pitch += c.pitchRate * DT;
  c.roll += c.rollRate * DT;
  return damage;
}

function boundRate(angle, rate) {
  const excess = angle - clamp(angle, -0.095, 0.095);
  if (excess) rate -= (250 * excess + 28 * rate) * DT;
  return clamp(rate, -1.35, 1.35);
}
