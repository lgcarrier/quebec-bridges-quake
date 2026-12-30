// Metres in the Pont de Québec frame. A fine patch below the failing track
// connects to four unbroken outer strips. Only the train/fall/aerial cameras
// use the extra vertices, and only while the wake is crossing this patch.
import * as THREE from 'three';
import { WORLD, bridgeToWorld } from './frame.js';
import { trainCues } from './train.js';

const splashes = trainCues.filter(c => c.type === 'splash');
const begin = splashes[0].time, end = splashes.at(-1).time + 8;
const X0 = -76, Z0 = -84, W = 140, L = 224;

function waterPlane(active, coarse) {
  const {c,u} = WORLD.qb;
  const dx = coarse ? 1 : .7;
  const width = active ? Math.round(W / dx) : 1, depth = active ? Math.round(L / dx) : 1;
  const stride = width + 3, count = stride * (depth + 3);
  const geom = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
  const wave = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
  const v = new THREE.Vector3(), idx = [];
  for (let j = -1; j <= depth+1; ++j) {
    const z = j < 0 ? -40000 : j > depth ? 40000 : Z0 + j*dx;
    for (let i = -1; i <= width+1; ++i) {
      const x = i < 0 ? -40000 : i > width ? 40000 : X0 + i*dx;
      const p = (j+1)*stride+i+1;
      bridgeToWorld(c, u, -z, x, 0, v);
      position.setXYZ(p, v.x, 0, v.z);
      if (j <= depth && i <= width) idx.push(p,p+stride,p+1,p+stride,p+stride+1,p+1);
    }
  }
  if (active) {
    position.setUsage(THREE.DynamicDrawUsage);
    wave.setUsage(THREE.DynamicDrawUsage);
  }
  geom.setAttribute('position',position);
  geom.setAttribute('riverWave',wave);
  geom.setIndex(idx);
  return { geom, position, wave, dx, width, depth, stride };
}

export function riverWaves(coarse) {
  const still = waterPlane(false,coarse).geom;
  const { geom, position, wave, dx, width, depth, stride } = waterPlane(true,coarse);
  const h = new Float32Array(position.count);
  const chop = new Float32Array(position.count);
  for (let j=1;j<depth;++j) for (let i=1;i<width;++i) {
    chop[(j+1)*stride+i+1] = .29*Math.sin(i*.61+j*.42) + .22*Math.sin(j*.91-i*.56) + .12*Math.cos(i*1.93+j*.51);
  }
  const {u} = WORLD.qb;
  let last = -Infinity;
  // Each car makes its own leading crest, trough, secondary swell and foam.
  // Absolute ages avoid stale waves on retry and allow deterministic seeking.
  function surface(t) {
    if (t <= begin || t >= end) return still;
    if (t === last) return geom;
    last = t;
    h.fill(0);
    wave.array.fill(0);
    for (const impact of splashes) {
      const age = t - impact.time;
      if (age < 0 || age > 8) continue;
      const strength = (impact === splashes[0] ? 1.34 : .94) *
        Math.min(1,age*7) * (1 - age/8) / (1 + age*.39);
      const x = impact.t + age*1.35, z = -impact.s;
      const radius = 1.54 + age * 6.1;
      const reach = radius + 4;
      const left = Math.max(1, Math.floor((x-X0-reach)/dx));
      const right = Math.min(width-1, Math.ceil((x-X0+reach)/dx));
      const top = Math.max(1,Math.floor((z-Z0-reach)/dx));
      const bottom = Math.min(depth-1,Math.ceil((z-Z0+reach)/dx));
      for (let j = top; j <= bottom; j++) {
        const dz = Z0 + j*dx - z;
        for (let i = left; i <= right; i++) {
          const du = X0 + i*dx - x;
          const p = (j+1)*stride+i+1;
          const d = Math.sqrt(du*du+dz*dz) - radius + chop[p];
          if (d > 3.8 || d < -15) continue;
          // Two compact crests with different dispersion and an intervening trough.
          const crest = Math.max(0,1-.16*d*d);
          const trough = Math.max(0,1-.14*(d+2.3)*(d+2.3));
          const tail = Math.max(0,1-.095*(d+5.1)*(d+5.1));
          h[p] += strength * (crest*crest - .44*trough*trough + .37*tail*tail);
          wave.array[p*3+2] += strength * (.91*crest + .31*tail + .39*Math.max(0,1-Math.abs(d+5)/8));
        }
      }
    }
    // Central differences supply smooth world-space slopes for the planar reflection.
    const inv = -.5/dx;
    for (let j = 1; j < depth; ++j) {
      for (let i = 1; i < width; ++i) {
        const p = (j+1)*stride+i+1;
        const x = inv * (h[p+1]-h[p-1]), z = inv * (h[p+stride]-h[p-stride]);
        position.setY(p,h[p]);
        wave.setXY(p,x*u[1]-z*u[0],x*u[0]+z*u[1]);
      }
    }
    position.needsUpdate = wave.needsUpdate = true;
    return geom;
  }
  // Nearby floating fragments follow the local disturbed surface.
  function height(x,z) {
    const a = (x-X0)/dx, b = (z-Z0)/dx;
    const i = Math.floor(a), j = Math.floor(b);
    if(i<0 || i>=width || j<0 || j>=depth) return 0;
    const p = (j+1)*stride+i+1, f = a-i, g = b-j;
    return (1-g)*((1-f)*h[p]+f*h[p+1]) + g*((1-f)*h[p+stride]+f*h[p+stride+1]);
  }
  return {still, surface, height};
}
