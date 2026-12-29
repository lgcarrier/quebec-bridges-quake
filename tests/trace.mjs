import { createSim, stepSim } from '../src/sim/sim.js';
import { createBot, botInput } from '../src/sim/bot.js';
const S = createSim({ seed: +(process.argv[2] || 1) }); const bot = createBot(process.argv[3] || 'win');
while (S.time < 130 && S.phase !== 'won' && S.phase !== 'lost') {
  const inp = botInput(bot, S); stepSim(S, inp);
  for (const e of S.events) if (e.type === 'hit' || e.type === 'stuck' || e.type === 'lose' || e.type === 'win') {
    const c = S.car; console.log(e.type, e.kind || '', (e.amt||0).toFixed(1), 't', S.time.toFixed(2), 'car', c.s.toFixed(1), c.t.toFixed(2), 'v', c.vx.toFixed(1), 'tgt', bot.target, 'id', e.id ?? '');
    if (e.id !== undefined && e.kind === 'car') { const a = S.ai[e.id]; console.log('   ai', a.type, a.s.toFixed(1), a.t.toFixed(2), a.v.toFixed(1), a.mode, 'laneT', a.laneT); }
  }
}