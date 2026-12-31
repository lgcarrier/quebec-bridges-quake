// Contact faces in lateral metres. Only physical barriers limit movement.
export const BARRIER_IN = .6;
export const BARRIER_OUT = 13.2;

// Scenic distances are compressed. Stations are metres along a straight
// playable axis, increasing from the departure bank to the destination.
// Each profile is shared by the tires, deck, barriers, signs and shore ties.
function crossing(id, name, english, from, to, road, layout, bank, summit, cuts, opts = {}) {
  const half = opts.half ?? 520, peak = opts.peak ?? 0;
  const narrow = layout !== 'divided' && layout !== 'freeway';
  const leftEdge = opts.leftEdge ?? BARRIER_IN;
  const opposite = opts.opposite ?? [-2.725,-6.375,-10.025];
  const height = s => {
    const f = (s-peak)/(s<peak ? half+peak : half-peak);
    if (Math.abs(f)<=1) return bank+(summit-bank)*(.5+.5*Math.cos(Math.PI*f));
    const k = Math.min(1,(Math.abs(s)-half)/260);
    return bank-Math.min(bank*.52,10)*k*k*(3-2*k);
  };
  return {
    id, name, english, from, to, road, layout, narrow, height, half,
    center:narrow ? 6.9 : 0, width:narrow ? 13.7 : 29.2,
    min:-half-332, max:half+360, start:-half-176, finish:half+104,
    limit:opts.limit ?? 110, cuts, seed:opts.seed ?? 1970,
    lanes:opts.lanes ?? [0,1,2], opposite, leftEdge,
    shared:opposite.some(t=>t>leftEdge && t<BARRIER_OUT),
  };
}

// A cut is [station, first missing lane, last missing lane, length].
// Longitudinal edges divide 4 m panels. Widths snap to the shared mesh.
export const REGIONS = Object.assign(Object.create(null), {
  jc:crossing('jc','Pont Jacques-Cartier','Jacques Cartier Bridge','Longueuil','Montréal','134','reversible',32,53,
    [[-312,2,2,16],[-164,0,1,16],[12,1,2,20],[168,0,0,16],[168,2,2,16],[344,0,1,20],[460,2,2,12]],
    {peak:96,leftEdge:-6.94,opposite:[-1.7,-5.1]}),
  ch:crossing('ch','Pont Samuel-De Champlain','Samuel De Champlain Bridge','Brossard','Montréal','A-15','freeway',30,50,
    [[-296,0,1,16],[-120,1,2,16],[52,0,0,12],[52,2,2,12],[196,0,1,16],[364,1,2,16],[468,0,0,16]],
    {peak:-120}),
  vi:crossing('vi','Pont Victoria','Victoria Bridge','Saint-Lambert','Montréal','112','single',13,19,
    [[-256,1,1,16],[-84,2,2,20],[72,0,1,16],[220,2,2,16],[336,1,1,20],[452,2,2,12]],
    {lanes:[1,2],opposite:[-15.3]}),
  hm:crossing('hm','Pont Honoré-Mercier','Honoré Mercier Bridge','Kahnawà:ke','LaSalle','138','twin',22,36,
    [[-288,2,2,20],[-100,0,1,16],[40,2,2,16],[156,1,1,20],[328,2,2,16],[432,1,1,16]],
    {peak:-160,lanes:[1,2],opposite:[-12.975,-16.625]}),
  lt:crossing('lt','Pont Laviolette','Laviolette Bridge','Bécancour','Trois-Rivières','A-55','divided',29,55,
    [[-316,1,2,16],[-172,0,0,20],[-12,1,2,20],[152,0,0,16],[280,1,1,20],[432,0,0,20]],
    {lanes:[0,1],opposite:[-2.725,-6.375]}),
  cf:crossing('cf','Pont de la Confédération','Confederation Bridge','Cap-Jourimain','Borden-Carleton','16 / 1','coast',12,54,
    [[-1184,2,2,20],[-864,1,1,20],[-524,2,2,20],[-156,0,1,16],[128,2,2,24],[516,1,1,20],[884,2,2,20],[1228,1,1,16]],
    {half:1400,limit:242,lanes:[1,2],opposite:[2.725]}),
});

export const area = id => !REGIONS[id] ? 'qc' : id==='lt' || id==='cf' ? id : 'mtl';
export const narrowRoad = route => route==='qb' || !!REGIONS[route]?.narrow;
export const leftEdge = route => REGIONS[route]?.leftEdge ?? BARRIER_IN;
export const twoWay = route => route==='qb' || !!REGIONS[route]?.shared;
export function laneSymbol(route,lane) {
  if(route==='qb') return ['↓','↕','↑'][lane];
  if(route==='cf' && lane===0) return '↓';
  const spec=REGIONS[route];
  return spec && !spec.lanes.includes(lane) ? '–' : '↑';
}

// Left to right, split at the paint. Jacques-Cartier has two extra lanes
// west of the three panel columns addressed by the local damage mask.
export const deckIndicators = Object.fromEntries(['pl','qb',...Object.keys(REGIONS)].map(route=>{
  const slots=[4.55,8.2,Infinity].map((right,i)=>({right,bit:1<<i,glyph:laneSymbol(route,i)}));
  if(route==='jc') slots.unshift({right:-3.4,bit:0,glyph:'↓'}, {right:.315,bit:0,glyph:'↓'});
  return [route,slots];
}));

export const regionCuts = spec => spec.cuts.map(([s,first,last,length])=>({
  s0:s,s1:s+length,t0:[0,4.5,8.35][first],t1:[4.5,7.9,14.6][last],trig:'near',d:152
}));

// Supply enough opposing vehicles for the full crossing. Traffic on a
// separate structure stays on that structure, even while avoiding a stop.
export function regionTraffic(spec, random, types, colors, lanes) {
  const cars=[];
  function spawn(dir, lane, s, speed, type) {
    const t=dir===1 ? lanes[lane] : spec.opposite[lane];
    const body=types[type];
    cars.push({id:cars.length,type,paint:colors[Math.floor(random()*colors.length)],
      hl:body.len/2,hw:body.wid/2,heavy:body.mass>6000,
      lane,dir,t,s,laneT:t,psi:0,lat:0,acc:0,mergeAfter:0,v:speed,v0:speed,mode:'drive',
      timer:0,brake:0,hazard:0,crashed:false,plan:.58+random()*.39,react:.35+random()*1.25});
  }
  const fleet=['sedan','van','suv','pickup','bus','hatch','suv','sedan','semi'];
  const pick=()=>fleet[Math.floor(random()*(spec.id==='vi'?4:fleet.length))];
  for(let i=0;i<spec.opposite.length;i++) {
    for(let s=spec.min+random()*64;s<spec.max+spec.limit*17;s+=73+random()*56)
      spawn(-1,i,s,12+random()*4,pick());
  }
  for (const lane of spec.lanes) {
    if ((spec.id==='vi'||spec.id==='cf') && lane===2) continue; // refuge shoulder
    for (let s=spec.start-126+random()*15;s<spec.max;s+=95+random()*56) {
      if (Math.abs(s-spec.start)>64) spawn(1,lane,s,13+random()*2,pick());
    }
    spawn(1,lane,spec.start+(lane===1?30:17+lane*12),13.2,lane===1?'suv':'sedan');
    spawn(1,lane,spec.start-24-lane*4,13.2,lane===1?'hatch':'pickup');
  }
  return cars;
}
