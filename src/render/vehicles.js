// Procedural vehicles: lofted car bodies with glass greenhouses, one InstancedMesh per type.
// Per-vertex aMat selects paint / glass / trim / chrome / lights; per-instance paint + light state.
import * as THREE from 'three';
import { TYPES } from '../sim/sim.js';

// material ids
const PAINT = 0, GLASS = 1, TRIM = 2, CHROME = 3, HEAD = 4, TAIL = 5, AMBER = 6, WHITE = 7, INTERIOR = 8, PLATE = 9;

class Builder {
  constructor() { this.P = []; this.N = []; this.M = []; this.I = []; }
  addGeo(g, mat, m4) {
    g = g.index ? g : g; const p = g.attributes.position, n = g.attributes.normal; const base = this.P.length / 3;
    const v = new THREE.Vector3(), nn = new THREE.Vector3(); const nm = m4 ? new THREE.Matrix3().getNormalMatrix(m4) : null;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i); nn.fromBufferAttribute(n, i);
      if (m4) { v.applyMatrix4(m4); nn.applyMatrix3(nm).normalize(); }
      this.P.push(v.x, v.y, v.z); this.N.push(nn.x, nn.y, nn.z); this.M.push(mat);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.I.push(base + g.index.getX(i));
    else for (let i = 0; i < p.count; i++) this.I.push(base + i);
  }
  box(w, h, d, x, y, z, mat, rx = 0) { const g = new THREE.BoxGeometry(w, h, d); const m = new THREE.Matrix4().makeRotationX(rx).setPosition(x, y, z); this.addGeo(g, mat, m); }
  // loft of superellipse rings; sections: [z, halfW, y0, y1]; bands: [[a0, a1, mat]] in ring angle (deg, 0 = +x, 90 = top)
  loft(sections, bands, ex = 4, caps = true) {
    for (const [a0, a1, mat] of bands) {
      const steps = Math.max(2, Math.round((a1 - a0) / 12));
      const grid = new THREE.BufferGeometry(); const P = [];
      for (const [z, w, y0, y1] of sections) {
        for (let k = 0; k <= steps; k++) {
          const a = THREE.MathUtils.degToRad(a0 + (a1 - a0) * k / steps); const c = Math.cos(a), s = Math.sin(a);
          const x = w * Math.sign(c) * Math.pow(Math.abs(c), 2 / ex), y = (y0 + y1) / 2 + (y1 - y0) / 2 * Math.sign(s) * Math.pow(Math.abs(s), 2 / ex);
          P.push(x, y, z);
        }
      }
      const idx = []; const n = steps + 1;
      for (let j = 0; j < sections.length - 1; j++) for (let k = 0; k < steps; k++) { const a = j * n + k, b = a + 1, c = a + n, d = c + 1; idx.push(a, b, c, b, d, c); }
      grid.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); grid.setIndex(idx); grid.computeVertexNormals();
      // orientation check: sections go front (-z) to rear (+z)
      this.addGeo(grid, mat);
    }
    if (caps) for (const end of [0, sections.length - 1]) {
      const [z, w, y0, y1] = sections[end]; const sh = new THREE.Shape(); const N = 28;
      for (let k = 0; k < N; k++) { const a = k / N * Math.PI * 2; const c = Math.cos(a), s = Math.sin(a);
        const x = w * Math.sign(c) * Math.pow(Math.abs(c), 2 / ex), y = (y0 + y1) / 2 + (y1 - y0) / 2 * Math.sign(s) * Math.pow(Math.abs(s), 2 / ex); k ? sh.lineTo(x, y) : sh.moveTo(x, y); }
      const g = new THREE.ShapeGeometry(sh); if (end === 0) { g.rotateY(Math.PI); } g.translate(0, 0, z); g.computeVertexNormals();
      this.addGeo(g, bands[0][2]);
    }
  }
  wheel(x, z, r, w) {
    const t = new THREE.CylinderGeometry(r, r, w, 18); t.rotateZ(Math.PI / 2); this.addGeo(t, TRIM, new THREE.Matrix4().setPosition(x, r, z));
    const h = new THREE.CylinderGeometry(r * 0.62, r * 0.62, 0.04, 14); h.rotateZ(Math.PI / 2); this.addGeo(h, CHROME, new THREE.Matrix4().setPosition(x + Math.sign(x) * w / 2, r, z));
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('aMat', new THREE.Float32BufferAttribute(this.M, 1)); g.setIndex(this.I); return g;
  }
}
const lerpProf = (L, W, prof) => prof.map(([u, wk, y0, y1]) => [-L / 2 + u * L, (W / 2) * wk, y0, y1]);
function car(type) {
  const { len: L, wid: W } = TYPES[type]; const b = new Builder();
  const all = [[-90, 270, PAINT]];
  const R = type === 'pickup' ? 0.4 : type === 'suv' ? 0.38 : 0.33;
  if (type === 'sedan' || type === 'hatch' || type === 'suv' || type === 'pickup') {
    const belt = type === 'suv' ? 1.08 : type === 'pickup' ? 1.12 : 0.92, roof = type === 'suv' ? 1.74 : type === 'pickup' ? 1.86 : 1.44;
    const y0 = type === 'suv' || type === 'pickup' ? 0.42 : 0.3;
    // lower body
    const bodyEnd = type === 'pickup' ? 1.0 : 1.0;
    b.loft(lerpProf(L, W, [[0, 0.8, y0 + 0.08, belt - 0.22], [0.03, 0.93, y0, belt - 0.08], [0.12, 0.99, y0, belt - 0.02], [0.3, 1.0, y0, belt], [0.75, 1.0, y0, belt + 0.02], [0.95, 0.98, y0, belt], [bodyEnd, 0.9, y0 + 0.08, belt - 0.12]]), all, 6);
    // greenhouse: roof band painted, sides and screens glass
    const cab = type === 'sedan' ? [[0.27, belt + 0.02, 0.8], [0.45, roof, 0.73], [0.7, roof - 0.02, 0.73], [0.88, belt + 0.04, 0.8]]
      : type === 'hatch' ? [[0.3, belt + 0.02, 0.8], [0.48, roof, 0.74], [0.84, roof - 0.04, 0.74], [0.97, belt + 0.1, 0.8]]
      : type === 'suv' ? [[0.27, belt + 0.02, 0.84], [0.43, roof, 0.78], [0.93, roof - 0.02, 0.78], [0.985, belt + 0.12, 0.82]]
      : [[0.3, belt + 0.02, 0.84], [0.42, roof, 0.8], [0.56, roof, 0.8], [0.58, belt + 0.05, 0.84]];
    const secs = cab.map(([u, y1, wk]) => [-L / 2 + u * L, (W / 2) * wk, belt - 0.25, y1]);
    b.loft(secs, [[-90, 62, GLASS], [62, 118, PAINT], [118, 270, GLASS]], 5, true);
    if (type === 'pickup') { // open bed
      const z0 = -L / 2 + 0.6 * L, z1 = L / 2 - 0.05, bw = W / 2 - 0.08;
      b.box(0.08, 0.5, z1 - z0, bw, belt + 0.2, (z0 + z1) / 2, PAINT); b.box(0.08, 0.5, z1 - z0, -bw, belt + 0.2, (z0 + z1) / 2, PAINT);
      b.box(W - 0.16, 0.5, 0.08, 0, belt + 0.2, z1, PAINT);
    }
    // grille, bumpers, mirrors, lights, plate
    b.box(W * 0.55, 0.22, 0.05, 0, y0 + 0.28, -L / 2 + 0.03, TRIM);
    b.box(W * 0.92, 0.14, 0.1, 0, y0 + 0.07, -L / 2 + 0.08, TRIM); b.box(W * 0.92, 0.14, 0.1, 0, y0 + 0.07, L / 2 - 0.08, TRIM);
    for (const sx of [-1, 1]) {
      b.box(0.3, 0.1, 0.06, sx * W * 0.36, belt - 0.15, -L / 2 + 0.06, HEAD);
      b.box(0.28, 0.12, 0.05, sx * W * 0.38, belt - 0.12, L / 2 - 0.02, TAIL);
      b.box(0.08, 0.06, 0.05, sx * W * 0.47, belt - 0.2, -L / 2 + 0.12, AMBER);
      b.box(0.1, 0.06, 0.05, sx * W * 0.46, belt - 0.28, L / 2 - 0.03, AMBER);
      b.box(0.18, 0.12, 0.08, sx * (W / 2 + 0.06), belt + 0.08, -L / 2 + 0.3 * L, PAINT);
    }
    b.box(0.52, 0.12, 0.02, 0, y0 + 0.25, L / 2 + 0.005, PLATE);
    const wb = type === 'pickup' ? 3.4 : L * 0.6;
    for (const sx of [-1, 1]) for (const z of [-wb / 2 - 0.05, wb / 2 + 0.1]) b.wheel(sx * (W / 2 - 0.13), z, R, 0.26);
  } else if (type === 'van') {
    b.loft(lerpProf(L, W, [[0, 0.85, 0.45, 1.0], [0.08, 0.98, 0.38, 1.35], [0.2, 1.0, 0.38, 2.15], [0.98, 1.0, 0.38, 2.2], [1, 0.97, 0.42, 2.15]]), all, 8);
    b.box(W * 0.93, 0.6, 0.02, 0, 1.6, -L / 2 + 0.2 * L - 0.25, GLASS, -0.5);
    for (const sx of [-1, 1]) { b.box(0.02, 0.45, 0.9, sx * (W / 2 + 0.005), 1.55, -L / 2 + 1.25, GLASS);
      b.box(0.3, 0.12, 0.05, sx * W * 0.36, 0.85, -L / 2 + 0.03, HEAD); b.box(0.15, 0.4, 0.05, sx * W * 0.44, 1.2, L / 2 + 0.01, TAIL); }
    for (const sx of [-1, 1]) for (const z of [-L * 0.32, L * 0.33]) b.wheel(sx * (W / 2 - 0.15), z, 0.38, 0.26);
  } else if (type === 'bus') {
    b.box(W, 2.75, L, 0, 1.75, 0, WHITE);
    b.box(W + 0.01, 0.4, L - 0.2, 0, 0.55, 0, PAINT);
    for (const sx of [-1, 1]) b.box(0.02, 1.0, L - 2.4, sx * (W / 2 + 0.005), 2.3, 0.6, GLASS);
    b.box(W - 0.2, 1.4, 0.02, 0, 2.05, -L / 2 - 0.005, GLASS);
    b.box(W - 0.4, 0.35, 0.02, 0, 2.95, -L / 2 - 0.01, AMBER);
    for (const sx of [-1, 1]) { b.box(0.3, 0.15, 0.05, sx * W * 0.38, 0.8, -L / 2 - 0.01, HEAD); b.box(0.2, 0.4, 0.05, sx * W * 0.42, 1.0, L / 2 + 0.01, TAIL); }
    for (const sx of [-1, 1]) for (const z of [-L * 0.3, L * 0.27]) b.wheel(sx * (W / 2 - 0.2), z, 0.5, 0.32);
  } else { // semi: cab-over-ish tractor + trailer
    const cz = -L / 2 + 1.4;
    b.box(W - 0.1, 2.3, 2.4, 0, 1.95, cz, PAINT); b.box(W - 0.1, 0.8, 1.2, 0, 3.4, cz + 0.6, PAINT);
    b.box(W - 0.3, 1.0, 0.02, 0, 2.4, cz - 1.21, GLASS); b.box(W - 0.2, 0.5, 0.05, 0, 1.0, cz - 1.22, CHROME);
    for (const sx of [-1, 1]) { b.box(0.3, 0.15, 0.05, sx * W * 0.38, 1.0, cz - 1.24, HEAD); b.box(0.02, 0.6, 0.8, sx * (W / 2 - 0.04), 2.5, cz - 0.6, GLASS); }
    b.box(W, 3.0, L - 3.4, 0, 2.6, cz + 1.4 + (L - 3.4) / 2, WHITE);
    for (const sx of [-1, 1]) b.box(0.2, 0.4, 0.05, sx * W * 0.42, 1.2, L / 2 + 0.01, TAIL);
    for (const sx of [-1, 1]) for (const z of [cz + 0.2, cz + 3.6, cz + 4.9, L / 2 - 1.7, L / 2 - 0.5]) b.wheel(sx * (W / 2 - 0.25), z, 0.52, 0.5);
  }
  return b.geometry();
}
// the hero: self-driving SUV with a roof sensor pod
function heroGeometry() {
  const g = car('suv');
  const b = new Builder(); b.addGeo(g, 0);
  // override aMat: rebuild from g's attribute
  const mats = g.attributes.aMat.array; b.M = Array.from(mats);
  const L = TYPES.suv.len;
  b.box(0.9, 0.08, 1.2, 0, 1.79, 0.05, TRIM);
  const lid = new THREE.CylinderGeometry(0.16, 0.18, 0.18, 16); b.addGeo(lid, TRIM, new THREE.Matrix4().setPosition(0, 1.92, -0.1));
  const lid2 = new THREE.CylinderGeometry(0.12, 0.12, 0.06, 16); b.addGeo(lid2, CHROME, new THREE.Matrix4().setPosition(0, 2.03, -0.1));
  for (const sx of [-1, 1]) b.box(0.08, 0.06, 0.12, sx * 0.45, 1.8, -0.55, GLASS);
  b.box(TYPES.suv.wid * 0.6, 0.05, 0.03, 0, 0.98, -L / 2 + 0.04, HEAD); // light bar
  return b.geometry();
}

