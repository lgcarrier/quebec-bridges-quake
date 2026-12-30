// Particle effects: sparks, dust and spray puffs, falling debris, snapped hanger ropes, snow flurries.
import { hangerTip } from '../sim/failure.js';
import { DECK_HALF, deckBaseY, quakeIntensity } from '../sim/constants.js';
import { moveCablePoint } from './deckShader.js';
import { vehicleSpray } from './trainFx.js';
import { DeckBurst } from './shards.js';
import { snowfall, winterShafts } from './winterAir.js';
import { breakEdges } from './breaks.js';
import * as THREE from 'three';
import { gpu } from './backend.js';

const up = new THREE.Vector3(0,1,0);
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
    this.points = gpu ? gpu.particleQuads(g, this.uni.uPx, additive, soft)
      : new THREE.Points(g, new THREE.ShaderMaterial({
        uniforms: this.uni, vertexShader: ptsVS, fragmentShader: ptsFS(soft), transparent: true, depthWrite: false,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      }));
    this.points.frustumCulled = false; this.points.renderOrder = additive ? 20 : 10;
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
    const g = this.points.geometry; (g.attributes.centerPosition ?? g.attributes.position).needsUpdate = true; g.attributes.aSize.needsUpdate = true; g.attributes.aCol.needsUpdate = true;
  }
}

export class FX {
  constructor(deckGroup, scene, opts) {
    this.edges = breakEdges(deckGroup, opts.route); this.deck = deckGroup; this.scene = scene; this.surface = opts.surface; this.cableY = opts.cableY;
    this.sparks = new Pool(900, true, false); this.dust = new Pool(500, false, true); this.spray = vehicleSpray(deckGroup);
    deckGroup.add(this.sparks.points, this.dust.points);
    this.bursts = new DeckBurst(deckGroup);
    // ropes: snapped hangers (2 segments each)
    this.ropes = []; this.ropeMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.085, 0.085, 1, 10), new THREE.MeshStandardMaterial({ color: 0x5a5347, metalness: 0.7, roughness: 0.4 }), 180);
    this.ropeMesh.count = 0; this.ropeMesh.frustumCulled = false; this.ropeMesh.castShadow = true; deckGroup.add(this.ropeMesh);
    winterShafts(deckGroup,opts.route);
    // Both bridges share one volume around the active camera.
    if (opts.route === 'pl') this.updateSnow = snowfall(scene);
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._v = new THREE.Vector3(); this._s = new THREE.Vector3(); this._e = new THREE.Euler();
  }
  setPx(px) { this.sparks.uni.uPx.value = this.dust.uni.uPx.value = px; }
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
  cracks(g) {
    for (let t = g.t0 + .6; t < g.t1; t += .95) {
      this.dustPuff(g.s0, t, this.surface(g.s0, t) - .45, 3, .45, [.42,.37,.33,.48]);
    }
  }
  gapOpen(g, time) {
    this.edges.open(g);
    const sm = (g.s0 + g.s1) / 2, tm = (g.t0 + g.t1) / 2; const y = this.surface(sm, tm);
    this.sparkBurst(g.s0, tm, y, 54, 9);
    this.sparkBurst(g.s1, tm, y, 41, 7);
  }
  cableSnap(c, time) {
    const x = c.side * DECK_HALF, quake = quakeIntensity(time);
    const top = moveCablePoint(this._v.set(x, this.cableY(c.s) - .83, -c.s), time, quake);
    this.ropes.push({ c, t0: time });
    this.sparkBurst(-top.z, top.x, top.y, 50, 5);
    const foot = moveCablePoint(this._v.set(x, deckBaseY(c.s) + .42, -c.s), time, quake);
    this.sparkBurst(-foot.z, foot.x, foot.y, 40, 6);
  }
  update(dt, time, S) {
    this.sparks.update(dt); this.dust.update(dt); this.spray.update(time);
    this.edges.update(S);
    this.bursts.update(S, time);
    // Update also runs between rendered frames while seeking a replay.
    // Use simulation time here, not the previous frame's shader uniforms.
    const quake = this.ropes.length ? quakeIntensity(time, S.limitAt) : 0;
    let k = 0;
    for (const r of this.ropes) {
      const c = r.c, age = time - r.t0, x = c.side * DECK_HALF;
      if (age < 0) continue;
      const offset = Math.sign(c.skew) * .35, foot = c.s + offset, head = c.s - offset;
      const tip = hangerTip(c, time);
      const a = moveCablePoint(new THREE.Vector3(x, deckBaseY(foot) + .26, -foot), time, quake);
      const topP = moveCablePoint(new THREE.Vector3(x, this.cableY(head) - .58, -head), time, quake);
      const segment = (p, q) => {
        this._v.subVectors(q, p);
        const length = this._v.length();
        this._q.setFromUnitVectors(up, this._v.normalize());
        this._m.compose(this._v.addVectors(p, q).multiplyScalar(.5), this._q, this._s.set(1, length, 1));
        this.ropeMesh.setMatrixAt(k++, this._m);
      };
      // The upper strand stays attached to the main cable. Its tail recoils
      // clear of the roadway while the short lower end slaps the shoulder.
      let prev = topP;
      const recoil = 1 - Math.exp(-age * 7);
      for (let j = 1; j <= 9; ++j) {
        const u = j / 9;
        const p = topP.clone().lerp(a, u);
        p.y += u * Math.min((topP.y-a.y)*.85, c.len + Math.sin(age*8)*Math.exp(-age)*.5);
        const clear = THREE.MathUtils.smoothstep(p.y-a.y,1.12,1.6);
        p.x += c.side * u * Math.sin(age * 5.2 - u * 3.2) * Math.min(1.7,c.len*.7) * recoil * clear * Math.exp(-age * .5);
        p.z += 2 * offset * u + Math.sin(age*4.5-u*5) * u * 1.5 * recoil * Math.exp(-age*.45);
        segment(prev,p); prev=p;
      }
      // Route the lower end over the parapet from the other socket. Keep
      // the deck-space contact tip shared with the collision simulation.
      prev = a;
      for (let j = 1; j <= 7; ++j) {
        const u = j / 7, down = Math.max(0, (j-4)/3);
        const s = THREE.MathUtils.lerp(foot,tip.s,u) - Math.sin(u*Math.PI)*(.23 + .23*Math.exp(-age*2)*Math.sin(age*10));
        const reach = Math.abs(tip.t), inner = Math.max(13.02,reach);
        const t = j<4 ? DECK_HALF - .83*((j-1)/2)**2 : THREE.MathUtils.lerp(inner,reach,down);
        const end = Math.max(.095 + tip.lift, 1.68 * THREE.MathUtils.smoothstep(reach,13.02,13.25));
        const apex = Math.max(1.68,end);
        const y = j<4 ? THREE.MathUtils.lerp(.26,apex,1-(1-j/3)**3) : THREE.MathUtils.lerp(apex,end,Math.sin(down*Math.PI/2));
        const p = moveCablePoint(new THREE.Vector3(c.side*t,deckBaseY(s)+y,-s), time, quake);
        segment(prev,p); prev=p;
      }
    }
    this.ropeMesh.count = k; this.ropeMesh.instanceMatrix.needsUpdate = true;
  }
  reset() { for (const P of [this.sparks, this.dust]) P.life.fill(0); this.spray.reset(); this.bursts.reset(); this.ropes = []; this.ropeMesh.count = 0; this.edges.reset(); }
}
