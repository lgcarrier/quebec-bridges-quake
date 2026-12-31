import { leftRail, regionLights, regionMarkers, regionMouths } from './bridgeStations.js';
// Split the concrete, rails and fittings at actual 4 m deck joints.
// No triangle can bridge two falling panels, even in the shadow pass.
import * as T from 'three';
import { PL, roadHeight } from '../sim/constants.js';
import { rampMouths } from './approaches.js';
import { plLamps } from './bridgeLamps.js';
import { markers,markerHalf,shorePortals,portalHalf,railAxis } from './bridgeStations.js';
import { patchDeckMaterial,deckDepthMaterial } from './deckShader.js';

const sides=[-1,1];
const parapet=[[-.25,-.03],[-.25,.82],[-.21,.86],[.19,.86],[.23,.82],[.23,-.03]];
const median=[[-.6,-.03],[-.6,0],[-.42,.08],[-.28,.33],[-.12,.81],[.12,.81],[.28,.33],[.42,.08],[.6,0],[.6,-.03]];
const cube=new T.BoxGeometry();
const ring=Array.from({length:8},(_,i)=>[Math.cos(Math.PI*i/4),Math.sin(Math.PI*i/4)]);
const zinc=[.39,.425,.458], steel=[.245,.27,.296], dark=[.078,.084,.092], cap=[.58,.6,.63];
const amber=[3.45,1.13,.083], white=[2.06,2.13,2.21];

// All stations have a solid concrete sill. Tubes end at pole collars or
// the end plate of a sign base instead of passing through the uprights.
export function railSockets(qb,side) {
  const sockets=[];
  if (!qb) {
    for(const p of plLamps()) if(p.side===side) sockets.push([p.s,.135]);
    if(side===1) for(const p of markers) sockets.push([p.s,markerHalf-.003]);
  }
  for(const p of shorePortals)
    if(p.qb===qb && (qb || side===Math.sign(p.s))) sockets.push([p.s,portalHalf-.003]);
  return sockets.sort((a,b)=>a[0]-b[0]);
}

function batch(textured=false) {
  const position=[],color=[],uv=[],panel=[],rise=[],index=[];
  const put=(x,h,s,tint,u=0,v=0)=>{
    const i=rise.length;
    position.push(x,context.y+(s-context.start)*context.grade+h,-s);
    color.push(...tint); if(textured)uv.push(u,v); rise.push(h); panel.push(context.start+2,context.column);
    return i;
  };
  const quad=(a,b,c,d,flip=false)=>{
    if(flip) index.push(a,c,b,b,c,d);
    else index.push(a,b,c,b,d,c);
  };
  const box=(x,h,s,w,dy,d,tint)=>{
    const start=rise.length,attr=cube.attributes.position;
    for(let i=0;i<attr.count;i++) put(x+attr.getX(i)*w,h+attr.getY(i)*dy,s-attr.getZ(i)*d,tint);
    for (const j of cube.index.array) index.push(start+j);
  };
  // Share ring vertices on the circumference, but not on the cut faces.
  const tube=(x,h,a,b,r,tint)=>{
    const n=ring.length,first=rise.length;
    for(const s of [a,b]) for(const [u,v] of ring) put(x+r*u,h+r*v,s,tint);
    for(let i=0;i<n;i++){
      const p=first+i,q=first+(i+1)%n;
      quad(p,p+n,q,q+n);
    }
    const end=rise.length;
    for(const s of [a,b]) for(const [u,v] of ring) put(x+r*u,h+r*v,s,tint);
    for(let j=1;j<n-1;j++) index.push(end,end+j,end+j+1,end+n,end+n+j+1,end+n+j);
  };
  const wall=(axis,dir,profile,a,b)=>{
    const pour=1+.048*Math.sin(context.start*.22+axis)+.04*Math.sin(context.start*.078);
    let arc=0;
    const edges=[];
    for(let j=0;j<profile.length;j++){
      const [x,h]=profile[j];
      if(j) arc+=Math.hypot(x-profile[j-1][0],h-profile[j-1][1]);
      const shade=pour*(.34+.62*T.MathUtils.smoothstep(h,0,.41)+.17*T.MathUtils.smoothstep(h,.77,.855));
      edges.push([axis+dir*x,h,arc,[shade,shade,shade]]);
    }
    // Recess the end of every second pour. A narrow shaded bevel keeps
    // the expansion joint legible without a coplanar stripe on the wall.
    const joint=profile===parapet && a%8===0 && b-a>.1;
    const start=joint?a+.029:a;
    const vertex=([x,h,v,col],s)=>put(x,h,s,col,s*.32,.24+v*.32);
    const lip=([x,h,v])=>[x+(axis-x)*.065,h-.014*Math.max(h,0),v,[.48,.48,.48]];
    for(let j=1;j<edges.length;j++){
      const lo=edges[j-1],hi=edges[j];
      if(joint)quad(vertex(lip(lo),a),vertex(lip(hi),a),vertex(lo,start),vertex(hi,start),dir<0);
      quad(vertex(lo,start),vertex(hi,start),vertex(lo,b),vertex(hi,b),dir<0);
    }
    // The soffit becomes visible as the slab turns over.
    const left=edges[0],right=edges.at(-1);
    if(joint)quad(vertex(lip(left),a),vertex(lip(right),a),vertex(left,start),vertex(right,start),dir>0);
    quad(vertex(left,start),vertex(right,start),vertex(left,b),vertex(right,b),dir>0);
    // Closed end faces at each joint and each slip-road opening. A fan
    // about the centre foot also covers the flared base of the Jersey.
    for (const s of [a,b]) {
      const end=(x,h)=>put(x,h,s,[.68,.68,.68],x*.32,h*.32);
      const root=end(axis,-.03);
      const profileEnd=s===a && joint?edges.map(lip):edges;
      let prev=end(...profileEnd[0]);
      for(let j=1;j<edges.length;j++) {
        const cur=end(...profileEnd[j]);
        if((s===a)===(dir>0))index.push(root,cur,prev);
        else index.push(root,prev,cur);
        prev=cur;
      }
    }
  };
  const finish=(parent,material,depth,name)=>{
    if(!index.length)return;
    const g=new T.BufferGeometry();
    for(const [key,array,n] of [['position',position,3],['color',color,3],['aPanel',panel,2],['aHeight',rise,1]])
      g.setAttribute(key,new T.Float32BufferAttribute(array,n));
    if(material.map)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(index);g.computeVertexNormals();
    const mesh=new T.Mesh(g,material);
    mesh.name=name;mesh.receiveShadow=mesh.castShadow=true;
    mesh.customDepthMaterial=depth;
    parent.add(mesh);
  };
  const context={};
  return {context,box,tube,wall,finish};
}

