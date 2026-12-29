// OSM buildings (lit windows, snowy roofs), distant skyline + hand-placed landmarks, trees, streetlight glows.
import * as THREE from 'three';
import { inflate } from './terrain.js';

const LAT0 = 46.745, LON0 = -71.288, KY = 111132, KX = 111320 * Math.cos(LAT0 * Math.PI / 180);
export const enu = (lat, lon) => [(lon - LON0) * KX, (lat - LAT0) * KY];

function parseBuildings(buf, scale, int32) {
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

const buildingMat = () => {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, vertexColors: true });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aWall; varying vec4 vWall;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vWall = aWall;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', /* glsl */ `#include <common>
      varying vec4 vWall; vec3 gEm; float gRgh;
      float hb(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      gEm = vec3(0.0); gRgh = 0.85;
      if (vWall.w > 0.5) { // walls: floors x bays
        float fl = vWall.w > 1.5 ? 3.4 : 2.9; float bay = vWall.w > 1.5 ? 3.0 : 3.6;
        vec2 cell = floor(vec2(vWall.x / bay, (vWall.y - 0.6) / fl));
        vec2 f = fract(vec2(vWall.x / bay, (vWall.y - 0.6) / fl));
        float win = step(0.22, f.x) * step(f.x, 0.78) * step(0.3, f.y) * step(f.y, 0.82) * step(0.0, cell.y) * step(vWall.y, vWall.z - 0.8);
        float lit = step(0.6, hb(vec3(cell, vWall.z * 7.0 + floor(vWall.x * 0.0))));
        float hue = hb(vec3(cell.yx, vWall.z));
        vec3 warm = mix(vec3(1.0, 0.62, 0.3), vec3(1.0, 0.85, 0.62), hue);
        if (hue > 0.9) warm = vec3(0.65, 0.75, 1.0);
        vec2 aa = fwidth(vWall.xy) / vec2(bay, fl);
        float far = clamp(max(aa.x, aa.y) * 3.0, 0.0, 1.0);
        win = mix(win, 0.3, far); lit = mix(lit, 0.4, far);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.04, 0.05, 0.07), win);
        gEm = warm * win * lit * (1.4 + 1.4 * hb(vec3(cell, 3.0)));
        gRgh = mix(0.85, 0.15, win * (1.0 - lit));
      }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRgh;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gEm;');
  };
  return m;
};

