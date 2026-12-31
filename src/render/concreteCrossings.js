// Brossard → Île des Sœurs. The main navigation span remains 240 m.
// Shortened approach spans and the separate REM viaduct on the left
// accommodate the game's continuous two-carriageway road in the middle.
import { MathUtils, MeshStandardMaterial, Vector2 } from 'three';
import { champlainPiers } from '../sim/regionFloor.js';
import { forms, concrete, metal, luminous } from './concreteForms.js';
import { buildRem } from './concreteRem.js';
import { strait } from './concreteStrait.js';

const both=[-1,1], tower=-60, leg=17.56;
const stone=0xf8f5f1, steel=0x8b979f, frost=0xe6f1fa, charcoal=0x414b57;
const blue=[.12,.99,3.6];

// Tie into the seaway dike in regionalShores. The path doglegs around the
// footings and opens onto a fenced lookout opposite the navigation span.
function seaway(parent,tex,tier) {
  const rocks=forms(), path=forms(), light=forms();
  let seed=147;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(const side of both) {
    function edge(x) {
      const taper=MathUtils.smoothstep(Math.abs(x),32,110);
      const axis=tower+side*(23-13*taper);
      const w=13-3*taper;
      return [[x,3.65,axis+side*(rand()-.86)*2.8],
        [x,2.58+rand()*.66,axis+side*w*(.22+.15*rand())],
        [x,.39+rand()*.64,axis+side*w*(.56+.18*rand())],
        [x,-1,axis+side*w*(.94+.33*rand())]];
    }
    let last=edge(-930);
    for(let x=-930;x<930;) {
      x+=(tier>1 ? 3.2:6.6)*(1+rand()*.88);
      const next=edge(x);
      for(let k=0;k<3;k++) {
        const face=[last[k],next[k],next[k+1],last[k+1]];
        if(side<0)face.reverse();
        rocks.face(face,[0xdce5e8,0xafa9a5,0x746e6a][k]);
      }
      last=next;
    }
  }
  const bend=x=>tower-13*(1-MathUtils.smoothstep(Math.abs(x),13,x<0?29:40));
  for(let x=-29;x<67;x+=2) {
    const point=(x,ds)=>[x,3.76,bend(x)+ds];
    const strip=(a,b,tone)=>path.face([point(x,a),point(x+2,a),point(x+2,b),point(x,b)],tone);
    strip(-2.54,2.54,0x565856);
    for(const side of both) strip(side*2.82-.28,side*2.82+.28,frost);
  }
  path.beam(0,3.51,tower-19.9,19,.5,8.08,0x767e80);
  for(const ds of [-24,-16]) {
    for(let x=-9;x<=9;x+=1.5) {
      if(ds===-16 && Math.abs(x)<2)continue;
      path.beam(x,4.25,tower+ds,.077,1.17,.086,steel);
    }
    for(const h of [4.1,4.8]) {
      if(ds===-24)path.beam(0,h,tower+ds,18.2,.077,.086,stone);
      else for(const x of [-6,6])path.beam(x,h,tower+ds,6.1,.077,.086,stone);
    }
  }
  path.beam(0,3.72,tower-15.72,4.87,.11,.89,0x777975);
  for(const side of both) {
    const x=side*12;
    path.beam(x,7.56,tower-17,.19,8.06,.19,steel);
    light.beam(x,11.62,tower-17,.75,.46,.66,[4.52,3.26,2.06]);
    path.beam(x*.5,4.02,tower-17.4,3.2,.46,.72,0x736257);
    path.beam(x*.5,4.31,tower-17.4,3.27,.13,.76,frost);
  }
  rocks.finish(parent,'Voie maritime · enrochements',new MeshStandardMaterial({
    map:tex.rock_face_diff,normalMap:tex.rock_face_nor,roughnessMap:tex.rock_face_rough,
    normalScale:new Vector2(.64,.64),vertexColors:true,roughness:.96,
  }));
  path.finish(parent,'Voie maritime · piste et belvédère',metal());
  light.finish(parent,'Voie maritime · éclairage du belvédère',luminous());
}

