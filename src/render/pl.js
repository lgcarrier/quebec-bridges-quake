import { regionPaint, steelGrate } from './roadPaint.js';
import { overhead } from './bridgeStations.js';
// Pont Pierre-Laporte: deck panels, stiffening truss, steel towers, main cables, hangers, lamps.
// Built in the bridge-local frame: X = lateral t (east), Y = up, Z = -s (north = -Z).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bridgeDetails, towerRibs } from './bridgeDetails.js';
import { roadBarriers } from './guardrails.js';
import { plSigns } from './plSigns.js';
import { plowedShoulders } from './snowbanks.js';
import { PL, DECK_HALF, QB_ROAD, deckBaseY } from '../sim/constants.js';
import { patchDeckMaterial, deckDepthMaterial, deckUniforms, TOWER_GLSL } from './deckShader.js';
import { gpu } from './backend.js';
import { pierreLaporteLamps, regionalLampLookup } from './bridgeLamps.js';

export const COLS_E = [0, 2.25, 4.5, 6.1, 7.9, 8.35, 10.5, 12.6, 14.6];
export const COLS = [...COLS_E.slice(1).map((v) => -v).reverse(), ...COLS_E];
export const S_MIN = -PL.anch - 330, S_MAX = PL.anch + 360;
export { LAMP_S0, LAMP_STEP, LAMP_T } from './bridgeLamps.js';
export const CABLE_T = DECK_HALF, TOWER_TOP = 127.0, CABLE_MID = deckBaseY(0) + 2.6, LEG_T = 16.7;
const SADDLE_Y = TOWER_TOP + 3.03;
export function cableY(s) {
  const a = Math.abs(s), T = PL.tower, d = Math.abs(a - T);
  // Round the last six metres of both spans onto the saddle.
  const run = d < 6 ? d * (d / 6) * (2 - d / 6) : d;
  if (a <= T) return CABLE_MID + (SADDLE_Y - CABLE_MID) * (1 - run / T) ** 2;
  if (a <= PL.anch) { const k = run / PL.side; const yA = deckBaseY(PL.anch) + 1.5; return SADDLE_Y + (yA - SADDLE_Y) * k - 9 * Math.sin(Math.PI * k); }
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
    const nx=Math.abs(n.getX(i)), ny=Math.abs(n.getY(i)), nz=Math.abs(n.getZ(i));
    if (ny >= Math.max(nx,nz)) uv.setXY(i, p.getX(i)/tile, p.getZ(i)/tile);
    else {
      const x = perimeter ? uv.getX(i)*perimeter : nx > nz ? p.getZ(i) : p.getX(i);
      uv.setXY(i, x/tile, p.getY(i)/tile);
    }
  }
  return g;
}