export function vehicleMaterial(envMap) {
  const m = new THREE.MeshPhysicalMaterial({ roughness: 0.3, metalness: 0.4, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.0 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aMat; flat varying float vMat; varying vec3 vPaint; varying vec4 vState; varying vec3 vObj;\n#ifdef USE_INSTANCING\nattribute vec3 aPaint; attribute vec4 aState;\n#else\nuniform vec3 uPaint; uniform vec4 uState;\n#endif')
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
        vMat = aMat; vObj = position;
        #ifdef USE_INSTANCING
          vPaint = aPaint; vState = aState;
        #else
          vPaint = uPaint; vState = uState;
          // crumple with damage (player only)
          float dmg = uState.w; vec3 pw = position;
          transformed += normal * dmg * 0.06 * (sin(pw.x * 7.3 + pw.z * 3.1) * sin(pw.y * 9.1 - pw.z * 5.7)) * step(aMat, 0.5);
        #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nflat varying float vMat; varying vec3 vPaint; varying vec4 vState; varying vec3 vObj; vec3 gEm; float gR, gM, gCC;\nfloat hv(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}')
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        int id = int(vMat + 0.5); gEm = vec3(0.0); gR = 0.3; gM = 0.45; gCC = 1.0;
        vec3 c = vPaint;
        if (id == 0) { c = vPaint; float dm = vState.w; c = mix(c, c * 0.45 + vec3(0.03), dm * hv(floor(vObj * 6.0))); gR = mix(0.28, 0.6, dm * 0.6); }
        else if (id == 1) { c = vec3(0.012, 0.016, 0.02); gR = 0.04; gM = 0.0; gCC = 0.0; }
        else if (id == 2) { c = vec3(0.025); gR = 0.75; gM = 0.0; gCC = 0.0; }
        else if (id == 3) { c = vec3(0.6); gR = 0.25; gM = 1.0; gCC = 0.0; }
        else if (id == 4) { c = vec3(0.8); gR = 0.1; gM = 0.0; gEm = vec3(1.0, 0.95, 0.86) * (0.4 + vState.x * 9.0); }
        else if (id == 5) { c = vec3(0.3, 0.02, 0.02); gR = 0.2; gM = 0.0; gEm = vec3(1.0, 0.04, 0.02) * (0.25 + vState.x * 1.6 + vState.y * 6.0); }
        else if (id == 6) { c = vec3(0.4, 0.2, 0.02); gR = 0.2; gM = 0.0; gEm = vec3(1.0, 0.45, 0.05) * (vState.z * 7.0); }
        else if (id == 7) { c = vec3(0.72, 0.73, 0.74); gR = 0.45; gM = 0.1; gCC = 0.3; }
        else if (id == 8) { c = vec3(0.03); gR = 0.8; gM = 0.0; gCC = 0.0; }
        else if (id == 9) { c = vec3(0.85, 0.85, 0.9); gR = 0.5; gM = 0.0; gCC = 0.0; }
        // road grime + slush on the lower body
        if (id == 0 || id == 7) c = mix(c, vec3(0.32, 0.31, 0.3), smoothstep(0.75, 0.35, vObj.y) * 0.55);
        diffuseColor.rgb = c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gR;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gM;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gEm;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.clearcoat *= gCC;');
    m.userData.shader = sh;
  };
  return m;
}

export class VehicleSet {
  constructor(parent, counts, mat) {
    this.meshes = {}; this.mat = mat;
    for (const [type, n] of Object.entries(counts)) {
      if (!n) continue;
      const g = car(type);
      const im = new THREE.InstancedMesh(g, mat, n);
      im.geometry.setAttribute('aPaint', new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3));
      im.geometry.setAttribute('aState', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4));
      im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; im.count = 0;
      parent.add(im); this.meshes[type] = im;
    }
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(0, 0, 0, 'YXZ'); this._v = new THREE.Vector3(); this._s = new THREE.Vector3(1, 1, 1); this._c = new THREE.Color();
  }
  begin() { for (const k in this.meshes) this.meshes[k].count = 0; }
  // position in parent frame, heading h (rad, 0 = -Z/north, + = toward +X)
  push(type, x, y, z, h, pitch, roll, paint, state) {
    const im = this.meshes[type]; if (!im) return; const i = im.count++;
    this._e.set(pitch, -h, roll); this._q.setFromEuler(this._e);
    this._m.compose(this._v.set(x, y, z), this._q, this._s); im.setMatrixAt(i, this._m);
    this._c.set(paint).convertSRGBToLinear(); im.geometry.attributes.aPaint.setXYZ(i, this._c.r, this._c.g, this._c.b);
    im.geometry.attributes.aState.setXYZW(i, state[0], state[1], state[2], state[3]);
  }
  end() { for (const k in this.meshes) { const im = this.meshes[k]; im.instanceMatrix.needsUpdate = true; im.geometry.attributes.aPaint.needsUpdate = true; im.geometry.attributes.aState.needsUpdate = true; } }
}

