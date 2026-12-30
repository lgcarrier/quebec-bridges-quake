// A two-way road. Lane 0 carries southbound traffic. The reversible centre
// lane is open northbound at the start; oncoming drivers can borrow it when
// avoiding a failed outer panel. Keep the two approaches physically connected.
import { LANES_N, QB_ROAD } from './constants.js';

export function quebecGaps() {
  return [
    [-224,-204,4.5,7.9],    // the passing lane peels away
    [-72,-52,8.35,14.6],    // move toward the train
    [92,112,0,7.9],         // opposing drivers veer across the centre
    [264,288,8.35,14.6],
    [384,404,4.5,7.9],
  ].map(([s0,s1,t0,t1])=>({ s0,s1,t0,t1, trig:'near', d:136 }));
}

export function quebecTraffic(random, types, colors) {
  const cars=[];
  const add = (lane,s,v,type,plan) => {
    const dir = lane===0 ? -1 : 1, t=LANES_N[lane];
    const spec=types[type];
    cars.push({ id:cars.length, type, paint:colors[Math.floor(random()*colors.length)],
      hl:spec.len/2,hw:spec.wid/2,heavy:spec.mass>6000,
      lane,dir,t,s,laneT:t,psi:0,lat:0,acc:0,mergeAfter:0,v,v0:v,mode:'drive',
      timer:0,brake:0,hazard:0,crashed:false,plan,react:.36+random()*.65 });
  };
  const carsIn = ['sedan','pickup','suv','van','sedan','bus','hatch','semi','sedan','suv'];
  for(let i=0,s=-604;s<1960;i++,s+=67+random()*51) {
    add(0,s,14+random()*3,carsIn[i%carsIn.length],.6+random()*.3);
  }
  for(let i=0,s=QB_ROAD.start-175;s<600;i++,s+=92+random()*34) {
    if (Math.abs(s-QB_ROAD.start)>65) add(2,s,13.2,carsIn[(i+1)%carsIn.length],.62+random()*.26);
  }
  for(let i=0,s=QB_ROAD.start-153;s<620;i++,s+=105+random()*60) {
    if (Math.abs(s-QB_ROAD.start)>24) add(1,s,14.7,['sedan','suv','hatch','van'][i%4],.73+random()*.22);
  }
  add(2,QB_ROAD.start+35,13.2,'suv',.85);
  add(2,QB_ROAD.start-26,13.2,'sedan',.72);
  return cars;
}