export function buildSuspension(group, tex) {
  // Each hanger pair is centred on a truss node. The end spans have a
  // different pitch from the centre span, so split each bay individually.
  const hs = hangerS();
  const joints = [-PL.anch, -PL.tower, ...hs, PL.tower, PL.anch].sort((a, b) => a - b);
  const stations = [joints[0]];
  for (let j = 1; j < joints.length; j++) stations.push((joints[j-1] + joints[j]) / 2, joints[j]);
  // ---------- stiffening truss + floor system ----------
  {
    const n = stations.length - 1;
    const tm = patchDeckMaterial(girderPaint(tex, 0x484945), {floor:true}, girderShader);
    const inst = new THREE.InstancedMesh(box(1, 1, 1), tm, n * 14 + 6);
    inst.name = 'PL truss';
    let i = 0; const D = 7;
    const P = (t, s, dy) => new THREE.Vector3(t, deckBaseY(s) - .86 - dy, -s);
    for (let k = 0; k <= n; k++) {
      const sa = stations[k], sb = stations[k+1];
      for (const side of [-1, 1]) {
        const t = side * 14.2;
        member(inst, i++, P(t, sa, 0), P(t, sa, D), 0.45, 0.45, new THREE.Vector3(0, 0, 1));
        member(inst, i++, P(t, sa, D), P(0, sa, .015), .25, .25);
        if (k === n) continue;
        member(inst, i++, P(t, sa, 0), P(t, sb, 0), 0.75, 1.0);
        member(inst, i++, P(t, sa, D), P(t, sb, D), 0.75, 0.9);
        if (k % 2 === 0) member(inst, i++, P(t, sa, D), P(t, sb, 0), 0.5, 0.5); else member(inst, i++, P(t, sa, 0), P(t, sb, D), 0.5, 0.5);
      }
      member(inst, i++, P(-14.2, sa, D * 0.92), P(14.2, sa, D * 0.92), 0.5, 0.8);           // floor beam / cross frame bottom
      member(inst, i++, P(-14.2, sa, .015), P(14.2, sa, .015), 0.35, 1.0);                  // under-deck beam
      if (k === n) break;
      member(inst, i++, P(-14.2, sa, D), P(14.2, sb, D), 0.25, 0.25);                       // bottom lateral X
      member(inst, i++, P(14.2, sa, D), P(-14.2, sb, D), 0.25, 0.25);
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
  const towerVertex = (sh) => {
    Object.assign(sh.uniforms, deckUniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uDTime, uQuake;\n' + TOWER_GLSL)
      .replace('#include <begin_vertex>', 'vec3 transformed = position + towerDrift(position.y, position.z);');
  };
  if (gpu) towerMat = gpu.towerMaterial(towerMat, deckUniforms);
  else towerMat.onBeforeCompile = (sh) => {
    towerVertex(sh);
    sh.vertexShader = 'varying float vTowerY;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vTowerY = position.y;');
    sh.fragmentShader = 'varying float vTowerY;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float band = abs(fract((vTowerY-10.)/5.75+.5)-.5);
      float splice = 1.0-smoothstep(.008,.026,band);
      float runoff = smoothstep(.78, .91, texture2D(roughnessMap, vNormalMapUv*vec2(1.67,.47)).g);
      diffuseColor.rgb *= mix(vec3(1.), vec3(.81,.72,.63), runoff) * (1.0-.33*splice);
    `);
  };
  let towerDepth;
  if (!gpu) {
    towerDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    towerDepth.onBeforeCompile = towerVertex;
    towerDepth.customProgramCacheKey = towerMat.customProgramCacheKey = () => 'tower';
  }
  {
    const legShape = (w, d, notch) => {
      const sh = new THREE.Shape(); const a = w / 2, b = d / 2, n = notch;
      sh.moveTo(-a + n, -b); sh.lineTo(a - n, -b); sh.lineTo(a - n, -b + n); sh.lineTo(a, -b + n); sh.lineTo(a, b - n); sh.lineTo(a - n, b - n); sh.lineTo(a - n, b);
      sh.lineTo(-a + n, b); sh.lineTo(-a + n, b - n); sh.lineTo(-a, b - n); sh.lineTo(-a, -b + n); sh.lineTo(-a + n, -b + n); sh.lineTo(-a + n, -b);
      return sh;
    };
    const legGeo = (y0, y1, wb, wt, tb, tt, steps = 12) => {
      const g = new THREE.ExtrudeGeometry(legShape(1, 1, 0.16), { depth: 1, bevelEnabled: false, steps });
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
    const caisson = masonryUV(new THREE.CylinderGeometry(1, 1, 7.5, 40).scale(22.5, 1, 7.8), 4, 100);
    const concrete = new THREE.MeshStandardMaterial({
      map: tex.concrete_wall_008_diff, normalMap: tex.concrete_wall_008_nor,
      roughnessMap: tex.concrete_wall_008_rough, color: 0x9a9da1, roughness: .96,
    });
    for (const sgn of [-1, 1]) {
      const ts = sgn * PL.tower; const parts = [];
      for (const side of [-1, 1]) parts.push(legGeo(5.5, TOWER_TOP + 1.5, 4.4, 3.1, side * 17.6, side * 15.9));
      parts.push(archBeam(TOWER_TOP - 13, TOWER_TOP + 1.0, 34, 3.2, 12.2, 7.5));
      parts.push(archBeam(deckBaseY(ts) - 16.0, deckBaseY(ts) - 9.6, 36, 3.0, 13.5, 4.0));
      towerRibs(parts, TOWER_TOP, legGeo);
      for (const side of [-1, 1]) {
        // Flared foot on the caisson, and a wide sliding bearing below the
        // bottom chord to allow for relative sway of the deck and tower.
        parts.push(box(5.1,.28,5.7).translate(side*17.6,6.34,0));
        parts.push(box(4.75,.32,5.39).translate(side*17.6,6.61,0));
        const seat = deckBaseY(ts) - 9.6;
        parts.push(box(2.22,.25,2.85).translate(side*14.2,seat+.09,0));
        parts.push(box(1.54,.96,2.24).translate(side*14.2,seat+.65,0));
        parts.push(box(1.99,.35,2.56).translate(side*14.2,seat+1.23,0));
        // Open saddle with two cheeks and a keeper over the cable.
        const x = side * 15.6;
        parts.push(box(3.45,.55,4.22).translate(x,TOWER_TOP+1.66,0));
        parts.push(box(1.46,.83,1.48).translate(x,SADDLE_Y-.73,0));
        for (const sign of [-1,1]) {
          parts.push(box(.32,1.31,3.89).translate(x+sign*.599,SADDLE_Y-.49,0));
          parts.push(box(.22,.36,.44).translate(x+sign*.599,SADDLE_Y+.32,0));
        }
        parts.push(box(1.51,.16,.44).translate(x,SADDLE_Y+.53,0));
      }
      const g = mergeGeometries(parts.map((p) => p.index ? p.toNonIndexed() : p));
      g.computeVertexNormals();
      // Project horizontal surfaces onto XZ too. A height-only UV leaves
      // the tops of the bearings and saddles sampling one line of paint.
      masonryUV(g, 4);
      const mesh = new THREE.Mesh(g, towerMat); mesh.position.z = -ts; mesh.castShadow = true; mesh.receiveShadow = true;
      mesh.customDepthMaterial = towerDepth;
      group.add(mesh);
      // pier caisson
      const pier = new THREE.Mesh(caisson, concrete);
      pier.position.set(0, 2.5, -ts); pier.receiveShadow = true; group.add(pier);
    }
  }
  // ---------- main cables ----------
  {
    const geos = [];
    // Preserve exact rings at hangers, saddles and both anchor sockets.
    // Arc-length resampling would skip the fittings near the steep crests.
    const samples = [stations[0]];
    for (let i=1; i<stations.length; i++) {
      const a = stations[i-1], b = stations[i];
      const count = Math.abs(a) === PL.tower || Math.abs(b) === PL.tower ? 12 : 5;
      for (let k=1; k<=count; k++) samples.push(THREE.MathUtils.lerp(a,b,k/count));
    }
    const segments = samples.length - 1;
    for (const side of [-1, 1]) {
      const path = new THREE.Curve();
      path.getUtoTmapping = u => u;
      path.getPoint = (u, p = new THREE.Vector3()) => {
        const f = u * segments, i = Math.min(Math.floor(f), segments-1);
        const s = THREE.MathUtils.lerp(samples[i], samples[i+1], f-i);
        const a = Math.abs(s), crown = 1 - THREE.MathUtils.smoothstep(Math.abs(a-PL.tower), 3, 16);
        const socket = THREE.MathUtils.smoothstep(a, PL.anch-17, PL.anch-5);
        return p.set(side * (CABLE_T + crown + 2.8 * socket), cableY(s), -s);
      };
      const cable = new THREE.TubeGeometry(path, segments, .36, 10, false);
      const uv = cable.attributes.uv, wraps = path.getLength() / (2 * Math.PI * .36);
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * wraps);
      geos.push(cable);
    }
    const cm = patchDeckMaterial(girderPaint(tex, 0x939692), { cable: true });
    const mesh = new THREE.Mesh(mergeGeometries(geos), cm); mesh.castShadow = true; mesh.customDepthMaterial = deckDepthMaterial({ cable: true }); mesh.frustumCulled = false;
    mesh.name = 'PL main cables';
    mesh.receiveShadow = true; group.add(mesh);
  }
  // ---------- hangers ----------
  const hm = patchDeckMaterial(new THREE.MeshStandardMaterial({ color: 0x90928f, roughness: .48, metalness: .52 }), { cable: true });
  // Both ends are recessed into fittings, so omit the hidden end caps.
  const hangers = new THREE.InstancedMesh(new THREE.CylinderGeometry(.079,.079,1,9,1,true), hm, hs.length * 4);
  const hangerIndex = [];
  {
    let i = 0;
    for (const s of hs) for (const side of [-1, 1]) {
      for (const off of [-0.35, 0.35]) {
        const yb = deckBaseY(s + off) + .17, yt = cableY(s + off) - .52;
        const m4 = new THREE.Matrix4().compose(new THREE.Vector3(side * CABLE_T, (yb + yt) / 2, -(s + off)), new THREE.Quaternion(), new THREE.Vector3(1, yt - yb, 1));
        hangers.setMatrixAt(i, m4); hangerIndex.push({ s, side, i, m: m4.clone() }); i++;
      }
    }
    hangers.castShadow = true; hangers.customDepthMaterial = deckDepthMaterial({ cable: true }); hangers.frustumCulled = false;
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
  bridgeDetails(group, hs, cableY);
  return { hangers, hangerIndex };
}

export function buildPL(tex, opts = {}) {
  const group = new THREE.Group(); group.name = 'PL';
  buildRoad(group,tex,opts);
  const { hangers, hangerIndex } = buildSuspension(group,tex);
  const lamps = pierreLaporteLamps(group,opts);
  plSigns(group);
  group.userData.hangers = hangers; group.userData.hangerIndex = hangerIndex; group.userData.lamps = lamps;
  return group;
}


// Both roads share the same surface response and independently controlled
// damage. The cantilever's road is narrower and uses its own deck motion.
export function buildRoad(group,tex,opts,qb=false) {
  const {spec}=opts;
  const start=spec?.min ?? S_MIN, end=spec?.max ?? S_MAX;
  const west=spec?.id==='jc' ? [-7.5,-3.4,.05] : [.05];
  const cols = qb ? [...west, ...COLS_E.slice(1,-1), 13.74] : COLS;
  const height = spec?.height ?? (qb ? () => 48 : deckBaseY);
  // ---------- road deck panels ----------
  {
    const P = [], N = [], UV = [], PAN = [], idx = [];
    const add = (pts, nrm, pan) => {
      const b = P.length / 3;
      for (const p of pts) { P.push(p[0], p[1], p[2]); N.push(nrm[0], nrm[1], nrm[2]); UV.push(p[0], -p[2]); PAN.push(pan[0], pan[1]); }
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    };
    const SEG = 4;
    for (let s = Math.floor(start / SEG) * SEG; s < end; s += SEG) {
      const onDeck = Math.abs(s + SEG / 2) < (spec ? spec.half+8 : PL.anch+2);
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
        ${regionalLampLookup(spec)}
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
        // Damp curves left by different sets of wheels. A dry salt lip
        // outlines the wet tracks, while remelted snow collects at the curb.
        float rim = 1. - smoothstep(.03,.2,abs(path - .33 + .17*(brine-.5)));
        float salt = brine*brine * (1. - track*.94) * (.31 + .83*grit + .53*rim) * smoothstep(.12,.6,patches);
        float curb = ${spec?.id==='jc' ? 'min(13.2-vDeck.y,vDeck.y+6.96)' : 'min(13.2-at,at-.6)'};
        float fringe = curb + .58*(patches-.5) + .38*(spray-.5) + .34*(grit-.5);
        float runout = at<6. ? .51 : 1.38;
        float slush = (1. - smoothstep(.055,runout,fringe)) * (.21 + 1.47*brine*brine);
        float bank = 1. - smoothstep(.05,runout*.47,fringe);
        float pool = smoothstep(.43,.74,1. - patches + .24*(.5-spray) + .23*(.5-grit));
        float gWet = clamp(.19 + .44*track + .24*(.5-spray) + .22*(.5-grit)
                         + pool*(.40+.065*track) - .26*slush - bank, 0., 1.);
        vec3 col = asph * (.61-.36*gWet) * vec3(.94,.97,1.);
        col += vec3(.142,.14,.134)*salt;
        col = mix(col, snow*vec3(.68,.64,.6)*(.48+grit), min(slush,1.));
        col = mix(col, snow*vec3(1.07,1.1,1.17)*(.53+.67*brine), bank);
        col *= .21+.79*smoothstep(runout*.34,runout*.68,curb);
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
        ${spec ? regionPaint(spec.layout) : ''}
        ${spec?.id==='vi'?steelGrate():''}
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
        // Distress both sides of the tear. Keep the paint and the wheel
        // tracks on the pieces peeling away from the intact surface.
        if (split < 0.) {
          float row = abs(mod(s+2.,4.)-2.);
          col *= 1.-.78*(1.-smoothstep(.016,.125,row+.085*(grit-.5)))*smoothstep(0.,.23,vGapK);
        }
        split = abs(split);
        if (split < 1.15) {
          float fracture = split - .22*vn(metres*8.5) - .46*vn(metres*2.3);
          col = mix(.11*vec3(.85,.76,.63)*(.3+roadRough),col,smoothstep(.0,.17,fracture));
          col *= .21+.79*smoothstep(.02,.18,abs(fracture));
          float tornEdge = (1.-smoothstep(.08,.42,abs(fracture))) * (.35 + .65*roadRough);
          col *= .16+.84*smoothstep(.01,.29,split);
          vec3 aggregate = vec3(.21,.175,.13) * (.21 + .9*roadRough + .45*vn(metres*24.));
          float lip = 1.-smoothstep(.17,.69,split);
          col = mix(col,aggregate,tornEdge*.77);
          col *= 1. - lip*.52;
          col += vec3(.13,.122,.1)*tornEdge*smoothstep(.57,.77,grit);
          gWet *= 1.-lip;
        }
        col *= 1.-.32*vGapK;
        gWet *= 1.-vGapK;

        if(vTop<.5) {
          col = vec3(.023,.022,.024)*(.32+roadRough+patches*.51);
          gWet = .01;
        }
        diffuseColor.rgb = col;
        `)
        .replace('#include <roughnessmap_fragment>', /* glsl */ `
        float roughnessFactor = mix(.88, .245, gWet) * (.61 + .5*roadRough);
        roughnessFactor = mix(roughnessFactor, 0.37, j);
        `)
        .replace('#include <normal_fragment_maps>', /* glsl */ `
        { vec3 mapN = texture2D(normalMap, duv).xyz * 2.0 - 1.0; mapN.xy *= normalScale * (1.0 - gWet * 0.62);
          normal = normalize(tbn * mapN); }
        `)
        .replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
        if(vTop>.5) { // street lamps along both parapets: analytic point lights in the bridge frame
          vec3 V = normalize(uCamL - vLoc); vec3 Nn = vec3(0.0, 1.0, 0.0);
          float rgh = max(roughnessFactor, 0.08); float a2 = rgh * rgh * rgh * rgh;
          for (int k = -1; k <= 1; k++) for (int side = -1; side <= 1; side += 2) {
            vec4 lamp=bridgeLamp(s,float(side),float(k),${qb},uLampFail);
            if(lamp.w==0. || abs(s-lamp.z)>lamp.y*2.68) continue;
            vec3 Lv=vec3(lamp.x-vDeck.y+${qb && !spec ? (-QB_ROAD.offset).toFixed(1) : '0.'}, lamp.y, s-lamp.z);
            float d2 = dot(Lv, Lv); vec3 L = Lv * inversesqrt(d2);
            vec3 Hh = normalize(L + V); float nl = max(L.y, 0.0); float nh = max(dot(Nn, Hh), 0.0);
            float D = a2 / (3.14159 * pow(nh * nh * (a2 - 1.0) + 1.0, 2.0));
            float F = 0.04 + 0.96 * pow(1.0 - max(dot(V, Hh), 0.0), 5.0);
            vec3 Lc = vec3(1.0, 0.74, 0.46) * 83.0 / (d2 + 1.0);
            float cone = smoothstep(0.35, 0.75, L.y);
            reflectedLight.directDiffuse += Lc * cone * nl * diffuseColor.rgb / 3.14159;
            reflectedLight.directSpecular += Lc * cone * nl * D * F * 0.25 * (0.4 + gWet);
          }
        }`);
      const roof=overhead[spec?.id ?? (qb?'qb':'pl')];
      if (roof) {
        // The overhead lattice obscures part of the sky, including in
        // reflections. Fade that shelter at the portals, in deck metres.
        sh.fragmentShader = sh.fragmentShader.replace('#include <aomap_fragment>', `#include <aomap_fragment>
          float skyView = mix(.76, 1., smoothstep(${(roof[1]-32).toFixed(1)}, ${roof[1].toFixed(1)}, abs(s-${roof[0].toFixed(1)})));
          reflectedLight.indirectDiffuse *= skyView;
          reflectedLight.indirectSpecular *= skyView;`);
      }
    };
    roadExtra.key = 'road'+(spec?.id ?? '');
    const road = patchDeckMaterial(m, { panel: true, qb, road: { ...opts, snow:tex.snow_02_diff } }, roadExtra);
    const mesh = new THREE.Mesh(g, road); mesh.receiveShadow = true; mesh.castShadow = true;
    mesh.customDepthMaterial = deckDepthMaterial({ panel: true, qb });
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  plowedShoulders(group, tex, height, qb, start, end, spec);
  roadBarriers(group,tex,qb,start,end,spec);
}
