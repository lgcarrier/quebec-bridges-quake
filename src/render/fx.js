// Particle effects: sparks, dust and spray puffs, falling debris, snapped hanger ropes, snow flurries.
import * as THREE from 'three';

const ptsVS = /* glsl */ `
  attribute float aSize; attribute vec4 aCol; varying vec4 vCol; uniform float uPx;
  #include <common>
  #include <logdepthbuf_pars_vertex>
  void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(aSize * uPx / max(0.5, -mv.z), 0.0, 256.0); vCol = aCol;
    #include <logdepthbuf_vertex>
  }`;
const ptsFS = (soft) => /* glsl */ `
  varying vec4 vCol;
  #include <logdepthbuf_pars_fragment>
  void main() {
    #include <logdepthbuf_fragment>
    vec2 p = gl_PointCoord * 2.0 - 1.0; float r = dot(p, p); if (r > 1.0) discard;
    float a = ${soft ? 'exp(-r * 2.6) * (1.0 - r)' : 'exp(-r * 6.0)'};
    gl_FragColor = vec4(vCol.rgb * ${soft ? '1.0' : 'a'}, vCol.a * a);
  }`;

class Pool {
  constructor(n, additive, soft) {
    this.n = n; this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.life = new Float32Array(n); this.max = new Float32Array(n);
    this.size0 = new Float32Array(n); this.grow = new Float32Array(n); this.col = new Float32Array(n * 4); this.c0 = new Float32Array(n * 4); this.drag = new Float32Array(n); this.grav = new Float32Array(n);
    this.sz = new Float32Array(n); this.i = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.sz, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aCol', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    this.uni = { uPx: { value: 800 } };
    const m = new THREE.ShaderMaterial({ uniforms: this.uni, vertexShader: ptsVS, fragmentShader: ptsFS(soft), transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
    this.points = new THREE.Points(g, m); this.points.frustumCulled = false; this.points.renderOrder = additive ? 20 : 10;
  }
  emit(x, y, z, vx, vy, vz, life, size, grow, c, drag = 0.5, grav = 9.8) {
    const i = this.i; this.i = (this.i + 1) % this.n;
    this.p.set([x, y, z], i * 3); this.v.set([vx, vy, vz], i * 3); this.life[i] = life; this.max[i] = life; this.size0[i] = size; this.grow[i] = grow;
    this.c0.set(c, i * 4); this.drag[i] = drag; this.grav[i] = grav;
  }
  update(dt, floorFn) {
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) { this.sz[i] = 0; this.col[i * 4 + 3] = 0; continue; }
      this.life[i] -= dt; const k = Math.max(0, this.life[i] / this.max[i]);
      const d = Math.exp(-this.drag[i] * dt);
      this.v[i * 3] *= d; this.v[i * 3 + 2] *= d; this.v[i * 3 + 1] = this.v[i * 3 + 1] * d - this.grav[i] * dt;
      this.p[i * 3] += this.v[i * 3] * dt; this.p[i * 3 + 1] += this.v[i * 3 + 1] * dt; this.p[i * 3 + 2] += this.v[i * 3 + 2] * dt;
      if (floorFn) { const fy = floorFn(this.p[i * 3], this.p[i * 3 + 2]); if (this.p[i * 3 + 1] < fy) { this.p[i * 3 + 1] = fy; this.v[i * 3 + 1] *= -0.3; this.v[i * 3] *= 0.6; this.v[i * 3 + 2] *= 0.6; } }
      this.sz[i] = this.size0[i] + this.grow[i] * (1 - k);
      this.col[i * 4] = this.c0[i * 4]; this.col[i * 4 + 1] = this.c0[i * 4 + 1]; this.col[i * 4 + 2] = this.c0[i * 4 + 2];
      this.col[i * 4 + 3] = this.c0[i * 4 + 3] * Math.min(1, k * 2.5) * Math.min(1, (1 - k) * 12 + 0.2);
    }
    const g = this.points.geometry; g.attributes.position.needsUpdate = true; g.attributes.aSize.needsUpdate = true; g.attributes.aCol.needsUpdate = true;
  }
}

