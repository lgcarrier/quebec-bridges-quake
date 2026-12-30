// Absolute-time particles allow inspection of any frame and a clean restart.
// Billboards carry one of three responses: mist, hot filings and foamy rings.
import * as THREE from 'three';
import { gpu } from './backend.js';

function plumeSheet() {
  // Tileable irregular density for vapour and the crumbling edges of each plume.
  const sz = 256, texels = new Uint8Array(sz * sz);
  let state = 6142;
  const random = () => ((state = Math.imul(1664525, state) + 1013904223 >>> 0) / 4294967296);
  for (let n = 4; n <= 128; n *= 2) {
    const cells = Array.from({ length: n * n }, random);
    const mix = (a, b, t) => a + (b - a) * t * t * (3 - 2 * t);
    for (let y = 0; y < sz; y++) for (let x = 0; x < sz; x++) {
      const u = x * n / sz, v = y * n / sz, i = Math.floor(u), j = Math.floor(v);
      const row = k => mix(cells[k * n + i], cells[k * n + (i + 1) % n], u - i);
      texels[y * sz + x] += 165 * mix(row(j), row((j + 1) % n), v - j) / Math.sqrt(n);
    }
  }
  const t = new THREE.DataTexture(texels, sz, sz, THREE.RedFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

let sheet;
function emitter(group, data, additive, start = 33, end = 56) {
  const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1));
  const attr = (name, n, k) => {
    const values = new Float32Array(data.length * n);
    for (let i = 0; i < data.length; ++i) {
      for (let j = 0; j < n; ++j) values[i * n + j] = data[i][k + j];
    }
    g.setAttribute(name, new THREE.InstancedBufferAttribute(values, n));
  };
  attr('place', 4, 0); attr('motion', 4, 4); attr('life', 4, 8); attr('tint', 4, 12);
  g.instanceCount = data.length;
  const density = additive ? null : (sheet ??= plumeSheet());
  const material = gpu ? gpu.sprayMaterial(additive, density) : new THREE.ShaderMaterial({
    uniforms: { clock: { value: 0 }, density: { value: density } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec4 place, motion, life, tint;
      uniform float clock;
      varying vec4 colour; varying vec3 q;
      void main() {
        float age = clock - place.w;
        float k = age / life.x;
        if(k <= 0. || k >= 1.) { gl_Position = vec4(2.,2.,2.,1.); return; }
        vec3 p = place.xyz + motion.xyz * age;
        p.y -= .5 * motion.w * age * age;
        float d = life.y + life.z * k;
        if(p.y < -.6) { gl_Position = vec4(2.,2.,2.,1.); return; }
        vec4 mv = modelViewMatrix * vec4(p,1.);
        vec2 rel = position.xy;
        if(life.w < 0.) {
          mv += modelViewMatrix * vec4(rel.x*d, 0., rel.y*d, 0.);
        } else if (life.w > 0.) {
          vec2 vel = (modelViewMatrix * vec4(motion.xyz - vec3(0.,age*motion.w,0.),0.)).xy;
          vec2 u = normalize(vel + .0001);
          mv.xy += d * (rel.x * u * life.w + rel.y * vec2(-u.y,u.x));
        } else {
          float a = place.x * 31.9 + place.z * 4. + k * 2.;
          mv.xy += mat2(cos(a),sin(a),-sin(a),cos(a)) * (rel * d);
        }
        colour = vec4(tint.rgb,tint.a * smoothstep(0.,.069,k) * (1. - smoothstep(.28,1.,k)));
        q = vec3(2. * rel,life.w);
        gl_Position = projectionMatrix * mv;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec4 colour; varying vec3 q;
      uniform sampler2D density;
      void main() {
        #include <logdepthbuf_fragment>
        float r = dot(q.xy,q.xy);
        if(r > 1.) discard;
        float w = 1. - r;
        ${additive ? '' : `
          float n = texture2D(density, .47 * q.xy + .5).r;
          float grit = texture2D(density, 2.61 * q.xy + .5).r;
          if(q.z<0.) {
            float edge = r + .3 * (n-.5) + .23 * (grit-.5);
            w = smoothstep(.45,.91,edge) * (1.-smoothstep(.77,1.,edge)) * smoothstep(.35,.81,grit);
          }
          else if(q.z==0.) w = smoothstep(.13,.66,w * (n + n*n + .38 * grit)) * pow(w,.82);
          else w *= smoothstep(.09,.76,n*grit*2.);
        `}
        gl_FragColor = vec4(colour.rgb,w * colour.a);
      }`,
  });
  const obj = new THREE.Mesh(g, material);
  // The first splash and train plume share a density texture. Upload it
  // with both blending modes during the offscreen driver pass.
  obj.userData.warmPlume = true;
  obj.frustumCulled = false; obj.renderOrder = additive ? 26 : 16;
  group.add(obj);
  return time => {
    obj.visible = time > start && time < end;
    material.uniforms.clock.value = time;
  };
}

// Local, replayable jets for cars. Keep a slot for the driver even if
// several vehicles hit the same patch of river in one frame.
export function vehicleSpray(group) {
  const data = [];
  let seed = 1807;
  const rand = () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
  for (let i = 0; i < 3; i++) {
    data.push([0,.085,0,i*.14, .45,0,.13,0, 3.6,i+2,26,-1, .78,.86,1,.81]);
  }
  for (let i = 0; i < 332; i++) {
    const a = i * 2.399963, x = Math.cos(a), z = Math.sin(a);
    const jet = i >= 88;
    const v = .7 + rand() * 4.7, h = jet ? 4 + 11*rand() : 2 + 5*rand();
    const grey = .42 + rand() * (jet ? 1.17 : .45);
    data.push([x*.89,.17,z*1.28,rand()*.25, v*x,h,v*z,9.81,
      2*h/9.81+.08, jet ? .05+.16*rand() : .58+rand(), jet ? .059 : 2.9, jet ? 3+rand()*7 : 0,
      grey,grey*1.08,grey*1.21,jet ? .94 : .62]);
  }
  const slots = Array.from({length: 5}, () => {
    const root = new THREE.Group();
    root.visible = false;
    group.add(root);
    return {root, animate:emitter(root, data, false, 0, 4), born:-10};
  });
  let next = 0;
  return {
    hit(e) {
      const slot = slots[e.player ? 4 : next++ % 4];
      slot.root.position.set(e.t,0,-e.s);
      slot.born = e.time;
    },
    update(time) {
      for (const {root,animate,born} of slots) {
        const age = time-born;
        root.visible = age>=0 && age<4;
        if (root.visible) animate(age);
      }
    },
    reset() {
      next = 0;
      for (const slot of slots) { slot.root.visible = false; slot.born = -10; }
    },
  };
}

export function trainEffects(group, consist, impacts) {
  let seed = 1372039;
  const rnd = () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
  const spread = val => val * (2 * rnd() - 1);
  const mist = [], sparks = [];
  for (const car of consist) {
    if (!isFinite(car.release)) continue;
    const { release, z } = car;
    for (let i = 0; i < 136; ++i) {
      const d = .32 * rnd(), s = .032 + rnd() * .09;
      sparks.push([-7.6 + spread(1.4), 48.4, z + 4 + spread(4), release - .36 + d,
        spread(9), spread(4) + 3, 6 + spread(16), 12, .46 + rnd() * .88, s, -s * .62, 5 + rnd() * 4,
        16, 1.9 + rnd() * 4.4, .23, .95]);
    }
    for (let i = 0; i < 24; ++i) {
      const shade = .12 + .24 * rnd();
      mist.push([-7.6 + spread(3), 48 + spread(1), z + 3 + spread(8), release - .38 + rnd() * .8,
        .48 + spread(.8), 1.1 + rnd() * 2, spread(2), -.13, 2.3 + rnd() * 2.8,
        .72 + rnd() * .8, 5 + rnd() * 6, 0, shade, shade * .81, shade * .65, .55]);
    }
  }
  for (let i = 0; i < 96; ++i) {
    const start = 33 + rnd() * 2.96, grey = .075 + .1 * rnd();
    mist.push([-7.6 + spread(.25), 53.34, 13 * start - 429.1, start,
      .92 + spread(.34), 2.08 + rnd(), -1.6 + spread(1.26), .18,
      3 + rnd() * 3.5, .61, 5 + rnd() * 5, 0, grey, grey * .92, grey * .83, .34]);
  }
  for (const splash of impacts) {
    const { time, t: x, s } = splash;
    for (let r = 0; r < 3; r++) mist.push([x, .13, -s, time + r * .24,
      .72, 0, .16, 0, 6 + r * .5, 6, 72 + r * 6, -1, .85, .88, .98, .51]);
    // An opaque base of aerated water, topped by a curtain of fine fast spray.
    for (let i = 0; i < 145; ++i) {
      const a = rnd() * Math.PI * 2, v = rnd() * 7.1;
      const h = 2.5 + rnd() * 9, shade = .41 + .44 * rnd();
      mist.push([x + spread(2), .32, -s + spread(3), time + rnd() * .62,
        Math.cos(a) * v, h, Math.sin(a) * v, 8.2, .9 + h * .17,
        1.48 + rnd(), 3 + rnd() * 3.4, 0,
        shade, shade * 1.07, shade * 1.24, .71]);
    }
    for (let i = 0; i < 250; ++i) {
      const a = rnd() * Math.PI * 2, jet = rnd() > .32, v = 1 + rnd() * (jet ? 7 : 4);
      const h = jet ? 7 + 15 * rnd() : 2 + 7 * rnd();
      const shade = .48 + rnd() * .96, d = .77 + rnd() * 2.2;
      mist.push([x + spread(1.8), .15, -s + spread(3), time + rnd() * .46,
        Math.cos(a) * v, h, Math.sin(a) * v, jet ? 9.81 : 2.8, jet ? h * .224 : 3.8 + rnd() * 2.5,
        jet ? rnd() * .28 : d, jet ? .12 : 9 + rnd() * 6, jet ? 3 + rnd() * 11 : 0,
        shade, shade * 1.04, shade * 1.2, jet ? .97 : .28]);
    }
  }
  const spray = emitter(group, mist, false), glow = emitter(group, sparks, true);
  return time => { spray(time); glow(time); };
}
