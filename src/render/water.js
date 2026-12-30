// St. Lawrence in January: drifting ice floes, dark open leads with a planar reflection.
import * as THREE from 'three';
import { gpu } from './backend.js';
import { FOG_GLSL, fogUniforms, FOG, SUN_DIR } from './atmosphere.js';
import { riverWaves } from './riverWaves.js';
import { riverIce } from './riverIce.js';

export class Water {
  constructor(renderer, opts = {}) {
    this.renderer = renderer;
    this.scale = opts.scale ?? 0.5;
    this.enabled = opts.reflect !== false;
    const Target = gpu ? THREE.RenderTarget : THREE.WebGLRenderTarget;
    this.rt = new Target(4, 4, { type: THREE.HalfFloatType, samples: 0 });
    this.rt.texture.generateMipmaps = false;
    this.cam = new THREE.PerspectiveCamera();
    this.texMat = new THREE.Matrix4();
    // downstream (ENU ~ along bridge normal e = (0.925, 0.38)) -> world (x, -y)
    const flow = new THREE.Vector2(0.925, -0.38).normalize();
    this.uniforms = {
      tReflect: { value: this.rt.texture }, uTexMat: { value: this.texMat }, uTime: { value: 0 }, uFlow: { value: flow },
      uReflOn: { value: this.enabled ? 1 : 0 }, uSkyCol: { value: new THREE.Color(0.26, 0.32, 0.46) }, uHorizon: { value: new THREE.Color(0.55, 0.5, 0.55) },
      uSunCol: { value: new THREE.Color(1.0, 0.55, 0.32) }, uQuake: { value: 0 }, uRipple: { value: new THREE.Vector4(0, 0, -100, 0) },
      fogColor: { value: FOG.color }, ...fogUniforms,
    };
    const mat = gpu ? gpu.riverMaterial(this.uniforms, SUN_DIR) : new THREE.ShaderMaterial({
      uniforms: this.uniforms, fog: false,
      vertexShader: /* glsl */ `
        attribute vec3 riverWave;
        varying vec3 vWP, vView, vWave;
        #include <common>
        #include <logdepthbuf_pars_vertex>
        void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vWP = wp.xyz; vWave = riverWave; vec4 mv = viewMatrix * wp; vView = mv.xyz; gl_Position = projectionMatrix * mv;
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tReflect; uniform mat4 uTexMat; uniform float uTime, uReflOn, uQuake; uniform vec2 uFlow;
        uniform vec3 uSkyCol, uHorizon, uSunCol, fogColor; uniform vec4 uRipple;
        varying vec3 vWP, vView, vWave;
        #include <common>
        #include <logdepthbuf_pars_fragment>
        ${FOG_GLSL}
        // Integer lattice keeps the same floes in the two renderers.
        vec2 riverHash(vec2 p) {
          uvec2 i = uvec2(ivec2(p));
          uint q = (i.x * 0x8da6b343u) ^ (i.y * 0xd8163841u);
          q = (q ^ (q >> 16u)) * 0x7feb352du;
          q ^= q >> 15u;
          return vec2(q & 65535u, q >> 16u) / 65536.;
        }
        vec2 riverNoise(vec2 p) {
          vec2 i = floor(p), f = smoothstep(vec2(0.), vec2(1.), fract(p));
          return mix(mix(riverHash(i), riverHash(i + vec2(1, 0)), f.x),
                     mix(riverHash(i + vec2(0, 1)), riverHash(i + 1.), f.x), f.y);
        }
        // F2-F1 is sufficient for a chipped ice margin and saves a second cell search.
        vec3 voro(vec2 p) {
          vec2 n = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0; vec2 id = vec2(0);
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
            vec2 g = vec2(i, j);
            vec2 r = g + 0.11 + 0.78 * riverHash(n + g) - f;
            float d = dot(r, r);
            if (d < d1) { d2 = d1; d1 = d; id = n + g; } else d2 = min(d2, d);
          }
          return vec3(sqrt(d1), sqrt(d2) - sqrt(d1), riverHash(id + vec2(53., -17.)).x);
        }
        void main() {
          #include <logdepthbuf_fragment>
          vec2 wp = vWP.xz;
          float t = uTime;
          // Metres per pixel, including foreshortening. Filter each scale independently.
          float px = min(20., max(length(dFdx(wp)), length(dFdy(wp))));
          float detail = 1. - smoothstep(.23, 1.25, px);
          float fade = smoothstep(2., 13., px);
          vec2 adv = vec2(dot(wp, uFlow) - t * 1.35, dot(wp, vec2(-uFlow.y, uFlow.x)));
          float cov = .65 * riverNoise(adv * vec2(.009, .025) + vec2(13.1, 20.5)).x
                    + .35 * riverNoise(adv * vec2(.035, .07) + vec2(.6, 5.1)).x;
          vec2 broad = riverNoise(adv * vec2(.11, .21));
          vec2 fine = mix(vec2(.5), riverNoise(adv * vec2(.7, 1.3)), detail);
          float g = .6 * broad.x + .4 * fine.x;
          vec2 drift = adv + vec2(3.1, 1.9) * (broad - .5) + (fine - .5);
          vec3 v1 = voro(drift / vec2(23., 14.));
          vec3 v2 = voro(drift / vec2(6., 4.) + 13.7);
          float edge = v1.y * 7. + .56 * (fine.x - .5);
          float sheet = smoothstep(.54, .59 + .021 * px, cov + .31 * (v1.z - .5) + .17 * (g - .5) - .21 * v1.x)
                      * smoothstep(.11, .40 + .6 * px, edge);
          float brash = smoothstep(.54, .69, cov + .38 * (v2.z - .5) + .42 * (g - .5) - .18 * v2.x)
                      * smoothstep(.04, .19 + .6 * px, v2.y * 2.);
          float ice = mix(max(sheet, .87 * brash), .82 * smoothstep(.32, .84, cov), fade);
          // Broad chop and wind ripples have different speeds and wavelengths.
          vec2 run = adv - vec2(t*.72,0.);
          vec2 stream = riverNoise(run*vec2(.071,.52));
          vec2 lace = riverNoise(run*vec2(.52,3.3) + 1.7*stream);
          float streak = smoothstep(.54,.9,stream.x*.63+lace.x*.37)*detail;
          vec2 nrm = (riverNoise(adv * vec2(.28, .53) + t * vec2(.12, .21)) - .5) * .15
                   + (riverNoise(adv * vec2(1.6, 3.9) + t * vec2(1.4, -.78)) - .5) * .135 * detail;
          nrm += (stream-.5) * vec2(.037,.09);
          nrm *= 1. - .78 * fade;
          float rd = length(wp - uRipple.xy); float rt = uTime - uRipple.z;
          float ring = sin(rd * 1.44 - rt * 8.4) * exp(-abs(rd - rt * 5.9) * .29) * exp(-max(0.,rt) * .42) * step(0.0, rt);
          nrm += normalize(wp - uRipple.xy + 0.001) * ring * 0.18 * uRipple.w;
          nrm += vec2(sin(wp.x * 0.05 + t * 3.1), cos(wp.y * 0.06 - t * 2.7)) * 0.05 * uQuake;
          nrm += vWave.xy * .87;
          vec3 N = normalize(vec3(nrm.x, 1.0, nrm.y));
          vec3 V = normalize(cameraPosition - vWP);
          float fres = 0.02 + 0.98 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 5.0);
          // reflection
          vec4 rc = uTexMat * vec4(vWP, 1.0);
          vec2 ruv = rc.xy / rc.w + nrm * .052;
          vec3 R = reflect(-V, N);
          vec3 skyR = mix(uHorizon, uSkyCol, smoothstep(0.0, 0.35, R.y));
          skyR += uSunCol * pow(max(dot(R, ${'vec3(' + SUN_DIR.x.toFixed(4) + ',' + SUN_DIR.y.toFixed(4) + ',' + SUN_DIR.z.toFixed(4) + ')'}), 0.0), 220.0) * 6.0;
          vec2 inset = min(ruv,1.-ruv);
          vec3 refl = mix(skyR, texture2D(tReflect, ruv).rgb, uReflOn * smoothstep(0.,.016,min(inset.x,inset.y)));
          vec3 waterCol = vec3(.009,.029,.049) + vec3(.008,.029,.038) * stream.x;
          vec3 open = mix(waterCol, refl, fres);
          open += vec3(.08,.11,.13) * streak * (.17+.83*smoothstep(.3,.86,lace.y));
          // ice: lit by sky + low sun, snow-dusted, darker slush rims
          float snow = mix(.48, smoothstep(.22, .79, g) * (.55 + .45 * sheet * smoothstep(.22, 1.1, edge)), 1. - fade);
          float rim = (1.-smoothstep(.12,.74,edge))*sheet;
          vec3 iceAlb = mix(vec3(.17,.34,.44),vec3(.87,.9,.94),snow)*(1.-.52*rim);
          float sunK = max(dot(normalize(vec3((fine.x - .5) * .22, 1., (fine.y - .5) * .22)), ${'vec3(' + SUN_DIR.x.toFixed(4) + ',' + SUN_DIR.y.toFixed(4) + ',' + SUN_DIR.z.toFixed(4) + ')'}), 0.0);
          vec3 iceLit = iceAlb * (uSkyCol * 1.15 + uSunCol * sunK * 1.55) + refl * (.09 - .075 * snow);
          vec3 col = mix(open, iceLit, ice);
          if (vWave.z > .001 || (rd<32. && rt>0. && rt<3.5)) {
            float crest=rd-(1.8+rt*5.1)+(g-.5)*1.45;
            float froth=(1.-smoothstep(.32,1.5,abs(crest)))*(.42+g);
            float bubbles = riverNoise(run*vec2(2.,3.)+t*.33).x;
            float fleck = mix(.5,riverNoise(run*11.+lace*1.51).x,1.-smoothstep(.04,.21,px));
            float foam = max(vWave.z,.81*froth*(1.-smoothstep(.0,3.5,rt))*step(0.,rt));
            float amount = smoothstep(.085,.87,foam * (1.03*bubbles + .27*fine.x + .71*fleck-.19));
            vec3 foamCol = mix(vec3(.17,.36,.52),vec3(1.31,1.27,1.2),.37*bubbles+.48*fleck+.15*g);
            col=mix(col,foamCol,amount);
          }
          col = applyAtmos(col, vView, fogColor);
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.waves = riverWaves(this.scale < .45);
    this.ice = riverIce(this.scale < .45);
    this.surface = new THREE.Mesh(this.waves.still, mat);
    this.surface.frustumCulled = false;
    this.surface.renderOrder = -10;
    this.mesh = new THREE.Group();
    this.mesh.add(this.surface,this.ice.field);
  }
  update(clock, quake, started) {
    this.uniforms.uTime.value = clock;
    this.uniforms.uQuake.value = quake;
    this.actionTime = started ? clock : 0;
    this.surface.geometry = this.waves.still;
    this.ice.field.visible = false;
  }
  setSize(w, h) { this.rt.setSize(Math.max(4, Math.floor(w * this.scale)), Math.max(4, Math.floor(h * this.scale))); }
  render(scene, camera) {
    const geom = this.waves.surface(this.actionTime);
    this.surface.geometry = geom;
    this.ice.field.visible = true;
    this.ice.update(this.uniforms.uTime.value, geom === this.waves.still ? null : this.waves.height);
    if (!this.enabled) return;
    const cam = this.cam;
    cam.copy(camera);
    // mirror the camera across y = 0
    cam.position.y = -camera.position.y;
    const dir = new THREE.Vector3(); camera.getWorldDirection(dir); dir.y = -dir.y;
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion); up.y = -up.y;
    cam.up.copy(up);
    cam.lookAt(cam.position.clone().add(dir));
    cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    this.texMat.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    this.texMat.multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    const r = this.renderer;
    // WebGPU updates each light independently. Reuse the main camera's shadow map.
    const shadows = gpu ? scene.children.find(o => o.isDirectionalLight && o.castShadow)?.shadow : r.shadowMap;
    const prevRT = r.getRenderTarget(), prevShadow = shadows?.autoUpdate;
    this.surface.visible = false;
    if (shadows) shadows.autoUpdate = false;
    try {
      r.setRenderTarget(this.rt); r.clear(); r.render(scene, cam);
    } finally {
      r.setRenderTarget(prevRT);
      if (shadows) shadows.autoUpdate = prevShadow;
      this.surface.visible = true;
    }
  }
}
