import { createSim, stepSim, clearAhead } from '../src/sim/sim.js';
import { createBot, botInput } from '../src/sim/bot.js';
const S = createSim({ seed: +(process.env.SEED||1970) }); const bot = createBot('win');
const [a, b, every] = [+(process.argv[2]), +(process.argv[3]), +(process.argv[4] || 0.5)];
let next = a;
while (S.time < b) {
  const inp = botInput(bot, S); stepSim(S, inp);
  const c = S.car;
  if (S.time >= next) { next += every;
    const near = S.ai.filter(x => x.dir > 0 && Math.abs(x.s - c.s) < 40).map(x => x.id + ':' + x.type[0] + '(' + (x.s - c.s).toFixed(0) + ',' + x.t.toFixed(1) + ',' + x.v.toFixed(0) + (x.crashed ? 'X' : '') + ')').join(' ');
    console.log(S.time.toFixed(1), 's', c.s.toFixed(1), 't', c.t.toFixed(2), 'psi', c.psi.toFixed(2), 'v', c.vx.toFixed(1), 'tgt', bot.target, 'in', inp.steer.toFixed(1), inp.throttle.toFixed(1), inp.brake.toFixed(1), '|', near);
  }
}