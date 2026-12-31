// Northumberland Strait. Keep a full-size navigation bay and shorten the
// repetition of the 250 m offshore spans between the approach viaducts.
import { DoubleSide } from 'three';
import { T_QUAKE } from '../sim/constants.js';
import { navigation, straitPiers as piers } from '../sim/regionFloor.js';
import { forms, concrete, metal, luminous } from './concreteForms.js';

const both=[-1,1];
const motion={qb:true,panel:true,upright:true};

// A constant-depth drop-in section sits between two cantilevers. The
// haunches deepen over each shaft and become shallower on the approaches.
function section(height,a,b,s) {
  const k=Math.abs(2*(s-a)/(b-a)-1);
  const depth=Math.min(height(s)*.44,4.5+9.5*Math.max(0,(k-.225)/.775)**1.65);
  return depth;
}
// Fixed brash rides up the windward face of each ice cone. Keep the
// outlying edge irregular and leave leads for the drifting floes.
function iceRidge(batch,x,s,scale) {
  let seed=(s+1671)*381;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let i=0;i<48;i++) {
    const a=1.42+3.61*rand();
    const r=(9.76+6*rand()**3)*scale;
    const cx=x+r*Math.cos(a), cs=s+r*Math.sin(a);
    const size=scale*(.75+2.28*rand());
    const h=scale*(.19+rand()*.72+Math.max(0,1-r/15)*.74);
    const phase=rand()*6.28;
    const edge=Array.from({length:6},(_,j)=>{
      const b=phase+(j+.35*rand())*Math.PI/3;
      return [cx+size*Math.cos(b),h*(.38+.55*rand()),cs+.69*size*Math.sin(b)];
    });
    for(let j=0;j<6;j++) {
      const l=edge[j], u=edge[(j+1)%6];
      batch.face([l,u,[cx,h,cs]],rand()>.35?0xf1f5f6:0xd5e1e2);
      batch.face([l,[l[0],-.11,l[2]],[u[0],-.11,u[2]],u],0x82a4b5);
    }
  }
}
function straitPiers(parent,tex,{center:x,height}) {
  const stone=forms(), fittings=forms(), lights=forms();
  for (const s of piers) {
    const y=height(s), top=y-Math.min(14,y*.44);
    const scale=Math.min(1,top/12);
    const base=scale*6, r=4.18*scale;
    // The ice cone has a darker abrasion band at the tidal waterline.
    const ring=(y0,y1,r0,r1,color,n=24)=>stone.rod(
      [x,y0,s],[x,y1,s],r0*scale,color,n,r1*scale,false);
    ring(-4,.32,11.5,9.5,0x878481);
    ring(.32,1.5*scale,9.5,8.3,0x969593);
    ring(1.5*scale,base,8.3,4.6,0xd7d7d4);
    ring(base,base+.15,4.6,4.4,0xfafafa);
    ring(base+.15,base+.24,4.4,3.6,0xd7d7d4);
    iceRidge(fittings,x,s,scale);
    for(let a=base;a<top-1;a+=4) {
      const b=Math.min(top-1,a+4);
      const tint=b>top-2?0xbdbbb5:a===base?0xc5c3bf:0xe4dfd8;
      if(b-a>.056)ring(a,b-.05,4.18,4.18,tint,8);
      ring(b-a>.056?b-.05:a,b,4.18,4.18,0x989590,8);
    }
    stone.rod([x,top-1,s],[x,top+.08,s],r,0xc5c1bb,8,r*1.1);
    if (!navigation.includes(s)) continue;
    for (const side of both) {
      // Service galleries on the flanks of the two channel piers.
      const edge=x+side*5.7;
      fittings.beam(edge,y-1.7,s,3.3,.22,7.5,0x68747b);
      for (const dz of [-3.6,-1.8,0,1.8,3.6])
        fittings.beam(edge+side*1.55,y-1.05,s+dz,.068,1.15,.065,0xb9c4c9);
      for (const rise of [-.51,-1])
        fittings.beam(edge+side*1.55,y+rise,s,.062,.065,7.5,0xc1d0d9);
      for (const ds of both) fittings.rod([x+side*3.6,y-4.9,s+3.2*ds],
        [edge+side*1.55,y-1.8,s+3.2*ds],.16,0x798188);
      const red=(s===navigation[0])===(side>0);
      const marker=edge+side*.52;
      fittings.beam(marker,y-3.3,s,.24,3.38,2.5,0xe8e8d7);
      for(const h of [-4.4,-3.3,-2.2])
        fittings.beam(marker+side*.13,y+h,s,.04,.54,2.46,red ? 0xe34325:0x037c55);
      lights.beam(marker+side*.1,y-5.3,s,.48,.54,.63,red ? [16,.17,.05]:[.12,9,1.7]);
    }
  }
  stone.finish(parent,'Détroit · fûts octogonaux et cônes brise-glace',concrete(tex));
  fittings.finish(parent,'Détroit · coursives et marques de jour',metal());
  lights.finish(parent,'Détroit · feux du chenal',luminous());
}
function caissons(parent,tex,{height,center:x,half}) {
  const stops=[-half,...piers,half];
  // Split the trapezoidal box into inclined webs and a soffit. A fracture
  // frees only the web beside the missing lane and exposes the hollow core.
  for(let i=1;i<stops.length;i+=4) {
    const box=forms();
    for(let j=i;j<=Math.min(i+3,stops.length-1);j++) {
      const a=stops[j-1],b=stops[j];
      for(let s=a;s<b;s+=4) {
        const depth=u=>section(height,a,b,u);
        const panel=(t,cut,tone)=>{
          box.bind(s+2,t,height);
          box.loft(cut(s),cut(s+4),tone);
        };
        for (const side of both) {
          const t=side<0?2.725:10.025;
          const cut=(u,points)=>{
            const p=points.map(([dx,dy])=>[x+side*dx,height(u)+dy,u]);
            return side<0 ? p.reverse():p;
          };
          const tone=0xdad7d2+0x010101*Math.round(Math.sin(s*1.234)*3);
          panel(t,u=>cut(u,[[2.75,-depth(u)],[3.25,-depth(u)],
            [4.68,-.42],[4.15,-.42]]),tone);
          panel(side<0?1.15:13.17,u=>cut(u,[[4.44,-1.19],[6.8,-.81],
            [6.8,-.38],[4.42,-.38]]),0xf8f9fc);
          // Recessed drip and a shadow line under the overhanging flange.
          // Use the web profile to prevent flicker over the curved haunch.
          const point=(u,d)=>[x+side*(4.703-1.43*(d-.42)/(depth(u)-.42)),height(u)-d,u];
          const shade=[point(s,1.12),point(s,1.63),point(s+4,1.63),point(s+4,1.12)];
          box.bind(s+2,t,height);
          box.face(side<0 ? shade.reverse():shade,0x8a8986);
          if(s%12===0) {
            const joint=[point(s,1.63),point(s,depth(s)-.05),point(s+.067,depth(s+.067)-.05),point(s+.067,1.63)];
            box.face(side<0 ? joint.reverse():joint,0xa6a49e);
          }
        }
        panel(6.375,u=>{
          const y=height(u)-depth(u);
          return [[x-2.84,y,u],[x+2.84,y,u],[x+2.84,y+.52,u],[x-2.84,y+.52,u]];
        },0xb5b3af);
      }
    }
    box.finish(parent,'Détroit · voussoirs '+i,concrete(tex),motion);
  }
}

