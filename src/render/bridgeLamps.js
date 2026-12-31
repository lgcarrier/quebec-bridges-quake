import { leftRail, regionLights, shortPole, overhead } from './bridgeStations.js';
// Bridge coordinates are in metres. The parapet and its lamps must use
// the very same stations, including the two lights moved clear of ramps.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PL, deckBaseY } from '../sim/constants.js';
import { rampMouths } from './approaches.js';
import { patchDeckMaterial, deckDepthMaterial } from './deckShader.js';
import { railAxis } from './bridgeStations.js';

export const LAMP_STEP = 48, LAMP_T = railAxis(false,1), LAMP_S0 = -PL.anch - 300;
const sides = [-1, 1];
export function plLamps() {
  const lamps = [];
  for (let k=0; LAMP_S0+k*LAMP_STEP<=PL.anch+300; k++) {
    const s=LAMP_S0+k*LAMP_STEP;
    for (const side of sides) {
      const cut=rampMouths(false,side).find(([lo,hi])=>s>lo && s<hi);
      const station=!cut ? s : s-cut[0]<cut[1]-s ? cut[0]-2 : cut[1]+2;
      lamps.push({s:station,side,id:lamps.length});
    }
  }
  return lamps;
}

// Return the light in bridge coordinates (lateral, rise, station, power).
// Québec uses every other portal in three different truss spans. The query
// is shared by asphalt and clearcoat, including the ramp relocations and
// the last pole on each approach. No light textures or per-pixel searches.
export function lampLookup(wgsl=false) {
  const start=wgsl ? 'fn bridgeLamp(s:f32, x:f32, offset:f32, truss:bool, failure:f32) -> vec4f'
    : 'vec4 bridgeLamp(float s, float x, float offset, bool truss, float failure)';
  const letF=wgsl ? 'let' : 'float', varF=wgsl ? 'var' : 'float', v=wgsl ? 'vec4f' : 'vec4';
  const poles=plLamps();
  // One westbound pole moved back by exactly half a pitch. Bias the cell
  // boundary by 1.5 m to keep its whole reflected highlight in that cell.
  const shifted=poles.filter(p=>p.s!==LAMP_S0+Math.floor(p.id/2)*LAMP_STEP);
  return `${start} {
    ${letF} dir=step(0.,x);
    ${letF} side=dir*2.-1.;
    if(truss){
      ${letF} i=floor(s/34.)+13.+offset;
      ${letF} a=abs(i-12.5);
      ${varF} station=a*32.5;
      if(a>2.5){station=115.2+(a-3.5)*35.4;}
      if(a>7.5){station=426.9-(12.5-a)*(304.8/9.);}
      ${letF} id=i*2.+dir;
      ${letF} power=step(a,12.5)*step(failure,fract((id*37.+17.)/101.));
      return ${v}(side*10.92,6.28,sign(i-12.5)*station,power);
    }
    ${letF} i=floor((s+${-LAMP_S0}+${LAMP_STEP/2+1.5})/${LAMP_STEP}.0)+offset;
    ${letF} id=i*2.+dir;
    ${varF} station=${LAMP_S0}+i*${LAMP_STEP}.0;
    ${shifted.map(p=>`if(id==${p.id}.0){station=${p.s};}`).join('\n    ')}
    ${letF} power=step(0.,id)*step(id,${poles.length-1}.0)*step(failure,fract((id*37.+17.)/101.));
    return ${v}(side*11.6,11.05,station,power);
  }`;
}

// A clearcoat ray is in world space. Move the reflected pole by the
// lateral drift of its actual station. The road shader already follows it.
export function lampSway(wgsl=false) {
  const start=wgsl ? 'fn lampSway(s:f32, truss:bool, time:f32, quake:f32) -> f32'
    : 'float lampSway(float s, bool truss, float time, float quake)';
  return `${start} {
    ${wgsl?'let':'float'} a=abs(s);
    if(truss){
      ${wgsl?'var':'float'} e=clamp(.25+.75*(274.5-a)/177.,.25,1.);
      if(a>=274.5){e=.15;}
      return .38*quake*(.9*e+.6*54.28/104.)*sin(1.83*time+s*.006);
    }
    ${wgsl?'var':'float'} e=.3*max(0.,(${PL.anch}-a)/${PL.side});
    if(a<${PL.tower}){e=.3+.7*cos(3.14159265*s/${2*PL.tower});}
    return .9*quake*e*sin(2.027*time+s*.0042);
  }`;
}

const alloy=0xb8bfc1, zinc=0x858f94, seal=0x383f43;
const block=(x,y,z,w,h,d)=>new THREE.BoxGeometry(w,h,d).translate(x,y,z);
const cylinder=(x,y,z,r,h,n=10)=>new THREE.CylinderGeometry(r,r,h,n).translate(x,y,z);
function tint(g,hex) {
  const c=new THREE.Color(hex), n=g.attributes.position.count;
  const a=new THREE.BufferAttribute(new Float32Array(n*3),3);
  for(let i=0;i<n;i++) a.setXYZ(i,c.r,c.g,c.b);
  return g.setAttribute('color',a);
}