// The lower, thinner rail on the maintenance walk stops at the anchor
// blocks. Its posts sit inboard of the twin suspension rods and sockets.
function serviceWalk(m,side,a,b,from,to) {
  const x=side*14.445,anchor=PL.anch+6;
  if(b<=a)return;
  for(const dir of sides) {
    const lo=dir*anchor-11,hi=dir*anchor+11;
    if(a<hi && b>lo) {
      if(a<lo)b=lo;
      else if(b>hi)a=hi;
      else return;
    }
  }
  if(b<=a)return;
  const middle=(a+b)/2;
  for(const y of [.58,1.14])m.box(x,y,middle,.052,.049,b-a,steel);
  const post=at=>m.box(x,.577,at,.064,1.165,Math.min(.058,b-a),steel);
  post(middle);
  if(b-a>1){
    if(a===from || a===-760)post(a+.05);
    if(b===to || b===716)post(b-.05);
  }
}

function hardware(m,x,side,a,b,sockets,terminalStart,terminalEnd,qb) {
  const mount=s=>{
    // Seat the stanchion behind the pair of rails, with formed saddles.
    m.box(x+side*.075,.875,s,.209,.036,.244,steel);
    m.box(x+side*.105,1.166,s,.084,.556,.083,zinc);
    for(const y of [1.08,1.42]) m.box(x+side*.063,y,s,.106,.107,.121,steel);
    m.box(x+side*.105,1.449,s,.096,.021,.097,cap);
  };
  const station=(a+b)/2;
  for(const h of [1.08,1.42]) {
    let at=terminalStart?a+.067:a;
    for(const [s,w] of sockets) {
      if(s+w<=a || s-w>=b) continue;
      if(at<s-w) m.tube(x,h,at,s-w,.057,zinc);
      at=s+w;
    }
    const end=terminalEnd?b-.067:b;
    if(at<end)m.tube(x,h,at,end,.057,zinc);
    if(!terminalStart && !sockets.some(([s,w])=>Math.abs(a-s)<w+.155) && b-a>.18)
      m.tube(x,h,a+.007,a+.14,.065,steel);
    for(const [s,w] of sockets)if(w>.4) {
      if(s-w>a+.105 && s-w<=b)m.tube(x,h,s-w-.098,s-w,.08,steel);
      if(s+w<b-.105 && s+w>=a)m.tube(x,h,s+w,s+w+.098,.08,steel);
    }
    if(terminalStart)m.tube(x,h,a,a+.085,.072,dark);
    if(terminalEnd)m.tube(x,h,b-.085,b,.072,dark);
  }
  const posts=[];
  const inset=Math.min(.146,(b-a)*.5);
  if(terminalStart)posts.push(a+inset);
  if(terminalEnd)posts.push(b-inset);
  for(let s=Math.ceil((a-1)/2)*2+1;s<b;s+=2) {
    if(s-a<.128 || b-s<.128 || posts.some(p=>Math.abs(s-p)<.78))continue;
    if(!sockets.some(([p,w])=>Math.abs(s-p)<w+.17))posts.push(s);
  }
  for(const s of posts)mount(s);
  // The amber reflector identifies the median. The white outer reflector
  // has a dark bezel and a real clip around the foot of the upright.
  if(posts.length && (terminalStart || terminalEnd || Math.floor(station/4)%4===0)) {
    const s=posts[0],dir=qb ? 1 : side;
    m.box(x+side*.011,.975,s,.147,.159,.105,dark);
    m.box(x+side*.007,.975,s-dir*.056,.113,.123,.019,cap);
    m.box(x+side*.007,.975,s-dir*.068,.088,.102,.009,qb && side<0 ? amber : white);
  }
}

