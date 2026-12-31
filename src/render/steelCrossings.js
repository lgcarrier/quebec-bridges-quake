// The navigation spans keep their proportions. The shore viaducts and the
// gaps between channels are condensed to the playable corridor in regions.js.
import * as T from 'three';
import { sides, snow, zinc, shadow, steelWork } from './steelWork.js';
import { rollingStock } from './trainModels.js';
import { roadDisp } from '../sim/constants.js';
import { stations, steelPlan, cartier as jc, laviolette as lt, mercier as hm } from '../sim/regionFloor.js';

const palette={
  jc:{main:0x507f6c,dark:0x315849,edge:0x739884},
  vi:{main:0x6c5146,dark:0x433935,edge:0x947462},
  lt:{main:0x468576,dark:0x2c5552,edge:0x75a18b},
  hm:{main:0x61786e,dark:0x394b49,edge:0x85998c}
};

// Haunched steel portal with a laced lower tie. The top sway braces are
// deliberately absent where an arch meets the deck.
function portal(K,c,r,s,head,sill,knees=true) {
  const {beam,box,trim,paint}=K;
  const width=r*2;
  box(c,head,s,width,.54,.65,paint.main);
  box(c,sill,s,width,.18,.49,paint.edge);
  box(c,sill+.94,s,width,.19,.48,paint.main);
  const n=Math.ceil(r)*2;
  for(let i=0;i<n;i++) {
    const x=c-r+width*i/n;
    beam([x,sill+(i%2)*.94,s],[x+width/n,sill+(1-i%2)*.94,s],.16,.132,paint.main);
  }
  for(const side of sides) {
    const x=c+side*r;
    if(head-sill>2.3) {
      beam([x,head,s],[c-side*r,sill+.94,s],.24,.28,paint.main);
      if(side>0) {
        const h=(head+sill+.94)/2;
        trim.box(c,h,s,1.28,.68,.36,paint.edge);
        for(const d of sides) for(const v of [-.47,0,.47])
          trim.box(c+v,h+d*.21,s,.091,.091,.413,zinc);
      }
    }
    if (knees) {
      beam([x,sill-2.9,s],[x-side*3.4,sill,s],.43,.46,paint.main);
      trim.box(x-side*3.4,sill,s,.91,.43,.52,paint.edge);
    }
  }
}

// Tied deck trusses on the low approaches. The piers terminate in
// individual sliding shoes under the lower chord.
function viaduct(K,c,r,a,b,count,depth) {
  const {spec:{height},beam,box,shoe,paint}=K;
  const nodes=stations(a,b,count*8);
  for(let i=0;i<nodes.length;i++) {
    const s=nodes[i], lo=height(s)-depth, hi=height(s)-1.5;
    if(i%8===0) {
      box(c,lo,s,2*r,.82,.85,paint.dark);
    }
    for(const side of sides) {
      const x=c+side*r;
      if(i%8===0) shoe(x,s,lo-.8);
      if(i%2===0) box(x,(lo+hi)/2,s,.58,hi-lo,.57,paint.main);
      if(!i) continue;
      const p=nodes[i-1], y=height(p);
      beam([x,y-depth,p],[x,lo,s],.85,.75,paint.main);
      beam([x,y-1.5,p],[x,hi,s],.72,.91,paint.main);
      beam([x,y-(i%2?depth:1.5),p],[x,i%2?hi:lo,s],.42,.48,paint.edge);
    }
  }
}

function laneControl({box,beam,trim,lights,spec:{height},paint},s) {
  const y=height(s)+7.82;
  box(3.12,y+.8,s,23.4,.35,.42,paint.dark);
  for (const x of [-5.1,-1.7,2.725,6.375,10.025]) {
    box(x,y,s,1.38,1.36,.29,shadow);
    trim.box(x,y+.69,s,1.42,.088,.68,zinc);
    trim.box(x,y+.754,s,1.41,.049,.67,snow);
    for(const d of sides) {
      trim.box(x+d*.68,y,s,.041,1.35,.43,0x566463);
      trim.box(x+d*.48,y+.82,s,.08,.34,.51,shadow);
    }
    for (const side of sides) {
      const z=s+side*.159;
      if ((x<0)===(side<0)) {
        for(const d of sides) lights.beam([x-.37,y+d*.37,z],[x+.37,y-d*.37,z],.148,.145,0xff281a);
      } else {
        lights.box(x,y,z,.15,.87,.12,0x23ff89);
        for(const d of sides) lights.beam([x+d*.4,y+.014,z],[x,y-.41,z],.142,.142,0x23ff89);
      }
    }
  }
  for(const side of sides) beam([3.12+side*11.5,y+3.6,s],[3.12+side*8,y+.8,s],.25,.27,paint.main);
}