// Signs of wind on a long exposed crossing. Each sleeve is a tapered,
// open fabric tube. The support ring is fixed and the tail follows a gust.
function instruments(parent,{height,half}) {
  const steel=forms(), fabric=forms(), lights=forms(), flash=forms();
  const sleeves=[];
  const zinc=0x8e999d, dark=0x272d31, white=0xf3f5ed;
  for(let s=-half+302;s<half;s+=748) {
    const h=height(s);
    steel.bind(s,1.15,height);
    const x=-.19;
    // Fire cabinet, recessed alarm and snow cap on the north side.
    steel.beam(x,.17+h,s,.6,.34,1.38,zinc);
    steel.beam(x,1.27+h,s,.55,2.04,.90,0xe14c21);
    steel.beam(x,1.69+h,s,.57,.69,.66,white);
    steel.beam(x+.01,1.69+h,s,.57,.54,.51,dark);
    steel.beam(x+.03,1.78+h,s,.565,.2,.38,0xf1ce81);
    steel.beam(x+.04,1.52+h,s,.56,.1,.13,0xe63321);
    steel.beam(x,2.31+h,s,.68,.10,1.06,white);
    // Roadside equipment shares the parapet's release panel.
    const at=s+68, y=height(at), t=13.61;
    for(const batch of [steel,fabric,lights,flash]) batch.bind(at,13.17,height);
    steel.beam(t,y+.45,at,.39,.9,.66,zinc);
    steel.rod([t,y+.9,at],[t,y+7.6,at],.14,zinc,10,.076);
    steel.beam(t-.28,y+6.44,at,.73,.095,.09,zinc);
    steel.beam(t-.57,y+6.56,at-.08,.29,.25,.47,white);
    steel.beam(t-.57,y+6.56,at-.33,.23,.19,.04,dark);
    steel.beam(t-.12,y+3.9,at,.62,1.68,.3,0xf5af39);
    steel.beam(t-.12,y+3.9,at-.04,.52,1.57,.33,dark);
    for(let j=0;j<3;j++) {
      const level=y+3.39+.51*j;
      steel.rod([t-.12,level,at-.17],[t-.12,level,at-.4],.211,dark,12);
      const batch=j===0 ? lights:j===1 ? flash:steel;
      const tone=j===0?[.12,4.5,1.8]:j===1?[7.9,2.08,.15]:0x161c19;
      batch.rod([t-.12,level,at-.399],[t-.12,level,at-.42],.166,tone,12);
    }
    const p=[t+.57,y+7.43,at+.2];
    for(const dy of [-.31,.31]) steel.rod([t,y+7.43,at],[p[0],p[1]+dy,p[2]],.019,zinc);
    sleeves.push(p);
    for(let i=0;i<10;i++) fabric.rod([p[0]+.31*i,p[1],p[2]],
      [p[0]+.31*(i+1),p[1],p[2]],.33-.019*i,i%4<2 ? 0xff642c:white,12,.33-.019*(i+1),false);
  }
  steel.finish(parent,'Détroit · bornes et surveillance du vent',metal(),motion);
  const green=lights.finish(parent,'Détroit · signalisation',luminous(),motion);
  const amber=flash.finish(parent,'Détroit · avertissement',luminous(),motion);
  const sock=fabric.finish(parent,'Détroit · manches à air',metal(),motion);
  sock.material.side=DoubleSide;
  const {position,aHeight}=sock.geometry.attributes, rest=position.array.slice();
  return (time,intensity=0)=>{
    const alert=time>=T_QUAKE && intensity>0;
    green.visible=!alert;
    amber.visible=alert && time%1<.5;
    let i=0;
    for(const [x,,s] of sleeves) {
      const gust=.32+.14*Math.sin(time*1.2+s);
      for(let j=0;j<10*12*4;j++,i++) {
        const d=rest[3*i]-x;
        const dy=d*(-.18+.075*Math.sin(3*time-s-1.6*d));
        const dz=d*(gust+.042*Math.cos(time*6+s-d*2.1));
        const px=x+Math.sqrt(Math.max(0,d*d-dy*dy-dz*dz));
        position.setXYZ(i,px,rest[3*i+1]+dy,rest[3*i+2]-dz);
        aHeight.setX(i,rest[3*i+1]+dy-height(s));
      }
    }
    position.needsUpdate=aHeight.needsUpdate=true;
  };
}

export function strait(parent,tex,spec) {
  straitPiers(parent,tex,spec);
  caissons(parent,tex,spec);
  return instruments(parent,spec);
}
