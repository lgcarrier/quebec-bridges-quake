import { createSim, stepSim, clearAhead, TYPES } from '../src/sim/sim.js';
import { createBot, botInput } from '../src/sim/bot.js';
const S = createSim({ seed: +(process.argv[3] || 1970) }); const bot = createBot(process.argv[4] || 'win');
const until = +(process.argv[2] || 60);
while (S.time < until && S.phase !== 'won' && S.phase !== 'lost') stepSim(S, botInput(bot, S));
const c = S.car; console.log('t', S.time.toFixed(1), 'car s', c.s.toFixed(1), 't', c.t.toFixed(2), 'vx', c.vx.toFixed(2), 'psi', c.psi.toFixed(3), 'target', bot.target, 'phase', S.phase);
for (const tc of [2.3, 2.725, 4.55, 6.375, 8.2, 10.025, 11.6]) console.log('  line', tc, clearAhead(S, tc, 1.2, 170));
for (const a of S.ai) if (a.dir > 0 && a.s > c.s - 30 && a.s < c.s + 120) console.log('  ai', a.id, a.type, 's', a.s.toFixed(1), 't', a.t.toFixed(2), 'v', a.v.toFixed(1), a.mode, a.crashed);
