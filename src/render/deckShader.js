import { narrowRoad } from '../sim/regions.js';
// GPU twin of sim/constants.js deckDisp(): every mesh attached to the Pierre-Laporte deck moves with it.
import * as THREE from 'three';
import { PL, deckDisp } from '../sim/constants.js';
import { gpu } from './backend.js';

function roadUniforms() { return {
  uRear: { value: new THREE.Vector4(-900,0,0,1) },
  uDTime: { value: 0 }, uQuake: { value: 0 }, uStep: { value: 0 },
  uGapRect: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 0, 0)) },
  uGapOpen: { value: new Array(8).fill(-1) },
  uFatigue: { value: new Array(8).fill(0) },
}; }
export const deckUniforms = roadUniforms();
export const qbUniforms = roadUniforms();
export function syncRoad(state) {
  const U = narrowRoad(state.route) ? qbUniforms : deckUniforms;
  const { front, start, end, speed } = state.rear;
  U.uRear.value.set(front,start,end,speed);
  for (let i = 0; i < 8; ++i) {
    const g=state.gaps[i];
    U.uFatigue.value[i] = !g || g.warn < 0 ? 0 : Math.min(1,(state.time-g.warn)*1.8);
    U.uGapOpen.value[i] = !g || g.open < 0 ? -1 : state.time-g.open;
    if (g) U.uGapRect.value[i].set(g.s0,g.s1,g.t0,g.t1);
  }
}
const f = (x) => x.toFixed(6);
export const DECK_GLSL = /* glsl */ `
uniform float uDTime, uQuake, uStep; uniform vec4 uRear;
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
// z is measured from the saddle, not from the centre of the span.
export const TOWER_GLSL = /* glsl */ `
vec3 towerDrift(float y, float z) {
  float h = clamp(y / 127.0, 0.0, 1.0);
  return (uQuake * h * h) * vec3(.6 * sin(1.7 * uDTime + .7), 0., 1.1 * sin(1.31 * uDTime + z * .01));
}
`;

// The loose strand uses the same deformation as the intact hardware. All
// of the midspan band sits below 61 m, so changing towers at s=0 is smooth.
export function moveCablePoint(p, time, quake) {
  const s = -p.z, z = p.z + Math.sign(s) * PL.tower;
  const weight = THREE.MathUtils.smoothstep(p.y, 61, 127);
  const free = 1 - THREE.MathUtils.smoothstep(Math.abs(s), PL.anch - 12, PL.anch - 3);
  const h = THREE.MathUtils.clamp(p.y / 127, 0, 1);
  const sway = quake * h * h * weight;
  const { dl, dy } = deckDisp(s, p.x, time, quake, {});
  p.x += free * (dl * (1 - weight) + sway * .6 * Math.sin(1.7 * time + .7));
  p.y += free * dy * (1 - weight);
  p.z += free * sway * 1.1 * Math.sin(1.31 * time + z * .01);
  return p;
}

export function deckVertexPatch(src, opts = {}) {
  const deformation = opts.qb ? DECK_GLSL.slice(0, DECK_GLSL.indexOf('float envV')) + `
    vec2 deckDisp(float s,float t,float sPanel) {
      float a=abs(s);
      float env=a<97.5?1.:a<274.5?.25+.75*(274.5-a)/177.:.15;
      return .38*uQuake*vec2(env*.9*sin(2.61*uDTime-s*.017+.4),
        (.9*env+.6*48./104.)*sin(1.83*uDTime+s*.006));
    }
  ` : DECK_GLSL;
  const head = deformation + (opts.panel ? 'attribute vec2 aPanel;\nvarying float vGapK;\n' : '')
    + (opts.upright ? 'attribute float aHeight;\n' : '')
    + (opts.edge ? 'attribute vec2 aTear;\n' : '');
  src = src.replace('#include <common>', '#include <common>\n' + head + (opts.cable ? TOWER_GLSL : ''));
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
    vec2 dd = deckDisp(dS, dT, sPan);
    vec3 delta = vec3(dd.y, dd.x, 0.0);
    ${opts.cable ? `
      vec3 saddle = towerDrift(lp3.y, lp3.z + sign(dS) * ${f(PL.tower)});
      delta = mix(delta, saddle, smoothstep(61., 127., lp3.y));
      delta *= 1. - smoothstep(${f(PL.anch-12)}, ${f(PL.anch-3)}, abs(dS));
    ` : ''}
    ${opts.panel ? `
    vGapK = 0.0;
    for (int i = 0; i < 8; i++) {
      vec4 g = uGapRect[i]; float to = uGapOpen[i];
      if (to >= 0.0 && aPanel.x > g.x && aPanel.x < g.y && aPanel.y > g.z && aPanel.y < g.w) {
        // One corner peels first, then the break runs down each stringer.
        // A panel twists sideways only after its far hinge lets go.
        float seed = fract(sin(aPanel.x * 3.13 + aPanel.y * 7.21) * 471.7);
        float across = (aPanel.y-g.z)/(g.w-g.z);
        float age = max(0., to - .055*(aPanel.x-g.x) - .16*across - .1*seed);
        float lift = sin(min(1., age*2.4)*3.14159);
        float tf = max(0., age - .49 - .19*seed);
        float roll = (seed-.5) * min(3.8,tf*2.6);
        float side = dT-aPanel.y;
        float a = min(1.4,age*age*(1.3+1.2*seed)) + tf*(.48+.61*seed);
        float ca = cos(a), sa = sin(a);
        float hinge = aPanel.x + 2.;
        float r = hinge - dS;
        vec3 np = lp3;
        np.y += (.19 + seed*.31) * lift - r*sa + side*sin(roll)*ca;
        np.z += r * (ca - 1.);
        np.z += side*sin(roll)*sa;
        ${opts.upright ? 'np += aHeight*vec3(-sin(roll),cos(roll)*ca-1.,cos(roll)*sa);' : ''}
        np.y -= 4.9 * tf * tf;
        np.z += tf * (.1 + seed);
        np.x += side*(cos(roll)-1.) + tf * (seed - .5) * 2.4;
        if (age > 5.) np = vec3(0., -500., 0.);
        delta += np - lp3;
        vGapK = clamp(to, 0.0, 1.0);
      }
    }
    // Buckle along transverse joints, break into staggered strips and
    // free-fall. Previously opened panels never regenerate in the wave.
    if (aPanel.x>=uRear.y && aPanel.x<uRear.z && vGapK<=0.) {
      float time = (uRear.x-aPanel.x)/uRear.w;
      float seed = fract(sin(aPanel.x*6.18+aPanel.y*3.1)*751.2);
      float age=max(0.,time-.14*seed);
      // Turn onto the broad face on the approach to land or water.
      float restAngle = seed < .5 ? 3.14159 : 6.28318;
      float angle = mix(age*(1.18+seed),restAngle,smoothstep(2.17,2.87,age)) * (seed<.28?-1.:1.);
      float r=aPanel.x-dS;
      delta.y+=.36*sin(9.*time+seed)*smoothstep(-.66,.0,time)*exp(-age*2.);
      delta.y-=r*sin(angle) + 4.905*age*age;
      delta.z+=r*(cos(angle)-1.)+age*(3.2+seed*2.4);
      ${opts.upright ? 'delta.yz += aHeight*vec2(cos(angle)-1.,sin(angle));' : ''}
      delta.x+=age*sign(aPanel.y-5.)*(1.8+seed*2.4);
      vGapK=max(vGapK,smoothstep(-.3,.07,time));
      // Cull the entire slab together. A per-vertex height test
      // would stretch triangles between the surface and the riverbed.
      if (age>4.3) delta.y=-500.;
    }` : ''}
    ${opts.floor ? `
    // Each instance is one structural member. Cut the transverse members
    // below a torn panel as units, leaving both outside trusses intact.
    float ts=-instanceMatrix[3].z;
    if(abs(instanceMatrix[3].x)<13.) {
      float age=ts>=uRear.y && ts<uRear.z ? (uRear.x-ts)/uRear.w : -1.;
      for(int k=0; k<8; k++){
        vec4 cut=uGapRect[k];
        if(ts>cut.x-4.6 && ts<cut.y+4.6 && uGapOpen[k]>=0.)
          age=max(age,uGapOpen[k]-.03*max(0.,ts-cut.x));
      }
      if(age>0.){
        float a=min(age,2.)*.51;
        delta.x+=lp3.x*(cos(a)-1.);
        delta.y-=abs(lp3.x)*sin(a)+5.*age*age;
        if(age>3.) delta.y=-500.;
      }
    }` : ''}
    ${opts.edge ? `
      // Each face shares its release station. Never stretch a triangle
      // between the bridge and the riverbed when the cascade catches up.
      int cut = int(aTear.x);
      float dt = uGapOpen[cut] - .055*(dS-uGapRect[cut].x);
      delta.y -= 1.25*(1.-smoothstep(.02,.29,dt));
      if (aTear.y>=uRear.y && aTear.y<min(uRear.z,uRear.x)) delta.y-=500.;
    ` : ''}
    #ifdef USE_INSTANCING
      ${opts.cable ? `
      // Upright hangers only scale along Y. A snapped pair has zero
      // matrices until reset, so never invert those singular transforms.
      delta.y /= max(instanceMatrix[1].y, .0001);
      ` : 'delta = inverse(mat3(instanceMatrix)) * delta;'}
    #endif
    transformed += delta;
  `;
  return src.replace('#include <begin_vertex>', body);
}
export function patchDeckMaterial(mat, opts = {}, extra) {
  if (gpu) return gpu.deckMaterial(mat, opts, opts.qb ? qbUniforms : deckUniforms);
  mat.onBeforeCompile = (sh, r) => {
    Object.assign(sh.uniforms, opts.qb ? qbUniforms : deckUniforms);
    sh.vertexShader = deckVertexPatch(sh.vertexShader, opts);
    if (extra) extra(sh, r);
  };
  mat.customProgramCacheKey = () => 'deck' + (opts.qb ? 'Q':'L') + (opts.floor?'floor':'') + (opts.edge ? 'edge':'') + (opts.panel ? 'P' : '') + (opts.upright ? 'U' : '') + (opts.cable ? 'cable' : '') + (extra ? extra.key || 'x' : '');
  return mat;
}
export function deckDepthMaterial(opts = {}) {
  // WebGPURenderer reuses the visible material's positionNode for shadow maps.
  if (gpu) return undefined;
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  return patchDeckMaterial(m, opts);
}