// The W-shaped cap receives the longitudinal boxes on elastomeric
// bearings. The lower columns incline outwards from independent footings.
function bents(parent,tex,{height}) {
  const base=forms(), cap=forms(), lights=forms();
  for(const s of champlainPiers) {
    const y=height(s);
    if(Math.abs(s)>520) {
      base.columnLift(s,[-25.75,-2,4.4,3.4],[-25.75,y-4,3.3,3],0xd5d0c9,.27);
      base.columnLift(s,[-25.75,y-6,3.3,3],[-25.75,y-3,8.3,3.1],stone,.27);
      continue;
    }
    for(const side of both) {
      const x=side<0?-14.8:9.9;
      base.columnLift(s,[x*.65,-3,7.7,6.3],[x*.65,3.3,6.3,5.5],0x9d9c98,.95);
      base.columnLift(s,[x*.65,3.3,6.3,5.5],[x*.65,3.5,6.1,5.3],0xe5ded4,.88);
      const lifts=Math.ceil((y-16)/3.2);
      const profile=t=>[x*(.65+.35*t),3.5+(y-16)*t,4.91-1.1*t,4.03-.48*t];
      for(let k=0;k<lifts;k++) {
        const u=k/lifts,v=(k+1)/lifts;
        base.columnLift(s,profile(u),profile(v-.003),k%2?0xe7e4e1:stone,.45,false);
        base.columnLift(s,profile(v-.003),profile(v),0xb7b7b2,.45,false);
      }
      cap.columnLift(s,[x,y-13.8,4.25,3.68],[x,y-10.9,5.5,3.68],0xa3adb5,.2);
      for(const dir of both) {
        const end=side<0 ? (dir<0?-26.3:-4.3) : dir<0?1.6:18.8;
        cap.columnLift(s,[x+dir*.75,y-12.5,3.2,3.35],[end,y-4.17,2.96,3.1],0xc3ccd0,.11);
        cap.beam(end,y-4.26,s,4.2,.67,3.37,0xb2bac5);
        cap.beam(end,y-3.75,s,2.9,.52,2.77,charcoal);
        cap.beam(end,y-3.29,s,3.4,.52,3.13,steel);
        for(const edge of both) {
          cap.beam(end+edge*1.5,y-3.66,s,.36,.55,2.7,0xd2d5d7);
          cap.beam(end+edge*1.49,y-3.43,s,.38,.09,2.87,frost);
        }
      }
      if(s===-300) lights.beam(side*20,y-5,s,.48,.36,.41,[.11,5.2,1.33]);
    }
  }
  base.finish(parent,'Samuel-De Champlain · piles inclinées',concrete(tex));
  cap.finish(parent,'Samuel-De Champlain · chevêtres en W',metal());
  lights.finish(parent,'Voie maritime · feux de rive',luminous());
}

