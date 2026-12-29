// Pont de Québec: riveted cantilever K-truss on granite piers, road + rail deck, a freight train.
// Bridge-local frame like pl.js (X = t, Y = up, Z = -s). Heights follow the published profile, stylised.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const QB = { susp: 97.5, cant: 274.5, anch: 426.9, deck: 48, half: 13.4 };
export function chordY(s) {
  const a = Math.abs(s);
  if (a < QB.susp) { const k = a / QB.susp; return [46.5, 76.5 - 9 * k * k]; }
  if (a < QB.cant) { const k = (a - QB.susp) / (QB.cant - QB.susp); return [46.5 - 34.5 * Math.pow(k, 1.6), 62 + 42 * k]; }
  if (a < QB.anch) { const k = (a - QB.cant) / (QB.anch - QB.cant); return [12 + 34.5 * Math.pow(k, 0.75), 104 - 38 * k]; }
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
export function makeShake(mat, key, amp = 1) {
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
        uQuake * ${amp.toFixed(2)} * 0.35 * hk * sin(1.21 * uDTime + 1.1));
      #ifdef USE_INSTANCING
        qd = inverse(mat3(instanceMatrix)) * qd;
      #endif
      transformed += qd;
      #ifdef USE_MAP
      {
        #ifdef USE_INSTANCING
          vec3 qn = normalize(mat3(instanceMatrix) * normal);
        #else
          vec3 qn = normal;
        #endif
        vec2 tuv = abs(qn.x) > 0.6 ? qp.zy : abs(qn.y) > 0.6 ? qp.xz : qp.xy;
        tuv *= 0.33;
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
    color: new THREE.Color(0.50, 0.58, 0.53), metalness: 0.45, roughness: 1, normalScale: new THREE.Vector2(1.2, 1.2) }), 'qbsteel');
  const geo = new THREE.BoxGeometry(1, 1, 1);
  { // box UVs scaled per instance in shader would be nicer; world-ish triplanar is overkill: keep uv repeat via texture settings
  }
  const inst = new THREE.InstancedMesh(geo, steel, 4000);
  let i = 0; const V = (t, y, s) => new THREE.Vector3(t, y, -s); const H = QB.half;
  for (let k = 0; k < ns.length; k++) {
    const s = ns[k]; const [yb, yt] = chordY(s); const a = Math.abs(s);
    const heavy = a > QB.susp ? 1 : 0.7;
    for (const side of [-1, 1]) {
      const t = side * H;
      // verticals (posts): heavy over the piers
      const pw = Math.abs(a - QB.cant) < 1 ? 3.2 : 1.2 * heavy;
      member(inst, i++, V(t, yb, s), V(t, yt, s), pw, pw * 0.8);
      if (k < ns.length - 1) {
        const s2 = ns[k + 1]; const [yb2, yt2] = chordY(s2);
        const susJoint = Math.abs(Math.abs((s + s2) / 2) - QB.susp) < 1;
        member(inst, i++, V(t, yt, s), V(t, yt2, s2), 1.5 * heavy, 1.3 * heavy);   // top chord (eyebar chain look)
        member(inst, i++, V(t, yb, s), V(t, yb2, s2), 2.0 * heavy + (a > QB.susp && a < QB.anch ? 0.8 : 0), 1.8 * heavy + 0.4); // bottom chord
        if (!susJoint) {
          // K-bracing: from mid-height of the next post to both chords of this post
          const sm = s2, ym = (yb2 + yt2) / 2;
          const kk = Math.abs(s2) > Math.abs(s); // point the K towards the pier
          const [sa, sb, ya, yb_, ytb, yma] = kk ? [s, s2, yb, yb2, yt, ym] : [s2, s, yb2, yb, yt2, (yb + yt) / 2];
          const midS = kk ? s2 : s; const midY = kk ? ym : (yb + yt) / 2;
          const farS = kk ? s : s2; const [fb, ft] = kk ? [yb, yt] : [yb2, yt2];
          member(inst, i++, V(t, midY, midS), V(t, ft, farS), 0.8 * heavy, 0.7 * heavy);
          member(inst, i++, V(t, midY, midS), V(t, fb, farS), 0.8 * heavy, 0.7 * heavy);
          // sub-diagonals
          member(inst, i++, V(t, (midY + ft) / 2, (midS + farS) / 2), V(t, ft, midS), 0.35, 0.35);
        }
        // top & bottom laterals
        member(inst, i++, V(-H, yt, s), V(H, yt2, s2), 0.4, 0.4); member(inst, i++, V(H, yt, s), V(-H, yt2, s2), 0.4, 0.4);
        if (yb < QB.deck - 3) { member(inst, i++, V(-H, yb, s), V(H, yb2, s2), 0.45, 0.45); member(inst, i++, V(H, yb, s), V(-H, yb2, s2), 0.45, 0.45); }
        // floor stringers at deck level
        for (const st of [-9, -3, 3, 9]) member(inst, i++, V(st, QB.deck - 1.6, s), V(st, QB.deck - 1.6, s2), 0.4, 1.3);
      }
    }
    // cross frames: floor beam, top strut, portal X
    member(inst, i++, V(-H, QB.deck - 1.9, s), V(H, QB.deck - 1.9, s), 0.7, 1.8);
    member(inst, i++, V(-H, yt, s), V(H, yt, s), 0.9, 0.9);
    if (yt - QB.deck > 10) {
      const yk = yt - Math.min(9, (yt - QB.deck) * 0.35);
      member(inst, i++, V(-H, yk, s), V(H, yt, s), 0.5, 0.5); member(inst, i++, V(H, yk, s), V(-H, yt, s), 0.5, 0.5);
      member(inst, i++, V(-H, yk, s), V(H, yk, s), 0.6, 0.6);
    }
    if (yb < QB.deck - 6) { member(inst, i++, V(-H, yb, s), V(H, QB.deck - 2.5, s), 0.5, 0.5); member(inst, i++, V(H, yb, s), V(-H, QB.deck - 2.5, s), 0.5, 0.5); }
  }
  inst.count = i; inst.castShadow = true; inst.receiveShadow = true; inst.frustumCulled = false;
  inst.customDepthMaterial = makeShake(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), 'qbdepth');
  group.add(inst);
  // deck slab, rail and roadway
  {
    const L = 2 * QB.anch + 60;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(24.5, 0.5, L), makeShake(new THREE.MeshStandardMaterial({ map: tex.asphalt_02_diff, color: 0x6c6c70, roughness: 0.7 }), 'qbdeck'));
    deck.position.y = QB.deck - 0.25; deck.receiveShadow = true; group.add(deck);
    deck.material.map = tex.asphalt_02_diff;
    const railM = makeShake(new THREE.MeshStandardMaterial({ color: 0x5a524c, roughness: 0.6, metalness: 0.6 }), 'qbrail');
    const rails = []; for (const t of [-0.72, 0.72]) { const b = new THREE.BoxGeometry(0.12, 0.18, L); b.translate(t, QB.deck + 0.2, 0); rails.push(b); }
    for (const t of [-4.0, 4.0, -12.2, 12.2]) { const b = new THREE.BoxGeometry(0.35, 1.0, L); b.translate(t, QB.deck + 0.5, 0); rails.push(b); }
    group.add(new THREE.Mesh(mergeGeometries(rails), railM));
  }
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
  // freight train on the rail line (render-only, scripted)
  {
    const cars = new THREE.Group(); const bodyM = makeShake(new THREE.MeshStandardMaterial({ color: 0x3d2a22, roughness: 0.7, metalness: 0.3, map: tex.rusty_painted_metal_diff }), 'train');
    const locoM = makeShake(new THREE.MeshStandardMaterial({ color: 0x1d2a3a, roughness: 0.45, metalness: 0.4 }), 'loco');
    const geos = [], lgeo = [];
    const loco = (z) => { const b = new THREE.BoxGeometry(3.1, 3.4, 21); b.translate(0, QB.deck + 2.7, z); lgeo.push(b); const c = new THREE.BoxGeometry(3.1, 1.0, 3); c.translate(0, QB.deck + 4.9, z - 8); lgeo.push(c); };
    loco(0); loco(22);
    for (let k = 0; k < 18; k++) { const z = 44 + k * 16.5; const b = new THREE.BoxGeometry(3.15, 3.6, 15.6); b.translate(0, QB.deck + 2.9, z); geos.push(b); const w = new THREE.BoxGeometry(2.4, 0.9, 13); w.translate(0, QB.deck + 0.75, z); geos.push(w); }
    const train = new THREE.Group();
    const m1 = new THREE.Mesh(mergeGeometries(lgeo), locoM), m2 = new THREE.Mesh(mergeGeometries(geos), bodyM);
    m1.castShadow = m2.castShadow = true; train.add(m1, m2);
    const hl = new THREE.Mesh(new THREE.CircleGeometry(0.35, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(12, 10, 7) }));
    hl.position.set(0, QB.deck + 4.0, -10.55); hl.rotation.y = Math.PI; train.add(hl);
    m1.frustumCulled = m2.frustumCulled = false;
    group.add(train); group.userData.train = train;
  }
  return group;
}
