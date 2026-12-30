// Pont de Québec: riveted cantilever K-truss on granite piers, road + rail deck, a freight train.
// Bridge-local frame like pl.js (X = t, Y = up, Z = -s). Heights follow the published profile, stylised.
import * as THREE from 'three';
import { buildTrain } from './train.js';
import { girderPaint, girderShader } from './pl.js';
import { deckDepthMaterial, patchDeckMaterial } from './deckShader.js';
import { quebecGaps } from '../sim/quebec.js';
import { cascade } from '../sim/collapse.js';
import { granitePiers } from './qbPiers.js';
import { portal } from './qbSign.js';
import { quebecLamps } from './bridgeLamps.js';
import { gpu } from './backend.js';

export const QB = { susp: 97.5, cant: 274.5, anch: 426.9, deck: 48, half: 13.4 };
// The two deep tower posts flare outboard of the footway and the track.
const halfAt = s => QB.half + (Math.abs(s) === QB.cant ? 1.05 : 0);
export function chordY(s) {
  const a = Math.abs(s);
  if (a < QB.susp) { const k = a / QB.susp; return [46.5, 76.5 - 9 * k * k]; }
  // Seat the chords above the 12.5 m landing in sim/collapse.js.
  if (a < QB.cant) { const k = (a - QB.susp) / (QB.cant - QB.susp); return [46.5 - 31.3 * Math.pow(k, 1.6), 62 + 42 * k]; }
  if (a <= QB.anch) { const k = (a - QB.cant) / (QB.anch - QB.cant); return [15.2 + 31.3 * Math.pow(k, 0.75), 104 - 38 * k]; }
  return [46.5, 50];
}
function nodes() {
  const out = new Set();
  const seg = (a0, a1, n) => { for (let i = 0; i <= n; i++) out.add(+(a0 + (a1 - a0) * i / n).toFixed(3)); };
  seg(0, QB.susp, 6); seg(QB.susp, QB.cant, 10); seg(QB.cant, QB.anch, 9);
  const arr = [...out].sort((a, b) => a - b);
  return [...arr.slice(1).map((v) => -v).reverse(), ...arr];
}
const sway = /* glsl */ `
  uniform float uDTime, uQuake;
`;
export function makeShake(mat, key, amp = .38) {
  if (gpu) return gpu.trussMaterial(mat, shakeUniforms, amp, key === 'qbsteel');
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uDTime = shakeUniforms.uDTime; sh.uniforms.uQuake = shakeUniforms.uQuake;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + sway).replace('#include <begin_vertex>', /* glsl */ `
      vec3 transformed = vec3(position);
      #ifdef USE_INSTANCING
        vec3 qp = (instanceMatrix * vec4(position, 1.0)).xyz;
      #else
        vec3 qp = position;
      #endif
      float qs = -qp.z; float qa = abs(qs);
      float env = qa < 97.5 ? 1.0 : qa < 274.5 ? 0.25 + 0.75 * (274.5 - qa) / 177.0 : 0.15;
      float hk = clamp(qp.y / 104.0, 0.0, 1.2);
      vec3 qd = vec3(
        uQuake * ${amp.toFixed(2)} * (0.9 * env + 0.6 * hk) * sin(1.83 * uDTime + qs * 0.006),
        uQuake * ${amp.toFixed(2)} * env * 0.9 * sin(2.61 * uDTime - qs * 0.017 + 0.4),
        0.);
      #ifdef USE_INSTANCING
        qd = inverse(mat3(instanceMatrix)) * qd;
      #endif
      transformed += qd;`);
    if (key === 'qbsteel') girderShader(sh);
  };
  mat.customProgramCacheKey = () => 'shake' + key;
  return mat;
}
export const shakeUniforms = { uDTime: { value: 0 }, uQuake: { value: 0 } };
function member(inst, i, a, b, w, h) {
  const m = new THREE.Matrix4(); const d = new THREE.Vector3().subVectors(b, a); const len = d.length();
  const z = d.clone().normalize(); let up = Math.abs(z.y) > 0.95 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
  const x = new THREE.Vector3().crossVectors(up, z).normalize(); const y = new THREE.Vector3().crossVectors(z, x);
  m.makeBasis(x.multiplyScalar(w), y.multiplyScalar(h), z.multiplyScalar(len)); m.setPosition(a.clone().add(b).multiplyScalar(0.5));
  inst.setMatrixAt(i, m);
}

