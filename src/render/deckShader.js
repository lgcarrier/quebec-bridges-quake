// GPU twin of sim/constants.js deckDisp(): every mesh attached to the Pierre-Laporte deck moves with it.
import * as THREE from 'three';
import { PL } from '../sim/constants.js';

export const deckUniforms = {
  uDTime: { value: 0 }, uQuake: { value: 0 }, uStep: { value: 0 },
  uGapRect: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 0, 0)) },
  uGapOpen: { value: new Array(8).fill(-1) },
};
const f = (x) => x.toFixed(6);
export const DECK_GLSL = /* glsl */ `
uniform float uDTime, uQuake, uStep;
uniform vec4 uGapRect[8]; uniform float uGapOpen[8];
float envV(float s) { float a = abs(s);
  if (a < ${f(PL.tower)}) return cos(3.14159265 * s / ${f(2 * PL.tower)});
  if (a < ${f(PL.anch)}) return 0.45 * sin(3.14159265 * (a - ${f(PL.tower)}) / ${f(PL.side)});
  return 0.0; }
float envL(float s) { float a = abs(s);
  if (a < ${f(PL.tower)}) return 0.3 + 0.7 * cos(3.14159265 * s / ${f(2 * PL.tower)});
  if (a < ${f(PL.anch)}) return 0.3 * (1.0 - (a - ${f(PL.tower)}) / ${f(PL.side)});
  return 0.0; }
vec2 deckDisp(float s, float t, float sPanel) {
  float e = envV(s);
  float dy = uQuake * e * (1.25 * sin(0.02856 * s - 2.417 * uDTime) + 0.55 * sin(0.0698 * s + 3.696 * uDTime + 1.3))
           + uQuake * e * 0.035 * t * sin(2.856 * uDTime + s * 0.0125);
  float dl = uQuake * envL(s) * 0.9 * sin(2.027 * uDTime + s * 0.0042);
  if (sPanel > ${f(PL.tower)}) dy += uStep;
  return vec2(dy, dl);
}
`;
// options: { panel: bool (uses aPanel attribute for gap drop), scale: GLSL expression for displacement weight }
export function deckVertexPatch(src, opts = {}) {
  const head = DECK_GLSL + (opts.panel ? 'attribute vec2 aPanel;\nvarying float vGapK;\n' : '');
  src = src.replace('#include <common>', '#include <common>\n' + head);
  const body = /* glsl */ `
    vec3 transformed = vec3( position );
    #ifdef USE_INSTANCING
      vec3 lp3 = (instanceMatrix * vec4(position, 1.0)).xyz;
    #else
      vec3 lp3 = position;
    #endif
    float dS = -lp3.z, dT = lp3.x;
    float sPan = dS;
    ${opts.panel ? 'sPan = aPanel.x;' : ''}
    vec2 dd = deckDisp(dS, dT, sPan) * (${opts.scale || '1.0'});
    vec3 delta = vec3(dd.y, dd.x, 0.0);
    ${opts.panel ? `
    vGapK = 0.0;
    for (int i = 0; i < 8; i++) {
      vec4 g = uGapRect[i]; float to = uGapOpen[i];
      if (to >= 0.0 && aPanel.x > g.x && aPanel.x < g.y && aPanel.y > g.z && aPanel.y < g.w) {
        float a = min(1.0, to / 0.9); a = a * a * 1.35;
        float ds = dS - g.y; float dy = lp3.y - (lp3.y > 0.0 ? 0.0 : 0.0);
        // trapdoor about the north edge, then free fall
        vec3 hinge = vec3(lp3.x, lp3.y, -g.y);
        vec3 r = lp3 - hinge; // r.z = -(dS - g.y) >= 0
        float ca = cos(a), sa = sin(a);
        vec3 rr = vec3(r.x, r.y * ca - r.z * sa, r.y * sa + r.z * ca);
        vec3 np = hinge + rr;
        float tf = max(0.0, to - 1.2); np.y -= 4.9 * tf * tf; np.z += tf * 1.5;
        if (to > 5.0) np = vec3(0.0, -500.0, 0.0);
        delta += np - lp3;
        vGapK = clamp(to, 0.0, 1.0);
      }
    }` : ''}
    #ifdef USE_INSTANCING
      delta = inverse(mat3(instanceMatrix)) * delta;
    #endif
    transformed += delta;
  `;
  return src.replace('#include <begin_vertex>', body);
}
export function patchDeckMaterial(mat, opts = {}, extra) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    Object.assign(sh.uniforms, deckUniforms);
    sh.vertexShader = deckVertexPatch(sh.vertexShader, opts);
    if (extra) extra(sh, r);
  };
  mat.customProgramCacheKey = () => 'deck' + (opts.panel ? 'P' : '') + (opts.scale || '') + (extra ? extra.key || 'x' : '');
  return mat;
}
export function deckDepthMaterial(opts = {}) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  return patchDeckMaterial(m, opts);
}
