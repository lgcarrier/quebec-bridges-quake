// Pont Pierre-Laporte: deck panels, stiffening truss, steel towers, main cables, hangers, lamps.
// Built in the bridge-local frame: X = lateral t (east), Y = up, Z = -s (north = -Z).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bridgeDetails, towerRibs } from './bridgeDetails.js';
import { rampMouths } from './approaches.js';
import { PL, deckBaseY } from '../sim/constants.js';
import { patchDeckMaterial, deckDepthMaterial, deckUniforms } from './deckShader.js';
import { gpu } from './backend.js';

export const COLS_E = [0, 2.25, 4.5, 6.1, 7.9, 8.35, 10.5, 12.6, 14.6];
export const COLS = [...COLS_E.slice(1).map((v) => -v).reverse(), ...COLS_E];
export const S_MIN = -PL.anch - 330, S_MAX = PL.anch + 360;
export const LAMP_STEP = 48, LAMP_T = 13.55;
export const LAMP_S0 = -PL.anch - 300;
export const CABLE_T = 14.6, TOWER_TOP = 127.0, CABLE_MID = deckBaseY(0) + 2.6, LEG_T = 16.7;
export function cableY(s) {
  const a = Math.abs(s), T = PL.tower;
  if (a <= T) { const k = s / T; return CABLE_MID + (TOWER_TOP - CABLE_MID) * k * k; }
  if (a <= PL.anch) { const k = (a - T) / PL.side; const yA = deckBaseY(PL.anch) + 1.5; return TOWER_TOP + (yA - TOWER_TOP) * k - 9 * Math.sin(Math.PI * k); }
  return deckBaseY(s);
}
export const hangerS = () => {
  const out = [];
  for (let k = 1; k < 36; k++) out.push(-PL.tower + k * PL.hanger);
  for (let k = 1; k < 10; k++) { const d = PL.tower + k * 18.65; if (d < PL.anch - 6) { out.push(d); out.push(-d); } }
  return out;
};
function box(w, h, d) { return new THREE.BoxGeometry(w, h, d); }
function member(inst, i, a, b, w, h, up = new THREE.Vector3(0, 1, 0)) {
  // unit box stretched from a to b (local frame), cross-section w x h
  const m = new THREE.Matrix4(); const d = new THREE.Vector3().subVectors(b, a); const len = d.length();
  const z = d.clone().normalize(); let x = new THREE.Vector3().crossVectors(up, z); if (x.lengthSq() < 1e-6) x.set(1, 0, 0); x.normalize();
  const y = new THREE.Vector3().crossVectors(z, x);
  m.makeBasis(x.multiplyScalar(w), y.multiplyScalar(h), z.multiplyScalar(len));
  m.setPosition(a.clone().add(b).multiplyScalar(0.5));
  inst.setMatrixAt(i, m);
}

// Both trusses are made of scaled unit boxes. Project each face in bridge
// metres before the quake so the coating moves with the steel as it falls.
export function girderPaint(tex, color) {
  return new THREE.MeshStandardMaterial({
    color, metalness: .14, roughness: .81, roughnessMap: tex.rusty_painted_metal_rough,
    // Suppress the corrugation across the source sheet on mostly flat paint.
    normalMap: tex.rusty_painted_metal_nor, normalScale: new THREE.Vector2(.063, .31),
  });
}
export function girderShader(sh) {
  sh.vertexShader = 'varying float vMemberZ;\n' + sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
    vMemberZ = position.z;
    vec3 pSteel = (instanceMatrix * vec4(position, 1.0)).xyz;
    vec3 nSteel = abs(normalize(mat3(instanceMatrix) * normal));
    vec2 sheet = nSteel.x > .6 ? pSteel.zy : nSteel.y > .6 ? pSteel.xz : pSteel.xy;
    vNormalMapUv = vRoughnessMapUv = sheet * vec2(.23, .28) + fract(vec2(.618034, .414214) * float(gl_InstanceID));`);
  sh.fragmentShader = 'varying float vMemberZ;\n' + sh.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
    // Rust runoff and trapped dirt are strongest at the splice plates.
    float splice = smoothstep(.41, .5, abs(vMemberZ));
    float oxide = smoothstep(.84, .96, texelRoughness.g) * (.42 + .58 * splice);
    diffuseColor.rgb *= mix(vec3(1.), vec3(.88, .54, .36), oxide) * (1. - .21 * splice);`);
}

