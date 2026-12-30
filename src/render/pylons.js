// Scenic lattice towers, ENU metres from the same origin as the buildings.
// © OpenStreetMap contributors (ODbL) ways 96664413, 101905340,
// 101906197, 1317887665 and the paired shore towers. The western anchor
// portals turn through almost a right angle. The unused alignment has no
// conductors over the St. Lawrence.
// https://www.openstreetmap.org/copyright
// Profiles and sag are visual estimates for this game's terrain and water.
// https://hydroquebec.com/comprendre/transport/types-pylones.html
// https://publications.gc.ca/collections/collection_2026/mpo-dfo/Fs74-53-2026-4-fra.pdf#page=38
import * as THREE from 'three';

// [east, north, approximate height, kind]. The long crossing runs from
// 'north' or 'portal' to 'south'. The short inland towers use fewer braces.
const west = [
  [-2253,1327,47],[-1957,1019,51],[-1663,712,50],[-1262,663,51],
  [-934,605,49],[-731,554,45],[-642,527,49,'portal'],[-425,-543,81,'south'],
  [-330,-1012,46,'anchor'],[-56,-1278,42],[55,-1387,47],[574,-1410,48],
  [882,-1429,47],[1225,-1448,49],[1553,-1772,43],[1914,-2135,46]
];
const middle = [
  [-785,1488,32],[-569,1261,32],[-522,1212,31],[-436,977,35],[-421,837,35],
  [-293,527,58,'north'],[103,-437,61,'south'],[217,-710,36],[126,-884,36],
  [42,-1258,32],[-18,-1526,34],[-88,-1838,33],[-146,-2097,32]
];
const unused = [
  // A 12 m shift keeps the fourth foundation inside the modelled ramp.
  [-589,1258,32],[-538,1204,31],[-482,1036,32],[-453,838,35],
  [-321,517,58,'north'],[75,-449,61,'south'],[188,-718,36],[94,-890,36],
  [14,-1240,32],[-40,-1486,34],[-92,-1717,33]
];