// Four miniature lattice finials crown the two tall bays.
function finial({box,beam,lights,paint},x,y,s) {
  box(x,y+.33,s,2.74,.69,2.74,paint.main);
  for(const side of sides) for(const d of sides)
    beam([x+side*1.13,y+.61,s+d*1.13],[x+side*.16,y+3.8,s+d*.16],.156,.156,paint.edge);
  for(const [h,w] of [[.89,2.28],[1.83,1.68],[2.68,1.12],[3.74,.67]])
    box(x,y+h,s,w,.16,w,paint.edge);
  box(x,y+4.05,s,.31,.73,.31,paint.dark);
  lights.box(x,y+4.51,s,.31,.23,.31,0xff2913);
}

function pavilion({box,trim,lights,paint,spec:{height}},c) {
  // The three-storey Art Deco pier building on the island. Raised staircase
  // towers, inset panels, vertical ribs and stepped cornices on both faces.
  const s=jc.pavilion, base=7, roof=height(s)-5;
  const limestone=0xb6a890, trimStone=0xd5c6a9;
  box(c,(base+roof)/2,s,31,roof-base,47,limestone);
  box(c,roof+.46,s,32.5,.92,48.6,trimStone);
  for(const side of sides) {
    const x=c+side*15.54;
    for(let bay=-5;bay<=5;bay++) {
      const p=s+bay*3.94;
      box(x,(base+roof)/2,p-1.89,.84,roof-base,.52,trimStone);
      for(let level=0;level<3;level++) {
        const h=(roof-base)/3, y=base+h*(level+.54);
        trim.box(x,y,p,.34,h*.64,2.68,shadow);
        for(const dx of [-.73,.73])
          trim.box(x+side*.2,y,p+dx,.1,h*.61,1.11,0x475861);
        trim.box(x+side*.36,y-h*.33,p,.45,.2,3.03,trimStone);
        if((bay+level)%3===0) lights.box(x+side*.28,y,p,.08,h*.54,.79,0xb27337);
      }
    }
    for(const d of sides) {
      const p=s+18*d, tower=x+side*3.73;
      box(tower,(base+roof)/2+3,p,6.6,roof-base+6,7.4,limestone);
      box(x+side*.25,(base+roof)/2,p,1.13,roof-base,6.35,limestone);
      for(let j=-2;j<=2;j++) {
        trim.box(tower+side*3.33,(base+roof)/2+3,p+j*1.2,.28,roof-base+6,.64,trimStone);
        trim.box(tower+side*3.36,roof+4,p+j*1.2,.32,1.44,.54,paint.dark);
      }
      for(let j=0;j<3;j++) box(tower,roof+6+j*.48,p,7.56-j*.83,.51,8.38-j*.83,j===2?snow:trimStone);
    }
  }
}

