import * as THREE from 'three';
import gripUrl from './grip.bin?url';
import { group, box, oval, mesh, batch, V } from './trim.js';

// Packed, shared grip geometry authored in tools/bake_hand.py. Five digits,
// webbing and wrist form one surface, including the folds against the rim.
export async function loadGrip() {
  const response=await fetch(gripUrl);
  if(!response.ok) throw new Error('Driver mesh '+response.status);
  const data=await response.arrayBuffer(), [n,count]=new Uint32Array(data,0,2);
  const positions=new Int16Array(data,8,n*3);
  const normal=new Int8Array(data,8+6*n,n*3);
  const pigment=new Uint8Array(data,8+9*n,n*3);
  const colors=new Float32Array(n*3), uv=new Float32Array(n*2);
  const p=Float32Array.from(positions,x=>x*1e-5), c=new THREE.Color();
  for(let i=0;i<n;i++){
    const j=i*3;
    c.setRGB(pigment[j]/255,pigment[j+1]/255,pigment[j+2]/255,THREE.SRGBColorSpace);
    c.toArray(colors,j);
    uv[2*i]=(p[j]-.24*p[j+2])/.1024;
    uv[2*i+1]=(p[j+1]-.47*p[j+2])/.1024;
  }
  const geometry=new THREE.BufferGeometry();
  const indices=new Uint8Array(n*4), weights=new Float32Array(n*4);
  for(let i=0;i<n;i++) {
    const d=p[3*i+2]-p[3*i+1];
    const blend=THREE.MathUtils.smoothstep(d,.047,.112);
    indices[4*i+1]=1;
    weights[4*i]=1-blend; weights[4*i+1]=blend;
  }
  geometry.setAttribute('skinIndex',new THREE.BufferAttribute(indices,4));
  geometry.setAttribute('skinWeight',new THREE.BufferAttribute(weights,4));
  geometry.setAttribute('position',new THREE.BufferAttribute(p,3));
  geometry.setAttribute('normal',new THREE.BufferAttribute(normal,3,true));
  geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
  geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(data,8+12*n,count),1));
  return geometry;
}

export function skinMaterial() {
  // A 10 cm swatch carries pore breakup, soft pigment variation, small
  // freckles and fine wrist hair. Dorsal veins are sculpted into the mesh.
  const canvas=document.createElement('canvas'); canvas.width=canvas.height=512;
  const g=canvas.getContext('2d'), pixels=g.createImageData(512,512);
  let seed=631;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let i=0;i<pixels.data.length;i+=4){
    const a=226+(rnd()+rnd()-1)*40;
    pixels.data.set([a,a,a,255],i);
  }
  g.putImageData(pixels,0,0);
  for(let i=0;i<7800;i++){
    const x=rnd()*512, y=rnd()*512, r=i<390?.2+rnd()**2*2.95:.2+rnd()*1.1;
    g.beginPath(); g.arc(x,y,r,0,Math.PI*2);
    g.fillStyle=i<390?'#7439237a':'#88463165';g.fill();
  }
  for(let i=0;i<1750;i++){
    const x=rnd()*512, y=rnd()*512;
    g.strokeStyle='#74362230';g.lineWidth=.4+rnd()*.5;
    const side=rnd()>.5 ? 1 : -1;
    g.beginPath();g.moveTo(x,y);g.lineTo(x+5+rnd()*7,y+side*(rnd()*5));g.stroke();
  }
  for(let i=0;i<890;i++){
    const x=13+rnd()*476,y=14+rnd()*461,d=(rnd()-.5)*18+5,h=2+rnd()**2*17;
    g.strokeStyle='#54392c88';g.lineWidth=.24+rnd()*.71;
    g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+d*.18,y+h*.71,x+d,y+h);g.stroke();
  }
  const map=new THREE.CanvasTexture(canvas);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;map.anisotropy=4;
  const skin=new THREE.MeshStandardMaterial({color:0xffffff,map,vertexColors:true,
    bumpMap:map,bumpScale:.00029,roughness:.52,envMapIntensity:.56});
  skin.onBeforeCompile=shader=>{
    // Object-space enamel avoids a rigid shell breaking through the thumb.
    // Rest-space sampling keeps the watch shadow fixed to the skin.
    shader.vertexShader='varying vec4 vRest;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', `#include <begin_vertex>
       float handSide=dot(cross(modelMatrix[0].xyz,modelMatrix[1].xyz),modelMatrix[2].xyz);
       vRest=vec4(position*1000.,step(handSide,0.));`);
    shader.fragmentShader='varying vec4 vRest;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>', `#include <color_fragment>
       vec3 t=vRest.xyz-vec3(-35.,20.4,7.7);
       vec3 nailNormal=normalize(vec3(-.82,.47,.324));
       vec3 tip=normalize(vec3(-.08,.56,-.81));
       vec2 nailUv=vec2(dot(t,cross(tip,nailNormal))/5.8,dot(t,tip)/7.9);
       float edge=length(nailUv);
       float bed=step(-4.,dot(t,nailNormal))*(1.-smoothstep(.9,1.,edge));
       vec3 enamel=mix(vec3(.61,.29,.20),vec3(.76,.55,.40),
          smoothstep(.74,.87,nailUv.y+.27*nailUv.x*nailUv.x));
       diffuseColor.rgb=mix(diffuseColor.rgb,enamel,bed*.77);
       vec3 wrist=vRest.xyz-vec3(17.,-69.,64.);
       float distanceToWatch=abs(dot(wrist,vec3(.096,-.732,.674)));
       diffuseColor.rgb*=1.-vRest.w*.52*(1.-smoothstep(10.,16.,distanceToWatch));`)
      .replace('#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor-=.13*bed;');
    // Gentle red-biased wrap under grazing light on fingertips and knuckles.
    const physical=THREE.ShaderChunk.lights_physical_pars_fragment.replace(
      'reflectedLight.directDiffuse += irradiance * diffuseBRDF',
      `float nDot = dot(geometryNormal,directLight.direction);
       float wrap = max((nDot+.34)/1.34,0.)-dotNL;
       vec3 scatter = directLight.color * vec3(.90,.68,.53)*wrap;
       reflectedLight.directDiffuse += (irradiance + scatter) * diffuseBRDF`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_pars_fragment>',physical);
  };
  return skin;
}

