// Pont de Québec: riveted cantilever K-truss on granite piers, road + rail deck, a freight train.
// Bridge-local frame like pl.js (X = t, Y = up, Z = -s). Heights follow the published profile, stylised.
import * as THREE from 'three';
import { buildTrain } from './train.js';
import { portal } from './qbSign.js';

export const QB = { susp: 97.5, cant: 274.5, anch: 426.9, deck: 48, half: 13.4 };
export function chordY(s) {
  const a = Math.abs(s);
  if (a < QB.susp) { const k = a / QB.susp; return [46.5, 76.5 - 9 * k * k]; }
  if (a < QB.cant) { const k = (a - QB.susp) / (QB.cant - QB.susp); return [46.5 - 34.5 * Math.pow(k, 1.6), 62 + 42 * k]; }
  if (a <= QB.anch) { const k = (a - QB.cant) / (QB.anch - QB.cant); return [12 + 34.5 * Math.pow(k, 0.75), 104 - 38 * k]; }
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
      transformed += qd;
      #if defined(USE_MAP) && defined(USE_INSTANCING)
      {
        vec3 qn = normalize(mat3(instanceMatrix) * normal);
        vec2 tuv = abs(qn.x) > 0.6 ? qp.zy : abs(qn.y) > 0.6 ? qp.xz : qp.xy;
        tuv *= .82;
        vMapUv = tuv;
        #ifdef USE_NORMALMAP
          vNormalMapUv = tuv;
        #endif
        #ifdef USE_ROUGHNESSMAP
          vRoughnessMapUv = tuv;
        #endif
      }
      #endif`);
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

export function buildQB(tex) {
  const group = new THREE.Group(); group.name = 'QB';
  const ns = nodes();
  // lattice/rivet look: weathered grey-green steel
  const steel = makeShake(new THREE.MeshStandardMaterial({ map: tex.metal_plate_diff, normalMap: tex.rusty_painted_metal_nor, roughnessMap: tex.rusty_painted_metal_rough,
    color: new THREE.Color(.83, 1.13, 1.46), metalness: .36, roughness: .93, normalScale: new THREE.Vector2(.38, .38) }), 'qbsteel');
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const inst = new THREE.InstancedMesh(geo, steel, 4500);
  const depth = makeShake(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), 'qbdepth');
  const warm = makeShake(new THREE.MeshStandardMaterial({ color: 0x494740, roughness: .65, metalness: .21 }), 'qb-paint');
  const lamp = makeShake(new THREE.MeshBasicMaterial({ color: new THREE.Color(7.2, 4.89, 2.14) }), 'qb-lights');
  const fittings = new THREE.InstancedMesh(geo, warm, 4000);
  const lights = new THREE.InstancedMesh(geo, lamp, 200);
  const temp = new THREE.Matrix4(), zinc = new THREE.Color();
  let nf = 0, nl = 0;
  const part = (x, y, s, w, h, l, color = 0xa4aea6) => {
    temp.makeScale(w, h, l).setPosition(x, y, -s);
    if (color === 'bulb') lights.setMatrixAt(nl++, temp);
    else {
      fittings.setMatrixAt(nf, temp);
      fittings.setColorAt(nf++, zinc.setHex(color));
    }
  };
  let i = 0; const V = (t, y, s) => new THREE.Vector3(t, y, -s); const H = QB.half;
  for (let k = 0; k < ns.length; k++) {
    const s = ns[k]; const [yb, yt] = chordY(s); const a = Math.abs(s);
    const heavy = a > QB.susp ? 1 : 0.7;
    for (const side of [-1, 1]) {
      const t = side * H;
      // verticals (posts): heavy over the piers
      const pw = Math.abs(a - QB.cant) < 1 ? 3.2 : 1.2 * heavy;
      member(inst, i++, V(t, yb, s), V(t, yt, s), pw, pw * 0.8);
      // Flanged columns, paired splice plates, seams and bolt heads on the inside face.
      const post = (w, z, width, depth) =>
        member(inst, i++, V(t + side * w, yb, s + z), V(t + side * w, yt, s + z), depth, width);
      for (const sign of [-1, 1]) post(-.4 * pw, sign * .46 * pw, .19 * pw, .12 * pw);
      for (const y of [48.56, 51.27, (yb + yt) / 2]) {
        part(t, y, s, pw * 1.09, .84, pw * 1.19, 0xb1b6ae);
        for (const dz of [-.43, 0, .43]) {
          for (const dy of [-.282, .282]) {
            part(t - side * .548 * pw, y + dy, s + dz * pw, .088, .081, .081, 0xffead6);
          }
        }
      }
      // Shielded work lights along alternate cross-frames.
      if (k % 2 === 0) {
        part(side * 12.24, 54.6, s, 2.64, .16, .24, 0x7a7771);
        part(side * 10.92, 54.42, s, .91, .225, 1.08);
        part(side * 10.92, 54.28, s, .78, .081, .94, 'bulb');
        member(inst, i++, V(t, 55.67, s), V(side * 11.19, 54.61, s), .086, .092);
      }
      if (k < ns.length - 1) {
        const s2 = ns[k + 1]; const [yb2, yt2] = chordY(s2);

        member(inst, i++, V(t, yt, s), V(t, yt2, s2), 1.5 * heavy, 1.3 * heavy);   // top chord (eyebar chain look)
        member(inst, i++, V(t, yb, s), V(t, yb2, s2), 2.0 * heavy + (a > QB.susp && a < QB.anch ? 0.8 : 0), 1.8 * heavy + 0.4); // bottom chord
        {
          // K-bracing: from mid-height of the next post to both chords of this post
          const kk = Math.abs(s2) > Math.abs(s); // point the K towards the pier
          const midS = kk ? s2 : s; const midY = kk ? (yb2 + yt2) / 2 : (yb + yt) / 2;
          const farS = kk ? s : s2; const [fb, ft] = kk ? [yb, yt] : [yb2, yt2];
          member(inst, i++, V(t, midY, midS), V(t, ft, farS), 0.8 * heavy, 0.7 * heavy);
          member(inst, i++, V(t, midY, midS), V(t, fb, farS), 0.8 * heavy, 0.7 * heavy);
          // sub-diagonals
          member(inst, i++, V(t, (midY + ft) / 2, (midS + farS) / 2), V(t, kk ? yt2 : yt, midS), .35, .35);
        }
        if (side < 0) continue;
        // The rail bridge has its own breakable stringers. Keep the centre
        // clear below both road and rail where the deck can drop.
        // top & bottom laterals
        member(inst, i++, V(-H, yt, s), V(H, yt2, s2), 0.4, 0.4); member(inst, i++, V(H, yt, s), V(-H, yt2, s2), 0.4, 0.4);
        if (yb < QB.deck - 3 && Math.min(Math.abs(s),Math.abs(s2)) > 334) { member(inst, i++, V(-H, yb, s), V(H, yb2, s2), 0.45, 0.45); member(inst, i++, V(H, yb, s), V(-H, yb2, s2), 0.45, 0.45); }
        // floor stringers at deck level
        for (const st of [-12.25, -2.86, 10.61]) member(inst, i++, V(st, QB.deck - 1.6, s), V(st, QB.deck - 1.6, s2), 0.4, 1.3);
      }
    }
    // cross frames: floor beam, top strut, portal X
    if (a > 344) member(inst, i++, V(-H, QB.deck - 1.9, s), V(H, QB.deck - 1.9, s), .7, 1.8);
    else for (const side of [-1, 1]) {
      member(inst, i++, V(side * H, 46.1, s), V(side * (side > 0 ? 10.71 : 12.03), 46.1, s), .67, 1.8);
    }
    member(inst, i++, V(-H, yt, s), V(H, yt, s), 0.9, 0.9);
    if (yt - QB.deck > 10) {
      const yk = yt - Math.min(9, (yt - QB.deck) * 0.35);
      member(inst, i++, V(-H, yk, s), V(H, yt, s), 0.5, 0.5); member(inst, i++, V(H, yk, s), V(-H, yt, s), 0.5, 0.5);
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
    if (yb < QB.deck - 6 && a > 344) { member(inst, i++, V(-H, yb, s), V(H, QB.deck - 2.5, s), 0.5, 0.5); member(inst, i++, V(H, yb, s), V(-H, QB.deck - 2.5, s), 0.5, 0.5); }
  }
  inst.count = i; inst.castShadow = true; inst.receiveShadow = true; inst.frustumCulled = false;
  inst.customDepthMaterial = depth;
  group.add(inst);
  // Narrow catwalk east of the roadway. Repeating handrails, toe board and
  // anchor shoes align on the near edge of the cantilever.
  for (let s = -554; s < 555; s += 4) {
    part(11.595, 47.91, s, 1.84, .34, 4, 0xe3e7ec);
    part(12.397, 48.15, s, .11, .224, 4, 0x878786);
    part(12.39, 48.78, s, .084, 1.38, .089, 0xd3d4ce);
    for (const dy of [.57, .94, 1.456]) part(12.39, 48 + dy, s, .078, .073, 4, 0xe0e3dc);
  }
  portal(group, part, makeShake);
  fittings.count = nf; lights.count = nl;
  fittings.receiveShadow = true;
  group.add(fittings, lights);

  // granite piers
  {
    const gm = new THREE.MeshStandardMaterial({ map: tex.rustic_stone_wall_diff, normalMap: tex.rustic_stone_wall_nor, roughnessMap: tex.rustic_stone_wall_rough, color: 0xb9b2a6, roughness: 1 });
    const pier = (s, yTop, w, d) => {
      const g = new THREE.BoxGeometry(w, yTop + 6, d, 1, 1, 1); g.translate(0, (yTop - 6) / 2, 0);
      const p = g.attributes.position; for (let j = 0; j < p.count; j++) { const k = (p.getY(j) + 6) / (yTop + 6); p.setX(j, p.getX(j) * (1.12 - 0.12 * k)); p.setZ(j, p.getZ(j) * (1.12 - 0.12 * k)); }
      const uv = g.attributes.uv; for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getX(j) * w / 5, uv.getY(j) * (yTop + 6) / 5);
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, gm); m.position.z = -s; m.castShadow = true; m.receiveShadow = true; group.add(m);
      // cutwater
      const cw = new THREE.Mesh(new THREE.CylinderGeometry(w / 2 * 1.1, w / 2 * 1.15, Math.min(yTop, 14) + 6, 24, 1, false, 0, Math.PI), gm);
      cw.position.set(0, (Math.min(yTop, 14) - 6) / 2, -s - d / 2 * (s > 0 ? 1 : -1)); cw.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2; group.add(cw);
    };
    for (const sg of [-1, 1]) { pier(sg * QB.cant, 12.5, 33, 42); pier(sg * QB.anch, 46.2, 30, 14); }
  }
  const animate = buildTrain(group, makeShake);
  group.userData.update = (time, intensity) => {
    shakeUniforms.uDTime.value = time;
    shakeUniforms.uQuake.value = intensity;
    animate(time, intensity);
  };
  group.userData.update(0, 0);
  return group;
}