function cartier(K) {
  const {box,beam,trim,lights,column,collar,paint,shoe,channel,spec:{height,half}}=K;
  const {center:c,radius:r,mid,tower}=jc, end=tower+128;
  pavilion(K,c);
  // The small Warren through span high above the Seaway precedes the
  // island. The main cantilever is offset towards Montréal.
  const channelSpan=stations(-456,-380,8);
  for(const [j,s] of channelSpan.entries()) {
    const y=height(s), top=y+12.4;
    for(const side of sides) {
      const x=c+side*r, p=channelSpan[j-1];
      column(x,s,y-1.9,top,.64,.58);
      if(j) {
        beam([x,height(p)+12.4,p],[x,top,s],.71,.69,paint.main);
        beam([x,height(p)+(j%2?12.4:-1),p],[x,j%2?y-1:top,s],.51,.54,paint.main);
        beam([2*c-x,height(p)+12.4,p],[x,top,s],.22,.25,paint.main);
      }
    }
    if(j%2===0) portal(K,c,r,s,top,y+9,false);
    if(!j||j===8) laneControl(K,s);
  }
  const positive=[...stations(0,62,4),...stations(62,tower,7).slice(1),...stations(tower,end,8).slice(1)];
  const nodes=[...positive.slice(1).reverse().map(a=>-a),...positive].map(d=>{
    const a=Math.abs(d),s=mid+d,y=height(s);
    const f=a<62?0:a<tower?(a-62)/(tower-62):(end-a)/128;
    return {s,y,top:y+14.4+(104.9-y-14.4)*f**1.65,lo:y-1.9-27*f**1.35,tall:a===tower};
  });
  for(const [i,n] of nodes.entries()) {
    const {s,y,top,lo,tall}=n, p=nodes[i-1];
    const w=tall?2.43:.87;
    for(const side of sides) {
      const x=c+side*r;
      column(x,s,lo,top,w,w*.9);
      collar(x,y+.52,s,w+.2,w*1.2);
      collar(x,y+4.29,s,w+.16,w*1.14,.69);
      collar(x,top,s,w+.62,w+1.27,1.17);
      box(x,lo,s,w+1,1.45,w+1.21,paint.dark);
      for(let h=y+5.6;h<top-2;h+=6.1) trim.box(x,h,s,w+.18,.24,1.13*w,paint.edge);
      if(tall) {
        shoe(x,s,lo-1.39,4.08);
        finial(K,x,top+.59,s);
        channel(x+side*1.65,s,y-3.23,side);
        for(let k=0;k<12;k++) {
          const t=x-side*(w*.5+.045);
          beam([t,y+k*1.19,s+(k%2?.91:-.91)],[t,y+(k+1)*1.19,s+(k%2?-.91:.91)],.093,.14,paint.dark);
        }
      }
      if (!i) continue;
      beam([x,p.top,p.s],[x,top,s],1.04,1.14,paint.main);
      beam([x,p.top+.59,p.s],[x,top+.59,s],1.16,.11,paint.edge);
      beam([x,p.lo,p.s],[x,lo,s],1.23,1.48,paint.dark);
      const knee=(lo+top)/2;
      const rising=top>p.top;
      const joint=rising?[x,knee,s]:[x,(p.lo+p.top)/2,p.s];
      if(Math.min(p.top-p.lo,top-lo)>23) {
        beam(joint,[x,rising?p.lo:lo,rising?p.s:s],.72,.71,paint.main);
        beam(joint,[x,rising?p.top:top,rising?p.s:s],.72,.71,paint.main);
        box(joint[0],joint[1],joint[2],1.11,1.53,1.6,paint.edge);
      } else {
        beam([x,i%2?p.lo:p.top,p.s],[x,i%2?top:lo,s],.69,.71,paint.main);
      }
      beam([2*c-x,p.top,p.s],[x,top,s],.29,.31,paint.edge);
      // Winter illumination follows the outside arris of the top chord.
      lights.beam([x+side*.535,p.top,p.s],[x+side*.535,top,s],.066,.134,0x57bbe2);
      lights.box(x+side*(w/2+.14),y+1.52,s,.15,2.37,.17,0x65cdff);
    }
    const sill=y+9.34;
    portal(K,c,r,s,Math.min(top,sill+8),sill);
    if(top>sill+8) {
      const n=Math.ceil((top-sill-8)/10);
      for(let j=0;j<n;j++) {
        const bottom=sill+8+j*(top-sill-8)/n, head=sill+8+(j+1)*(top-sill-8)/n;
        box(c,head,s,r*2,.46,.59,paint.main);
        for(const side of sides) beam([c+side*r,bottom,s],[c-side*r,head,s],.26,.33,paint.main);
      }
    }
    if(i%9===0||tall) laneControl(K,s);
  }

  // Narrow eastern footway and wider western cycle path on triangular
  // outrigger brackets. Four rails describe the protective curved fence.
  for(const side of sides) {
    const w=side>0?1.96:3.19, x=c+side*r, outer=x+side*w;
    const edge=side>0?13.74:-7.5;
    for(let s=-half;s<half;s+=4) {
      const y=height(s), y1=height(s+4);
      const t=(outer+edge)/2;
      beam([t,y-.14,s],[t,y1-.14,s+4],Math.abs(outer-edge),.41,snow);
      box(t,y-.67,s,Math.abs(outer-edge)+.31,.59,.28,paint.dark);
      beam([x,y-2.19,s],[outer,y-.37,s],.24,.26,paint.main);
      box(outer,y+1.16,s,.097,2.36,.1,paint.edge);
      beam([outer,y+2.32,s],[outer-side*.65,y+2.98,s],.092,.082,paint.edge);
      for(const h of [.42,1.24,2.32,2.98]) {
        const tx=h>2.4?outer-side*.65:outer;
        trim.beam([tx,y+h,s],[tx,y1+h,s+4],.055,.074,paint.edge);
      }
    }
  }
}