function watch(wrist,m) {
  // Five rows of brushed solid links conform to the elliptical wrist.
  for(const side of [-1,1]) for(let i=0;i<10;i++) {
    const a=side*(.54+i*.207), link=group(wrist,Math.sin(a)*.031,0,.0239*Math.cos(a),0,a);
    for(let j=-2;j<=2;j++) {
      box(link,Math.abs(j)===1?m.copper:m.alloy,
        j%2?.0054:.0059,.0041,.0048,j%2?.0011:0,j*.00425,0,.00069);
    }
  }
  const dial=group(wrist,.003,0,.023,.08,.16);
  dial.scale.setScalar(1.10);
  box(dial,m.darkMetal,.050,.018,.006,0,0,-.001,.002);
  for(const side of [-1,1]){
    box(dial,m.alloy,.05,.003,.009,0,side*.0105,0,.001);
  }
  for(const [mat,r,z,h] of [[m.darkMetal,.0218,.003,.009],[m.alloy,.022,.007,.004],[m.copper,.0197,.009,.002],[m.lacquer,.0188,.010,.0012]])
    mesh(dial,mat,new THREE.CylinderGeometry(r,r,h,56),0,0,z,Math.PI/2);
  mesh(dial,m.alloy,new THREE.CylinderGeometry(.003,.003,.004,18),0,-.022,.003);
  for(let j=0;j<60;j++){
    const a=j*Math.PI/30;
    box(dial,j%5?m.alloy:m.lettering,j%5?.0004:.0011,j%5?.0013:.003,.00043,
      .0166*Math.sin(a),.0166*Math.cos(a),.0109,0,0,-a);
  }
  for(const [a,l] of [[2.243,.009],[1.78,.015]]) box(dial,m.lettering,.0012,l,.0007,Math.sin(a)*l*.5,Math.cos(a)*l*.5,.0116,0,0,0,-a);

  oval(dial,m.copper,0,0,.0126,.0015,.0015,.0006);
  const pin=group(dial,0,0,.01215);
  box(pin,m.warning,.00054,.0195,.00042,0,.006,0);
  dial.updateMatrix(); pin.updateMatrix();
  const base=pin.position.clone().applyMatrix4(dial.matrix);
  dial.remove(pin);batch(wrist);
  wrist.add(pin);pin.position.copy(base);
  return t=>pin.quaternion.copy(dial.quaternion).multiply(
    seconds.setFromAxisAngle(axis,-t*Math.PI/30));

}

const axis=V(0,0,1),seconds=new THREE.Quaternion();

// Positive Y points towards the index knuckle. The thumb opposes fingers
// which curl around the underside of the wheel above the switch housings.
export function driverHand(column,m,s,geometry,skin){
  const anchor=group(column), h=group(anchor);
  h.scale.x=s;
  const hand=new THREE.SkinnedMesh(geometry,skin);
  const palm=new THREE.Bone(), flex=new THREE.Bone();
  flex.position.set(.015,-.038,.043);
  palm.add(flex);hand.add(palm);
  hand.bind(new THREE.Skeleton([palm,flex]));
  hand.receiveShadow=true;
  h.add(hand);
  const wrist=group(flex,.002,-.031,.021);
  wrist.rotation.set(-.74,0,.13,'ZYX');
  const clock=s<0 ? watch(wrist,m) : null;
  const offset=V(.005,-.055,.043);
  return (angle,time,cuff)=>{
    anchor.rotation.z=s*.397+angle;
    anchor.position.set(s*.179,0,0).applyAxisAngle(axis,anchor.rotation.z);
    anchor.updateMatrix();
    flex.rotation.z=-.70*s*angle;
    flex.updateMatrix();
    cuff.copy(offset).applyMatrix4(flex.matrix);
    cuff.x*=s;
    cuff.applyMatrix4(anchor.matrix);
    if(clock) clock(time);
  };
}