export function buildPylons(group, hf) {
  const pos=[], colors=[], indices=[], wires=[];
  const steel=[.40,.44,.46], web=[.25,.28,.29], feet=[.32,.30,.26], ceramic=[.065,.105,.108];
  const axis = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3();

  // Triangular tubes leave a solid silhouette without cylinder tessellation.
  function member(a,b,r,color=steel) {
    const k=pos.length/3;
    axis.subVectors(b,a).normalize();
    u.set(0,1,0);
    if (Math.abs(axis.y)>.92) u.set(1,0,0);
    u.cross(axis).normalize();
    v.crossVectors(axis,u);
    for(const p of [a,b]) for(const [x,y] of [[1,0],[-.5,.866],[-.5,-.866]]) {
      pos.push(p.x+r*(x*u.x+y*v.x),p.y+r*(x*u.y+y*v.y),p.z+r*(x*u.z+y*v.z));
      colors.push(...color);
    }
    for(let i=0;i<3;i++) {
      const j=(i+1)%3;
      indices.push(k+i,k+j,k+j+3, k+i,k+j+3,k+i+3);
    }
  }

  function tower(line,i,large) {
    const [x,y,h,kind]=line[i], ground=hf.sample(x,y);
    const [ax,ay]=line[Math.max(i-1,0)], [bx,by]=line[Math.min(i+1,line.length-1)];
    const portal=kind==='portal'||kind==='anchor';
    const crossing=kind==='north'||kind==='south'||kind==='portal';
    const fine=crossing||Math.hypot(x,y)<1150;
    const angle=portal ? .28 : Math.atan2(bx-ax,ay-by);
    const c=Math.cos(angle), s=Math.sin(angle);
    const p=(side,height,depth=0) => new THREE.Vector3(
      x+side*c-depth*s,ground+height,-y-side*s-depth*c);
    const radius=crossing ? .29 : large ? .235 : .19;
    const span=portal?22:large?17:crossing?10.4:8.4;
    const level=h-(portal?2.8:2);
    const phase=span*.84;

    function shaft(offset,top,width,neck) {
      const count=crossing?7:fine?5:3;
      let last;
      for (let j=0;j<=count;j++) {
        const f=j/count, half=(neck+(width-neck)*(1-f)**1.4)*.5;
        const section=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>
          p(offset+a*half,1.2+(top-1.2)*f,b*half));
        for(let l=0;l<4;l++){
          const m=(l+1)%4;
          if(j===0){
            const foot=section[l].clone();
            foot.y=hf.sample(foot.x,-foot.z)-1.2;
            section[l].y=foot.y+2.6;
            member(foot,section[l],radius*3.15,feet);
          } else {
            member(last[l],section[l],radius);
            member(last[l],section[m],radius*.56,web);
            if (fine) member(last[m],section[l],radius*.56,web);
          }
          if (fine||j%2===0) member(section[l],section[m],radius*.65,web);
        }
        last=section;
      }
    }

    // Three vertical frames carry the large anchor gantry. The other
    // structures split into two forks above their tapered lower body.
    const waist=.59*h, neck=large?4.2:3.1;
    if(portal) {
      for(const side of [-1,0,1]) shaft(side*phase,level,7,3);
    } else {
      shaft(0,waist,h*.21,neck);
      for (const sign of [-1,1]) for(const depth of [-1,1]) {
        let a=p(sign*neck/2,waist,depth*neck/2);
        let b=p(sign*neck/2,waist,depth*neck/2);
        const panels=fine?3:1;
        for(let j=1;j<=panels;j++){
          const y=waist+(level-waist)*j/panels;
          const center=neck/2+(span*.54-neck/2)*j/panels;
          const inner=p(sign*(center-1.15),y,depth*1.2);
          const outer=p(sign*(center+1.15),y,depth*1.2);
          member(a,inner,radius); member(b,outer,radius);
          member(inner,outer,radius*.66,web);
          if(j>1) member(a,outer,radius*.65,web);
          a=inner;b=outer;
        }
      }
    }
    const panels=portal?12:fine?8:6;
    for(const sign of [-1,1]){
      const depth=sign*1.2;
      for(const height of [level,h]) member(p(-span,height,depth),p(span,height,depth),radius);
      for(let j=0;j<panels;j++){
        const side=span*(2*j/panels-1);
        member(p(side,j%2?h:level,depth),p(side+2*span/panels,j%2?level:h,depth),radius*.8,web);
      }
      member(p(sign*span,level,depth),p(sign*span,h,depth),radius*.75);
    }
    for(const side of [-span,0,span]) for(const height of [level,h]) {
      member(p(side,height,-1.2),p(side,height,1.2),radius);
    }
    return [-phase,0,phase].map(side=>{
      const bottom=p(side,level-(large?5:3.5));
      member(p(side-1.35,level),bottom,radius*.88,ceramic);
      member(p(side+1.35,level),bottom,radius*.88,ceramic);
      member(p(side,level,-1.2),p(side,level,1.2),radius);
      return bottom;
    });
  }

  // Parabolic approximation through both suspension points. Crossing sag
  // uses a shared low point for the three conductors despite uneven banks.
  function span(a,b,low) {
    const length=a.distanceTo(b);
    const sag=low ? .25*(Math.sqrt(a.y-low)+Math.sqrt(b.y-low))**2 : Math.min(18,length*.034);
    const segments=Math.max(4,Math.ceil(length/26));
    let prev=a;
    for(let j=1;j<=segments;j++) {
      const f=j/segments, next=a.clone().lerp(b,f);
      next.y-=4*f*(1-f)*sag;
      wires.push(prev.x,prev.y,prev.z,next.x,next.y,next.z);
      prev=next;
    }
  }
  for(const line of [west,middle,unused]){
    let prev;
    for(let i=0;i<line.length;i++) {
      const points=tower(line,i,line===west);
      if(prev && line!==unused){
        const low=line[i][3]==='south' ? (line===west?47:51) : 0;
        for(let k=0;k<3;k++)span(prev[k],points[k],low);
      }
      prev=points;
    }
  }

  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);geo.computeVertexNormals();
  const towers=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({
    vertexColors:true, roughness:.68, metalness:.25
  }));
  const wireGeo=new THREE.BufferGeometry();
  wireGeo.setAttribute('position',new THREE.Float32BufferAttribute(wires,3));
  const cables=new THREE.LineSegments(wireGeo,new THREE.LineBasicMaterial({
    color:0x414852,transparent:true,opacity:.6,depthWrite:false
  }));
  towers.name='Pylônes'; cables.name='Lignes aériennes';
  group.add(towers,cables);
}
