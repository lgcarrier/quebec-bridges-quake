// Steelwork on the Pierre-Laporte towers, suspension and anchor blocks.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patchDeckMaterial, deckDepthMaterial } from './deckShader.js';
import { DECK_HALF, deckBaseY, PL } from '../sim/constants.js';

export function towerRibs(parts,top,legGeo) {
  for (const sign of [-1,1]){
    function profile(y){
      const k=(y-5.5)/(top+1.5-5.5);
      return { center:sign*(17.6-1.7*k), w:4.4-1.3*k };
    }
    // Vertical plate ribs follow the taper, including the shoulder at the corner.
    for(const face of [-1,1]) for(const fraction of [-.32,-.16,0,.16,.32]) {
      const beam=new THREE.BoxGeometry(.112,top-4,.144,1,12,1);
      const p=beam.attributes.position;
      for(let i=0;i<p.count;i++){
        const y=p.getY(i)+(top+7)*.5, {center,w}=profile(y);
        p.setXYZ(i,center+fraction*w+p.getX(i),y,face*w*.575+p.getZ(i));
      }
      parts.push(beam);
    }
    for(let y=10;y<top;y+=5.75){
      const {center,w}=profile(y);
      // Continuous flange around the re-entrant corners of the leg.
      parts.push(legGeo(y-.065,y+.065,w+.19,w+.19,center,center,1));
    }
  }
}
export function bridgeDetails(group,hs,cableY) {
  const moving=[],fixed=[];
  const paint=new THREE.Color(0x858788), dark=new THREE.Color(0x3f4246), silver=new THREE.Color(0xadb1b5);
  function part(set,color,geo,x,y,s) {
    const rgb=new Float32Array(geo.attributes.position.count*3);
    for(let i=0;i<rgb.length;i+=3) color.toArray(rgb,i);
    geo.setAttribute('color',new THREE.BufferAttribute(rgb,3));
    set.push(geo.translate(x,y,-s));
  }
  const box=(w,h,d)=>new THREE.BoxGeometry(w,h,d);
  for(const side of [-1,1]){
    for(const s of hs){
      const y=cableY(s), x=side*DECK_HALF;
      const rot=Math.atan2(cableY(s+1)-cableY(s-1),2);
      // Incline the clamp bed with the main cable. The clevises and their
      // paired lower sockets stay vertical, each at its own station.
      for(const dz of [-.405,.405]){
        const cap=new THREE.CylinderGeometry(.432,.432,.21,10).rotateX(Math.PI/2+rot);
        part(moving,paint,cap,x,cableY(s+dz),s+dz);
      }
      part(moving,dark,box(.43,.29,1.31).rotateX(rot),x,y-.386,s);
      // Flare the shoe into the girder below the slab, keeping it clear
      // of the service walk and the rail posts above the pavement.
      const shoe=box(.35,1.18,1.42), p=shoe.attributes.position;
      for(let i=0;i<p.count;i++) if(p.getY(i)<0 && p.getX(i)*side<0)
        p.setX(i,p.getX(i)-side*.24);
      shoe.computeVertexNormals();
      part(moving,dark,shoe,x+side*.115,deckBaseY(s)-.405,s);
      for(const dz of [-.35,.35]) {
        const head=cableY(s+dz);
        part(moving,paint,box(.275,.375,.246),x,head-.628,s+dz);
        part(moving,dark,box(.215,.087,.218),x,head-.818,s+dz);
        part(moving,paint,box(.27,.29,.34),x+side*.04,deckBaseY(s+dz)+.269,s+dz);
      }
    }
    for(const sgn of [-1,1]){
      const base=sgn*(PL.anch+6),yb=deckBaseY(base);
      part(fixed,paint,box(9.18,.268,22.36),side*18.48,yb+2.02,base);
      // Inclined steel socket on a fixed plinth. The cable terminates
      // below the cover rather than passing through a corner of the block.
      const s=sgn*(PL.anch-3), x=side*(DECK_HALF+2.8);
      const rot=Math.atan2(cableY(s+1)-cableY(s-1),2)+sgn*Math.PI/2;
      part(fixed,dark,box(1.87,.43,2.73),x,yb+2.29,s);
      part(fixed,paint,new THREE.CylinderGeometry(.56,.81,1.93,16).rotateX(rot),x,cableY(s),s);
      const rim=s-sgn*.91;
      part(fixed,silver,new THREE.CylinderGeometry(.65,.65,.19,16).rotateX(rot),x,cableY(rim),rim);
      // Clamp the flared socket to the anchor plate. The side stays and
      // bolts sit beyond the cable jacket, even on the steeper south face.
      for(const dir of [-1,1]){
        part(fixed,paint,box(.106,.267,1.63),x+dir*.626,yb+2.563,s);
        for(const dz of [-1.11,0,1.11]) {
          const bolt=x+dir*.793;
          part(fixed,paint,new THREE.CylinderGeometry(.105,.105,.049,12),bolt,yb+2.52,s+dz);
          part(fixed,silver,new THREE.CylinderGeometry(.074,.074,.091,6),bolt,yb+2.58,s+dz);
        }
      }
      for(let i=-4;i<=4;i++){
        part(fixed,dark,box(.107,1.2,.08),side*13.966,yb+1.38,base+2.4*i);
        part(fixed,silver,box(.091,.104,.109),side*13.89,yb+1.62,base+2.4*i);
      }
    }
  }
  for(const geos of [moving,fixed]) {
    const m=new THREE.MeshStandardMaterial({vertexColors:true,metalness:.51,roughness:.46});
    const mesh=new THREE.Mesh(mergeGeometries(geos),geos===moving ? patchDeckMaterial(m,{cable:true}) : m);
    if(geos===moving) mesh.customDepthMaterial=deckDepthMaterial({cable:true});
    mesh.receiveShadow=true;
    group.add(mesh);
  }
}
