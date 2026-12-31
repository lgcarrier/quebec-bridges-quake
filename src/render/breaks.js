import { narrowRoad } from '../sim/regions.js';
// Grounded lips of the openings. The section runs from the sound asphalt
// across the torn wearing course, through the pale core to the dark soffit.
// Each opening is one static mesh, including rebar, with no particle history.
import * as THREE from 'three';
import { roadHeight } from '../sim/constants.js';
import { makeHazards, rng } from '../sim/sim.js';
import { deckDepthMaterial, patchDeckMaterial } from './deckShader.js';

let crushedStone;
function aggregate() {
  if (crushedStone) return crushedStone;
  const n = 128, pixels = new Uint8Array(n*n*4), r = rng(741);
  for (let i=0; i<n*n; i++) {
    const v = 150+90*r();
    pixels.set([v,v,v,255],i*4);
  }
  for (let i=0; i<800; i++) {
    const x = Math.floor(n*r()), y = Math.floor(n*r()), v = 54+192*r();
    const w = 1+3*r(), h = 1+2*r();
    for (let a=0; a<w; a++) for (let b=0; b<h; b++) {
      if (a===0 && b===0) continue;
      const p = ((x+a)%n + n*((y+b)%n))*4;
      pixels[p] = pixels[p+1] = pixels[p+2] = v;
    }
  }
  crushedStone = new THREE.DataTexture(pixels,n,n);
  crushedStone.wrapS = crushedStone.wrapT = THREE.RepeatWrapping;
  crushedStone.generateMipmaps = true;
  crushedStone.minFilter = THREE.LinearMipmapLinearFilter;
  crushedStone.magFilter = THREE.LinearFilter;
  crushedStone.needsUpdate = true;
  return crushedStone;
}