const WALLS = [[0.47, 0.25, 0.2], [0.55, 0.32, 0.25], [0.7, 0.66, 0.58], [0.8, 0.78, 0.72], [0.55, 0.57, 0.6], [0.33, 0.35, 0.38], [0.62, 0.52, 0.42], [0.86, 0.86, 0.84]];
function buildMesh(list, hf, opts) {
  const P = [], C = [], W = [], idx = [];
  let rng = 12345; const rnd = () => ((rng = (rng * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (const b of list) {
    if (opts.filter && !opts.filter(b)) continue;
    const pts = b.pts; if (pts.length < 3) continue;
    let base = Infinity; for (const [x, y] of pts) base = Math.min(base, hf.sample(x, y));
    if (base < 0.8) base = Math.max(base, 0.8);
    base -= 1.0;
    const h = Math.max(3.5, b.h) + 1.0, top = base + h;
    const wc = WALLS[Math.floor(rnd() * WALLS.length)]; const tint = 0.85 + rnd() * 0.25;
    const big = b.h > 14 ? 2 : 1;
    let u = 0;
    for (let i = 0; i < pts.length; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length]; const len = Math.hypot(x1 - x0, y1 - y0);
      const k = P.length / 3;
      P.push(x0, base, -y0, x1, base, -y1, x1, top, -y1, x0, top, -y0);
      for (let j = 0; j < 4; j++) C.push(wc[0] * tint, wc[1] * tint, wc[2] * tint);
      W.push(u, -1, h, big, u + len, -1, h, big, u + len, h - 1, h, big, u, h - 1, h, big);
      idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
      u += len;
    }
    // roof: snow; hip roof on small houses
    const contour = pts.map(([x, y]) => new THREE.Vector2(x, y));
    let area = 0; for (let i = 0; i < pts.length; i++) { const [a, c] = pts[i], [b2, d] = pts[(i + 1) % pts.length]; area += a * d - b2 * c; } area /= 2;
    const snow = [0.9, 0.93, 0.98];
    if (b.h <= 10 && area < 260 && pts.length <= 6) {
      let cx = 0, cy = 0; for (const [x, y] of pts) { cx += x; cy += y; } cx /= pts.length; cy /= pts.length;
      const rise = Math.sqrt(area) * 0.32; const k0 = P.length / 3;
      P.push(cx, top + rise, -cy); C.push(...snow); W.push(0, 0, 0, 0);
      for (let i = 0; i < pts.length; i++) { P.push(pts[i][0], top, -pts[i][1]); C.push(...snow); W.push(0, 0, 0, 0); }
      for (let i = 0; i < pts.length; i++) idx.push(k0, k0 + 1 + i, k0 + 1 + (i + 1) % pts.length);
    } else {
      let tris; try { tris = THREE.ShapeUtils.triangulateShape(contour, []); } catch (e) { tris = []; }
      const k0 = P.length / 3; const rs = b.h > 25 ? [0.5, 0.52, 0.56] : snow;
      for (const [x, y] of pts) { P.push(x, top, -y); C.push(...rs); W.push(0, 0, 0, 0); }
      for (const t of tris) idx.push(k0 + t[0], k0 + t[2], k0 + t[1]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setAttribute('aWall', new THREE.Float32BufferAttribute(W, 4));
  g.setIndex(idx); g.computeVertexNormals();
  return new THREE.Mesh(g, opts.mat);
}

function landmarks(hf, mat) {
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

function treeGeometries() {
  // conifer: three stacked cones, vertex-coloured with snow on the upper faces
  const parts = [];
  const tr = new THREE.CylinderGeometry(0.18, 0.25, 2.2, 5); tr.translate(0, 1.1, 0); parts.push([tr, [0.18, 0.13, 0.1]]);
  [[3.0, 4.8, 1.6], [2.3, 4.2, 3.9], [1.5, 3.4, 6.1], [0.8, 2.4, 8.0]].forEach(([r, h, y]) => { const c = new THREE.ConeGeometry(r, h, 7, 1); c.translate(0, y + h / 2, 0); parts.push([c, null]); });
  const P = [], N = [], Cc = [];
  for (const [g0, col] of parts) {
    const g = g0.toNonIndexed(); g.computeVertexNormals();
    const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i));
      if (col) Cc.push(...col); else { const sn = n.getY(i) > 0.3 && Math.sin(p.getX(i) * 7.1 + p.getZ(i) * 5.3 + p.getY(i) * 3.3) > 0.55 ? 1 : 0; Cc.push(...(sn ? [0.62, 0.66, 0.72] : [0.035, 0.06, 0.045])); }
    }
  }
  const con = new THREE.BufferGeometry();
  con.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); con.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); con.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3));
  // bare deciduous: crossed alpha-tested planes with a procedurally drawn branch silhouette
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256; const x = cv.getContext('2d');
  x.strokeStyle = '#4a4340'; x.lineCap = 'round';
  let seed = 7; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const br = (px, py, ang, len, w, d) => { const ex = px + Math.cos(ang) * len, ey = py - Math.sin(ang) * len; x.lineWidth = w; x.beginPath(); x.moveTo(px, py); x.lineTo(ex, ey); x.stroke();
    if (d > 0) { const k = 2 + (r() < 0.4 ? 1 : 0); for (let i = 0; i < k; i++) br(ex, ey, ang + (r() - 0.5) * 1.3, len * (0.62 + r() * 0.2), w * 0.66, d - 1); } };
  br(128, 256, Math.PI / 2, 70, 9, 6);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const q1 = new THREE.PlaneGeometry(11, 11); q1.translate(0, 5.5, 0); const q2 = q1.clone().rotateY(Math.PI / 2);
  const bare = new THREE.BufferGeometry().copy(q1); const merged = [q1, q2];
  const Pm = [], Nm = [], Um = [];
  for (const g of merged) { const gg = g.toNonIndexed(); const p = gg.attributes.position, uv = gg.attributes.uv; for (let i = 0; i < p.count; i++) { Pm.push(p.getX(i), p.getY(i), p.getZ(i)); Nm.push(0, 1, 0); Um.push(uv.getX(i), uv.getY(i)); } }
  bare.setIndex(null); bare.setAttribute('position', new THREE.Float32BufferAttribute(Pm, 3)); bare.setAttribute('normal', new THREE.Float32BufferAttribute(Nm, 3)); bare.setAttribute('uv', new THREE.Float32BufferAttribute(Um, 2));
  return { con, bare, tex };
}

