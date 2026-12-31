import { REGIONS } from './src/sim/regions.js';
import { defineConfig } from 'vite';
import { createSim, stepSim } from './src/sim/sim.js';

// Compile the starting grids from the actual drive to the handoff.
// Replays still run the complete intro. Normal starts clone the snapshots
// immediately, even on a phone. No hidden fast-forward after pressing Play.
function startingGrids() {
  const id = 'virtual:starting-grids';
  let cached;
  return {
    name: 'starting-grids',
    resolveId(source) { if (source === id) return '\0' + id; },
    load(source) {
      if (source !== '\0' + id) return;
      if (cached) return cached;
      const grids = {};
      for (const route of ['pl','qb',...Object.keys(REGIONS)]) {
        const state = createSim({route});
        while (state.autopilot) stepSim(state,{});
        state.events = [];
        grids[route] = state;
      }
      cached = 'export default ' + JSON.stringify(grids);
      return cached;
    },
  };
}

export default defineConfig({ base: './', plugins:[startingGrids()], build: { target: 'es2022', chunkSizeWarningLimit: 2000 } });
