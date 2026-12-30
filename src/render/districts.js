// Footprints in local ENU metres. Keep cladding, roof and equipment in
// one indexed batch so the renderer can cull whole neighbourhoods.
import * as THREE from 'three';
import { facadeBays } from './facades.js';

const code = {house:1, residential:2, brick:3, industrial:4, office:5, glass:6, hotel:7, metal:8, concrete:9};
const palette = [
  [.45,.37,.31], [.66,.62,.54], [.34,.35,.34], [.65,.68,.7],
  [.38,.22,.16], [.49,.52,.54], [.20,.23,.26], [.63,.56,.45],
];
const clay = [[.33,.135,.083],[.44,.24,.16],[.58,.42,.27],[.27,.19,.155]];
const len = (a,b) => Math.hypot(b[0]-a[0], b[1]-a[1]);
const between = (a,b,t) => [a[0]+t*(b[0]-a[0]), a[1]+t*(b[1]-a[1])];

// A pitched roof belongs to a particular plan, not to an arbitrary fan of
// triangles. For rectangular homes run a ridge along the longest walls.
function eaves(pts,a,ux,uy,area) {
  // Project onto the main wall so small porches and returns do not turn
  // typical detached houses into flat-roofed apartment blocks.
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  for (const p of pts) {
    const dx=p[0]-a[0],dy=p[1]-a[1];
    const x=dx*ux+dy*uy, y=dy*ux-dx*uy;
    x0=Math.min(x,x0);x1=Math.max(x,x1);
    y0=Math.min(y,y0);y1=Math.max(y,y1);
  }
  if (area < .82*(x1-x0)*(y1-y0)) return null;
  const at=(x,y)=>[a[0]+x*ux-y*uy,a[1]+x*uy+y*ux];
  const quad=[at(x0,y0),at(x1,y0),at(x1,y1),at(x0,y1)];
  if(y1-y0>x1-x0)quad.push(quad.shift());
  return quad;
}

