// Small sites visible below the skyline. Positions in metres east/north.
// Aquarium pavilions are scenic massing around OSM points of interest,
// not a rectangular extrusion of the entire park perimeter.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bridgeFrame } from './frame.js';

function ring(x,y,w,d,angle,n=4) {
  const c=Math.cos(angle),s=Math.sin(angle);
  return Array.from({length:n},(_,k)=>{
    const t=k*2*Math.PI/n;
    const a=w*.5*(n===4 ? [-1,1,1,-1][k] : Math.cos(t));
    const b=d*.5*(n===4 ? [-1,-1,1,1][k] : Math.sin(t));
    return [x+c*a-s*b,y+s*a+c*b];
  });
}

export function shoreBuildings(list,hf) {
  const limestone=[.46,.43,.35], silver=[.49,.55,.59], glass=[.13,.26,.36], charcoal=[.15,.18,.21];
  function volume(pts,base,h,style,color,bottom=0){
    list.push({pts,base,h,style,color,bottom,detail:false});
  }
  for(const b of list) {
    const [x,y]=b.pts[0];
    if(x> -165 && x<110 && y>570 && y<870 && b.h<10) {
      b.style=y>800?'metal': y>630?'office':'concrete';
      b.color=y>800?silver:limestone;
    }
    if(x> -145 && x< -40 && y> -642 && y< -565 && b.pts.length===6){
      b.style='industrial';
      b.color=[.42,.32,.24];
    }
  }
  // Pavillon des eaux douces et salées. The crescent faces the river.
  const arc=(r,a)=>[-33+r*Math.cos(a),644+r*Math.sin(a)];
  const sector=(a,b,r,d)=>[
    ...Array.from({length:17},(_,i)=>arc(r,a+(b-a)*i/16)),
    ...Array.from({length:17},(_,i)=>arc(d,b+(a-b)*i/16)),
  ];
  volume(sector(2.48,6.17,26,10),44,12,'concrete',limestone);
  volume(sector(2.48,6.17,25.6,10),44,14.9,'glass',glass,12);
  volume(sector(2.47,6.18,26.4,9.8),44,15.45,'metal',silver,14.9);
  volume(sector(2.51,4.16,24.5,13),44,18.25,'metal',charcoal,15.44);
  volume(ring(-34,647,28,28,0,22),44,16,'metal',silver);
  volume(ring(-34,647,14,14,0,16),44,20,'glass',glass,16);
  volume(ring(-16,658,32,21,.48),44,17.3,'office',limestone);
  volume(ring(-9,663,12,6,.48),44,19.6,'metal',charcoal,17.3);
  // Pavillon des profondeurs, service wings and tiered outdoor pools.
  volume(ring(-73,732,26,21,-.42),52,9.1,'metal',limestone);
  volume(ring(-78,746,23,15,.12),52,10,'glass',glass);
  volume(ring(-72,736,14,13,0,10),52,12,'metal',silver,9);
  volume(ring(54,738,18,38,.61),44,12,'industrial',silver);
  volume(ring(43,724,24,14,.61),44,10,'concrete',limestone);
  for (const [x,y,w,d,r] of [[-26,711,42,17,.4],[4,724,31,19,.2],[24,732,17,22,.77],[12,632,17,13,.65]]){
    const base=hf.sample(x,y)-5;
    volume(ring(x,y,w+2,d+2,r,15),base,6.6,'concrete',limestone);
    volume(ring(x,y,w,d,r,15),base,6.7,'metal',glass,6.6);
    list.at(-1).roof=[.22,.45,.52];
  }
  // Maintenance buildings between the South Shore approaches.
  for (const [x,y,w,d,r] of [[157,-577,10,6,.2],[161,-586,13,9,.2],[158,-399,16,9,.42],[91,-544,32,7,1.94]]){
    volume(ring(x,y,w,d,r),hf.sample(x,y)-2,6.5,'metal',silver);
  }
}

// Low-poly parked vehicles in the Marie-Victorin service lot. One static
// mesh, no participation in simulation, collisions, lights or shadow draws.
export function serviceLot(group,world) {
  const frame=bridgeFrame(world.pl.c,world.pl.u), parts=[];
  const paint=[0x676966,0x802d28,0xcdd0cd,0x455572,0xc7c9cb,0x242938,0x2f3842,0x536365];
  function box(x,h,s,w,d,y,tint) {
    const b=new THREE.BoxGeometry(w,y,d).translate(x,h+y*.5,-s);
    const colors=new Float32Array(3*b.attributes.position.count),color=new THREE.Color(tint);
    for(let i=0;i<colors.length;i+=3)color.toArray(colors,i);
    b.setAttribute('color',new THREE.BufferAttribute(colors,3));
    parts.push(b);
  }
  let state=1079;
  const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  for(const t of [75.5,86.5,93.5,104.5]) for(let i=0;i<15;i++){
    if(random()>.72)continue;
    const s=-677+2.8*(i-7)+random()*.18,x=t+random()*.39-.2;
    const color=paint[Math.floor(random()*paint.length)],side=random()>.5?1:-1;
    const car=2.65+random()*.65;
    box(x,36.69,s,4.35,1.88,.29,0x29292b);
    box(x,36.98,s,4.58,1.88,.65,color);
    box(x+.23*side,37.63,s,car,1.71,.52,0x283c49);
    box(x+.27*side,38.15,s,car-.25,1.71,.12,random()<.46?0xbfc6cc:color);
    box(x+2.296*side,37.25,s,.04,1.73,.18,0x9e2725);
  }
  const cars=new THREE.Mesh(mergeGeometries(parts),new THREE.MeshStandardMaterial({vertexColors:true,roughness:.54}));
  cars.name='Marie-Victorin';
  frame.add(cars);group.add(frame);
}