export function buildQB(tex, opts = {}) {
  const group = new THREE.Group(); group.name = 'QB';
  const ns = nodes();
  // lattice/rivet look: weathered grey-green steel
  const steel = makeShake(girderPaint(tex, 0x525e5b), 'qbsteel');
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const inst = new THREE.InstancedMesh(geo, steel, 4500);
  const depth = gpu ? undefined : makeShake(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), 'qbdepth');
  const warm = makeShake(new THREE.MeshStandardMaterial({ color: 0x6b706e, roughness: .59, metalness: .21 }), 'qb-paint');
  const fittings = new THREE.InstancedMesh(geo, warm, 6144);
  const lamps = [];
  const temp = new THREE.Matrix4(), zinc = new THREE.Color();
  let nf = 0;
  const part = (x, y, s, w, h, l, color = 0xa4aea6) => {
    temp.makeScale(w, h, l).setPosition(x, y, -s);
    fittings.setMatrixAt(nf, temp);
    fittings.setColorAt(nf++, zinc.setHex(color));
  };
  let i = 0; const V = (t, y, s) => new THREE.Vector3(t, y, -s);
  // Split the floor at the two curbs. Only the middle section tears with
  // the road. train.js already supplies the breakable railway stringers.
  const floorOpts = {qb:true, floor:true};
  const wave = cascade('qb');
  const floor = new THREE.InstancedMesh(geo.clone(),
    patchDeckMaterial(girderPaint(tex, 0x4c5958), floorOpts, girderShader), ns.length*11+10);
  inst.name = 'QB steel';
  fittings.name = 'QB fittings';
  floor.name = 'QB road floor';
  let nflo = 0;
  const road = (a,b,w,h) => member(floor,nflo++,a,b,w,h);
  const truss = (a,b,w,h) => member(inst,i++,a,b,w,h);
  const gaps = quebecGaps();
  const openBay = (s,s2) => s < 33 && s2 > -82 ||
    gaps.some(g => s < g.s1 + 1.5 && s2 > g.s0 - 1.5);
  for (let k = 0; k < ns.length; k++) {
    const s = ns[k]; const [yb, yt] = chordY(s); const a = Math.abs(s);
    const H = halfAt(s);
    const heavy = a > QB.susp ? 1 : 0.7;
    for (const side of [-1, 1]) {
      const t = side * H;
      // verticals (posts): heavy over the piers
      const pw = Math.abs(a - QB.cant) < 1 ? 3.2 : 1.2 * heavy;
      member(inst, i++, V(t, yb, s), V(t, yt, s), pw, pw * 0.8);
      // Through-bolts tie the outer and inner faces of the splice plates.
      const post = (w, z, width, depth) =>
        member(inst, i++, V(t + side * w, yb, s + z), V(t + side * w, yt, s + z), depth, width);
      for (const sign of [-1, 1]) for (const face of [-1,1])
        post(face * .4 * pw, sign * .46 * pw, .19 * pw, .12 * pw);
      // The chord end cuts and the diagonal feet meet inside a gusset.
      const base = a === QB.cant ? 3.62 : yb > 45 ? 1.74 : 2.96;
      part(t, yb, s, base, a === QB.cant ? 2.34 : 1.86, pw + 1.58, 0xb1bcb7);
      part(t, yt, s, Math.max(1.62, pw + .16), 1.68, pw + 1.44, 0xc1c9bd);
      for (const y of [48.56, 51.27, (yb + yt) / 2]) {
        part(t, y, s, pw * 1.09, .84, pw * 1.19, 0xb1b6ae);
        for (const dz of [-.43, 0, .43]) {
          for (const dy of [-.282, .282]) {
            part(t, y + dy, s + dz * pw, 1.09*pw+.096, .081, .081, 0xffead6);
          }
        }
      }
      // Twin cantilevers off the inner post face. Stay clear of the knee
      // brace and the sign gantry on the same station as the light.
      if (k % 2 === 0) {
        lamps.push({s,side,id:lamps.length});
        const face=t-side*pw*.5;
        for(const d of [-1,1]){
          const st=s+d*.72, root=face-side*.08;
          part(face-side*.041,54.835,s+d*.55,.097,1.06,.536,0xb7beb9);
          for(const h of [54.42,55.24])
            part(face-side*.107,h,s+d*.355,.055,.083,.083,0xe7dfcf);
          member(inst,i++,V(root,54.416,st),V(side*10.925,54.416,st),.101,.108);
          member(inst,i++,V(root,55.235,st),V(side*11.244,54.436,st),.081,.085);
        }
      }
      if (k < ns.length - 1) {
        const s2 = ns[k + 1]; const [yb2, yt2] = chordY(s2);

        const H2 = halfAt(s2), t2 = side * H2;
        const main = Math.abs((s + s2) / 2) > QB.susp;
        const scale = main ? 1 : .7;
        truss(V(t, yt, s), V(t2, yt2, s2), 1.5 * scale, 1.3 * scale);
        // Narrow the flange beside the railway bed as the chord rises.
        const broad = main && Math.max(yb, yb2) < 45.8;
        truss(V(t, yb, s), V(t2, yb2, s2), broad ? 2.8 : 1.6, 1.8 * scale + .4);
        // The apex of each K faces its tower on both sides of the pier.
        const near = Math.abs(Math.abs(s2) - QB.cant) < Math.abs(a - QB.cant);
        const joint = near ? V(t2, (yb2 + yt2) / 2, s2) : V(t, (yb + yt) / 2, s);
        const head = near ? V(t, yt, s) : V(t2, yt2, s2);
        truss(joint, head, .8 * scale, .7 * scale);
        truss(joint, near ? V(t, yb, s) : V(t2, yb2, s2), .8 * scale, .7 * scale);
        truss(joint.clone().lerp(head, .5), near ? V(t2, yt2, s2) : V(t, yt, s), .35, .35);
        if (side < 0) continue;
        for (const dir of [-1,1]) {
          truss(V(-dir*H, yt, s), V(dir*H2, yt2, s2), .4, .4);
          if (!openBay(s,s2) && Math.max(yb, yb2) < 43)
            truss(V(-dir*H, yb, s), V(dir*H2, yb2, s2), .42, .42);
        }
        // Halves under 9 m fit inside the 4.6 m margin of floorCut.
        // The first and last pieces stop at the limits of the rear wave.
        const mid = (s+s2)/2;
        const cuts = [s,mid,s2];
        for(const end of [wave.start,wave.end])
          if(end>s && end<s2 && end!==mid) cuts.splice(end<mid ? 1 : 2,0,end);
        for (const x of [-2.62, 1.05, 5.1, 8.02, 10.41])
          for(let j=1;j<cuts.length;j++) road(V(x,46.77,cuts[j-1]),V(x,46.77,cuts[j]),.32,1.68);
        truss(V(11.87,46.87,s), V(11.87,46.87,s2), .32, 1.85);
        truss(V(11.87,45.98,s), V(11.87,45.98,s2), .72, .13);
        if (s2 <= -81.25 || s >= 32.5)
          truss(V(-12.23,46.61,s), V(-12.23,46.61,s2), .36, 1.37);
      }
    }
    // Cross-girders seat the ribs just below the rail flanges. Leave the
    // seven release bays clear for the train even after the deck tears.
    const railCut = s >= -81.25 && s <= 32.5;
    const railEnd = railCut ? -12.56 : -2.94;
    truss(V(-H,45.25,s), V(railEnd,45.25,s), .79, 1.54);
    road(V(-2.94,45.25,s), V(10.74,45.25,s), .79, 1.54);
    truss(V(10.74,45.25,s), V(H,45.25,s), .79, 1.54);
    if (yb < 42.5 && !openBay(s,s)) {
      truss(V(-H,yb,s), V(H,yb,s), .65, .78);
      for (const side of [-1,1])
        truss(V(side*H,yb,s), V(-side*H,45.25,s), .46, .5);
    }
    member(inst, i++, V(-H, yt, s), V(H, yt, s), 0.9, 0.9);
    if (yt - QB.deck > 10) {
      const yk = yt - Math.min(9, (yt - QB.deck) * 0.35);
      member(inst, i++, V(-H, yk, s), V(H, yt, s), 0.5, 0.5); member(inst, i++, V(H, yk, s), V(-H, yt, s), 0.5, 0.5);
      // Cover the coplanar intersection of the crossed wind braces.
      part(0,(yk+yt)/2,s,1.75,.86,.59,0xc2c8bf);
      for(const x of [-.68,.68]) for(const dy of [-.245,.245])
        part(x,(yk+yt)/2+dy,s,.092,.092,.68,0xf0e6d2);
      member(inst, i++, V(-H, yk, s), V(H, yk, s), 0.6, 0.6);
      // Open-web portal tie with broad horizontal flanges and knee braces.
      const bottom = yk - 1.18;
      member(inst, i++, V(-H, bottom, s), V(H, bottom, s), .64, .16);
      for (let k = 0; k < 28; k++) {
        member(inst, i++, V(H * (k / 14 - 1), k % 2 ? yk : bottom, s),
          V(H * ((k + 1) / 14 - 1), k % 2 ? bottom : yk, s), .22, .121);
      }
      for (const side of [-1, 1]) {
        const inner = V(side * (H - 5.7), bottom, s);
        const low = V(side * H, Math.max(53.2, bottom - 6.7), s);
        member(inst, i++, low, inner, .48, .56);
        member(inst, i++, V(side * H, (low.y + bottom) / 2, s),
          V(side * (H - 2.85), bottom, s), .25, .26);
      }
    }
  }
  // Carry the fascia into the abutments. The deck in approaches.js
  // already reaches back to the southern road pier from the embankment.
  for (const sign of [-1,1]) {
    const s0 = sign * QB.anch, s1 = sign * 448, s2 = sign * 482;
    for (const x of [-12.2,-7.6,-4.1,-2.62,1.05,5.1,8.02,10.41,11.87]) {
      const top = x < -3 ? 47.3 : x > 11 ? 47.8 : 47.61;
      const foot = x < -3 ? 45.86 : 45.99;
      const end = sign < 0 && x > -3 && x < 11 ? -434.55 : s2;
      truss(V(x,(top+foot)/2,s0), V(x,(top+foot)/2,end), .38, top-foot);
    }
    if (sign < 0) {
      // The first Lévis cap in approaches.js spans x=-1.88 to +10.12.
      truss(V(-3.08,46.2,-434.5), V(10.51,46.2,-434.5), .71, .68);
      truss(V(-12.56,45.25,s1), V(-1.8,45.25,s1), 1.1, 1.54);
      truss(V(10.04,45.25,s1), V(12.32,45.25,s1), 1.1, 1.54);
    } else truss(V(-12.56,45.25,s1), V(12.32,45.25,s1), 1.1, 1.54);
  }
  if (gpu) {
    const centers = new THREE.InstancedBufferAttribute(new Float32Array(nflo*2), 2);
    const matrices = floor.instanceMatrix.array;
    for(let j=0; j<nflo; j++) centers.setXY(j, matrices[j*16+12], -matrices[j*16+14]);
    floor.geometry.setAttribute('aMember',centers);
  }
  floor.count = nflo;
  floor.castShadow = floor.receiveShadow = true;
  floor.customDepthMaterial = deckDepthMaterial(floorOpts);
  floor.frustumCulled = false;
  inst.castShadow = true; inst.receiveShadow = true; inst.frustumCulled = false;
  inst.customDepthMaterial = depth;
  group.add(inst, floor);
  // Anchor both ends of every run on posts, including the last panel
  // where the promenade widens. The bottom rail sits inside the shoes.
  const post = s => {
    part(12.39,48.114,s,.205,.096,.24,0xb6b9b3);
    part(12.39,48.78,s,.083,1.38,.09,0xd5d8d2);
  };
  const north = 554.8;
  for (let s = -556; s < north; s += 4) {
    const length = Math.min(4,north-s), mid = s + length/2;
    part(11.61,47.91,mid,1.82,.34,length,0xe3e7ec);
    part(12.39,48.166,mid,.106,.206,length,0x999b9a);
    for (const dy of [.59,.98]) part(12.39,48+dy,mid,.063,.057,length,0xd6d8d0);
    part(12.39,49.457,mid,.108,.086,length,0xedf0e8);
    post(s); post(mid);
    if(Math.abs(mid)>482) part(11.61,47.29,mid,1.66,1.08,length,0xabaeb0);
  }
  post(north);
  part(11.61,46.89,-556.66,1.66,.62,1.48,0xabaeb0);
  for(let k=0;k<4;k++){
    const h = 1.08-.17*k;
    part(11.61,46.83+h/2,-556.18-.36*k,1.82,h,.36,0xe3e7ec);
  }
  portal(group, part, makeShake, truss);
  inst.count = i;
  granitePiers(group, tex, QB, halfAt, part);
  fittings.count = nf;
  fittings.receiveShadow = true;
  group.add(fittings);
  quebecLamps(group,opts,lamps,makeShake,depth);

  const animate = buildTrain(group, makeShake);
  group.userData.update = (time, intensity) => {
    shakeUniforms.uDTime.value = time;
    shakeUniforms.uQuake.value = intensity;
    animate(time, intensity);
  };
  group.userData.update(0, 0);
  return group;
}