// Snow-covered riprap surrounds the four supports nearest the shipping
// channel. Keep it still as the deck oscillates above it.
function rockAprons(group,root,tie,tier) {
  const rock=new T.IcosahedronGeometry(1,0), attr=rock.attributes.normal;
  const colors=[], tint=new T.Color();
  for(let i=0;i<attr.count;i++) {
    const up=attr.getY(i);
    tint.setHex(up>.53?0xcbd2d7:up>.24?0x858689:0x646268).toArray(colors,colors.length);
  }
  rock.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const rings=tier===1?2:4, n=62;
  const mesh=new T.InstancedMesh(rock,new T.MeshStandardMaterial({vertexColors:true}),rings*n*4);
  const form=new T.Object3D();
  let seed=125, index=0;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  for(const s of [-tie,-root,root,tie]) for(let k=0;k<rings;k++) {
    const inner=k/(rings-1);
    for(let j=0;j<n;j++) {
      const a=(j+.36*random())*2*Math.PI/n, w=37-12*inner, d=16-5*inner;
      const f=1+.086*random();
      form.position.set(w*f*Math.cos(a),-.36+2.28*inner+.82*random(),-s+d*f*Math.sin(a));
      const size=(tier===1?5:3.54)+1.67*random();
      form.scale.set(size,.37*size,.88*size);
      form.rotation.set(.17*random(),6.28*random(),.18*random());
      form.updateMatrix();
      mesh.setMatrixAt(index,form.matrix);
      mesh.setColorAt(index++,tint.setScalar(.59+.5*random()));
    }
  }
  mesh.name='Laviolette · enrochements';
  mesh.receiveShadow=true;
  group.add(mesh);
}