export function buildHero(mat) {
  const m = mat.clone(); m.onBeforeCompile = mat.onBeforeCompile; m.customProgramCacheKey = () => 'hero';
  const uni = { uPaint: { value: new THREE.Color(0.86, 0.87, 0.88) }, uState: { value: new THREE.Vector4(1, 0, 0, 0) } };
  const prev = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { Object.assign(sh.uniforms, uni); prev(sh, r); };
  const mesh = new THREE.Mesh(heroGeometry(), m); mesh.castShadow = true; mesh.receiveShadow = true;
  mesh.userData.uni = uni;
  return mesh;
}

// cockpit shell seen from the driver's seat (dash, pillars, wheel, mirror); car-local coordinates
export function buildCockpit() {
  const g = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.85 });
  const soft = new THREE.MeshStandardMaterial({ color: 0x24262a, roughness: 0.7 });
  const L = TYPES.suv.len, W = TYPES.suv.wid;
  const dash = new THREE.Mesh(new THREE.BoxGeometry(W - 0.2, 0.3, 0.7), dark); dash.position.set(0, 1.12, -0.62); g.add(dash);
  const hood = new THREE.Mesh(new THREE.BoxGeometry(W - 0.25, 0.02, 0.4), soft); hood.position.set(0, 1.27, -0.85); hood.rotation.x = 0.06; g.add(hood);
  for (const sx of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.85, 0.12), dark); p.position.set(sx * (W / 2 - 0.2), 1.52, -0.72); p.rotation.x = -0.62; p.rotation.z = sx * 0.1; g.add(p);
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.25, 1.9), soft); door.position.set(sx * (W / 2 - 0.12), 1.05, 0.25); g.add(door);
    const mir = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.13, 0.2), dark); mir.position.set(sx * (W / 2 + 0.05), 1.18, -0.42); g.add(mir);
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(W - 0.2, 0.05, 1.6), soft); roof.position.set(0, 1.74, 0.25); g.add(roof);
  const header = new THREE.Mesh(new THREE.BoxGeometry(W - 0.2, 0.1, 0.12), dark); header.position.set(0, 1.71, -0.55); g.add(header);
  const rv = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.07, 0.03), dark); rv.position.set(0, 1.6, -0.48); g.add(rv);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.022, 8, 28), dark); wheel.position.set(-0.4, 1.08, -0.3); wheel.rotation.x = -0.35; g.add(wheel);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.06, 12), soft); hub.rotation.x = Math.PI / 2 - 0.35; hub.position.copy(wheel.position); g.add(hub);
  // instrument glow + autopilot screen
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.15), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.05, 0.11, 0.18) })); scr.position.set(0.05, 1.29, -0.42); scr.rotation.x = -0.4; g.add(scr);
  const clu = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.09), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 0.4, 0.25) })); clu.position.set(-0.4, 1.24, -0.5); clu.rotation.x = -0.6; g.add(clu);
  g.userData.wheel = wheel; g.userData.screen = scr;
  g.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
  return g;
}
