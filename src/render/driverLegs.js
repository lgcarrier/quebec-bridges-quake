import * as THREE from 'three';
import { mesh, V } from './trim.js';

const { sin, cos, PI, sqrt, exp } = Math;
const { smoothstep } = THREE.MathUtils;
const ridge=x=>exp(-x*x);

// A continuous strip around each leg. The outer seam and the two rows of
// topstitching stay in the same place on the cloth as the knee bends.
export function denim() {
  const n=512, data=new Uint8ClampedArray(n*n*4);
  let seed=491;
  for(let y=0;y<n;y++) for(let x=0;x<n;x++){
    const i=4*(x+y*n);
    const grain=(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
    const seam=Math.min(Math.abs(x-118),Math.abs(x-409));
    const v=(.84+.32*grain+.095*cos((x+2*y)*PI/3)+.07*sin((x-y)*PI/2))
      * (1-.56*ridge(seam/2)+.2*ridge((seam-4)/3));
    const thread=seam>=5 && seam<=6 && y%8<6;
    data[i]=thread?149:54*v;
    data[i+1]=thread?117:68*v;
    data[i+2]=thread?77:79*v;
    data[i+3]=255;
  }
  const map=new THREE.DataTexture(new Uint8Array(data.buffer),n,n);
  map.colorSpace=THREE.SRGBColorSpace;
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.generateMipmaps=true;
  map.minFilter=THREE.LinearMipmapLinearFilter;
  map.magFilter=THREE.LinearFilter;
  map.anisotropy=4;
  map.needsUpdate=true;
  return new THREE.MeshStandardMaterial({map,vertexColors:true,bumpMap:map,
    bumpScale:.00019,roughness:.86,envMapIntensity:.36});
}

const thigh=.414, shin=.384, turn=.11;
const sides=48;
function panels(side) {
  const rows=[],uv=[],color=[],index=[];
  // Millimetres along the two bones, relative to the kneecap.
  for(let d=-450;d<350;d+=d< -145 ? 9 : 6) rows.push(d);
  rows.push(350,354,356,358,360,364,366,365,350);
  const rings=rows.map((d,i)=>{
    const flare=smoothstep(d,258,350);
    const width=72+35*smoothstep(-d,12,338)-19*smoothstep(d,136,282)+7*flare;
    const edge=i-rows.length+4;
    const ring=[];
    for(let j=0;j<=sides;j++){
      const u=j/sides,a=side*2*PI*u;
      const front=cos(a), lateral=sin(a);
      const fold= (d+116-34*sin(a+.4*side)-32*cos(2*a))/16;
      const dart= (d-87-17*sin(3*a)-19*cos(a))/11;
      const crease= (d+270+32*cos(a)+23*sin(2*a))/15;
      const cuff= (d-311+13*sin(2*a)+7*cos(3*a))/10;
      const pleat=4*ridge(fold+1.4)-6*ridge(fold)+4*ridge(crease-1.3)-7*ridge(crease)
        -5*ridge(dart)+3*ridge(dart+1.3)+6*ridge(cuff+1.4)-5*ridge(cuff)
        +sin(4*a+d*.03)+1.6*cos(3*a+d*.043);
      const r=width+pleat-2*ridge((u-.23)/.023)-1.8*ridge((u-.8)/.023)+(edge>=0?[1,0,-4,-9][edge]:0);
      const depth=r+7*smoothstep(-d,120,380)+6*ridge((d-178)/64);
      const knee=25*ridge(d/75);
      const inseam=22*smoothstep(-d,175,346)*Math.max(0,-side*lateral);
      ring.push([.001*lateral*(r+inseam),.001*(front*depth+knee)]);
      const shade=(.79+.21*front)*(1+.04*pleat)*(1-.53*smoothstep(-d,287,415))
        * (1-.34*smoothstep(d,80,365))*(edge<2?1:.32);
      color.push(shade,shade,shade);
      uv.push(u,d/455);
      if(i && j){
        const k=i*(sides+1)+j;
        if(side===-1) index.push(k-sides-2,k-1,k-sides-1,k-sides-1,k-1,k);
        else index.push(k-sides-2,k-sides-1,k-1,k-1,k-sides-1,k);
      }
    }
    return {d:d*.001,ring};
  });
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(color,3));
  geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(color.length),3).setUsage(THREE.DynamicDrawUsage));
  geometry.setIndex(index);
  return {geometry,rings};
}

// The boot and its pedal own the contact point. Intersect two spheres
// about the seated hip and boot ankle to place a knee of constant reach.
export function trouserLeg(parent,material,side) {
  const {geometry,rings}=panels(side);
  const leg=mesh(parent,material,geometry);
  leg.name=side<0?'Left leg':'Right leg';
  leg.receiveShadow=true;
  const hip=V(-.38+.097*side,.708,.26);
  const knee=V(),ankle=V(),axis=V(),across=V(),up=V(),upper=V(),lower=V();
  const tangent=V(),point=V(),normal=V();
  const pos=geometry.attributes.position;
  return boot=>{
    ankle.set(0,.078,-.063).applyQuaternion(boot.quaternion).add(boot.position);
    axis.subVectors(ankle,hip);
    const distance=axis.length();
    axis.normalize();
    across.crossVectors(axis,up.set(side<0?-.17:.055,1,0)).normalize();
    up.crossVectors(across,axis);
    const along=(thigh*thigh-shin*shin+distance*distance)/(2*distance);
    knee.copy(hip).addScaledVector(axis,along).addScaledVector(up,sqrt(Math.max(0,thigh*thigh-along*along)));
    upper.subVectors(knee,hip).normalize();
    lower.subVectors(ankle,knee).normalize();
    // Round the bend with a quadratic arc and transport each cross section
    // along its tangent. One continuous mesh covers thigh, knee and calf.
    let k=0;
    for(const {d,ring} of rings){
      const t=THREE.MathUtils.clamp(.5+.5*d/turn,0,1);
      point.copy(knee);
      if(d<=-turn) point.addScaledVector(upper,d);
      else if(d>=turn) point.addScaledVector(lower,d);
      else point.addScaledVector(upper,-turn*(1-t)**2).addScaledVector(lower,turn*t*t);
      tangent.lerpVectors(upper,lower,t).normalize();
      normal.crossVectors(across,tangent);
      for(const [x,y] of ring) pos.setXYZ(k++,point.x+x*across.x+y*normal.x,
        point.y+x*across.y+y*normal.y,point.z+x*across.z+y*normal.z);
    }
    pos.needsUpdate=true;
    geometry.computeVertexNormals();
    const n=geometry.attributes.normal;
    for(let i=0;i<n.count;i+=sides+1){
      normal.fromBufferAttribute(n,i).add(point.fromBufferAttribute(n,i+sides)).normalize();
      n.setXYZ(i,normal.x,normal.y,normal.z);
      n.setXYZ(i+sides,normal.x,normal.y,normal.z);
    }
    geometry.computeBoundingSphere();
  };
}
