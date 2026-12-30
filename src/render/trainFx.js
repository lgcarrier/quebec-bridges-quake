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

export function trainEffects(group, consist, impacts, debris) {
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

  // Short, separate fans of spray for the stringers and slabs that precede
  // the rolling stock. Wind and current run towards local +X.
  for (const {x,z,time} of debris) {
    mist.push([x,.08,z,time,1.35,0,0,0,2.1,1,16,-1,.75,.85,.92,.78]);
    for(let i=0;i<24;i++) {
      const a=rnd()*2*Math.PI,v=.34+2.4*rnd(),h=1.4+6.3*rnd(),k=.36+.64*rnd();
      const jet=i>8;
      mist.push([x+spread(.38),.14,z+spread(.53),time+spread(.08),
        1.05+Math.cos(a)*v,h,Math.sin(a)*v,9.81,.12+2*h/9.81,
        jet ? .069 : .28,jet ? .047 : .19,jet ? 4.8 : 3.4,k*.88,k,k*1.18,jet ? .91 : .64]);
    }
    mist.push([x,.28,z,time,1.35,.67,0,1.31,1.3,1.15,1.88,0,.46,.59,.73,.5]);
  }
  for (const {time,t:x,s,trail,engine} of impacts) {
    const energy = engine ? 1.17 : .93;
    // The first corner forces a fast skirt outwards before the rest of the
    // vehicle enters. The skirt breaks into fine, short-lived droplets.
    for (let i=0;i<(engine?315:175);i++) {
      const a=i*2.399963, vx=Math.cos(a), vz=Math.sin(a);
      const h=(4.3+12.8*rnd())*energy,v=(3.4+8.7*rnd())*energy;
      const k=.32+.73*rnd();
      mist.push([x+vx*1.36,.34,-s+vz*1.28,time+rnd()*.078,
        .52+vx*v,h,1.47+vz*v,9.81,.49+.38*rnd(),.22+.34*rnd(),-.13,2.7+2.8*rnd(),
        k*.84,k,k*1.13,.77]);
    }
    // A jet's droplets share an origin, direction and release time, then
    // diverge in flight. More energy goes towards the sides of the consist.
    for (let i=0;i<(engine?79:58);i++) {
      const p=trail[Math.floor(rnd()*trail.length)], a=i*2.399963;
      const vx=Math.cos(a),vz=Math.sin(a);
      const v=(2.6+8*rnd())*energy, h=(5.2+13.8*rnd())*energy;
      const start = p.time+rnd()*.05;
      for (let j=0;j<18;j++) {
        const thin = j>6;
        const d=thin ? .039+.125*rnd() : .18+.33*rnd();
        const shape=thin ? 2+3*rnd() : 2.2+3.4*rnd();
        const speed=(.35+.75*rnd())*h;
        const k=.26+.73*speed/h+.29*rnd();
        mist.push([p.x+vx*1.25+spread(.43),.26,p.z+vz*1.36+spread(.55), start+rnd()*.09,
          .86+vx*v+spread(.79),speed,1.04+vz*v*.82+spread(.88),9.81,
          thin ? 2*speed/9.81+.08 : .7+.8*rnd(),d,thin ? -.007 : .08,shape,
          k*.92,k*1.02,k*1.12,thin ? .97 : .77]);
      }
    }
    // Heavy, cooler base at the waterline, followed by a more transparent
    // wind-borne mist. Vary exposure by height, avoid a solid white cloud.
    for (const p of trail) {
      for (let i=0;i<8;i++) {
        const a=i*2.399963+rnd(),v=1.6+5.2*rnd();
        const h=(.9+rnd()*9.2)*energy;
        const k=.22+.38*rnd()+.24*h/10;
        mist.push([p.x+Math.cos(a)*1.25,.42,p.z+Math.sin(a)*1.63,p.time+rnd()*.23,
          1.25+Math.cos(a)*v,h,Math.sin(a)*v,9.81,2*h/9.81+.17,
          1.04+.95*rnd(),.68+1.95*rnd(),0,k*.88,k*1.01,k*1.14,.59]);
      }
      const k=.36+.57*rnd();
      mist.push([p.x+spread(1.85),.65,p.z+spread(2.11),p.time+.18+rnd()*.42,
        2.4+spread(1.5),2.1+2.65*rnd(),spread(1.53),1.6,3+rnd()*2,
        .51,5.32+4.17*rnd(),0,k,k*1.03,k*1.12,.18]);
    }
    // Fine, longer-lived foam trails advect downstream after the jet falls.
    for (let r=0;r<6;r++) {
      const p=trail[Math.floor(rnd()*trail.length)];
      mist.push([p.x,.12,p.z,p.time+rnd()*.38,1.35,0,0,0,
        5.5+1.9*rnd(),2.2+2.6*rnd(),30+26*rnd(),-1,.76,.88,1,.31]);
    }
    for (let i=0;i<66;i++) {
      const a=rnd()*2*Math.PI,v=2.1+4.2*rnd();
      mist.push([x+spread(1.7),.18,-s+spread(2),time+.32+rnd()*1.04,
        1.35+v*Math.cos(a),.15,.72*v*Math.sin(a),.12,1.9+rnd()*1.54,
        .28+1.14*rnd(),1.76+1.43*rnd(),0,.49,.67,.78,.39]);
    }
  }
  const spray = emitter(group, mist, false), glow = emitter(group, sparks, true);
  return time => { spray(time); glow(time); };
}