export function roadBarriers(group,tex,qb,start,end,spec) {
  const opts={qb,panel:true,upright:true}, route=spec?.id ?? (qb?'qb':'pl');
  const depth=deckDepthMaterial(opts);
  const concrete=patchDeckMaterial(new T.MeshStandardMaterial({
    map:tex.concrete_wall_008_diff,normalMap:tex.concrete_wall_008_nor,
    roughnessMap:tex.concrete_wall_008_rough,color:0xb0bac6,roughness:.92,vertexColors:true,
  }),opts);
  const metal=patchDeckMaterial(new T.MeshStandardMaterial({
    vertexColors:true,roughness:.46,metalness:.59,
  }),opts);
  const spans=[];
  for(const side of sides) {
    const sockets=spec ? regionLights(spec).filter(p=>p.side===side).map(p=>[p.s,.135]) : railSockets(qb,side);
    if(spec) {
      for(const s of [-spec.half-44,spec.half+44]) if(qb || Math.sign(s)===side)
        sockets.push([s,portalHalf]);
      if(side>0) for(const {s} of regionMarkers(spec)) sockets.push([s,markerHalf]);
      sockets.sort((a,b)=>a[0]-b[0]);
    }
    let last=start;
    for(const [at,next] of [...(spec ? regionMouths(spec,side) : rampMouths(qb,side)),[end,end]]) {
      spans.push({side,sockets,a:last,b:at,axis:spec&&side<0 ? leftRail(spec) : railAxis(qb,side)});
      last=next;
    }
  }
  for(let first=Math.floor(start/4)*4;first<end;first+=192) {
    const wall=batch(true),metalwork=batch();
    for(let s=first;s<Math.min(end,first+192);s+=4) {
      const y=roadHeight(route,s),grade=(roadHeight(route,s+4)-y)/4;
      const panel=column=>{
        for(const context of [wall.context,metalwork.context])Object.assign(context,{start:s,y,grade,column});
      };
      if (!qb) {
        panel(-1.125);
        wall.wall(0,1,median,Math.max(start,s),Math.min(end,s+4));
        if(s%16===0 && s+1.2<end && s+1>start)for(const side of sides) {
          metalwork.box(side*.067,.837,s+1,.103,.068,.182,dark);
          metalwork.box(side*.067,.839,s+1-side*.093,.088,.051,.015,amber);
        }
      }
      for(const span of spans){
        const a=Math.max(s,span.a),b=Math.min(s+4,span.b);
        if(b<=a)continue;
        const {side,axis,sockets}=span;
        panel(qb ? (side<0?(spec?.id==='jc'?-5.45:1.15):13.17) : side*13.6);
        wall.wall(qb&&side<0?axis+.02:axis,side,parapet,a,b);
        hardware(metalwork,axis,side,a,b,sockets,a===span.a,b===span.b,qb);
        if(!qb && !spec)serviceWalk(metalwork,side,Math.max(a,-760),Math.min(b,716),span.a,span.b);
      }
    }
    wall.finish(group,concrete,depth,'Concrete barriers');
    metalwork.finish(group,metal,depth,'Guardrails');
  }
}
