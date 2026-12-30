// Structural joints, anchorage hardware and roadside reflectors.
// Repeated hardware shares four material batches; the tower ribs share
// the motion of the tapered legs and the parapets follow deck displacement.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patchDeckMaterial } from './deckShader.js';
import { deckBaseY, PL } from '../sim/constants.js';
import { rampMouths } from './approaches.js';

export function towerRibs(parts,top) {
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
      for(const face of [-1,1]){
        parts.push(new THREE.BoxGeometry(.704*w,.12,.21).translate(center,y,face*.575*w));
        parts.push(new THREE.BoxGeometry(.16,.12,.82*w).translate(center+face*.5*w,y,0));
      }
    }
  }
}
function signSurface(message,subline) {
  const c=document.createElement('canvas'); c.width=1024;c.height=512;
  const g=c.getContext('2d');
  g.fillStyle='#1a5847';g.fillRect(0,0,1024,512);
  g.lineWidth=15;g.strokeStyle='#e2eddf';g.beginPath();g.roundRect(17,17,990,478,44);g.stroke();
  g.fillStyle='#e2eddf'; g.textAlign='center';
  g.font='600 127px Arial';g.fillText(message,512,216,910);
  g.font='600 98px Arial';g.fillText(subline,512,374,890);
  const tex=new THREE.CanvasTexture(c); tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=8;
  return patchDeckMaterial(new THREE.MeshStandardMaterial({map:tex,roughness:.54,emissiveMap:tex,emissive:0x737373}));
}
export function bridgeDetails(group,hs,cableY) {
  const paint=[],dark=[],amber=[],silver=[];
  function part(set,x,y,s,w,h,d,ry=0){
    set.push(new THREE.BoxGeometry(w,h,d).rotateY(ry).translate(x,y,-s));
  }
  for(const side of [-1,1]){
    const edge=side*13.208;
    for(let s=-824; s<845; s+=8) {
      const y=deckBaseY(s);
      if (rampMouths(false,side).some(([lo,hi])=>s>lo && s<hi)) continue;
      part(dark,edge,y+.46,s,.036,.79,.042);
      part(dark,edge,y+.185,s+.34,.049,.091,.46);
      if(s%16) continue;
      // Retroreflective paddles and zinc rail base shoes.
      part(dark,edge,y+.785,s,.107,.29,.15);
      part(silver,edge,y+.789,s-.083,.098,.219,.021);
      part(amber,edge,y+.791,s-.099,.081,.171,.022);
      part(dark,side*.136,y+.808,s,.15,.115,.22);
      part(amber,side*.136,y+.813,s-.116,.128,.07,.022);
    }
    for(const s of hs){
      const y=cableY(s), x=side*14.6;
      const rot=Math.atan2(cableY(s+1)-cableY(s-1),2);
      for(const dz of [-.405,.405]){
        const cap=new THREE.CylinderGeometry(.424,.424,.21,12).rotateX(Math.PI/2+rot);
        paint.push(cap.translate(x,y+dz*Math.tan(rot),-s-dz));
      }
      part(dark,x,y-.386,s,.39,.28,1.1);
      for(const dz of [-.35,.35]) {
        part(paint,x,y-.628,s+dz,.275,.375,.246);
        part(dark,x,y-.818,s+dz,.215,.087,.218);
      }
    }
    for(const sgn of [-1,1]){
      const base=sgn*(PL.anch+6),yb=deckBaseY(base);
      part(paint,side*18.48,yb+2.02,base,9.18,.268,22.36);
      for(let i=-4;i<=4;i++){
        part(dark,side*13.956,yb+1.38,base+2.4*i,.054,1.2,.08);
        part(silver,side*13.91,yb+1.62,base+2.4*i,.091,.104,.109);
      }
    }
  }
  for(const [s,line1,line2] of [[-498,'Pont','Pierre-Laporte'],[486,'Québec','Sainte-Foy']]) {
    const y=deckBaseY(s);
    for(const x of [13.29,13.69])part(dark,x,y+1.914,s,.095,2.78,.113);
    part(paint,13.51,y+3.48,s,3.94,2,.148);
    const face=new THREE.PlaneGeometry(3.884,1.95).translate(13.51,y+3.48,-s+.08);
    const marker=new THREE.Mesh(face,signSurface(line1,line2)); marker.receiveShadow=true;
    group.add(marker);
  }
  for(const [geos,opts] of [
    [silver,{color:0xadb1b5,metalness:.7,roughness:.38}],
    [paint,{color:0x858788,metalness:.52,roughness:.42}],
    [dark,{color:0x333336,metalness:.37,roughness:.62}],
    [amber,{color:0xf68f31,emissive:0xf28b28,emissiveIntensity:.88,roughness:.28}]
  ]) {
    const m=patchDeckMaterial(new THREE.MeshStandardMaterial(opts));
    const mesh=new THREE.Mesh(mergeGeometries(geos),m);
    mesh.receiveShadow=true;
    group.add(mesh);
  }
}
