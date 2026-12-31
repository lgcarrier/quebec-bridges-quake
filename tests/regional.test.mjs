// Every route must connect two populated banks, support the SUV on the
// approach and offer a clean escape using just on/off steering and pedals.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { REGIONS, deckIndicators, laneSymbol, regionCuts, twoWay } from '../src/sim/regions.js';
import { regionFloor } from '../src/sim/regionFloor.js';
import { clearAhead, cloneSim, createSim, stepSim } from '../src/sim/sim.js';
import { createBot, botInput } from '../src/sim/bot.js';
import { DT, LANES_N } from '../src/sim/constants.js';
import { regionalRelief } from '../src/render/regionalShores.js';

const data = name => inflateSync(readFileSync(new URL('../public/data/regional-'+name+'.bin',import.meta.url)));

function checkOpposingLanes(start) {
  const id=start.route, {opposite}=REGIONS[id];
  const shared=id==='jc'||id==='cf';
  assert.equal(twoWay(id),shared);
  const slots=deckIndicators[id];
  assert.equal(slots.filter(l=>l.glyph==='↓').length,shared ? opposite.length : 0);
  assert.deepEqual(slots.slice(-3).map(l=>l.bit),[1,2,4]);

  // Remove traffic for one sweep to the physical wall, including the far
  // lane on Jacques-Cartier. Painted lines must neither scrape nor lose grip.
  const sweep=cloneSim(start);
  sweep.ai=[];
  while(sweep.time<start.time+4 && !sweep.stats.hits) {
    stepSim(sweep,{steer:-1,throttle:1});
    if(sweep.car.t<0) assert(sweep.car.wheels.every(w=>w.mu>.8),'slush inside a traffic lane');
  }
  assert(sweep.events.some(e=>e.kind==='barrier'),id+' missing left barrier');
  for(const t of opposite) {
    assert.equal(sweep.car.t<t,shared,id+' access to lane at '+t);
    if(shared) assert.equal(slots.find(l=>t<l.right).glyph,'↓');
  }
  if(!shared) return;

  // Replay with the normal fleet. Duck into the first opposing lane and
  // return, then repeat without returning and meet the approaching car.
  const turn=id==='jc' ? 2 : .9;
  const pass=cloneSim(start), crash=cloneSim(start);
  const [,kind,lead]=clearAhead(start,opposite[0],1.1);
  assert.equal(kind,'car');
  assert(lead<0);
  let closest=Infinity;
  for(let i=0;i<5/DT;i++) {
    const t=i*DT;
    stepSim(pass,{steer:t<turn ? -1 : t<2 ? 0 : t<2+turn ? 1 : 0,throttle:1});
    closest=Math.min(closest,pass.car.t);
    if(!crash.stats.hits) stepSim(crash,{steer:t<turn ? -1 : 0,throttle:1});
  }
  assert(Math.abs(closest-opposite[0])<.4 && pass.car.t>4.55,id+' outward and return steering');
  assert.equal(pass.car.damage,0);
  assert(crash.events.some(e=>e.kind==='car' && crash.ai[e.id].dir<0),id+' opposing collision');
  assert(crash.car.damage>0);
}

assert.deepEqual(Object.keys(REGIONS).sort(),['cf','ch','hm','jc','lt','vi']);
assert(JSON.parse(data('skyline')).buildings.length>100);
for(const spec of Object.values(REGIONS)){
  const {id,half,start,finish,min,max}=spec;
  assert(min<start && start < -half && finish>half && max>finish);
  const {roads,buildings}=JSON.parse(data(id));
  for (const sign of [-1,1]){
    assert(roads.some(path=>path[2]*sign>4000),id+' missing road network');
    assert(buildings.some(path=>path[2]*sign>4000),id+' missing shore structures');
  }
  const bytes=data(id+'-height');
  assert.equal(bytes.length,257**2*4);
  const hf=regionalRelief(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),spec);
  const pavement=twoWay(id) ? new Set([...LANES_N,...spec.opposite]) : LANES_N;
  for(let s=min;s<=max;s++) {
    for(const x of pavement) {
      const floor=regionFloor(spec,s,x);
      assert(floor>=0 && floor<spec.height(s),id+' solid support at '+s);
      assert(hf.sample(x,s)<spec.height(s),id+' terrain clips the road at '+s);
    }
  }
  for(const cut of regionCuts(spec)){
    assert(cut.s0>-half && cut.s1<half && cut.s0%4===0 && cut.s1%4===0);
    assert(spec.lanes.some(lane=>LANES_N[lane]<cut.t0 || LANES_N[lane]>cut.t1));
  }
  for(const lane of spec.lanes) assert.equal(laneSymbol(id,lane),'↑');
  for(const mode of ['keys','idle']){
    const S=createSim({route:id}),bot=createBot(mode);
    assert.equal(S.car.s,start);
    assert(S.ai.every(a=>a.dir<0 ? spec.opposite.includes(a.t) : spec.lanes.includes(a.lane)));
    while(S.phase!=='won' && S.phase!=='lost' && S.time<S.limitAt+5){
      const {steer=0,throttle=0,brake=0}=botInput(bot,S);
      assert([-1,0,1].includes(steer) && [0,1].includes(throttle) && [0,1].includes(brake));
      stepSim(S,{steer,throttle,brake});
      assert(Number.isFinite(S.car.y));
      if(mode==='keys' && S.events.some(e=>e.type==='handoff')) checkOpposingLanes(S);
    }
    console.log(id,mode,S.phase,S.reason,S.time.toFixed(2),S.car.damage);
    if(mode==='keys'){
      assert.equal(S.phase,'won');
      assert.equal(S.car.damage,0);
      assert(S.gaps.every(g=>g.open>g.warn && g.warn>0));
    }else{
      assert.equal(S.phase,'lost');
      assert.equal(S.reason,'collapse');
    }
  }
}