export async function buildCity(hf, world, quality) {
  const group = new THREE.Group(); group.name = 'city';
  const [bBuf, sBuf, tBuf, lBuf] = await Promise.all(['buildings', 'skyline', 'trees', 'lamps'].map((n) => inflate('data/' + n + '.bin')));
  const mat = buildingMat();
  const blds = parseBuildings(bBuf, 4, false);
  const near = buildMesh(blds, hf, { mat }); near.receiveShadow = true; near.castShadow = quality >= 2; near.frustumCulled = false; group.add(near);
  const sky = parseBuildings(sBuf, 1, false).concat(landmarks(hf, mat));
  const skyM = buildMesh(sky, hf, { mat }); skyM.frustumCulled = false; group.add(skyM);
  // trees
  const tv = new DataView(tBuf); const nT = tBuf.byteLength / 6;
  const { con, bare, tex } = treeGeometries();
  const conM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  const bareM = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 1, color: 0xb0a8a4 });
  const counts = [0, 0]; for (let i = 0; i < nT; i++) counts[tv.getUint8(i * 6 + 4)]++;
  const iCon = new THREE.InstancedMesh(con, conM, counts[0]), iBare = new THREE.InstancedMesh(bare, bareM, counts[1]);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  const c2 = [0, 0];
  for (let i = 0; i < nT; i++) {
    const x = tv.getInt16(i * 6, true) / 4, y = tv.getInt16(i * 6 + 2, true) / 4, k = tv.getUint8(i * 6 + 4), s = tv.getUint8(i * 6 + 5) / 100;
    const h = hf.sample(x, y);
    q.setFromAxisAngle(v.set(0, 1, 0), (i * 2.39996) % (Math.PI * 2));
    const ss = k === 0 ? s * 1.25 : s * 1.1; sc.set(ss, ss * (0.9 + 0.2 * ((i * 0.618) % 1)), ss);
    m4.compose(v.set(x, h - 0.3, -y), q, sc);
    (k === 0 ? iCon : iBare).setMatrixAt(c2[k]++, m4);
  }
  iCon.castShadow = iBare.castShadow = quality >= 2; iCon.receiveShadow = true; iCon.frustumCulled = iBare.frustumCulled = false;
  group.add(iCon, iBare);
  // streetlight glows
  const lf = new Float32Array(lBuf); const nL = lf.length / 3;
  const lp = new Float32Array(nL * 3), lc = new Float32Array(nL * 3);
  for (let i = 0; i < nL; i++) {
    const x = lf[i * 3], y = lf[i * 3 + 1], major = lf[i * 3 + 2] > 0.5;
    lp[i * 3] = x; lp[i * 3 + 1] = hf.sample(x, y) + (major ? 11 : 8); lp[i * 3 + 2] = -y;
    const c = major ? [1.0, 0.88, 0.7] : (i % 3 ? [1.0, 0.6, 0.25] : [1.0, 0.8, 0.55]);
    lc.set(c, i * 3);
  }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(lp, 3)); lg.setAttribute('color', new THREE.BufferAttribute(lc, 3));
  const glowU = { uPx: { value: 900 }, uFlick: { value: 0 }, uTime: { value: 0 } };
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
  const pts = new THREE.Points(lg, lm); pts.frustumCulled = false; pts.renderOrder = 5; group.add(pts);
  group.userData.glow = glowU;
  return group;
}