// 335 m navigation opening. The suspension rods descend from the bottom
// chord of a polygonal twin rib. The lower chords continue below the deck
// into the deep counter-arms instead of terminating on the road surface.
function laviolette(K,group) {
  const {spec:{height},box,beam,trim,lights,collar,channel,paint,shoe}=K;
  const {radius:r,root,tie}=lt;
  rockAprons(group,root,tie,K.tier);
  const arch=stations(-root,root,28).map(s=>{
    const f=(s/root)**2;
    return {s,top:106.6-74*f,lo:97.6-82*f};
  });
  for(const [i,{s,top,lo}] of arch.entries()) {
    const prev=arch[i-1],y=height(s);
    for(const side of sides) {
      const x=side*r;
      box(x,(top+lo)/2,s,.62,top-lo,.67,paint.main);
      box(x,lo,s,1.43,1.48,1.97,paint.edge);
      box(x,top,s,1.67,1.32,1.77,paint.main);
      // The hanger foot lies outboard of the parapet. A crosshead ties
      // it into the longitudinal fascia and a pair of stiffening knees.
      box(x-side*1.08,y-1.27,s,3.3,1.5,.79,paint.main);
      for(const d of sides) {
        trim.box(x-side*1.08,y-1.27+d*.74,s,3.35,.14,1.02,paint.edge);
        trim.beam([x,y-2,s+d*.5],[x-side*1.63,y-.49,s+d*.5],.19,.2,paint.dark);
        trim.box(x+side*.75,lo+d*.45,s,.086,.09,1.39,paint.dark);
      }
      if(i) beam([x,height(prev.s)-1.5,prev.s],[x,y-1.5,s],.78,1.57,paint.main);
      if(lo>y) {
        // Paired strands, pin clevis and tension sleeve.
        const reach=lo-y+1.8;
        for(const d of sides) box(x,y-1.8+reach/2,s+.24*d,.123,reach,.123,paint.dark);
        box(x,y-.93,s,1.26,2.42,1.19,paint.main);
        box(x,y+1.32,s,.36,2.27,.84,paint.main);
        collar(x,y+.32,s,.79,1.16,.57);
        if(reach>7) {
          trim.box(x,y+2.58,s,.61,.31,.95,zinc);
          box(x,lo-1.25,s,.71,1.8,1.19,paint.dark);
        }
      } else {
        box(x,(lo+y)/2,s,.82,y-lo,.94,paint.main);
      }
      if(!prev) continue;
      for(const [h,p] of [[lo,prev.lo],[top,prev.top]]) {
        beam([x,p,prev.s],[x,h,s],1.17,1.11,paint.main);
        for(const d of sides)
          beam([x,p+d*.55,prev.s],[x,h+d*.55,s],1.43,.15,d===1?paint.edge:paint.dark);
      }
      beam([x,i%2?prev.lo:prev.top,prev.s],[x,i%2?top:lo,s],.51,.59,paint.edge);
      if(Math.min(prev.lo,lo)>y+8)
        beam([-x,prev.lo,prev.s],[x,lo,s],.29,.37,paint.main);
    }
    if(lo>y+8) {
      if(i===5||i===23) portal(K,0,r,s,lo,y+9.42,false);
      else box(0,lo,s,2*r,.69,.68,paint.dark);
      if(i%2===0) {
        box(0,top,s,2*r,.72,.81,paint.main);
        for(const d of sides) beam([r*d,top,s],[-r*d,lo,s],.33,.37,paint.main);
      }
    }
    if(Math.abs(s)<.1) {
      for(const side of sides) lights.box(side*r,top+.82,s,.39,.39,.39,0xff2911);
    }
  }
  for(const dir of sides) {
    const s=dir*root;
    for(const d of sides) {
      shoe(d*r,s,14.2,4.8);
      channel(d*(r+.61),s,height(s)-4.6,dir);
      box(d*r,15.29,s,3.89,.86,4.12,paint.dark);
      for(const off of [-1.35,0,1.35]) box(d*r+off,15.51,s,.19,1.62,3.72,paint.edge);
    }
    const tail=stations(root,tie,12);
    const low=a=>height(a)-8.75-(height(root)-8.75-15.6)*(1-(a-root)/(tie-root))**1.68;
    for(const [i,a] of tail.entries()){
      const p=tail[i-1], y=height(a), l=low(a);
      for(const d of sides) {
        const x=r*d;
        if(i) {
          beam([x,low(p),dir*p],[x,l,dir*a],1.13,1.15,paint.main);
          beam([x,height(p)-1.8,dir*p],[x,y-1.8,dir*a],1.2,1.39,paint.main);
          beam([x,i%2?low(p):height(p)-1.8,dir*p],[x,i%2?y-1.8:l,dir*a],.6,.67,paint.edge);
        }
        box(x,(y-1.8+l)/2,dir*a,.83,y-1.8-l,.76,paint.main);
      }
    }
  }
}

// The neighbouring lane is scenery. Its traffic is drawn by the regional
// vehicle pass, on the same vertical profile as this secondary deck.
function neighbour({spec:{height,half},box,beam,trim,paint},x,w) {
  for(let s=-half;s<half;s+=8) {
    const y=height(s), next=height(s+8);
    beam([x,y-.36,s],[x,next-.36,s+8],w,.72,0x454649);
    if(w>6&&s%16===0) trim.beam([x,y+.03,s],[x,height(s+5)+.03,s+5],.15,.045,snow);
    for(const side of sides) {
      const edge=x+side*(w/2-.22), line=edge-side*.53;
      trim.beam([line,y+.033,s],[line,next+.033,s+8],.14,.055,side<0?snow:0xeeb253);
      beam([edge,y-.87,s],[edge,next-.87,s+8],.41,2.67,paint.dark);
      trim.beam([edge,y+.48,s],[edge,next+.48,s+8],.46,.11,snow);
      trim.beam([edge,y+.92,s],[edge,next+.92,s+8],.16,.14,zinc);
      for(const d of [0,4]) trim.box(edge,height(s+d)+.69,s+d,.11,.53,.12,zinc);
    }
  }
}