// A tapered, folded aluminium cover. The seam, optical bezel and individual
// warm emitter banks use the same dimensions as the reflector footprint.
function luminaire(qb) {
  const x=qb ? 10.92 : 11.6-LAMP_T, y=qb ? 54.28 : 11.05;
  const w=qb ? .91 : .965, d=qb ? 1.08 : .414;
  const shell=(width,depth,low,high,top) => {
    const g=new THREE.BoxGeometry(width,high-low,depth);
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++) {
      const scale=p.getY(i)>0 ? top : 1;
      p.setXYZ(i,x+p.getX(i)*scale,y+(p.getY(i)>0 ? high : low),p.getZ(i)*scale);
    }
    g.computeVertexNormals();
    return g;
  };
  const body=[
    tint(shell(w*.918,d*.904,-.016,.038,1.08),seal),
    tint(shell(w,d,.034,.084,1),zinc),
    tint(shell(w*.985,d*.98,.084,.187,.72),alloy),
  ];
  for(const s of sides) {
    body.push(tint(block(x,y+.051,s*d*.498,w*.34,.055,.024),seal));
    body.push(tint(block(x,y+.058,s*(d*.498+.015),w*.26,.032,.015),alloy));
  }
  const glow=[];
  for(const s of sides) glow.push(block(x+s*w*.223,y-.015,0,w*.414,.051,d*.782));
  return {body,glass:mergeGeometries(glow)};
}

// One steel batch and one light batch per bridge. Keep the outage threshold
// identical in the lens, wet asphalt and vehicle reflection shaders.
export const lampFeed={failure:{value:0}, section:{value:new THREE.Vector4(0,0,0,0)}};
function install(group, lamps, opts, body, glass, shake,depth) {
  const qb=!!shake;
  const config={panel:true,upright:true,qb:!!opts.spec?.narrow};
  const metal=new THREE.MeshStandardMaterial({vertexColors:true,metalness:.48,roughness:.4});
  const light=new THREE.MeshBasicMaterial({color:qb ? new THREE.Color(6.8,4.66,2.08) : new THREE.Color(4.5,3.2,2)});
  const material=(m,key)=>qb ? shake(m,key) : patchDeckMaterial(m,config);
  const steel=new THREE.InstancedMesh(mergeGeometries(body),material(metal,'qb-brackets'),lamps.length);
  const lens=new THREE.InstancedMesh(glass,material(light,'qb-lights'),lamps.length);
  steel.name=qb ? 'QB consoles' : 'PL lampadaires';
  lens.name=qb ? 'QB optiques' : 'PL optiques';
  steel.castShadow=steel.receiveShadow=true;
  steel.frustumCulled=lens.frustumCulled=false;
  const matrix=new THREE.Matrix4(), panel=new THREE.InstancedBufferAttribute(new Float32Array(lamps.length*2),2);
  for(const {s,side,id} of lamps) {
    matrix.makeRotationY(side>0 ? 0 : Math.PI);
    if(qb) matrix.setPosition(0,0,-s);
    else {
      // Match the straight edge of the four-metre slab below the footing.
      const a=Math.floor(s/4)*4;
      const height=opts.spec?.height ?? deckBaseY;
      const y=THREE.MathUtils.lerp(height(a),height(a+4),(s-a)/4);
      const x=opts.spec && side<0 ? leftRail(opts.spec) : side*LAMP_T;
      matrix.setPosition(x,y,-s);
      const left=opts.spec?.id==='jc' ? -5.45 : 1.15;
      panel.setXY(id,a+2,opts.spec?.narrow ? (side>0 ? 13.17 : left) : side*13.6);
    }
    steel.setMatrixAt(id,matrix);
    lens.setMatrixAt(id,matrix);
  }
  steel.customDepthMaterial=qb ? depth : deckDepthMaterial(config);
  if (!qb) {
    for(const {geometry:g} of [steel,lens]) {
      const p=g.attributes.position;
      g.setAttribute('aPanel',panel);
      g.setAttribute('aHeight',new THREE.BufferAttribute(Float32Array.from({length:p.count},(_,i)=>p.getY(i)),1));
    }
  }
  if(opts.lampFail) lampFeed.failure=opts.lampFail;
  const white=new THREE.Color(1,1,1), dark=new THREE.Color(.022,.031,.056);
  let previous=-1;
  const power=()=>{
    const failure=Math.ceil(lampFeed.failure.value*101);
    if(failure===previous) return;
    for(const {id} of lamps) lens.setColorAt(id,(id*37+17)%101 < failure ? dark : white);
    lens.instanceColor.needsUpdate=true;
    previous=failure;
  };
  power();
  lens.onBeforeRender=power;
  lens.userData.lamps=group.userData.lamps=lamps;
  group.userData.lens=lens;
  group.add(steel,lens);
  return lamps;
}