function fractureGeometry(g, route) {
  const r = rng(2077 + g.id);
  const positions = [], colors = [], tear = [];
  const tint = new THREE.Color();
  const vec = (x,y,z) => new THREE.Vector3(x,y,z);
  let station;
  function tri(a, b, c, tone, light) {
    tint.setHex(tone).multiplyScalar(light);
    for (const p of [a,b,c]) {
      positions.push(p.x,p.y,p.z);
      colors.push(tint.r,tint.g,tint.b);
      tear.push(g.id, station);
    }
  }
  function quad(a,b,c,d,tone,light) {
    tri(a,b,c,tone,light);
    tri(a,c,d,tone,light * (.78 + .38*r()));
  }

  function lip(x,s,dx,ds,length,nx,ns) {
    const transverse = dx !== 0;
    const phase = r() * 6.28;
    const pt = (u,v,h) => {
      const z = s + ds*u + ns*v;
      return vec(x + dx*u + nx*v, roadHeight(route,z) + h, -z);
    };
    // The intact edge is inset slightly. Folding is strongest where the
    // transverse reinforcement has torn out of the far end of the panel.
    function section(u) {
      const k = Math.min(1, u*1.7, (length-u)*1.7);
      const buckle = (.5 + .5*Math.sin(u*2.1 + phase + Math.sin(u*4.8)*.71)) ** 2;
      const rise = .012 + k*(.044 + .09*r() + buckle*(transverse ? ns<0 ? .53 : .27 : .165));
      const overhang = .07 + .19*r() + k*buckle*.19;
      const toe = (transverse ? .45 : .17) + r()*.18;
      return [
        pt(u, -toe, -.042),
        pt(u, -.035, rise * .65),
        pt(u, overhang, rise),
        pt(u, overhang + .18*(r()-.5), rise - .058 - .072*r()),
        pt(u, .06 + r()*.3, -.16 + .26*rise + r()*.09),
        pt(u, .04 + r()*.22, -.4 - .31*r()),
        pt(u, -.15, -.41),
      ];
    }
    let a = section(0);
    for (let u=0; u<length;) {
      const end = Math.min(length, u+.12+.29*r());
      station = s + ds*(u+end)*.5;
      const b = section(end);
      const grade = .72 + .48*r();
      quad(a[0],b[0],b[1],a[1],0x34353a,grade);
      quad(a[1],b[1],b[2],a[2],0x4b4946,grade);
      quad(a[2],b[2],b[3],a[3],0x242124,grade);
      quad(a[3],b[3],b[4],a[4],0xb6a696,grade);
      quad(a[4],b[4],b[5],a[5],0x807367,grade*(.38+.4*r()));
      quad(a[5],b[5],b[6],a[6],0x3a3531,grade);
      // Pointed flakes resting in the seam. Keep the shoulder clear.
      if (r() < .63) {
        const m = (u+end)*.5, h = a[1].y - roadHeight(route,station);
        const size = .024 + .19*r()**2, v = -.04 - .23*r();
        const p = pt(m+size,v,-.022), q = pt(m-size,v-size,-.02);
        const w = pt(m-.04,v+size,h+.04), tip = pt(m+size*.45,v-size*.3,h*.7+size*.62);
        const chip = pt(m-size*.74,v-size*.65,h*.47+size*.4);
        const c = r()>.6 ? 0x8f867e : 0x544d49;
        quad(p,q,chip,tip,c,grade);
        tri(q,w,chip,c,grade*.62);
        tri(tip,w,chip,c,grade*1.26);
        tri(w,p,tip,c,grade*.74);
      }
      a = b;
      u = end;
    }

    // Flatter asphalt chips scatter away from the raised seam. Small
    // fragments mark out its width without intruding into an adjacent lane.
    for (let u=.06; u<length; u+=.085+.27*r()) {
      station = s+ds*u;
      const v = -(transverse ? .52+1.04*r() : .18+.4*r());
      const w = .021+.119*r()**2, h = .023+.63*w*r();
      const a=pt(u-w,v-.5*w,-.015), b=pt(u-.35*w,v+w,-.015);
      const c=pt(u+1.3*w,v,-.011), d=pt(u+.44*w,v-.66*w,-.014);
      const e=pt(u-.24*w,v+.47*w,h*.61), f=pt(u+.33*w,v-.22*w,h);
      const tone = r()<.57 ? 0x6e6660 : 0x34363a;
      tri(a,b,e,tone,.84); quad(b,c,f,e,tone,1);
      tri(c,d,f,tone,.58); quad(d,a,e,f,tone,.8);
    }

    // Bent bars follow the spacing of the reinforcing mat. Most tear
    // downwards. A few torn hooks catch the low sun above the opening.
    for (let u=.14; u<length-.08; u+=.28+.15*r()) {
      if (r()<.14) continue;
      station = s + ds*u;
      const len = .42 + .95*r()**1.55;
      const bend = r() < .34 ? .38+.6*r() : -.18-.92*r();
      const skew = (r()-.5)*.61, radius = .011 + .011*r();
      const base = -.11 - r()*.11;
      const knots = [
        pt(u,-.12,base), pt(u,.22,base+.03),
        pt(u+skew*.32,len*.74,base+bend*.39),
        pt(u+skew,len,base+bend), pt(u+skew*1.2,len+.24*r()-.08,base+bend+.42*(r()-.45)),
      ];
      let last;
      const oxide = r() < .6 ? 0x7c4631 : 0x50362d;
      for (let i=0; i<knots.length; ++i) {
        const dir = knots[Math.min(knots.length-1,i+1)].clone().sub(knots[Math.max(0,i-1)]).normalize();
        const axis = vec(dx,0,-ds).cross(dir).normalize();
        const side = vec(0,0,0).crossVectors(dir,axis);
        const ring = [];
        for (let j=0; j<5; ++j) {
          const angle = j*Math.PI*.4;
          ring.push(knots[i].clone().addScaledVector(axis,radius*Math.cos(angle)).addScaledVector(side,radius*Math.sin(angle)));
        }
        if (last) for (let j=0; j<5; ++j) {
          const n = (j+1)%5;
          quad(last[j], last[n], ring[n], ring[j], i===4 && j===1 ? 0xb8a598 : oxide, .82+.33*r());
        }
        last = ring;
      }
      tri(last[0],last[1],last[2],0xc4b8ac,1);
      tri(last[0],last[2],last[3],0xc4b8ac,1);
      tri(last[0],last[3],last[4],0xc4b8ac,1);
    }
  }
  const min = narrowRoad(route) ? Math.max(.05,g.t0) : g.t0;
  const max = narrowRoad(route) ? Math.min(13.74,g.t1) : g.t1;
  lip(min,g.s0,1,0,max-min,0,1);
  lip(min,g.s1,1,0,max-min,0,-1);
  if (Math.abs(min)<13) lip(min,g.s0,0,1,g.s1-g.s0,1,0);
  if (Math.abs(max)<13) lip(max,g.s0,0,1,g.s1-g.s0,-1,0);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setAttribute('aTear',new THREE.Float32BufferAttribute(tear,2));
  geo.computeVertexNormals();
  const uv = [], n = geo.attributes.normal;
  for (let i=0; i<n.count; i++) {
    const [x,y,z] = [positions[i*3],positions[i*3+1],positions[i*3+2]];
    const a = Math.abs(n.getX(i)), b = Math.abs(n.getY(i)), c = Math.abs(n.getZ(i));
    uv.push(a>b && a>c ? z : x, b>c && b>a ? z : y);
  }
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.computeBoundingSphere();
  geo.boundingSphere.radius += 3;
  return geo;
}

export function breakEdges(parent,route) {
  const opts = { qb:narrowRoad(route), edge:true };
  const material = patchDeckMaterial(new THREE.MeshStandardMaterial({
    vertexColors:true, map:aggregate(), roughness:.84, side:THREE.DoubleSide, flatShading:true,
  }),opts);
  const depth = deckDepthMaterial(opts);
  const parts = makeHazards(route).gaps.map(g => {
    const mesh = new THREE.Mesh(fractureGeometry(g,route),material);
    mesh.name = 'Torn slab ' + route + ' ' + g.id;
    mesh.receiveShadow = mesh.castShadow = true;
    mesh.customDepthMaterial = depth;
    mesh.visible = false;
    parent.add(mesh);
    return mesh;
  });
  return {
    reset() { for (const part of parts) part.visible = false; },
    open(g) { parts[g.id].visible = true; },
    update(S) {
      const front = Math.min(S.rear.end, S.rear.front);
      for (const g of S.gaps) if (g.s1 < front) parts[g.id].visible = false;
    },
  };
}