function mercier(K) {
  const {spec:{height},box,beam,column,trim,collar,paint,shoe,channel}=K;
  neighbour(K,-14.8,10.4);
  // A wide, sub-divided Pennsylvania truss over the South Shore Canal,
  // followed by two separate structures over the rapids.
  const {a,b,decks,center,root}=hm, c=-3.14,r=18.32;
  const canal=stations(a,b,16).map((s,i)=>({s,top:height(s)+10.4+9*Math.sin(i*Math.PI/16)**.68}));
  for(const [i,{s,top}] of canal.entries()) {
    const y=height(s),p=canal[i-1];
    if(i%2===0) portal(K,c,r,s,top,Math.min(y+10.75,top-1.36),false);
    for(const side of sides) {
      const x=c+r*side;
      column(x,s,y-2,top,.71,.74);
      collar(x,y+.33,s,1.11,1.48);
      if(!i)continue;
      beam([x,p.top,p.s],[x,top,s],.97,.98,paint.main);
      beam([x,height(p.s)-1.83,p.s],[x,y-1.83,s],.92,1.12,paint.dark);
      beam([x,p.top,p.s],[2*c-x,top,s],.21,.26,paint.main);
      const high=i<=8?[x,p.top,p.s]:[x,top,s], low=i<=8?[x,y-1.83,s]:[x,height(p.s)-1.83,p.s];
      beam(high,low,.53,.59,paint.main);
      beam([x,(high[1]+low[1])/2,(s+p.s)/2],[x,low[1],high[2]],.34,.37,paint.edge);
    }
  }
  for(const [x,w] of decks) {
    // The canal truss carries the road without a third set of piers.
    for(const side of sides) {
      const t=x+side*w;
      beam([t,height(a)-4.1,a],[t,height(b)-4.1,b],.78,1.1,paint.main);
      for(const p of canal) box(t,height(p.s)-2.43,p.s,.79,3.61,.85,paint.main);
    }
    for(const dir of sides) {
      const start=center+dir*root;
      const ends=stations(start,start+dir*87,8);
      const base=s=>height(s)-6.75-9.25*(1-Math.abs(s-start)/87)**2;
      for(const side of sides) {
        const t=x+side*w;
        shoe(t,start,base(start)-.87,2.9);
        channel(t,start,height(start)-2.84,dir);
        for(let i=1;i<ends.length;i++) {
          const from=ends[i-1],to=ends[i];
          beam([t,base(from),from],[t,base(to),to],.86,.96,paint.main);
          beam([t,height(from)-1.56,from],[t,height(to)-1.56,to],.86,.98,paint.main);
          beam([t,i%2?base(from):height(from)-1.56,from],[t,i%2?height(to)-1.56:base(to),to],.51,.55,paint.edge);
        }
      }
    }
    const arch=stations(-root,root,16).map(d=>{
      const s=center+d, k=(d/root)**2;
      return {s,top:height(s)+21.3-22*k,lo:height(s)+14.3-30.3*k};
    });
    for(const [j,{s,top,lo}] of arch.entries()) {
      const y=height(s),p=arch[j-1];
      for(const side of sides) {
        const t=x+side*w;
        column(t,s,Math.min(y-2,lo),Math.max(y-.7,top),.63,.72);
        collar(t,y+.33,s,.89,1.18);
        if (!j)continue;
        beam([t,p.top,p.s],[t,top,s],.84,.91,paint.main);
        beam([t,p.lo,p.s],[t,lo,s],.78,.81,paint.main);
        beam([t,j<=8?p.top:p.lo,p.s],[t,j<=8?lo:top,s],.39,.45,paint.edge);
        if(Math.min(top,p.top)>y+9) beam([t,p.top,p.s],[2*x-t,top,s],.22,.23,paint.main);
      }
      if(top>y+11.2&&j%2===0) {
        portal(K,x,w,s,top,y+9.82,false);
        if(x<0) {
          // Scalloped sway braces distinguish the older upstream span.
          for(let k=-6;k<6;k++) {
            const point=d=>[x+w*d/6,y+9.82-2.36*(d/6)**2,s];
            trim.beam(point(k),point(k+1),.26,.34,paint.main);
          }
        }
      }
    }
  }
}