export class FX {
  constructor(deckGroup, scene, opts) {
    this.deck = deckGroup; this.scene = scene; this.surface = opts.surface; this.cableY = opts.cableY;
    this.sparks = new Pool(900, true, false); this.dust = new Pool(500, false, true); this.spray = new Pool(300, false, true);
    deckGroup.add(this.sparks.points, this.dust.points, this.spray.points);
    // falling debris chunks (deck frame)
    this.debris = []; const dg = new THREE.BoxGeometry(1, 1, 1);
    this.debrisMesh = new THREE.InstancedMesh(dg, new THREE.MeshStandardMaterial({ color: 0x55565a, roughness: 0.9 }), 120); this.debrisMesh.count = 0; this.debrisMesh.castShadow = true; this.debrisMesh.frustumCulled = false;
    deckGroup.add(this.debrisMesh);
    // ropes: snapped hangers (2 segments each)
    this.ropes = []; this.ropeMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 6), new THREE.MeshStandardMaterial({ color: 0x8c8e8b, metalness: 0.8, roughness: 0.4 }), 40);
    this.ropeMesh.count = 0; this.ropeMesh.frustumCulled = false; this.ropeMesh.castShadow = true; deckGroup.add(this.ropeMesh);
    // snow flurries around the camera (world)
    const N = 2600; this.snowN = N; const sp = new Float32Array(N * 3); this.snowSeed = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { this.snowSeed[i * 3] = Math.random(); this.snowSeed[i * 3 + 1] = Math.random(); this.snowSeed[i * 3 + 2] = Math.random(); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3).setUsage(THREE.DynamicDrawUsage));
    const sz = new Float32Array(N).fill(0.05); const sc = new Float32Array(N * 4); for (let i = 0; i < N; i++) sc.set([0.75, 0.8, 0.9, 0.55], i * 4);
    sg.setAttribute('aSize', new THREE.BufferAttribute(sz, 1)); sg.setAttribute('aCol', new THREE.BufferAttribute(sc, 4));
    this.snowUni = { uPx: { value: 800 } };
    this.snow = new THREE.Points(sg, new THREE.ShaderMaterial({ uniforms: this.snowUni, vertexShader: ptsVS, fragmentShader: ptsFS(true), transparent: true, depthWrite: false }));
    this.snow.frustumCulled = false; scene.add(this.snow);
    this.t = 0; this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._v = new THREE.Vector3(); this._s = new THREE.Vector3(); this._e = new THREE.Euler();
  }
  setPx(px) { this.sparks.uni.uPx.value = this.dust.uni.uPx.value = this.spray.uni.uPx.value = this.snowUni.uPx.value = px; }
  // deck-frame helpers: (s, t, y) -> local (t, y, -s)
  sparkBurst(s, t, y, n = 40, speed = 6) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, u = Math.random();
      this.sparks.emit(t, y, -s, Math.cos(a) * speed * u, 2 + Math.random() * speed * 0.8, Math.sin(a) * speed * u, 0.4 + Math.random() * 0.8, 0.06 + Math.random() * 0.05, -0.03,
        [5 + Math.random() * 3, 2.2 + Math.random(), 0.6, 1], 0.8, 9.8);
    }
  }
  dustPuff(s, t, y, n = 14, r = 3, col = [0.55, 0.56, 0.6, 0.55]) {
    for (let i = 0; i < n; i++) this.dust.emit(t + (Math.random() - 0.5) * r * 2, y + Math.random() * 1.5, -s + (Math.random() - 0.5) * r * 2,
      (Math.random() - 0.5) * 3, 1 + Math.random() * 2.5, (Math.random() - 0.5) * 3, 2.5 + Math.random() * 2, 1.5 + Math.random(), 6 + Math.random() * 6, col, 1.2, -0.25);
  }
  gapOpen(g, time) {
    const sm = (g.s0 + g.s1) / 2, tm = (g.t0 + g.t1) / 2; const y = this.surface(sm, tm);
    this.dustPuff(sm, tm, y, 26, Math.max(g.s1 - g.s0, g.t1 - g.t0) / 2);
    this.sparkBurst(g.s1, tm, y, 60, 7);
    for (let i = 0; i < 14; i++) this.debris.push({ s: g.s0 + Math.random() * (g.s1 - g.s0), t: g.t0 + Math.random() * (g.t1 - g.t0), y: y - 0.5, vy: -Math.random() * 2, vs: (Math.random() - 0.5) * 2, vt: (Math.random() - 0.5) * 2,
      r: new THREE.Euler(Math.random() * 3, Math.random() * 3, Math.random() * 3), w: (Math.random() - 0.5) * 4, sz: 0.4 + Math.random() * 1.4, delay: 0.6 + Math.random() * 1.2, alive: true });
  }
  cableSnap(c, time) {
    const top = this.cableY(c.s);
    this.ropes.push({ c, t0: time });
    this.sparkBurst(c.s, c.a[1], top - 1, 50, 5);
    this.sparkBurst(c.s, c.a[1], this.surface(c.s, c.a[1]) + 0.5, 40, 6);
  }
  update(dt, time) {
    this.t += dt;
    this.sparks.update(dt); this.dust.update(dt); this.spray.update(dt);
    // debris
    let n = 0;
    for (const d of this.debris) {
      if (!d.alive) continue;
      if (d.delay > 0) { d.delay -= dt; } else { d.vy -= 9.8 * dt; d.y += d.vy * dt; d.s += d.vs * dt; d.t += d.vt * dt; d.r.x += d.w * dt; d.r.z += d.w * 0.7 * dt; }
      if (d.y < 0.2) { d.alive = false; for (let i = 0; i < 6; i++) this.spray.emit(d.t, 0.5, -d.s, (Math.random() - 0.5) * 4, 4 + Math.random() * 5, (Math.random() - 0.5) * 4, 1.6, 1.0, 5, [0.75, 0.8, 0.86, 0.7], 1.0, 6); continue; }
      if (n < this.debrisMesh.instanceMatrix.count) { this._q.setFromEuler(d.r); this._m.compose(this._v.set(d.t, d.y, -d.s), this._q, this._s.set(d.sz, d.sz * 0.5, d.sz)); this.debrisMesh.setMatrixAt(n++, this._m); }
    }
    this.debrisMesh.count = n; this.debrisMesh.instanceMatrix.needsUpdate = true;
    this.debris = this.debris.filter((d) => d.alive);
    // ropes
    let k = 0;
    for (const r of this.ropes) {
      const c = r.c; const age = time - r.t0; const top = this.cableY(c.s);
      const a = new THREE.Vector3(c.a[1], this.surface(c.a[0], c.a[1]) + 0.15, -c.a[0]);
      const b0 = new THREE.Vector3(c.b[1], this.surface(c.b[0], c.b[1]) + 0.15, -c.b[0]);
      // the free end whips down from vertical, overshoots and settles on the deck
      const ph = Math.min(1, Math.max(0, age / 0.7)); const bounce = Math.exp(-age * 3) * Math.sin(age * 14) * 0.12;
      const ang = (1 - ph * ph) * Math.PI / 2 + (ph >= 1 ? bounce : 0);
      const dir = b0.clone().sub(a); const len = dir.length(); dir.y = 0; dir.normalize();
      const b = a.clone().add(dir.multiplyScalar(len * Math.cos(ang))).add(new THREE.Vector3(0, len * Math.sin(ang), 0));
      const topP = new THREE.Vector3(c.a[1] * 1.09, top - 0.4, -c.a[0]);
      const seg = (p, q) => { const d = q.clone().sub(p); const L = d.length(); this._q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); this._m.compose(p.clone().add(q).multiplyScalar(0.5), this._q, this._s.set(1, L, 1)); this.ropeMesh.setMatrixAt(k++, this._m); };
      const mid = topP.clone().lerp(a, 0.5); mid.x += Math.sin(time * 3 + c.s) * 0.8 * Math.exp(-age * 0.4); // the upper part sways
      seg(topP, mid); seg(mid, a); seg(a, b);
    }
    this.ropeMesh.count = k; this.ropeMesh.instanceMatrix.needsUpdate = true;
  }
  updateSnow(cam, dt, wind) {
    const p = this.snow.geometry.attributes.position; const R = 38, H = 26;
    const cx = cam.position.x, cy = cam.position.y, cz = cam.position.z, t = this.t;
    for (let i = 0; i < this.snowN; i++) {
      const a = this.snowSeed[i * 3], b = this.snowSeed[i * 3 + 1], c = this.snowSeed[i * 3 + 2];
      let x = a * 2 * R + wind[0] * t * (0.6 + c * 0.6) + Math.sin(t * (0.8 + c) + a * 30) * 0.6;
      let y = -(t * (0.9 + c * 0.8)) + b * H;
      let z = c * 2 * R + wind[1] * t * (0.6 + a * 0.6) + Math.cos(t * (0.7 + b) + c * 20) * 0.6;
      x = ((x - cx) % (2 * R) + 3 * R) % (2 * R) - R + cx; y = ((y - cy) % H + 1.5 * H) % H - H / 2 + cy; z = ((z - cz) % (2 * R) + 3 * R) % (2 * R) - R + cz;
      p.setXYZ(i, x, y, z);
    }
    p.needsUpdate = true;
  }
  reset() { for (const P of [this.sparks, this.dust, this.spray]) P.life.fill(0); this.debris = []; this.ropes = []; }
}
