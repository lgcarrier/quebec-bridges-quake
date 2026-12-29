// Scripted drivers used by the attract demo and automated tests.
// 'win' plans a line through the hazards, 'lose' drives the shoulder without looking,
// 'wreck' rams the outer barrier, 'idle' never touches the controls.
import { LANES_N } from './constants.js';
import { clearAhead as clearAhead0 } from './sim.js';
const LINES = [2.4, 6.375, 10.025, 11.7];
export function createBot(mode = 'win') { return { mode, target: LANES_N[1], hold: 0, rev: 0, stall: 0 }; }
export function botInput(bot, S) {
  const clearAhead = (S_, t, hw, hz) => clearAhead0(S_, t, hw, hz, true, bot.mode !== 'lose');
  const c = S.car;
  const out = { steer: 0, throttle: 0, brake: 0, hand: false };
  if (S.phase !== 'control' || bot.mode === 'idle') return out;
  let target = bot.target, vT = 22;
  const planning = bot.mode === 'win';
  if (bot.mode === 'wreck') { // rams whatever is ahead, backs up, rams again
    target = LANES_N[1]; vT = 32;
    if (bot.rev > 0) { bot.rev -= 1 / 120; return { steer: 0, throttle: 0, brake: 1, hand: false }; }
    if (Math.abs(c.vx) < 0.5) { bot.stall += 1 / 120; if (bot.stall > 0.5) { bot.rev = 2.5; bot.stall = 0; } } else bot.stall = 0;
  }
  else if (!planning) { target = 12.0; vT = 15; } // 'lose': hugs the shoulder, blind to the broken deck ahead
  else {
    bot.hold -= 1 / 120;
    if (bot.rev > 0) { bot.rev -= 1 / 120; return { steer: Math.max(-1, Math.min(1, c.psi * 3 - (bot.target - c.t) * 0.12)), throttle: 0, brake: 1, hand: false }; }
    let best = null;
    for (const tc of LINES) {
      let [d, kind, lead] = clearAhead(S, tc, 1.2, 170);
      if (kind === 'cable') d = Math.min(170, d + 45); // a fallen cable can be crossed slowly
      if (kind === 'car') d = Math.min(170, d + lead * 2.5);
      let sweep = 1e9; const n = 4;
      for (let i = 1; i <= n; i++) { const q = clearAhead(S, c.t + (tc - c.t) * i / n, 1.05, 170); sweep = Math.min(sweep, q[0] + (q[1] === 'car' ? q[2] * 2 : 0)); }
      const reach = Math.abs(tc - c.t) * (1.6 + Math.abs(c.vx) * 0.2) + 3;
      const ok = sweep > reach;
      const score = (ok ? Math.min(d, 170) : Math.min(d, sweep) * 0.4) - Math.abs(tc - c.t) * 1.8 + (Math.abs(tc - bot.target) < 0.01 ? 8 : 0);
      if (!best || score > best.score) best = { tc, score, d };
    }
    const curD = clearAhead(S, bot.target, 1.2, 170)[0];
    if (bot.hold <= 0 || (curD < 6 && bot.hold < 1.5)) { if (Math.abs(best.tc - bot.target) > 0.01) bot.hold = 0.6; bot.target = best.tc; }
    target = bot.target;
    const here = clearAhead(S, c.t, 1.15, 170), there = clearAhead(S, target, 1.15, 170);
    const pick = Math.abs(target - c.t) > 0.8 && here[0] + 6 < there[0] ? [here[0] + 6, here[1], here[2]] : there;
    const [dm, kind, lead] = pick;
    const stopAt = kind === 'cable' ? -6 : (kind === 'car' ? 7 : 9);
    vT = Math.min(23.5, lead + Math.sqrt(2 * 5.0 * Math.max(0, dm - stopAt)));
    if (kind === 'cable' && dm < 30) vT = Math.max(vT, 6.5);
    if (Math.abs(target - c.t) > 0.4 && here[0] > 2.0) vT = Math.max(vT, Math.min(4, here[0] * 0.8));
    // recovery: boxed in at a standstill -> back up a little
    if (bot.rev > 0) { bot.rev -= 1 / 120; return { steer: Math.max(-1, Math.min(1, c.psi * 3 - (bot.target - c.t) * 0.12)), throttle: 0, brake: 1, hand: false }; }
    const hereD = clearAhead(S, c.t, 1.1, 60)[0];
    if (Math.abs(c.vx) < 2.5 && hereD < 9) {
      bot.stall += 1 / 120;
      if (bot.stall > 0.7) {
        let far = null; for (const tc of LINES) { const d = clearAhead(S, tc, 1.2, 170)[0]; if (!far || d > far.d + 1) far = { tc, d }; }
        bot.target = far.tc; bot.rev = 1.0 + Math.abs(far.tc - c.t) * 0.3 + Math.abs(c.psi) * 1.5; bot.hold = bot.rev + 3;
        bot.stall = 0;
      }
    } else bot.stall = 0;
  }
  const lim = 0.22 + 0.35 * (1 - Math.min(1, Math.abs(c.vx) / 8));
  const psiD = Math.max(-lim, Math.min(lim, (target - c.t) * (Math.abs(c.vx) < 6 ? 0.35 : 0.1)));
  out.steer = Math.max(-1, Math.min(1, (psiD - c.psi) * 4.2 - c.r * 0.55));
  const v = c.vx;
  if (v < vT) out.throttle = Math.min(1, (vT - v) * 0.4 + 0.15); else out.brake = Math.min(1, (v - vT) * 0.3);
  return out;
}