// Fixed rail head, guard rails, staggered sleepers and two tracks are on a
// common axis through the old stone piers. The highway is carried outside.
function victoria(K) {
  const {spec:{height,half},box,beam,trim,lights,collar,column,paint,shoe,tier}=K;
  const c=-6.1, r=5.41;
  neighbour(K,-15.3,5.8);
  for(let s=-half;s<half;s+=8) {
    const y=height(s), z=height(s+8);
    beam([c,y-.78,s],[c,z-.78,s+8],10.91,1.07,shadow);
    for(const t of [-3.87,-8.33]) {
      for(const d of sides) {
        const x=t+d*.72;
        beam([x,y+.05,s],[x,z+.05,s+8],.126,.21,0x433431);
        trim.beam([x,y+.165,s],[x,z+.165,s+8],.085,.032,zinc);
        trim.beam([x-d*.31,y+.07,s],[x-d*.31,z+.07,s+8],.072,.12,paint.dark);
      }
    }
    const step=tier===1?2:1;
    for(let j=0;j<8;j+=step) trim.box(c,height(s+j)-.144,s+j,9.15,.21,.31,0x594534);
    for(const side of sides) {
      const outer=side<0?-18.53:14.13;
      beam([outer,y-1.11,s],[outer,z-1.11,s+8],.64,1.9,paint.dark);
      const inner=c+side*r;
      beam([inner,y-2.12,s],[outer,y-.82,s],.36,.49,paint.main);
      box(outer,y+.43,s,.23,1.48,.28,paint.main);
      for(const h of [.29,.96,1.16]) trim.beam([outer,y+h,s],[outer,z+h,s+8],.11,.1,paint.edge);
    }
  }
  // Seven regular bays either side of the taller 104 m central span.
  const {nodes}=steelPlan(K.spec);
  for(const s of nodes) {
    const y=height(s);
    for(const side of sides) shoe(c+side*r,s,y-3.85,2.91);
    box(-2.2,y-2.83,s,31,.92,1.63,paint.dark);
  }
  for(let i=1;i<nodes.length;i++) {
    const start=nodes[i-1],end=nodes[i], large=i===8;
    const panels=stations(start,end,large?12:8);
    for(const [j,s] of panels.entries()) {
      const f=j/(panels.length-1), y=height(s),p=panels[j-1];
      const depth=k=>(large?13.4:9.2)+Math.min(1,4*k,4*(1-k))*(large?4.6:2.2);
      const top=y+depth(f),last=!j||j===panels.length-1;
      for(const side of sides) {
        const x=c+side*r;
        if(!j&&i>1&&!large) continue;
        const w=last?.71:.43;
        column(x,s,y-1.7,top,w,w*1.16);
        collar(x,y+.32,s,w+.22,w+.64,.74);
        trim.box(x,top,s,w+.17,.85,w+.74,paint.edge);
        if(j%2===0) {
          // Knee braces project out from the upper rail truss. Slightly
          // widened on the playable side to clear a displaced SUV.
          const tip=side<0?-18.3:14.24;
          beam([x,y+7.6,s],[tip,y+7.6,s],.28,.38,paint.main);
          beam([x,y+9.03,s],[tip,y+7.6,s],.21,.23,paint.main);
          trim.beam([x,y+9.16,s],[tip,y+7.73,s],.21,.058,snow);
          for(let k=0;k<7;k++) {
            const node=n=>[x+(tip-x)*n/8,y+7.6+(n%2?1.43*(1-n/8):0),s];
            trim.beam(node(k),node(k+1),.17,.14,paint.edge);
          }
          beam([x,y+5.1,s],[x+side*2.02,y+7.6,s],.23,.23,paint.edge);
          column(tip,s,y-1.5,y+7.6,.36,.41);
          trim.box(tip,y+7.54,s,.55,.61,.6,paint.edge);
          collar(tip,y+1.16,s,.47,.66,.62);
          for(const d of sides) for(const dx of [-.15,.15])
            trim.box(tip+dx,y+7.54+d*.17,s,.064,.064,.66,zinc);
          if(last) lights.box(tip-side*.02,y+6.9,s,.18,.15,.52,0xffad5c);
        }
        if(!j)continue;
        const h=height(p)+depth((j-1)/(panels.length-1));
        beam([x,h,p],[x,top,s],.69,.72,paint.main);
        trim.beam([x,h+.39,p],[x,top+.39,s],.62,.06,snow);
        beam([x,height(p)-1.5,p],[x,y-1.5,s],.76,1.35,paint.dark);
        beam([x,h,p],[2*c-x,top,s],.17,.19,paint.main);
        const forward=f<=.5;
        for(const d of sides)
          beam([x+d*.142,forward?h:height(p)-1,p],[x+d*.142,forward?y-1:top,s],.129,.26,paint.main);
        if(tier>1) {
          // Lacing runs up the slender posts, visible through the left glass.
          const n=Math.floor((top-y)/.79);
          for(let k=0;k<n;k++) {
            const edge=x+side*(w*.5+.018),q=k%2?.44:-.44;
            trim.beam([edge,y+.79*k,s+q*w],[edge,y+.79*(k+1),s-q*w],.061,.055,paint.edge);
          }
        }
      }
      if(j%2===0&&(!last||j||i===1)) portal(K,c,r,s,top,y+7.47,false);
    }
  }

  // Saint-Lambert lift machinery. The deck stays in the lowered position.
  for(const s of [nodes[1],nodes[2]]) {
    const y=height(s);
    for(const side of sides) {
      const x=c+side*r;
      for(const d of sides) column(x,s+d*2.2,y-2.2,y+29.5,.83,.85);
      for(let k=0;k<7;k++) {
        for(const d of sides) beam([x,y+4*k,s+d*2.2],[x,y+4*k+4,s-d*2.2],.22,.26,paint.edge);
      }
      box(x,y+20.47,s,1.27,6.28,3.61,0x878279);
      for(const d of sides) trim.box(x,y+25.82,s+d*1.56,.118,5.61,.123,zinc);
      lights.box(x,y+32.73,s,.24,.35,.24,0xff250e);
    }
    box(c,y+28.45,s,2*r+4.1,1.25,6.28,paint.main);
    box(c,y+30.54,s,2*r+2,3.05,5.17,0x807162);
    box(c,y+32.22,s,2*r+3.4,.32,6.34,snow);
    for(const d of sides) for(let k=-3;k<=3;k++)
      trim.box(c+k*1.66,y+30.69,s+d*2.62,1.04,1.38,.1,0x2a3b42);
  }
}