export function pierreLaporteLamps(group,opts) {
  const {body,glass}=luminaire(false);
  const spec=opts.spec, short=spec && shortPole(spec);
  // The reusable fleet needs the actual rail, lamp height and bounds of
  // the overhead steel. The Québec pair uses its two world transforms.
  const [mid,span]=overhead[spec?.id] ?? [0,0];
  lampFeed.section.value.set(spec ? (short ? 6.52 : 11.05) : 0,spec ? leftRail(spec) : 0,mid,span);
  // A four-bolt shoe on the parapet, with sleeves at both rail heights.
  body.push(tint(block(0,.878,0,.354,.074,.394),seal));
  body.push(tint(block(0,.926,0,.348,.033,.388),zinc));
  for(const x of sides) for(const z of sides)
    body.push(tint(cylinder(x*.13,.961,z*.146,.023,.045,6),alloy));
  body.push(tint(cylinder(0,1.238,0,.142,.612,12),zinc));
  for(const h of [1.08,1.42]){
    body.push(tint(cylinder(0,h,0,.156,.148,12),seal));
    for(const s of sides) {
      const collar=new THREE.CylinderGeometry(.076,.076,.088,10);
      body.push(tint(collar.rotateX(Math.PI/2).translate(0,h,s*.169),alloy));
    }
  }
  // The tapered upright feeds a swept arm. Terminate it inside the
  // lampholder, short of the weather cover and the bevel of the hood.
  body.push(tint(new THREE.CylinderGeometry(.084,.139,9,12).translate(0,6.02,0),alloy));
  body.push(tint(cylinder(0,10.495,0,.096,.147),zinc));
  const path=new THREE.CatmullRomCurve3([[0,10.52],[-.017,10.724],[-.124,10.926],
    [-.417,11.08],[-.912,11.148],[-1.422,11.155]].map(([x,y])=>new THREE.Vector3(x,y,0)));
  body.push(tint(new THREE.TubeGeometry(path,10,.068,8,false),alloy));
  body.push(tint(block(-1.444,11.155,0,.258,.15,.191),zinc));
  if(short) {
    // Lower the arm and lens without crushing the rail collars or the
    // weather seals. Only the tapered upright changes length.
    const drop=11.05-6.52;
    for(const part of [...body,glass]){
      const p=part.attributes.position;
      for(let i=0;i<p.count;i++) if(p.getY(i)>5) p.setY(i,p.getY(i)-drop);
    }
  }
  return install(group,opts.spec ? regionLights(opts.spec) : plLamps(),opts,body,glass);
}

export function quebecLamps(group,opts,lamps,shake,depth) {
  const {body,glass}=luminaire(true);
  for(const side of sides) {
    // Twin arms straddle the portal beam and diagonal knee brace. Cross
    // pieces land on the sides of the hood, leaving the downlight clear.
    body.push(tint(block(10.925,54.416,side*.614,.163,.119,.248),zinc));
    body.push(tint(block(10.925,54.416,side*.764,.084,.071,.061),alloy));
  }
  install(group,lamps,opts,body,glass,shake,depth);
}

// Derive the position and power of the nearest three fixtures analytically.
// Offset the deterministic failure seed for poles skipped at ramp mouths.
export function regionalLampLookup(spec,wgsl=false) {
  if (!spec) return lampLookup(wgsl);
  const head=wgsl ? 'fn bridgeLamp(s:f32, x:f32, offset:f32, truss:bool, failure:f32) -> vec4f'
    : 'vec4 bridgeLamp(float s, float x, float offset, bool truss, float failure)';
  const letF=wgsl?'let':'float', vec=wgsl?'vec4f':'vec4';
  const lamps=regionLights(spec), step=spec.id==='cf'?96:48;
  const gaps=[];
  for(let s=lamps[0].s;s<=lamps.at(-1).s;s+=step)
    if(!lamps.some(q=>q.side===1&&q.s===s)) gaps.push({s});
  const skipped=gaps.map(p=>'-step('+(p.s+.1).toFixed(1)+',station)').join('');
  const skip=gaps.map(p=>'*(1.-dir*step(abs(station-('+p.s+'.)),.1))').join('');
  const id=(spec.id==='cf'?'i':'i*2.+dir')+skipped;
  return `${head} {
    ${letF} dir=step(0.,x);
    ${letF} i=floor((s+${-lamps[0].s}.)/${step}.+.5)+offset;
    ${letF} station=i*${step}.-${-lamps[0].s}.;
    ${letF} id=${id};
    ${letF} power=step(0.,id)*step(id,${lamps.length-1}.)*step(failure,fract((id*37.+17.)/101.))${spec.id==='cf'?'*dir':''}${skip};
    return ${vec}(mix(${(leftRail(spec)+1.85).toFixed(2)},11.6,dir),${shortPole(spec)?'6.52':'11.05'},station,power);
  }`;
}
