// OSM buildings (lit windows, snowy roofs), distant skyline + hand-placed landmarks, trees, streetlight glows.
import * as THREE from 'three';
import { shoreBuildings, serviceLot } from './shoreDetails.js';
import { neighbourhoods } from './shoreCover.js';
import { buildingMat, facadePanels } from './facades.js';
import { districtMesh } from './districts.js';
import { addLandmarks } from './landmarks.js';
import { gpu } from './backend.js';
import { addSectors, inflate } from './terrain.js';
import { buildForest, loadCanopies } from './forest.js';

const LAT0 = 46.745, LON0 = -71.288, KY = 111132, KX = 111320 * Math.cos(LAT0 * Math.PI / 180);
export const enu = (lat, lon) => [(lon - LON0) * KX, (lat - LAT0) * KY];

export function parseBuildings(buf, scale, int32) {
  const dv = new DataView(buf); let o = 0; const n = dv.getUint32(o, true); o += 4; const out = [];
  for (let i = 0; i < n; i++) {
    const nv = dv.getUint16(o, true), h = dv.getUint16(o + 2, true) / 10; o += 4;
    const pts = [];
    for (let k = 0; k < nv; k++) {
      if (int32) { pts.push([dv.getInt32(o, true) / scale, dv.getInt32(o + 4, true) / scale]); o += 8; }
      else { pts.push([dv.getInt16(o, true) / scale, dv.getInt16(o + 2, true) / scale]); o += 4; }
    }
    out.push({ pts, h });
  }
  return out;
}

function oldTown() {
  // stylised silhouettes on the Québec skyline (positions from public coordinates)
  const list = [];
  const rect = (lat, lon, w, d, h, rot = 0) => { const [cx, cy] = enu(lat, lon); const c = Math.cos(rot), s = Math.sin(rot);
    const pts = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c]); list.push({ pts, h }); };
  // Parliament Building (Hôtel du Parlement)
  rect(46.8087, -71.2140, 100, 22, 24, 0.55); rect(46.8087, -71.2140, 16, 16, 52, 0.55);
  // Château Frontenac: wings and central tower
  rect(46.8119, -71.2052, 70, 18, 30, 0.9); rect(46.8122, -71.2047, 18, 18, 79, 0.9); rect(46.8114, -71.2058, 30, 16, 40, 0.3);
  return list;
}

export async function buildCity(hf, world, quality, onRoad, sunVis, landmap) {
  const group = new THREE.Group(); group.name = 'city';
  const [bBuf, sBuf, tBuf, lBuf, crowns] = await Promise.all([
    ...['buildings', 'skyline', 'trees', 'lamps'].map(n => inflate('data/' + n + '.bin')), loadCanopies(),
  ]);
  const panels=facadePanels(), mat=buildingMat(panels);
  group.userData.disposables=[panels,landmap,sunVis,...crowns];
  const blds = parseBuildings(bBuf, 4, false);
  const sky = parseBuildings(sBuf, 1, false).concat(oldTown());
  addLandmarks(blds, sky, hf);
  shoreBuildings(blds, hf);
  serviceLot(group, world);
  const {extra,shadeAt} = neighbourhoods(hf, world, landmap, sunVis, blds, tBuf, onRoad);
  const near = districtMesh(blds, hf, mat, shadeAt);
  near.receiveShadow = true;
  near.castShadow = quality >= 2;
  addSectors(group, near, 1024);
  const skyM = districtMesh(sky, hf, mat); skyM.frustumCulled = false; group.add(skyM);
  // streetlight glows
  const lf = new Float32Array(lBuf); const nL = lf.length / 3;
  const lp = new Float32Array(nL * 3), lc = new Float32Array(nL * 3);
  for (let i = 0; i < nL; i++) {
    const x = lf[i * 3], y = lf[i * 3 + 1], major = lf[i * 3 + 2] > 0.5;
    lp[i * 3] = x; lp[i * 3 + 1] = hf.sample(x, y) + (major ? 11 : 8); lp[i * 3 + 2] = -y;
    const c = major ? [1.0, 0.88, 0.7] : (i % 3 ? [1.0, 0.6, 0.25] : [1.0, 0.8, 0.55]);
    lc.set(c, i * 3);
  }
  const glowU = { uPx: { value: 900 }, uFlick: { value: 0 }, uTime: { value: 0 } };
  const pts = gpu ? gpu.streetlights(lp, lc, glowU) : lampPoints(lp, lc, glowU);
  pts.frustumCulled = false; pts.renderOrder = 5; group.add(pts);
  group.userData.glow = glowU;
  buildForest(group, world, hf, tBuf, crowns, quality, glowU.uTime, onRoad, extra);
  return group;
}

function lampPoints(lp, lc, glowU) {
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(lp, 3)); lg.setAttribute('color', new THREE.BufferAttribute(lc, 3));
  const lm = new THREE.ShaderMaterial({
    uniforms: glowU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
    vertexShader: /* glsl */ `uniform float uPx, uFlick, uTime; varying vec3 vC; varying float vA;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
        float d = -mv.z; gl_PointSize = clamp(uPx * 2.2 / d, 1.5, 28.0);
        float h = fract(sin(dot(position.xz, vec2(12.9898, 78.233))) * 43758.5453);
        float off = step(h, uFlick * 0.6) * step(0.5, fract(uTime * (3.0 + h * 9.0) + h));
        vA = clamp(uPx * 0.7 / d, 0.25, 1.0) * (1.0 - off); vC = color;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `varying vec3 vC; varying float vA;
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        vec2 p = gl_PointCoord * 2.0 - 1.0; float r = dot(p, p); if (r > 1.0) discard;
        float k = exp(-r * 5.0) + 0.6 * exp(-r * 40.0); gl_FragColor = vec4(vC * k * vA * 2.2, 1.0); }`,
  });
  return new THREE.Points(lg, lm);
}
