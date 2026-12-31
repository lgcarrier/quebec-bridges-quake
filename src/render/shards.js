import { narrowRoad } from '../sim/regions.js';
// Absolute-age debris fields stay attached to the same break on retry, seek,
// slow hardware and the second bridge. Only S.shards can strike the windshield.
import * as THREE from 'three';
import { gpu } from './backend.js';
import { fragmentRandom } from '../sim/shards.js';
import { G, quakeIntensity, roadDisp, roadHeight } from '../sim/constants.js';

const MAX_CLOUDS = 360, MAX_STONES = 600;
const clamp = x => Math.max(0, Math.min(1, x));
const smooth = x => clamp(x) ** 2 * (3 - 2 * clamp(x));

// Wind carries the fine fraction towards +t. The response is a function
// of position and event time, so a seek sees the same plume as a live run.
const crosswind = 1.05;
export function windshieldDust(S) {
  const { car, time } = S;
  let peak = 0;
  for (const g of S.gaps) {
    if (g.open < 0 || car.s < g.s0 - 8 || car.s > g.s1 + 6) continue;
    const age = time - g.open;
    const x = car.t - crosswind * age;
    const side = Math.max(g.t0 - x, x - g.t1, 0);
    const near = smooth((car.s - g.s0 + 8) / 7) * smooth((g.s1 + 6 - car.s) / 7);
    const dust = near * smooth(1 - side / 5) * smooth(age * 3) * smooth(1 - age / 6);
    if (g.spall == null) { peak = Math.max(peak, dust); continue; }
    const t = time - g.spall;
    const lip = g.t1 + g.t0 > 13.8 ? g.t0 : g.t1;
    const spray = smooth(1 - Math.abs(car.s - g.s0 + 5) / 12) *
      smooth(1 - Math.abs(car.t - lip - t * crosswind) / 7);
    peak = Math.max(peak, dust, spray * smooth(t * 4) * smooth((2.6 - t) / 1.7));
  }
  return peak;
}

let sheet;
function turbulence() {
  if (sheet) return sheet;
  // Baked curl and density. Reuse one noise tile across all dust layers to
  // avoid evaluating fractal noise over hundreds of transparent fragments.
  const size = 256, pixels = new Uint8Array(size * size * 4);
  const rand = fragmentRandom(2287);
  const lattice = Float32Array.from({length: 256 * 256}, () => rand());
  function noise(x, y) {
    const ix = Math.floor(x), iy = Math.floor(y);
    const i = (ix & 255) + (iy & 255) * 256;
    const tx = smooth(x - ix), ty = smooth(y - iy);
    const a = lattice[i] * (1 - tx) + tx * lattice[(i + 1) & 65535];
    const b = lattice[(i + 256) & 65535] * (1 - tx) + tx * lattice[(i + 257) & 65535];
    return a + (b - a) * ty;
  }
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size;
    let f = 4, weight = .43, n = 0;
    const ax = noise(u * 3 + 7, v * 3), ay = noise(u * 4, v * 4 + 34);
    for (let j = 0; j < 6; j++, f *= 2.12, weight *= .62) {
      n += weight * noise((u + ax * .114) * f, (v + ay * .13) * f);
    }
    pixels[i++] = clamp(n) * 255;
    pixels[i++] = ax * 255; pixels[i++] = ay * 255;
    pixels[i++] = 255;
  }
  sheet = new THREE.DataTexture(pixels, size, size);
  sheet.minFilter = THREE.LinearMipmapLinearFilter;
  sheet.magFilter = THREE.LinearFilter;
  sheet.generateMipmaps = true; sheet.needsUpdate = true;
  return sheet;
}