export function districtMesh(list, hf, mat, shadeAt) {
  const P=[], C=[], W=[], index=[];
  const vertex = (p,y,color,shade,x=0,v=0,h=0,type=0) => {
    P.push(p[0],y,-p[1]);
    C.push(color[0]*shade,color[1]*shade,color[2]*shade);
    W.push(x,v,h,type);
  };
  function wall(a,b,lo,hi,c,light,style=0,seed=0,buried=0) {
    const k=P.length/3, bays=style ? facadeBays(len(a,b),style) : 0;
    const h=hi-lo, slot=style+seed;
    const shade=light*(style ? .43 : .71);
    vertex(a,lo-buried,c,shade,0,-buried,h,slot);
    vertex(b,lo-buried,c,shade,bays,-buried,h,slot);
    vertex(b,hi,c,light,bays,h,h,slot);
    vertex(a,hi,c,light,0,h,h,slot);
    index.push(k,k+1,k+2,k,k+2,k+3);
  }
  function cap(pts,top,c,light) {
    const k=P.length/3;
    for (const p of pts) vertex(p,top,c,light);
    if (pts.length===4) {
      const [a,b,d,e]=pts;
      // Choose the inside diagonal even on a concave quadrilateral.
      const turn=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
      if (turn(a,b,d)>=0 && turn(d,e,a)>=0) index.push(k,k+1,k+2,k,k+2,k+3);
      else index.push(k,k+1,k+3,k+1,k+2,k+3);
    } else {
      const contour=pts.map(p=>new THREE.Vector2(...p));
      // Earcut returns counterclockwise ENU. East cross North points up.
      for (const [a,b,c] of THREE.ShapeUtils.triangulateShape(contour,[])) index.push(k+a,k+b,k+c);
    }
  }
  function penthouse(center,ux,uy,w,d,y,h) {
    const rect=[[-w,-d],[w,-d],[w,d],[-w,d]].map(([a,b])=>
      [center[0]+a*ux-b*uy,center[1]+a*uy+b*ux]);
    for(let i=0;i<4;i++)wall(rect[i],rect[(i+1)%4],y-.1,y+h,[.23,.26,.29],.85);
    cap(rect,y+h,[.69,.73,.78],.93);
  }
  for (const b of list) {
    const pts=b.pts, n=pts.length;
    if(n<3) continue;
    let area=0, high=-Infinity, low=Infinity, cx=0, cy=0, longest=0, side=0;
    for(let i=0;i<n;i++){
      const a=pts[i], next=pts[(i+1)%n], [x,y]=a;
      area+=(x*next[1]-y*next[0])*.5;
      const base=hf.sample(x,y), d=len(a,next);
      high=Math.max(high,base);low=Math.min(low,base);
      if(d>longest){longest=d;side=i}
      cx+=x/n; cy+=y/n;
    }
    if(Math.abs(area)<1) continue;
    if(area<0){pts.reverse();area=-area;side=(2*n-2-side)%n}
    const a=pts[side], next=pts[(side+1)%n], ux=(next[0]-a[0])/longest,uy=(next[1]-a[1])/longest;
    // Keep the layout stable when another footprint is added or removed.
    let state=(Math.imul(Math.round(cx*4),73856093)^Math.imul(Math.round(cy*4),19349663))>>>0;
    const rnd=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
    const seed=.01+rnd()*.96, radius=Math.hypot(cx,cy);
    const home=b.h<=9.2 && area<310 && !b.style;
    const style=code[b.style] || (home ? (seed<.29 ? 3:1) : b.h>24 ? (seed<.5 ? 2:5) :
      area>1200 ? 4 : seed<.43 ? 3:2);
    const paletteSet=style===3 ? clay:palette;
    const tint=.76+rnd()*.21;
    const color=b.color || paletteSet[Math.floor(rnd()*paletteSet.length)];
    const base=b.base ?? Math.max(.75,low+Math.min((high-low)*.43,Math.max(1,b.h*.56)));
    const start=base+(b.bottom||0);
    const foundation=b.bottom ? 0:Math.max(1.5,base-low+1.2);
    const pitched=home && longest<29 && area>52 && seed<.92 && eaves(pts,a,ux,uy,area);
    const rise=pitched ? Math.min(3.9,len(pitched[0],pitched[3])*(.18+.135*rnd())) : 0;
    const top=base+b.h-.46*rise, snow=[.81,.85,.91];
    const lighting=shadeAt ? shadeAt(cx,cy,b.h) : 1;
    const cover=(.47+rnd()*.5)*lighting;
    const light=tint*(.55+.45*lighting);
    for(let i=0;i<n;i++) wall(pts[i],pts[(i+1)%n],start,top,color,light,style,seed,foundation);
    if (pitched) {
      const p=pitched;
      if (radius<1820) {
        for(let i=0;i<4;i++)wall(p[i],p[(i+1)%4],top-.29,top,[.13,.12,.12],.94);
      }
      const left=between(p[0],p[3],.5), right=between(p[1],p[2],.5);
      const inset=seed<.58?0:Math.min(.38,rise/longest*1.22);
      const ridge=[between(left,right,inset),between(right,left,inset)];
      for(let i=0;i<4;i++){
        const k=P.length/3, end=i%2===1, gable=end && !inset;
        const c=gable?color:snow;
        const light=gable?tint*lighting:cover;
        vertex(p[i],top,c,light*.88);
        vertex(p[(i+1)%4],top,c,light*.88);
        vertex(ridge[i<2?1:0],top+rise,c,light);
        index.push(k,k+1,k+2);
        if(!end){
          vertex(ridge[i?1:0],top+rise,c,light);
          index.push(k,k+2,k+3);
        }
      }
      if(radius<1250 && seed<.48)penthouse(between(left,right,.74),ux,uy,.49,.43,top,rise+1.22);
    } else {
      cap(pts,top,b.roof || snow,cover);
      if (b.detail!==false && style<8 && area>360 && (b.h>13||radius<1800)) {
        // Set the service box just inside a long uninterrupted facade.
        const depth=Math.min(5,area/longest*.16,longest*.11);
        const mid=between(a,next,.52);
        const center=[mid[0]-uy*(depth+2),mid[1]+ux*(depth+2)];
        let inside=false;
        for(let i=0;i<n;i++){
          const [x,y]=pts[i],[X,Y]=pts[(i+1)%n];
          if((y>center[1])!==(Y>center[1]) && center[0]<(X-x)*(center[1]-y)/(Y-y)+x) inside=!inside;
        }
        if(inside && depth>.75)penthouse(center,ux,uy,Math.min(longest*.17,7),depth,top,1.5+rnd()*1.9);
      }
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(P,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(C,3));
  geo.setAttribute('aWall',new THREE.Float32BufferAttribute(W,4));
  geo.setIndex(index);geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}
