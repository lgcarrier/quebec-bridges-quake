// Terrain from baked elevation (AWS Terrain Tiles) + OSM land map, with snow/rock/forest/road shading.
import * as THREE from 'three';
import { gpu } from './backend.js';
import { SUN_DIR } from './atmosphere.js';

export async function inflate(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('fetch ' + url + ' ' + res.status);
  const ds = res.body.pipeThrough(new DecompressionStream('deflate'));
  return await new Response(ds).arrayBuffer();
}

export class Heightfield {
  constructor(buf, world) {
    const n = world.near.n, nf = world.far.n;
    const all = new Int16Array(buf);
    this.n = n; this.size = world.near.size; this.cell = this.size / (n - 1);
    this.h = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) this.h[i] = all[i] * world.near.scale;
    this.nf = nf; this.fsize = world.far.size; this.fcell = this.fsize / (nf - 1);
    this.fh = new Float32Array(nf * nf);
    for (let i = 0; i < nf * nf; i++) this.fh[i] = all[n * n + i] * world.far.scale;
  }
  // x east, y north (ENU metres)
  sample(x, y) {
    const half = this.size / 2;
    if (Math.abs(x) < half && Math.abs(y) < half) return this._bil(this.h, this.n, this.cell, half, x, y);
    return this._bil(this.fh, this.nf, this.fcell, this.fsize / 2, x, y);
  }
  _bil(h, n, cell, half, x, y) {
    const fx = (x + half) / cell, fy = (half - y) / cell;
    const ix = Math.max(0, Math.min(n - 2, Math.floor(fx))), iy = Math.max(0, Math.min(n - 2, Math.floor(fy)));
    const tx = Math.min(1, Math.max(0, fx - ix)), ty = Math.min(1, Math.max(0, fy - iy));
    const a = h[iy * n + ix], b = h[iy * n + ix + 1], c = h[(iy + 1) * n + ix], d = h[(iy + 1) * n + ix + 1];
    return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
  }
}

// Horizon-based sun visibility over the near grid (soft, for very low sun)
function bakeSunVis(hf) {
  const n = (hf.n - 1) / 2 + 1, out = new Uint8Array(n * n); const cell = hf.size / (n - 1);
  const dx = SUN_DIR.x, dz = SUN_DIR.z; const horiz = Math.hypot(dx, dz);
  const sx = dx / horiz, sy = -dz / horiz; // ENU direction toward the sun
  const tanSun = SUN_DIR.y / horiz;
  const steps = [];
  for (let d = cell; d < 3200; d *= 1.15) steps.push(d);
  for (let iy = 0; iy < n; iy++) {
    for (let ix = 0; ix < n; ix++) {
      const x = -hf.size / 2 + ix * cell, y = hf.size / 2 - iy * cell;
      const h0 = hf.sample(x, y) + 1.5;
      let maxAng = -1;
      for (const d of steps) {
        const hh = hf.sample(x + sx * d, y + sy * d);
        const ang = (hh - h0) / d; if (ang > maxAng) maxAng = ang;
      }
      // soft penumbra around the sun disc (~0.5 deg) plus sky scatter
      const v = THREE.MathUtils.smoothstep(tanSun - maxAng, -0.012, 0.012);
      out[iy * n + ix] = Math.round(v * 255);
    }
  }
  const tex = new THREE.DataTexture(out, n, n, THREE.RedFormat, THREE.UnsignedByteType);
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  return tex;
}