// Hourglass cross beam between two slender tapered legs. Profile sections
// retain the chamfer through each pour and each recessed construction joint.
function pylon(parent,tex,{height}) {
  const y=height(tower), top=160;
  const legs=forms(), trim=forms(), lights=forms();
  const width=h=>5.26-2.07*h/top;
  const depth=h=>12.42-5.82*h/top;
  legs.beam(-3.8,y-6.68,tower,50.55,5.8,9.4,0xd3d3cf);
  trim.beam(-3.8,y-9.48,tower,50.8,.27,9.63,0x94a1a9);
  for(const x of [-28.1,-23.4,-10,-3,3,10]) {
    trim.beam(x,y-3.17,tower,2.45,.52,3.63,charcoal);
    trim.beam(x,y-3.36,tower,2.94,.15,3.99,0xaebac1);
  }
  trim.beam(-3.8,y-3.57,tower,50.6,.44,9.6,0x89949b);
  for(const side of both) {
    const x=side*leg;
    legs.columnLift(tower,[x,2.6,10.3,16.4],[x,5.2,9.56,15.7],0xb3b5b6,.61);
    legs.columnLift(tower,[x,5.2,9.56,15.7],[x,5.41,9.35,15.5],stone,.61);
    const profile=h=>[x,h,width(h),depth(h)];
    for(let h=5.41;h<top;h+=4.26) {
      const next=Math.min(h+4.26,top);
      legs.columnLift(tower,profile(h),profile(next-.069),stone,.52,false);
      legs.columnLift(tower,profile(next-.069),profile(next),0xb1b6b9,.52,false);
    }
    trim.columnLift(tower,profile(top),[x,top+.32,width(top)+.16,depth(top)+.16],steel,.51);
    trim.beam(x,top+.36,tower,2.48,.12,5.35,frost);
    for(const dir of both) {
      const fin=h=>[x+side*(width(h)*.5-.61),h,tower+dir*depth(h)/2];
      lights.rod(fin(y+1),fin(top),.076,blue,5);
      trim.rod([x,top,tower+2.52*dir],[x,top+1.91,tower+2.52*dir],.109,steel);
      lights.rod([x,top+1.91,tower+2.52*dir],[x,top+2.42,tower+2.52*dir],.176,[11,.16,.08]);
    }
    const collar=h=>[x,h,width(h)+.25,depth(h)+.19];
    trim.columnLift(tower,collar(y+.4),collar(y+1.56),0x717880,.48);
    trim.columnLift(tower,collar(y+1.56),profile(y+1.73),0xc0c6c9,.48);
    lights.beam(side*19.9,y-4.73,tower,.56,.45,.56,[8.3,.15,.07]);
  }
  // Positive x is the loft axis here. Lower corners of the bow tie are
  // wider than the upper pair, and the centre section has a thin waist.
  const cut=x=>{
    const f=(x/leg)**2;
    return [[x,y+17.3-3.2*f,tower-4.7],[x,y+17.3-3.2*f,tower+4.7],
      [x,y+22.1+2.2*f,tower+3.5],[x,y+22.1+2.2*f,tower-3.5]];
  };
  for(let j=0;j<20;j++) {
    const a=leg*(j/10-1), b=leg*((j+1)/10-1);
    legs.loft(cut(b),cut(a),stone,false);
    for(const k of [0,1]) lights.rod(cut(a)[k],cut(b)[k],.079,blue,6);
  }
  legs.finish(parent,'Samuel-De Champlain · pylône et nœud papillon',concrete(tex));
  trim.finish(parent,'Samuel-De Champlain · couronnements',metal());
  lights.finish(parent,'Samuel-De Champlain · balisage du pylône',luminous());
}

function harp(parent,{height},tier) {
  const stays=forms(), braces=forms(), lights=forms();
  const sockets=tier>1 ? 12:8;
  for(const side of both) for(const dir of both) {
    for(let i=0;i<15;i++) {
      const x=side*leg, s=tower+dir*(43+i*(dir<0 ? 13.4:15.45)), y=height(s);
      const upper=height(tower)+28.2+i*(155.6-height(tower)-28.2)/14;
      const foot=[x,y+.59,s], head=[x,upper,tower];
      const distance=Math.hypot(s-tower,upper-y-.59);
      const at=m=>foot.map((v,k)=>v+(head[k]-v)*m/distance);
      const r=.159+.019*i/14;
      // White sheaths with a stainless lower sleeve and two damper collars.
      // Only the first metres follow the heaving deck at full amplitude.
      stays.rod(at(2.95),at(10.3),r,0xf4f8fe,sockets,r,false);
      stays.rod(at(10.3),head,r,0xf4f8fe,sockets,r,false);
      stays.rod(foot,at(3.06),.303,0xa3afb9,sockets,.258);
      for (const d of [.39,2.79,3.12,4.63])
        stays.rod(at(d),at(d+.137),d<3?.334:.224,0x434d56,sockets);
      const socket=5+(160-upper)*.03;
      stays.rod(at(distance-socket),head,.332,0x96a0a7,sockets);
      braces.beam(x,y+.18,s,1.53,.72,2.77,0x74828b);
      braces.beam(x,y+.64,s,1.08,.21,1.9,0x525c68);
      braces.beam(x,y+.75,s,1.21,.065,2,0xc7cfd6);
      if(tier>1) for(const dx of both) for(const ds of both)
        braces.beam(x+dx*.52,y+.84,s+ds*.85,.097,.121,.097,0x809099);
      lights.beam(x-side*.762,y+.37,s,.09,.16,1.48,blue);
    }
  }
  const white=metal();
  white.metalness=.11;
  white.emissive.setRGB(.049,.078,.137);
  stays.finish(parent,'Samuel-De Champlain · 60 haubans',white,{cable:true});
  braces.finish(parent,'Samuel-De Champlain · ancrages',metal(),{});
  lights.finish(parent,'Samuel-De Champlain · projecteurs',luminous(),{});
}