// Preserve horizontal formwork or stone courses at a common scale. Curved
// walls keep the cylinder's continuous wrap around the outside.
export function masonryUV(g, tile, perimeter = 0) {
  const { position: p, normal: n, uv } = g.attributes;
  for (let i = 0; i < p.count; i++) {
    if (Math.abs(n.getY(i)) > .9) uv.setXY(i, p.getX(i)/tile, p.getZ(i)/tile);
    else {
      const x = perimeter ? uv.getX(i)*perimeter : Math.abs(n.getX(i)) > .7 ? p.getZ(i) : p.getX(i);
      uv.setXY(i, x/tile, p.getY(i)/tile);
    }
  }
  return g;
}

export function buildPL(tex, opts = {}) {
  const group = new THREE.Group(); group.name = 'PL';
  const dU = patchDeckMaterial;
  buildRoad(group,tex,opts);
  // ---------- stiffening truss + floor system ----------
  {
    const PAN = PL.hanger / 2; const s0 = -PL.anch, n = Math.round((2 * PL.anch) / PAN);
    const tm = dU(girderPaint(tex, 0x484945), {floor:true}, girderShader);
    const inst = new THREE.InstancedMesh(box(1, 1, 1), tm, n * 14 + 20);
    let i = 0; const D = 7.3;
    const P = (t, s, dy) => new THREE.Vector3(t, deckBaseY(s) - 0.55 - dy, -s);
    for (let k = 0; k < n; k++) {
      const sa = s0 + k * PAN, sb = sa + PAN;
      for (const side of [-1, 1]) {
        const t = side * 14.2;
        member(inst, i++, P(t, sa, 0), P(t, sb, 0), 0.75, 1.0);
        member(inst, i++, P(t, sa, D), P(t, sb, D), 0.75, 0.9);
        if (k % 2 === 0) member(inst, i++, P(t, sa, D), P(t, sb, 0), 0.5, 0.5); else member(inst, i++, P(t, sa, 0), P(t, sb, D), 0.5, 0.5);
        member(inst, i++, P(t, sa, 0), P(t, sa, D), 0.45, 0.45, new THREE.Vector3(0, 0, 1));
      }
      member(inst, i++, P(-14.2, sa, D * 0.92), P(14.2, sa, D * 0.92), 0.5, 0.8);           // floor beam / cross frame bottom
      member(inst, i++, P(-14.2, sa, 0.4), P(14.2, sa, 0.4), 0.35, 1.0);                    // under-deck beam
      member(inst, i++, P(-14.2, sa, D), P(14.2, sb, D), 0.25, 0.25);                       // bottom lateral X
      member(inst, i++, P(14.2, sa, D), P(-14.2, sb, D), 0.25, 0.25);
      member(inst, i++, P(-14.2, sa, D), P(0, sa, 0.4), 0.25, 0.25);                        // cross-frame diagonals
      member(inst, i++, P(14.2, sa, D), P(0, sa, 0.4), 0.25, 0.25);
    }
    if (gpu) {
      const centers = new THREE.InstancedBufferAttribute(new Float32Array(i * 2), 2);
      const matrices = inst.instanceMatrix.array;
      for (let j = 0; j < i; j++) centers.setXY(j, matrices[j * 16 + 12], -matrices[j * 16 + 14]);
      inst.geometry.setAttribute('aMember', centers);
    }
    inst.count = i; inst.castShadow = true; inst.receiveShadow = true; inst.customDepthMaterial = deckDepthMaterial({floor:true}); inst.frustumCulled = false;
    group.add(inst);
  }
  // ---------- towers ----------
  let towerMat = girderPaint(tex, 0x999994);
  if (gpu) towerMat = gpu.towerMaterial(towerMat, deckUniforms);
  else towerMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, deckUniforms);
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float band = abs(fract((vNormalMapUv.y*4.-10.)/5.75+.5)-.5);
      float splice = 1.0-smoothstep(.008,.026,band);
      float runoff = smoothstep(.78, .91, texture2D(roughnessMap, vNormalMapUv*vec2(1.67,.47)).g);
      diffuseColor.rgb *= mix(vec3(1.), vec3(.81,.72,.63), runoff) * (1.0-.33*splice);
    `);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uDTime, uQuake;')
      .replace('#include <begin_vertex>', 'vec3 transformed = vec3(position); float hk = clamp(position.y / 127.0, 0.0, 1.0); transformed.z += uQuake * 1.1 * hk * hk * sin(1.31 * uDTime + position.z * 0.01); transformed.x += uQuake * 0.6 * hk * hk * sin(1.7 * uDTime + 0.7);');
  };
  if (!gpu) towerMat.customProgramCacheKey = () => 'tower';
  {
    const legShape = (w, d, notch) => {
      const sh = new THREE.Shape(); const a = w / 2, b = d / 2, n = notch;
      sh.moveTo(-a + n, -b); sh.lineTo(a - n, -b); sh.lineTo(a - n, -b + n); sh.lineTo(a, -b + n); sh.lineTo(a, b - n); sh.lineTo(a - n, b - n); sh.lineTo(a - n, b);
      sh.lineTo(-a + n, b); sh.lineTo(-a + n, b - n); sh.lineTo(-a, b - n); sh.lineTo(-a, -b + n); sh.lineTo(-a + n, -b + n); sh.lineTo(-a + n, -b);
      return sh;
    };
    const legGeo = (y0, y1, wb, wt, tb, tt) => {
      const g = new THREE.ExtrudeGeometry(legShape(1, 1, 0.16), { depth: 1, bevelEnabled: false, steps: 12 });
      g.rotateX(-Math.PI / 2); // extrude along +Y
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const k = p.getY(i); const w = wb + (wt - wb) * k, t = tb + (tt - tb) * k;
        p.setXYZ(i, p.getX(i) * w, y0 + (y1 - y0) * k, p.getZ(i) * w * 1.15);
        p.setX(i, p.getX(i) + t);
      }
      g.computeVertexNormals(); return g;
    };
    const archBeam = (yBot, yTop, span, thick, archR, archRise) => {
      const sh = new THREE.Shape(); const a = span / 2;
      sh.moveTo(-a, yBot); sh.lineTo(-archR, yBot);
      sh.absellipse(0, yBot, archR, archRise, Math.PI, 0, true);
      sh.lineTo(a, yBot); sh.lineTo(a, yTop); sh.lineTo(-a, yTop); sh.lineTo(-a, yBot);
      const g = new THREE.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: false, curveSegments: 24 });
      g.translate(0, 0, -thick / 2); return g;
    };
    const caisson = masonryUV(new THREE.CylinderGeometry(1, 1, 7.5, 40).scale(21, 1, 6.5), 4, 92);
    const concrete = new THREE.MeshStandardMaterial({
      map: tex.concrete_wall_008_diff, normalMap: tex.concrete_wall_008_nor,
      roughnessMap: tex.concrete_wall_008_rough, color: 0x9a9da1, roughness: .96,
    });
    for (const sgn of [-1, 1]) {
      const ts = sgn * PL.tower; const parts = [];
      for (const side of [-1, 1]) parts.push(legGeo(5.5, TOWER_TOP + 1.5, 4.4, 3.1, side * 17.6, side * 15.9));
      parts.push(archBeam(TOWER_TOP - 13, TOWER_TOP + 1.0, 34, 3.2, 12.2, 7.5));
      parts.push(archBeam(deckBaseY(ts) - 16.0, deckBaseY(ts) - 9.6, 36, 3.0, 13.5, 4.0));
      towerRibs(parts, TOWER_TOP);
      // saddle housings
      for (const side of [-1, 1]) { const b = box(3.4, 2.2, 6.5); b.translate(side * 15.6, TOWER_TOP + 2.6, 0); parts.push(b); }
      const g = mergeGeometries(parts.map((p) => p.index ? p.toNonIndexed() : p));
      g.computeVertexNormals();
      const uv = new Float32Array(g.attributes.position.count * 2); const pp = g.attributes.position;
      for (let i = 0; i < pp.count; i++) { uv[i * 2] = (pp.getX(i) + pp.getZ(i)) * 0.25; uv[i * 2 + 1] = pp.getY(i) * 0.25; }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      const mesh = new THREE.Mesh(g, towerMat); mesh.position.z = -ts; mesh.castShadow = true; mesh.receiveShadow = true;
      group.add(mesh);
      // pier caisson
      const pier = new THREE.Mesh(caisson, concrete);
      pier.position.set(0, 2.5, -ts); pier.receiveShadow = true; group.add(pier);
    }
  }
  // ---------- main cables ----------
  {
    const geos = [];
    for (const side of [-1, 1]) {
      const pts = [];
      for (let s = -PL.anch; s <= PL.anch + 0.01; s += 6) {
        let t = side * CABLE_T; const a = Math.abs(s);
        if (a > PL.tower - 1) t = side * (CABLE_T + (15.6 - CABLE_T) * Math.max(0, 1 - (a - PL.tower) / 30));
        pts.push(new THREE.Vector3(t, cableY(s), -s));
      }
      const path = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
      const cable = new THREE.TubeGeometry(path, 600, .36, 10, false);
      const uv = cable.attributes.uv, wraps = path.getLength() / (2 * Math.PI * .36);
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * wraps);
      geos.push(cable);
    }
    const cm = dU(girderPaint(tex, 0x939692), { cable: true, scale: '0.8 * clamp(1.0 - (lp3.y - 50.0) / 90.0, 0.0, 1.0)' });
    const mesh = new THREE.Mesh(mergeGeometries(geos), cm); mesh.castShadow = true; mesh.customDepthMaterial = deckDepthMaterial({ scale: '0.8' }); mesh.frustumCulled = false;
    mesh.receiveShadow = true; group.add(mesh);
  }
  // ---------- hangers ----------
  const hs = hangerS();
  const hm = dU(new THREE.MeshStandardMaterial({ color: 0x90928f, roughness: .48, metalness: .52 }), { hanger: true, scale: 'clamp(1.0 - (lp3.y - 55.0) / 120.0, 0.6, 1.0)' });
  const hangers = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.079, 0.079, 1, 9), hm, hs.length * 4);
  const hangerIndex = [];
  {
    let i = 0;
    for (const s of hs) for (const side of [-1, 1]) {
      const yb = deckBaseY(s) + 0.2, yt = cableY(s);
      for (const off of [-0.35, 0.35]) {
        const m4 = new THREE.Matrix4().compose(new THREE.Vector3(side * CABLE_T, (yb + yt) / 2, -(s + off)), new THREE.Quaternion(), new THREE.Vector3(1, yt - yb, 1));
        hangers.setMatrixAt(i, m4); hangerIndex.push({ s, side, i, m: m4.clone() }); i++;
      }
    }
    hangers.castShadow = true; hangers.customDepthMaterial = deckDepthMaterial(); hangers.frustumCulled = false;
    group.add(hangers);
  }
  // ---------- anchorages ----------
  {
    const anchor = masonryUV(box(9, 16, 22), 4);
    const am = new THREE.MeshStandardMaterial({
      map: tex.concrete_wall_008_diff, normalMap: tex.concrete_wall_008_nor,
      roughnessMap: tex.concrete_wall_008_rough, color: 0xb5b8bc, roughness: .98,
    });
    for (const sgn of [-1, 1]) for (const side of [-1, 1]) {
      const s = sgn * (PL.anch + 6); const y = deckBaseY(s);
      const b = new THREE.Mesh(anchor, am); b.position.set(side * 18.5, y - 6, -s); b.castShadow = true; b.receiveShadow = true; group.add(b);
    }
  }
  // ---------- lamp posts ----------
  const lamps = [];
  for (let k = 0; ; k++) {
    const s = LAMP_S0 + k * LAMP_STEP;
    if (s > PL.anch + 300) break;
    for (const side of [-1, 1]) {
      const cut = rampMouths(false,side).find(([lo,hi])=>s>lo && s<hi);
      const station = !cut ? s : s-cut[0] < cut[1]-s ? cut[0]-2 : cut[1]+2;
      lamps.push({ s: station, side, id: k * 2 + (side > 0 ? 1 : 0) });
    }
  }
  {
    const pole = new THREE.CylinderGeometry(0.11, 0.16, 10.6, 8); pole.translate(0, 5.3, 0);
    const arm = new THREE.CylinderGeometry(0.07, 0.07, 2.2, 6); arm.rotateZ(Math.PI / 2); arm.translate(-1.05, 10.45, 0);
    const head = box(0.9, 0.18, 0.4); head.translate(-1.95, 10.32, 0);
    const pg = mergeGeometries([pole, arm, head]);
    const pm = dU(new THREE.MeshStandardMaterial({ color: 0x8f9296, roughness: 0.5, metalness: 0.7 }), {});
    const inst = new THREE.InstancedMesh(pg, pm, lamps.length);
    const lens = new THREE.InstancedMesh(box(0.8, 0.05, 0.32), dU(new THREE.MeshBasicMaterial({ color: new THREE.Color(4.5, 3.2, 2.0) }), {}), lamps.length);
    lamps.forEach((L, i) => {
      const y = deckBaseY(L.s); const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), L.side > 0 ? 0 : Math.PI);
      inst.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(L.side * LAMP_T, y + 0.85, -L.s), q, new THREE.Vector3(1, 1, 1)));
      lens.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(L.side * (LAMP_T - 1.95), y + 0.85 + 10.2, -L.s), q, new THREE.Vector3(1, 1, 1)));
    });
    inst.castShadow = true; inst.customDepthMaterial = deckDepthMaterial(); inst.frustumCulled = false; lens.frustumCulled = false;
    group.add(inst, lens);
    lens.userData.lamps = lamps;
    group.userData.lens = lens;
  }
  bridgeDetails(group, hs, cableY);
  group.userData.hangers = hangers; group.userData.hangerIndex = hangerIndex; group.userData.lamps = lamps;
  return group;
}


// Both roads share the same surface response and independently controlled
// damage. The cantilever's road is narrower and uses its own deck motion.
export function buildRoad(group,tex,opts,qb=false) {
  const cols = qb ? [.05, ...COLS_E.slice(1,-1), 13.74] : COLS;
  const height = qb ? () => 48 : deckBaseY;
  const dU = m => patchDeckMaterial(m,{qb});
  // ---------- road deck panels ----------
  {
    const P = [], N = [], UV = [], PAN = [], idx = [];
    const add = (pts, nrm, pan) => {
      const b = P.length / 3;
      for (const p of pts) { P.push(p[0], p[1], p[2]); N.push(nrm[0], nrm[1], nrm[2]); UV.push(p[0], -p[2]); PAN.push(pan[0], pan[1]); }
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    };
    const SEG = 4;
    for (let s = Math.floor(S_MIN / SEG) * SEG; s < S_MAX; s += SEG) {
      const onDeck = Math.abs(s + SEG / 2) < PL.anch + 2;
      const y0 = height(s), y1 = height(s + SEG);
      for (let c = 0; c < cols.length - 1; c++) {
        const ta = cols[c], tb = cols[c + 1]; const pan = [s + SEG / 2, (ta + tb) / 2];
        add([[ta, y0, -s], [tb, y0, -s], [tb, y1, -s - SEG], [ta, y1, -s - SEG]], [0, 1, 0], pan);
        if (onDeck) { // thickness, visible through broken sections
          const th = 0.45;
          add([[tb, y0 - th, -s], [tb, y0, -s], [ta, y0, -s], [ta, y0 - th, -s]], [0, 0, 1], pan);
          add([[ta, y1 - th, -s - SEG], [ta, y1, -s - SEG], [tb, y1, -s - SEG], [tb, y1 - th, -s - SEG]], [0, 0, -1], pan);
          add([[ta, y0 - th, -s], [ta, y0, -s], [ta, y1, -s - SEG], [ta, y1 - th, -s - SEG]], [-1, 0, 0], pan);
          add([[tb, y1 - th, -s - SEG], [tb, y1, -s - SEG], [tb, y0, -s], [tb, y0 - th, -s]], [1, 0, 0], pan);
          add([[ta, y1 - th, -s - SEG], [tb, y1 - th, -s - SEG], [tb, y0 - th, -s], [ta, y0 - th, -s]], [0, -1, 0], pan);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
    g.setAttribute('aPanel', new THREE.Float32BufferAttribute(PAN, 2));
    g.setIndex(idx);
    const m = new THREE.MeshStandardMaterial({ map: tex.asphalt_02_diff, normalMap: tex.asphalt_02_nor, roughnessMap: tex.asphalt_02_rough, roughness: 1, metalness: 0, normalScale: new THREE.Vector2(0.8, 0.8) });
    const roadExtra = (sh) => {
      sh.uniforms.uCamL = opts.camLocal; sh.uniforms.uLampFail = opts.lampFail;
      sh.uniforms.uRoadSnow = { value:tex.snow_02_diff };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vDeck; varying vec3 vLoc; varying float vTop;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vDeck = vec2(dS, dT); vLoc = transformed; vTop = normal.y;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', /* glsl */ `#include <common>
        varying vec2 vDeck; varying vec3 vLoc; varying float vTop; varying float vGapK; uniform vec3 uCamL; uniform float uLampFail; uniform vec4 uGapRect[8]; uniform float uGapOpen[8]; uniform float uFatigue[8];
        float h1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
        float h21(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 15731.743); }
        float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
        float band(float x, float a, float b, float aa) { return smoothstep(a - aa, a + aa, x) * (1.0 - smoothstep(b - aa, b + aa, x)); }
        uniform sampler2D uRoadSnow;
        `)
        .replace('#include <map_fragment>', /* glsl */ `
        vec2 metres = vDeck.yx;
        vec2 duv = (metres + .16*vec2(sin(metres.y*.61)+.65*sin(metres.x*1.4),sin(metres.x*.51))) * 0.26;
        vec3 asph = mix(texture2D(map, duv).rgb, texture2D(map, duv.yx*.41+.32).rgb, .24);
        // Reuse the aggregate sample for road wear and roughness. The snow
        // plate follows the plow direction, independently of the asphalt UVs.
        float roadRough = texture2D(roughnessMap, duv).g;
        float grit = clamp(.5 + (roadRough-.77)*3., 0., 1.);
        vec3 snow = texture2D(uRoadSnow, metres*vec2(.32,.14)).rgb;
        float at = abs(vDeck.y); float s = vDeck.x;
        float aa = fwidth(at) * 0.7 + 0.004;
        float patches = vn(metres * vec2(.65,.18));
        // Filter fine spray as it approaches a pixel. Bend the longer salt
        // streaks with the patches so they don't form parallel stripes.
        vec2 footprint = fwidth(metres) * vec2(18.,1.35);
        float spray = mix(vn(metres * vec2(18.,1.35)), .5, smoothstep(.45,1.4,max(footprint.x,footprint.y)));
        float brine = .38 * vn(metres*vec2(4.4,.56) + patches) + .26 * spray + .36 * patches;
        float lane = mod(at - .9 + .08*sin(s*.21)+.16*(patches-.5), 3.65);
        float path = abs(abs(lane - 1.825) - .86);
        float track = 1. - smoothstep(.07, .46, path + .32*(brine-.5) + .12*(grit-.5));
        float salt = brine*brine * (1. - track*.94) * (.25 + .8*grit) * smoothstep(.16,.62,patches);
        float curb = min(13.2-at, at-.6);
        float fringe = curb + .38*(patches-.5) + .26*(spray-.5) + .2*(grit-.5);
        float slush = (1.-smoothstep(.06,1.13,fringe)) * (.1 + 1.15*brine*brine);
        float bank = 1.-smoothstep(.05,.33,fringe);
        // Moist wheel tracks darken the stone and narrow the reflection.
        float gWet = clamp(.33 + .36*track + .5*(.5-patches) + .16*(.5-spray)
                         + .17*(.5-grit) - .5*slush - bank, 0., 1.);
        vec3 col = asph * (.56-.25*gWet) * vec3(.95,.97,1.);
        col += vec3(.102,.1,.095)*salt;
        col = mix(col, snow*vec3(.71,.63,.55)*(.5+grit), min(slush,1.));
        col = mix(col, snow*vec3(1.07,1.1,1.17)*(.65+.6*brine), bank);
        col *= .48+.52*smoothstep(.0,.55,curb);
        // markings: yellow left edge, white dashes, white right edge
        float wear = (.52 + .38*spray) * smoothstep(.04,.54,grit + .14*patches);
        float spacing = ${qb ? '9.' : '12.'};
        float dashDist = abs(mod(s + 998.5 + spacing*.5, spacing) - spacing*.5);
        float dashAA = .5*fwidth(s) + .005;
        float stripe = mix(1.-smoothstep(1.5-dashAA,1.5+dashAA,dashDist),
                           3./spacing,smoothstep(1.5,spacing*.5,dashAA));
        float yel = band(at, 0.86, 1.0, aa);
        float dash = (band(at, 4.47, 4.62, aa) + band(at, 8.12, 8.27, aa)) * stripe;
        float edge = band(at, 11.86, 12.01, aa);
        ${qb ? `
        // The double yellow identifies the opposing stream, even with
        // assistance switched off. White dashes mark the passing lane.
        edge+=yel;
        yel=band(at,4.37,4.50,aa)+band(at,4.62,4.75,aa);
        dash=band(at,8.12,8.27,aa)*stripe;
        ` : ''}
        float gMarkK = (yel + dash + edge) * wear;
        vec3 mark = yel > 0.0 ? vec3(0.78, 0.6, 0.12) : vec3(0.8, 0.8, 0.78);
        col = mix(col, mark, clamp(gMarkK, 0.0, 1.0) * (1.0 - clamp(slush, 0.0, 1.0) * 0.6));
        // expansion joints
        float j = 0.0; for (int k = 0; k < 4; k++) { float js = k == 0 ? ${PL.tower.toFixed(2)} : k == 1 ? -${PL.tower.toFixed(2)} : k == 2 ? ${PL.anch.toFixed(2)} : -${PL.anch.toFixed(2)}; j += band(s, js - 0.35, js + 0.35, 0.03); }
        float joint = min(abs(abs(s)-333.75),abs(abs(s)-520.25));
        float finger = .03 + .065 * smoothstep(.41,.55,fract(at*10.));
        vec3 steel = mix(vec3(.035),vec3(.16,.15,.14),smoothstep(finger, finger+.009,joint))*(.42+roadRough);
        steel *= .13+.87*smoothstep(.008,.022,abs(joint-.295));
        col = mix(col, steel, j);
        // Exposed aggregate and tar scars along crumbling slab edges.
        float split = 5.; float fissure = 5.;
        for (int k = 0; k < 8; ++k) {
          vec4 gap = uGapRect[k];
          if (uFatigue[k] <= .0) continue;
          vec2 delta = abs(vDeck - .5*(gap.xz+gap.yw)) - .5*(gap.yw-gap.xz);
          float boundary = max(delta.x,delta.y);
          if (uGapOpen[k] >= 0.) split = min(split, boundary);
          fissure = min(fissure, abs(boundary) + 1.6 * (1.-uFatigue[k]));
        }
        if (fissure < 2.) {
          float edgeCrack = abs(fissure - .49 * vn(metres*3.) - .25 * vn(metres*10.));
          col *= .055 + .945 * smoothstep(.032,.135,edgeCrack);
          col += vec3(.07,.06,.05)*(1.-smoothstep(.13,.19,edgeCrack))*smoothstep(.08,.14,edgeCrack);
        }
        float fracture = split - .22*vn(metres*8.5) - .46*vn(metres*2.3);
        col = mix(.12*vec3(.85,.76,.63)*(.3+roadRough),col,smoothstep(.0,.17,fracture));
        col *= .21+.79*smoothstep(.02,.18,abs(fracture));
        float tornEdge = (1.-smoothstep(.08,.42,abs(fracture))) * (.35 + .65*roadRough);
        col *= mix(.16+.84*smoothstep(.01,.29,split),.72, vGapK);
        vec3 aggregate = vec3(.21,.175,.13) * (.21 + .9*roadRough + .45*vn(metres*24.));
        col = mix(col,aggregate,tornEdge*.76);
        if (vGapK > .0 && abs(vNormal.y) < .91) col = mix(col,aggregate,.53*vGapK);

        if(vTop<.5) {
          col = vec3(.061,.055,.047)*(.36+roadRough+patches*.21);
          gWet = .01;
        }
        diffuseColor.rgb = col;
        `)
        .replace('#include <roughnessmap_fragment>', /* glsl */ `
        float roughnessFactor = mix(.84, .31, gWet) * (.61 + .5*roadRough);
        roughnessFactor = mix(roughnessFactor, 0.37, j);
        `)
        .replace('#include <normal_fragment_maps>', /* glsl */ `
        { vec3 mapN = texture2D(normalMap, duv).xyz * 2.0 - 1.0; mapN.xy *= normalScale * (1.0 - gWet * 0.46);
          normal = normalize(tbn * mapN); }
        `)
        .replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
        if(vTop>.5) { // street lamps along both parapets: analytic point lights in the bridge frame
          vec3 V = normalize(uCamL - vLoc); vec3 Nn = vec3(0.0, 1.0, 0.0);
          float k0 = floor((s - ${LAMP_S0.toFixed(1)}) / ${LAMP_STEP.toFixed(1)});
          float rgh = max(roughnessFactor, 0.08); float a2 = rgh * rgh * rgh * rgh;
          for (int k = -1; k <= 2; k++) for (int side = -1; side <= 1; side += 2) {
            float idx = k0 + float(k);
            float ls = ${LAMP_S0.toFixed(1)} + idx * ${LAMP_STEP.toFixed(1)};
            float lid = idx * 2.0 + (side > 0 ? 1.0 : 0.0);
            float on = step(uLampFail, h1(lid)) ;
            if (abs(ls) > ${(PL.anch + 300).toFixed(1)}) on = 0.0;
            vec3 lp = vec3(float(side) * 11.6, vLoc.y + 10.3, -ls);
            vec3 Lv = lp - vLoc; float d2 = dot(Lv, Lv); vec3 L = Lv * inversesqrt(d2);
            vec3 Hh = normalize(L + V); float nl = max(L.y, 0.0); float nh = max(dot(Nn, Hh), 0.0);
            float D = a2 / (3.14159 * pow(nh * nh * (a2 - 1.0) + 1.0, 2.0));
            float F = 0.04 + 0.96 * pow(1.0 - max(dot(V, Hh), 0.0), 5.0);
            vec3 Lc = vec3(1.0, 0.74, 0.46) * 83.0 * on / (d2 + 1.0);
            float cone = smoothstep(0.35, 0.75, L.y);
            reflectedLight.directDiffuse += Lc * cone * nl * diffuseColor.rgb / 3.14159;
            reflectedLight.directSpecular += Lc * cone * nl * D * F * 0.25 * (0.4 + gWet);
          }
        }`);
      if (qb) {
        // The overhead lattice obscures part of the sky, including in
        // reflections. Fade that shelter at the portals, in deck metres.
        sh.fragmentShader = sh.fragmentShader.replace('#include <aomap_fragment>', `#include <aomap_fragment>
          float skyView = mix(.76, 1., smoothstep(395., 427., abs(s)));
          reflectedLight.indirectDiffuse *= skyView;
          reflectedLight.indirectSpecular *= skyView;`);
      }
    };
    roadExtra.key = 'road';
    const road = patchDeckMaterial(m, { panel: true, qb, road: { ...opts, snow:tex.snow_02_diff, lampStart: LAMP_S0, lampStep: LAMP_STEP } }, roadExtra);
    const mesh = new THREE.Mesh(g, road); mesh.receiveShadow = true; mesh.castShadow = true;
    mesh.customDepthMaterial = deckDepthMaterial({ panel: true, qb });
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  // ---------- barriers (median Jersey + outer parapet), following the deck ----------
  {
    const open = (side,s) => rampMouths(qb,side).some(([lo,hi])=>s>lo && s<hi);
    const geos = [];
    const SEG = 8;
    const jersey = [[-0.6, 0], [-0.42, 0.08], [-0.28, 0.33], [-0.12, 0.81], [0.12, 0.81], [0.28, 0.33], [0.42, 0.08], [0.6, 0]];
    const parapet = [[-.3, 0], [-.3, .22], [-.3, .82], [-.26, .86], [.14, .86], [.18, .82], [.18, 0]];
    const sweep = (prof, t0, mirror) => {
      // Separate the faces to keep the crown and the chamfers crisp. Unwrap
      // across the profile so the concrete follows the grade of the roadway.
      const strip = [];
      let arc = 0;
      for (let i = 1; i < prof.length; i++) {
        const [x, y] = prof[i-1], [x1, y1] = prof[i];
        strip.push([x, y, arc]);
        arc += Math.hypot(x1-x, y1-y);
        strip.push([x1, y1, arc]);
      }
      const P = [], UV = [], color = [], idx = []; let rows = 0;
      for (let s = S_MIN; s <= S_MAX; s += SEG) {
        const y = height(s);
        const pour = 1 + .065*Math.sin(s*.27 + t0) + .045*Math.sin(s*.073);
        for (const [px, py, v] of strip) {
          P.push(t0 + (mirror ? -px : px), y + py, -s);
          UV.push(s*.32, .24 + v*.32);
          // Damp wheel spray at the foot, salt drying on the upper lip.
          const shade = pour * (.33 + .64*THREE.MathUtils.smoothstep(py, 0, .36)
            + .18*THREE.MathUtils.smoothstep(py, .77, .86));
          color.push(shade, shade, shade);
        }
        rows++;
      }
      const n = strip.length;
      for (let r = 0; r < rows - 1; r++) {
        if (Math.abs(t0)>1 && open(Math.sign(t0),S_MIN+(r+.5)*SEG)) continue;
        for (let i = 0; i < n; i += 2) {
          const a = r * n + i, b = a + 1, c = a + n, d = c + 1;
          if (mirror) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
        }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(idx);
      g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
      g.computeVertexNormals(); return g;
    };
    if (qb) geos.push(sweep(parapet,.3,true),sweep(parapet,13.5,false));
    else geos.push(sweep(jersey, 0, false), sweep(parapet, 13.5, false), sweep(parapet, -13.5, true));
    const g = mergeGeometries(geos);
    const m = dU(new THREE.MeshStandardMaterial({
      map: tex.concrete_wall_008_diff, normalMap: tex.concrete_wall_008_nor,
      color: 0xb0bac6, vertexColors: true, roughness: .92, roughnessMap: tex.concrete_wall_008_rough,
    }));
    const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.castShadow = true; mesh.customDepthMaterial = deckDepthMaterial({qb}); mesh.frustumCulled = false;
    group.add(mesh);
    // steel rail on top of the parapets
    const railM = dU(new THREE.MeshStandardMaterial({ color: 0x93999d, roughness: .47, metalness: .74 }));
    const nPost = Math.ceil((S_MAX - S_MIN) / 2.5);
    const posts = new THREE.InstancedMesh(box(1, 1, 1), railM, nPost * 2 + 4 * 2);
    let i = 0;
    for (let s = S_MIN; s < S_MAX; s += 2.5) for (const side of [-1, 1]) {
      if (open(side,s)) continue;
      const y = height(s); const m4 = new THREE.Matrix4().compose(new THREE.Vector3((qb && side<0 ? .33 : side*13.45), y + 1.15, -s), new THREE.Quaternion(), new THREE.Vector3(0.08, 0.6, 0.08)); posts.setMatrixAt(i++, m4);
    }
    const v = (t, y, s) => new THREE.Vector3(t, y, -s);
    posts.count = i; posts.receiveShadow = true;
    posts.castShadow = true; posts.customDepthMaterial = deckDepthMaterial({qb}); posts.frustumCulled = false;
    group.add(posts);
    const rails = [];
    for (const side of [-1, 1]) for (const yo of [1.42, 1.08]) {
      const point = s => v(qb && side<0 ? .33 : side*13.45, height(s) + yo, s);
      let start = S_MIN;
      for (const [end,next] of [...rampMouths(qb,side),[S_MAX,S_MAX]]) {
        const pts = [];
        for (let s = start; s < end; s += 10) pts.push(point(s));
        pts.push(point(end));
        rails.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), Math.ceil((end-start)/8), 0.06, 5, false));
        start = next;
      }
    }
    const rm = new THREE.Mesh(mergeGeometries(rails), railM); rm.receiveShadow = true; rm.customDepthMaterial = deckDepthMaterial({qb}); rm.frustumCulled = false; group.add(rm);
  }
}