function freight(group,{height}) {
  // As the quake starts, a southbound freight makes an emergency stop.
  // Position is a function of game time so scrubbing and restarts agree.
  const cars=Array.from({length:10},(_,index)=>({
    index, type:index?['blue','tank','oxide'][index%3]:'engine',
    offset:index?19.1+16.5*(index-1):0
  }));
  const stock=rollingStock(group,cars),pose=new T.Object3D(),offset={};
  return (time,intensity)=>{
    const t=Math.min(time,48), head=318-12*t+.25*Math.max(0,t-24)**2;
    for(const car of cars) {
      const s=head+car.offset;
      roadDisp('vi',s,-3.87,time,intensity,offset);
      pose.position.set(-3.87+offset.dl,height(s)+2.68+offset.dy,-s);
      pose.rotation.x=Math.atan((height(s+8)-height(s-8))/16);
      pose.updateMatrix();
      stock.set(car,pose,true);
    }
    stock.commit();
  };
}

const builders={jc:cartier,lt:laviolette,hm:mercier,vi:victoria};

export function buildSteel(group,tex,spec,tier) {
  const K=steelWork(group,tex,spec,tier,palette[spec.id]);
  const {piers,approaches}=steelPlan(spec);
  for(const pier of piers) K.pier(...pier);
  for(const span of approaches) viaduct(K,...span);
  builders[spec.id](K,group);
  K.finish();
  if(spec.id==='vi'&&typeof document!=='undefined') {
    const animate=freight(group,spec);
    animate(0,0);
    return animate;
  }
}