function gridGeometry(hf, x0, y0, size, res, holeHalf, far) {
  // returns BufferGeometry in world coords (X east, Z south) with skirts
  const n = Math.round(size / res) + 1;
  const pos = new Float32Array(n * n * 3);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = x0 + i * res, y = y0 - j * res;
    let h = far ? hf._bil(hf.fh, hf.nf, hf.fcell, hf.fsize / 2, x, y) : hf.sample(x, y);
    if (far) h -= 3.0 + 0.00002 * (x * x + y * y) * 0.0; // tuck the far field under the near field
    const k = (j * n + i) * 3; pos[k] = x; pos[k + 1] = h; pos[k + 2] = -y;
  }
  if (!far && !holeHalf) { // match the 2x coarser neighbour ring along the border (no T-junction cracks)
    for (let i = 1; i < n - 1; i += 2) for (const [a, b, c] of [[i, i - 1, i + 1], [(n - 1) * n + i, (n - 1) * n + i - 1, (n - 1) * n + i + 1], [i * n, (i - 1) * n, (i + 1) * n], [i * n + n - 1, (i - 1) * n + n - 1, (i + 1) * n + n - 1]])
      pos[a * 3 + 1] = (pos[b * 3 + 1] + pos[c * 3 + 1]) / 2;
  }
  const idx = [];
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
    if (holeHalf) {
      const xa = x0 + i * res, xb = xa + res, ya = y0 - j * res, yb = ya - res;
      if (Math.max(Math.abs(xa), Math.abs(xb)) < holeHalf && Math.max(Math.abs(ya), Math.abs(yb)) < holeHalf) continue;
    }
    const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function terrainMaterial(tex, landmap, sunVis, world, far) {
  if (gpu) return gpu.landMaterial(tex, landmap, sunVis, world, far);
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      tSnow: { value: tex.snow_02_diff }, tSnowN: { value: tex.snow_02_nor }, tRock: { value: tex.rock_face_diff }, tRockN: { value: tex.rock_face_nor },
      tAsph: { value: tex.asphalt_02_diff }, tLand: { value: landmap }, tSunVis: { value: sunVis }, uNear: { value: world.near.size },
    });
    sh.defines = sh.defines || {}; if (far) sh.defines.FAR = 1;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vWP = (modelMatrix * vec4(transformed,1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', /* glsl */ `#include <common>
      varying vec3 vWP; varying vec3 vWN;
      uniform sampler2D tSnow, tSnowN, tRock, tRockN, tAsph, tLand, tSunVis; uniform float uNear;
      float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vn(p); p *= 2.03; a *= 0.5; } return s; }
      vec4 gLand; float gSunVis; vec3 gN; float gRough; vec3 gEmit;
      vec3 triRock(vec3 p, vec3 n) { vec3 w = pow(abs(n), vec3(4.0)); w /= dot(w, vec3(1.0));
        return texture2D(tRock, p.zy * 0.06).rgb * w.x + texture2D(tRock, p.xz * 0.06).rgb * w.y + texture2D(tRock, p.xy * 0.06).rgb * w.z; }
      `)
      .replace('#include <map_fragment>', /* glsl */ `
      #ifndef FAR
        vec2 luv = vec2(vWP.x / uNear + 0.5, vWP.z / uNear + 0.5);
        float inNear = step(abs(vWP.x), uNear * 0.5 - 8.0) * step(abs(vWP.z), uNear * 0.5 - 8.0);
        gLand = texture2D(tLand, luv) * inNear; gSunVis = mix(1.0, texture2D(tSunVis, luv).r, inNear);
      #else
        gLand = vec4(0.0); gSunVis = 1.0;
        if (max(abs(vWP.x), abs(vWP.z)) < uNear * 0.5 - 30.0) discard;
      #endif
        if (vWP.y < -0.3) discard;
        float dist = length(vWP - cameraPosition);
        vec3 n = normalize(vWN);
        float slope = 1.0 - n.y;
        vec2 wp = vWP.xz;
        float macro = fbm(wp * 0.004) * 0.6 + fbm(wp * 0.03) * 0.4;
        // Blend differently oriented drifts to break the visible grid on
        // the approach. The distant hills only need low-frequency coverage.
        vec3 snow = vec3(.86,.9,.97);
      #ifndef FAR
        vec2 drift = wp * .103 + .36 * sin(wp.yx * .094);
        vec3 powder = mix(texture2D(tSnow, drift).rgb, texture2D(tSnow, wp.yx * .157).rgb,
                          smoothstep(.21,.76,macro));
        snow = mix(powder * vec3(.93,.96,1.), snow, smoothstep(150.,900.,dist));
      #endif
        snow *= .73 + .34 * macro;
        vec3 col = snow;
        // untagged land: fields, hedges and woodlots
        float wild = smoothstep(0.5, 0.75, fbm(wp * 0.0035 + 3.1)) * (1.0 - gLand.g);
        float forest = max(gLand.b, wild * 0.85);
      #ifdef FAR
        forest = smoothstep(0.35, 0.6, fbm(wp * 0.0009)) * smoothstep(8.0, 60.0, vWP.y) + smoothstep(150.0, 400.0, vWP.y) * 0.9;
        forest = clamp(forest, 0.0, 0.95);
      #endif
        // canopy: dark conifers with snow, bare grey-brown deciduous
        float canopyN = vn(wp * 0.35) * 0.6 + vn(wp * 1.3) * 0.4;
        vec3 conif = mix(vec3(0.035, 0.05, 0.045), vec3(0.06, 0.075, 0.07), canopyN);
        vec3 bare = mix(vec3(0.16, 0.14, 0.13), vec3(0.24, 0.22, 0.21), canopyN);
        vec3 canopy = mix(bare, conif, smoothstep(0.35, 0.65, vn(wp * 0.02 + 7.0)));
        canopy = mix(canopy, snow * 0.8, smoothstep(0.55, 0.9, canopyN) * 0.5);
        float fK = forest * smoothstep(0.2, 0.6, forest + canopyN * 0.4 - 0.2);
        col = mix(col, canopy, clamp(fK, 0.0, 1.0) * mix(1.0, 0.75, smoothstep(600.0, 4000.0, dist)));
        // built-up: snowy yards, darker lots
        col = mix(col, col * mix(0.65, 0.9, vn(wp * 0.2)), gLand.g * 0.5);
        // cliffs and steep banks: rock, snow on ledges
        float rockK = smoothstep(0.38, 0.62, slope + (macro - 0.5) * 0.2);
        vec3 rock = triRock(vWP, n) * vec3(0.55, 0.52, 0.5);
        rock = mix(rock, snow * 0.85, smoothstep(0.5, 0.8, vn(vWP.xz * 0.4 + vWP.y * 0.3)) * 0.45);
        col = mix(col, rock, rockK);
        // roads: wet, salted asphalt with slush margins
        float road = smoothstep(0.25, 0.7, gLand.r);
        vec3 asph = texture2D(tAsph, wp * 0.2).rgb * vec3(0.38, 0.38, 0.4);
        asph = mix(asph, vec3(0.42, 0.42, 0.44), smoothstep(0.5, 0.9, vn(wp * 0.7)) * 0.35);
        col = mix(col, asph, road * (1.0 - rockK) * .8);
        // tidal flats and shore ice
        float shore = 1.0 - smoothstep(0.4, 3.5, vWP.y);
        col = mix(col, mix(vec3(0.62, 0.68, 0.76), vec3(0.4, 0.43, 0.48), vn(wp * 0.08)), shore * 0.8);
        diffuseColor.rgb = col * (.75 + .25 * gSunVis);
        gRough = mix(mix(0.82, 0.9, rockK), 0.38, road);
        gRough = mix(gRough, 0.95, fK);
        // scattered yard and porch lights in built-up areas, faint at distance
        vec2 cellp = floor(wp / 14.0); float hl = h21(cellp);
        vec2 cc = (cellp + 0.5 + (vec2(h21(cellp + 3.1), h21(cellp + 7.7)) - 0.5) * 0.7) * 14.0;
        float dot_ = 1. - smoothstep(0.2, 1.6, length(wp - cc));
        gEmit = vec3(1.0, 0.62, 0.32) * dot_ * step(0.82, hl) * gLand.g * 3.0;
      #ifdef FAR
        float town = smoothstep(0.62, 0.75, fbm(wp * 0.0012 + 11.0)) * (1.0 - smoothstep(40.0, 160.0, vWP.y));
        vec2 c2 = floor(wp / 40.0); float h2 = h21(c2);
        vec2 cc2 = (c2 + 0.5) * 40.0;
        gEmit = vec3(1.0, 0.66, 0.38) * smoothstep(9.0, 0.0, length(wp - cc2)) * step(0.55, h2) * town * 2.0;
      #endif
      `)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gEmit;')
      .replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= gSunVis;');
  };
  return m;
}

// A single bounding sphere for a whole shore intersects every view, including
// the small moving shadow frustum. Split only the index buffers. Adjacent cells
// still use identical positions and the normals from the complete terrain.
export function addSectors(parent, mesh, width) {
  const src = mesh.geometry, v = src.attributes.position, ix = src.index.array;
  const cells = new Map();
  const point = new THREE.Vector3();
  for (let i = 0; i < ix.length; i += 3) {
    const a = ix[i], b = ix[i+1], c = ix[i+2];
    const col = Math.floor(v.getX(a) / width), row = Math.floor(v.getZ(a) / width);
    const key = row * 1024 + col;
    let cell = cells.get(key);
    if (!cell) {
      cell = { indices: [], bounds: new THREE.Box3() };
      cells.set(key, cell);
    }
    cell.indices.push(a, b, c);
    // Include the whole triangle, even for roofs overhanging a cell boundary.
    for (let j = i; j < i + 3; j++) cell.bounds.expandByPoint(point.fromBufferAttribute(v, ix[j]));
  }
  for (const {indices, bounds} of cells.values()) {
    const g = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(src.attributes)) g.setAttribute(name, attr);
    g.setIndex(indices);
    g.boundingBox = bounds;
    g.boundingSphere = bounds.getBoundingSphere(new THREE.Sphere());
    const part = new THREE.Mesh(g, mesh.material);
    part.castShadow = mesh.castShadow;
    part.receiveShadow = mesh.receiveShadow;
    parent.add(part);
  }
}

export function buildTerrain(hf, tex, landmap, world) {
  landmap.flipY = false; landmap.colorSpace = THREE.NoColorSpace; landmap.anisotropy = 8;
  landmap.minFilter = THREE.LinearMipmapLinearFilter; landmap.generateMipmaps = true;
  const sunVis = bakeSunVis(hf);
  const group = new THREE.Group();
  const nearMat = terrainMaterial(tex, landmap, sunVis, world, false);
  const inner = gridGeometry(hf, -2048, 2048, 4096, 8, 0, false);
  const outer = gridGeometry(hf, -4096, 4096, 8192, 16, 2048, false);
  const near1 = new THREE.Mesh(inner, nearMat); near1.receiveShadow = true;
  const near2 = new THREE.Mesh(outer, nearMat); near2.receiveShadow = true;
  // skirt between inner and outer rings: lower outer ring vertices at the seam slightly
  const farMat = terrainMaterial(tex, landmap, sunVis, world, true);
  const farG = gridGeometry(hf, -world.far.size / 2, world.far.size / 2, world.far.size, world.far.size / (world.far.n - 1), world.near.size / 2 - 200, true);
  const farM = new THREE.Mesh(farG, farMat);
  addSectors(group, near1, 512);
  addSectors(group, near2, 1024);
  addSectors(group, farM, world.far.size / 8);
  return { group, sunVis, materials: [nearMat, farMat] };
}