function plumeMesh(parent) {
  const geometry = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1));
  geometry.setAttribute('origin', new THREE.InstancedBufferAttribute(new Float32Array(MAX_CLOUDS * 4), 4).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('phase', new THREE.InstancedBufferAttribute(new Float32Array(MAX_CLOUDS * 4), 4).setUsage(THREE.DynamicDrawUsage));
  geometry.instanceCount = 0;
  const material = gpu ? gpu.concretePlume(turbulence()) : new THREE.ShaderMaterial({
    uniforms: { noiseTile: {value: turbulence()} },
    transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec4 origin, phase;
      varying vec2 q;
      varying float clearance;
      varying vec4 mixParams;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        vec4 mv=modelViewMatrix*vec4(origin.xyz,1.);
        q=position.xy;
        float c=cos(phase.y),s=sin(phase.y);
        vec2 shift=mat2(c,s,-s,c)*q*origin.w;
        mv.xy+=shift;
        clearance=origin.y+dot(shift,modelViewMatrix[1].xy)+min(phase.w,0.);
        gl_Position=projectionMatrix*mv;
        // Soft clearance from the eye so a cloud never blanks the view.
        float mask=smoothstep(1.4,5.+origin.w*.54,-mv.z);
        float lit=.46+.71*dot(mat2(c,s,-s,c)*q,vec2(-1.,.6));
        mixParams=vec4(phase.x*mask,phase.z,max(phase.w,0.),lit);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D noiseTile;
      varying vec2 q;
      varying float clearance;
      varying vec4 mixParams;
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        float dist=dot(q,q);
        vec2 curl=texture2D(noiseTile,q+.5).gb-.5;
        float scale=.81+.11*sin(mixParams.y*1.3);
        vec2 uv=.5+q*scale+curl*.26;
        float field=texture2D(noiseTile,uv).r;
        // The noise tile supplies both density and a short, oriented
        // extinction sample. Darken the lee of lobes, leave thin rims lit.
        float shadow=texture2D(noiseTile,uv+vec2(-.052,.029)).r;
        float density=smoothstep(.21,.92,field+.24-2.8*dist)*(1.-smoothstep(.14,.25,dist));
        float light=clamp(mixParams.w+.91*(field-shadow)+.26*dist,0.,1.);
        vec3 dust=mix(vec3(.052,.055,.062),vec3(.84,.62,.43),light*light);
        density*=smoothstep(0.,.73,abs(clearance));
        vec3 mist=mix(vec3(.27,.34,.43),vec3(1.64,1.37,1.2),light);
        gl_FragColor=vec4(mix(dust,mist,mixParams.z),density*mixParams.x);
      }`,
  });
  const cloud = new THREE.Mesh(geometry, material);
  cloud.name = 'Concrete dust and impact mist';
  cloud.frustumCulled = false;
  cloud.renderOrder = 9;
  parent.add(cloud);
  return geometry;
}

function rubbleMesh(parent) {
  const geo = new THREE.IcosahedronGeometry(1, 0);
  const p = geo.attributes.position;
  for (let k = 0; k < p.count; k++) {
    const x = p.getX(k), y = p.getY(k), z = p.getZ(k);
    const a = .9 + .25 * Math.sin(x * 13 + y * 24 - z * 35);
    p.setXYZ(k, a * x, a * y, a * z);
  }
  geo.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({roughness: .96, flatShading: true});
  const rocks = new THREE.InstancedMesh(geo, m, MAX_STONES);
  rocks.count = 0; rocks.frustumCulled = false; rocks.castShadow = rocks.receiveShadow = true;
  rocks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const rand = fragmentRandom(645), color = new THREE.Color();
  for (let i = 0; i < MAX_STONES; i++) {
    const c = .055 + .275 * rand() ** 2;
    rocks.setColorAt(i, color.setRGB(c, c * .91, c * .83));
  }
  rocks.name = 'Concrete ejecta';
  parent.add(rocks);
  return rocks;
}

export class DeckBurst {
  constructor(parent) {
    this.cloud = plumeMesh(parent);
    this.rocks = rubbleMesh(parent);
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.angles = new THREE.Euler();
    this.p = new THREE.Vector3(); this.sz = new THREE.Vector3();
    this.d = {}; this.currentDeck = {};
  }
  fog(s,t,y,d,alpha,angle,age,water = 0) {
    if (this.cloud.instanceCount >= MAX_CLOUDS || alpha < .006) return;
    const i = this.cloud.instanceCount++;
    this.cloud.attributes.origin.setXYZW(i, t, y, -s, d);
    // Negative values encode the deck height for the soft intersection.
    // Spray above water uses the river level (0 m) and positive mist tint.
    this.cloud.attributes.phase.setXYZW(i, alpha, angle, age, water || -this.sourceHeight);
  }
  rock(s,t,y,rx,ry,rz,r) {
    if (this.rocks.count >= MAX_STONES || y < -.5) return;
    this.q.setFromEuler(this.angles.set(rx,ry,rz));
    this.m.compose(this.p.set(t,y,-s), this.q, this.sz.set(r, r*.55, r*.85));
    this.rocks.setMatrixAt(this.rocks.count++,this.m);
  }
  // The plume follows the leading edge of each successive row of slabs.
  burst(s0, t0, length, width, born, seed, rear, corner = false) {
    const age = this.time - born;
    if (age < 0 || age > (corner ? 3.25 : rear ? 6.25 : 9.5)) return;
    const rnd = fragmentRandom(seed * 104729 + 5041);
    const sMid = s0 + length * .5, tMid = t0 + width * .5;
    const q = quakeIntensity(born, this.limitAt);
    const d = roadDisp(this.route,sMid,tMid,born,q,this.d);
    const y0 = roadHeight(this.route, sMid) + d.dy;
    // The burst keeps its launch height. The soft intersection follows
    // the deck as it continues moving beneath the airborne plume.
    this.sourceHeight = roadHeight(this.route,sMid) +
      roadDisp(this.route,sMid,tMid,this.time,this.intensity,this.currentDeck).dy;
    const size = corner ? .48 : 1;
    const drift = corner ? -3.4 : .48;
    const count = corner ? 12 : rear ? 26 : 46;
    const lifetime = corner ? 2.25 : rear ? 4.45 : 6.15;
    for (let i = 0; i < count; i++) {
      const along = rnd(), across = rnd();
      const a = age - along * (rear ? 1.1 : length * .055) - rnd() * .31;
      const life = lifetime * (.62 + rnd() * .5);
      const start = rnd() * 6.28, spin = rnd() * 1.55 - .775;
      const spread = rnd() * 2.31 + 1, up = rnd() * 4.45 + .75;
      const density = .32 + rnd() * .29;
      const low = i % 4 === 0;
      if (a <= 0 || a > life) continue;
      const k = a / life, lift = (1 - Math.exp(-a * 1.15)) * size;
      const diameter = size * (.63 + lift * (3.1 + spread) + k * 6.2);
      const opacity = smooth(a * 9) * (1 - smooth(k)) * density * (low || rear ? 1.17 : .87);
      const eddy = Math.sin(a * 1.73 + start) * lift;
      this.fog(s0 + along * length + (along - .5) * spread * lift + drift * a,
        t0 + across * width + (across - .5) * spread * lift + crosswind*a + d.dl + eddy*.49,
        y0 - .26 + (low ? -up * lift - a : lift * up + .51 * a + eddy*.28),
        diameter, opacity, start + spin * lift, a + start);
    }
    if (corner) {
      // A few sheared pieces leap above the much finer glass-striking
      // fragments. These chunks land back inside the opening.
      for (let i=0; i<8; ++i) {
        const a=age-rnd()*.27;
        const v=6.8+4.9*rnd(), spin=rnd()*7;
        const x=t0+rnd()*width, size=.13+.22*rnd(), speed=1.1+2.6*rnd();
        if(a>0) this.rock(s0+speed*a,x+d.dl,y0+a*(v-.5*G*a),spin*a,spin,2.1*a,size);
      }
      return;
    }
    for (let i = 0; i < (rear ? 37 : 65); i++) {
      const along = rnd(), across = rnd();
      const a = age - along * (rear ? 1.1 : length * .055) - rnd() * .5;
      const size = .065 + .9 * rnd() ** 3;
      const vs = (rnd() - .5) * 3.2, vt = (rnd() - .5) * 3.8;
      const vy = i%6===0 ? 7.3+rnd()*6 : rnd() * 4.9 - 3.4;
      const spin = (rnd() - .5) * 10, roll = rnd() * 6.28;
      if (a < 0) continue;
      const x = t0 + width * across + d.dl, s = s0 + length * along;
      const depth = y0 - .45 + a * (vy - .5 * G * a);
      if (depth > -.5) {
        this.rock(s + a * vs, x + a * vt, depth, roll + a * spin, a * 1.4, roll - a * spin * .5, size);
      } else if (i % 3 === 0) {
        const impact = (vy + Math.sqrt(vy * vy + 2 * G * (y0 - .45))) / G;
        const t = a - impact;
        if (t > 0 && t < 2) this.fog(s + impact * vs, x + impact * vt,
          .15 + Math.min(3.4, t * 9) * size, 1.4 + 3.8 * size + t * 2.1,
          smooth(t * 11) * (1 - t * .5) * .88, roll + t * .5, t, 1);
      }
    }
  }
  update(S, time) {
    this.reset();
    if (!S) return;
    this.time = time; this.route = S.route; this.limitAt = S.limitAt;
    const I = this.intensity = quakeIntensity(time, S.limitAt);
    if (S.shards) for (const p of S.shards) {
      const age = time - p.born; if (age < 0) continue;
      const offset = roadDisp(S.route, p.s, p.t, time, I, this.d).dl;
      this.rock(p.s,p.t + offset,p.y,age*p.spin,p.id,age*p.spin*.62,p.radius);
    }
    for (const g of S.gaps) {
      if (g.open < 0) continue;
      this.burst(g.s0,g.t0,g.s1-g.s0,g.t1-g.t0,g.open,g.id,false);
      if (g.spall != null) {
        const t = g.t1 + g.t0 > 13.8 ? g.t0 : g.t1 - 2.4;
        this.burst(g.s0,t,1.1,2.4,g.spall,150 + g.id,false,true);
      }
    }
    const r = S.rear;
    if (r && r.front >= r.start) {
      const x = narrowRoad(S.route) ? .6 : -12.9;
      const end = Math.min(r.end, r.front);
      for (let s = r.start + 12 * Math.max(0,Math.floor((r.front - r.start - 6.25 * r.speed) / 12)); s < end; s += 12) {
        this.burst(s,x,12,13 - x,time - (r.front - s) / r.speed,s,true);
      }
    }
    if (this.rocks.count) this.rocks.instanceMatrix.needsUpdate = true;
    if (this.cloud.instanceCount) {
      this.cloud.attributes.origin.needsUpdate = this.cloud.attributes.phase.needsUpdate = true;
    }
  }
  reset() {
    this.cloud.instanceCount = 0; this.rocks.count = 0;
  }
}