function girder(parent,{height,half},tier) {
  const boxes=forms(), edges=forms(), lights=forms();
  for(let s=-half;s<half;s+=4) {
    const strip=(batch,x,w,h,d,tone)=>{
      const cut=u=>{
        const y=height(u)+h;
        return [[x-w/2,y-d/2,u],[x+w/2,y-d/2,u],[x+w/2,y+d/2,u],[x-w/2,y+d/2,u]];
      };
      batch.loft(cut(s),cut(s+4),tone,false);
    };
    for(const side of both) {
      for(const [t,w] of [[2.725,4.22],[6.375,3.13],[10.025,4.21]]) {
        boxes.bind(s+2,t*side,height);
        const cut=u=>{
          const x=t*side, y=height(u);
          return [[x-w*.39,y-3.11,u],[x+w*.39,y-3.11,u],
            [x+w*.5,y-.44,u],[x-w*.5,y-.44,u]];
        };
        boxes.loft(cut(s),cut(s+4),0x89949e);
      }
      strip(edges,side*16.98,4.82,-.35,.62,steel);
      strip(edges,side*16.98,4.82,.016,.13,frost);
      strip(edges,side*16.83,4.36,-1.79,2.44,0x7a8792);
      strip(edges,side*19.25,.175,-.27,.82,0xd0d9df);
      strip(lights,side*19.36,.09,-.36,.132,blue);
      if (s%16===0) {
        edges.beam(side*16.1,height(s)-2.39,s,6.12,1.6,.76,0xa9b4c2);
        edges.beam(side*16.1,height(s)-3.22,s,6.32,.16,.95,charcoal);
      }
    }
    // Separate, snow-rimmed multipurpose path on the downstream side.
    strip(edges,21.8,3.8,-.113,.44,0xbac1c8);
    for (const x of [19.98,23.6]) {
      strip(edges,x,.31,.19,.24,frost);
      for(const h of [.47,1.12,1.58]) strip(edges,x,.064,h,.067,steel);
      for(let i=0;i<(tier>1?2:1);i++)
        edges.beam(x,height(s+2*i)+.91,s+2*i,.079,1.46,.092,0x77838b);
    }
    if(s%8===0) {
      const y=height(s);
      edges.beam(21.16,y-.56,s,5.11,.49,.33,charcoal);
      edges.rod([18.8,y-2.48,s],[23.06,y-.6,s],.16,steel,6);
    }
  }
  boxes.finish(parent,'Samuel-De Champlain · poutres-caissons',metal(),{panel:true,upright:true});
  edges.finish(parent,'Samuel-De Champlain · piste multifonctionnelle',metal(),{});
  lights.finish(parent,'Samuel-De Champlain · rubans de rive',luminous(),{});
}

export function buildConcrete(group,tex,spec,tier) {
  if(spec.id==='cf') return strait(group,tex,spec);
  seaway(group,tex,tier);
  bents(group,tex,spec);
  pylon(group,tex,spec);
  harp(group,spec,tier);
  girder(group,spec,tier);
  return buildRem(group,spec);
}
