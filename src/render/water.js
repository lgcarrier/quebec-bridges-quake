// St. Lawrence in January: drifting ice floes, dark open leads with a planar reflection.
import * as THREE from 'three';
import { FOG_GLSL, fogUniforms, FOG, SUN_DIR } from './atmosphere.js';

export class Water {
  constructor(renderer, opts = {}) {
    this.renderer = renderer;
    this.scale = opts.scale ?? 0.5;
    this.enabled = opts.reflect !== false;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 0 });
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
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, fog: false,
      vertexShader: /* glsl */ `
        varying vec3 vWP; varying vec3 vView;
        #include <common>
        #include <logdepthbuf_pars_vertex>
        void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vWP = wp.xyz; vec4 mv = viewMatrix * wp; vView = mv.xyz; gl_Position = projectionMatrix * mv;
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tReflect; uniform mat4 uTexMat; uniform float uTime, uReflOn, uQuake; uniform vec2 uFlow;
        uniform vec3 uSkyCol, uHorizon, uSunCol, fogColor; uniform vec4 uRipple;
        varying vec3 vWP; varying vec3 vView;
        #include <common>
        #include <logdepthbuf_pars_fragment>
        ${FOG_GLSL}
        vec2 h22(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
        float h21(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 15731.743); }
        float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
        // voronoi: returns (F1, F2-F1 edge distance, cell id hash)
        vec3 voro(vec2 p) {
          vec2 n = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0; vec2 id = vec2(0); vec2 mr = vec2(0);
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
            vec2 g = vec2(i, j); vec2 o = h22(n + g); o = 0.5 + 0.42 * sin(6.2831 * o);
            vec2 r = g + o - f; float d = dot(r, r);
            if (d < d1) { d2 = d1; d1 = d; id = n + g; mr = r; } else if (d < d2) d2 = d;
          }
          // proper edge distance
          float md = 8.0;
          for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
            vec2 g = vec2(i, j); vec2 o = h22(n + g); o = 0.5 + 0.42 * sin(6.2831 * o);
            vec2 r = g + o - f;
            if (dot(mr - r, mr - r) > 0.00001) md = min(md, dot(0.5 * (mr + r), normalize(r - mr)));
          }
          return vec3(sqrt(d1), md, h21(id));
        }
        void main() {
          #include <logdepthbuf_fragment>
          float dist = length(vView);
          vec2 wp = vWP.xz;
          vec2 adv = wp - uFlow * uTime * 1.35;
          // large-scale coverage: leads and dense pack
          float cov = 0.5 + 0.38 * (vn(adv * 0.0021) - 0.5) * 2.0 + 0.12 * (vn(adv * 0.011) - 0.5);
          vec3 v1 = voro(adv / 26.0);
          vec3 v2 = voro(adv / 7.0 + 13.7);
          float px = dist * 0.0012 + 0.0005; // footprint (cells per pixel-ish)
          float fade = smoothstep(0.012, 0.06, px * 26.0 / 26.0);
          float ice1 = step(1.0 - cov, v1.z);
          float brash = step(0.45, v2.z) * smoothstep(0.35, 0.7, cov);
          float edge = v1.y * 26.0; // metres to floe edge
          float ice = max(ice1 * smoothstep(0.25, 1.2, edge), brash * smoothstep(0.1, 0.5, v2.y * 7.0) * 0.85);
          ice = mix(ice, clamp(cov * 0.92, 0.0, 1.0), fade);
          // ripples on open water + quake rings
          float t = uTime;
          vec2 q = wp * 0.08;
          vec2 nrm = vec2(vn(q + t * 0.3) - vn(q + vec2(5.2, 1.3) - t * 0.25), vn(q * 2.3 + vec2(1.7, 9.2) + t * 0.5) - vn(q * 2.1 - t * 0.4)) * 0.35;
          float rd = length(wp - uRipple.xy); float rt = uTime - uRipple.z;
          float ring = sin(rd * 0.35 - rt * 9.0) * exp(-abs(rd - rt * 25.0) * 0.02) * exp(-rt * 0.25) * step(0.0, rt);
          nrm += normalize(wp - uRipple.xy + 0.001) * ring * 0.15 * uRipple.w;
          nrm += vec2(sin(wp.x * 0.05 + t * 3.1), cos(wp.y * 0.06 - t * 2.7)) * 0.05 * uQuake;
          vec3 N = normalize(vec3(nrm.x, 1.0, nrm.y));
          vec3 V = normalize(cameraPosition - vWP);
          float fres = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
          // reflection
          vec4 rc = uTexMat * vec4(vWP, 1.0);
          vec2 ruv = rc.xy / rc.w + nrm * 0.035 * (1.0 - fade * 0.7);
          vec3 R = reflect(-V, N);
          vec3 skyR = mix(uHorizon, uSkyCol, smoothstep(0.0, 0.35, R.y));
          skyR += uSunCol * pow(max(dot(R, ${'vec3(' + SUN_DIR.x.toFixed(4) + ',' + SUN_DIR.y.toFixed(4) + ',' + SUN_DIR.z.toFixed(4) + ')'}), 0.0), 220.0) * 6.0;
          vec3 refl = mix(skyR, texture2D(tReflect, ruv).rgb, uReflOn);
          vec3 waterCol = vec3(0.012, 0.022, 0.03);
          vec3 open = mix(waterCol, refl, fres);
          // ice: lit by sky + low sun, snow-dusted, darker slush rims
          float g = vn(wp * 0.7) * 0.5 + vn(wp * 3.1) * 0.3 + v2.x * 0.2;
          vec3 iceAlb = mix(vec3(0.55, 0.62, 0.7), vec3(0.85, 0.9, 0.97), smoothstep(0.3, 0.8, g));
          iceAlb = mix(iceAlb, vec3(0.32, 0.38, 0.45), (1.0 - smoothstep(0.3, 2.2, edge)) * ice1 * 0.7);
          float sunK = max(dot(normalize(vec3(nrm.x * 0.3, 1.0, nrm.y * 0.3)), ${'vec3(' + SUN_DIR.x.toFixed(4) + ',' + SUN_DIR.y.toFixed(4) + ',' + SUN_DIR.z.toFixed(4) + ')'}), 0.0);
          vec3 iceLit = iceAlb * (uSkyCol * 1.25 + uSunCol * sunK * 1.6) + refl * 0.04;
          vec3 col = mix(open, iceLit, ice);
          if (rd<32. && rt>0. && rt<3.5) {
            float crest=rd-(1.8+rt*5.1)+(g-.5)*1.45;
            float froth=(1.-smoothstep(.32,1.5,abs(crest)))*(.42+g);
            froth+=.74*(1.-smoothstep(-3.,.0,crest))*smoothstep(.32,.74,vn(wp*2.+rt));
            col=mix(col,vec3(.93,.95,.98),clamp(froth*(1.-smoothstep(.0,3.5,rt)),0.,1.));
          }
          col = applyAtmos(col, vView, fogColor);
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(60000, 60000, 1, 1).rotateX(-Math.PI / 2), mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -10;
  }
  setSize(w, h) { this.rt.setSize(Math.max(4, Math.floor(w * this.scale)), Math.max(4, Math.floor(h * this.scale))); }
  render(scene, camera) {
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
    const prevRT = r.getRenderTarget(), prevShadow = r.shadowMap.autoUpdate;
    this.mesh.visible = false; r.shadowMap.autoUpdate = false;
    r.setRenderTarget(this.rt); r.clear(); r.render(scene, cam);
    r.setRenderTarget(prevRT); r.shadowMap.autoUpdate = prevShadow; this.mesh.visible = true;
  }
}
