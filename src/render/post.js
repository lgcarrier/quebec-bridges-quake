// Renderer, HDR composer (MSAA -> bloom -> grade -> ACES output -> grain), quality tiers + adaptive resolution.
import * as THREE from 'three';
import { TemporalPair } from './temporal.js';
import { TemporalGrade } from './temporalGrade.js';
import { gpu } from './backend.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

export const TIERS = {
  1: { dpr: 1.0, msaa: 0, shadow: 1024, bloom: true, reflect: 0.35, shadows: true },
  2: { dpr: 1.5, msaa: 4, shadow: 2048, bloom: true, reflect: 0.5, shadows: true },
  3: { dpr: 2.0, msaa: 4, shadow: 4096, bloom: true, reflect: 0.6, shadows: true },
};

const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uExposure: { value: 1.0 }, uShake: { value: 0 }, uFlash: { value: 0 }, uTime: { value: 0 }, uRed: { value: 0 }, uAspect: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uExposure, uShake, uFlash, uTime, uRed, uAspect; varying vec2 vUv;
    void main() {
      vec2 d = vUv - 0.5;
      float ca = uShake * 0.00045;
      vec3 c;
      c.r = texture2D(tDiffuse, vUv - d * ca).r; c.g = texture2D(tDiffuse, vUv).g; c.b = texture2D(tDiffuse, vUv + d * ca).b;
      // temporal
      // Open the lower midtones without tinting the snow or lifting black.
      c = max(c * uExposure, vec3(0.));
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c *= 1.0 + .065 * (1.0 - smoothstep(.018, .24, l));
      // vignette + danger tint
      float v = 1.0 - smoothstep(0.25, 0.95, length(d * vec2(uAspect, 1.0) * 0.72));
      c *= mix(0.86, 1.0, v);
      c = mix(c, c * vec3(1.6, 0.5, 0.45), uRed * (1.0 - v) * 0.8);
      c += vec3(0.9, 0.95, 1.1) * uFlash;
      gl_FragColor = vec4(c, 1.0);
    }`,
};
const GrainShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uAmt: { value: 0.012 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime, uAmt; varying vec2 vUv;
    float h(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    void main() { vec4 c = texture2D(tDiffuse, vUv); float n = h(gl_FragCoord.xy + fract(uTime) * 917.0) - 0.5;
      c.rgb += n * uAmt * (1.0 - c.rgb * 0.6); // also dithers banding in the dark sky
      gl_FragColor = c; }`,
};

export function createWebGL(canvas) {
  let renderer;
  const base = { canvas, antialias: false, powerPreference: 'high-performance', stencil: false };
  try { renderer = new THREE.WebGLRenderer({ ...base, reversedDepthBuffer: true }); } catch (e) { renderer = null; }
  if (!renderer || !renderer.capabilities.reversedDepthBuffer) {
    renderer?.dispose();
    renderer = new THREE.WebGLRenderer({ ...base, logarithmicDepthBuffer: true });
  }
  return renderer;
}

export function configureRenderer(renderer) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
}

export class Post {
  constructor(renderer, scene, camera, tier, temporal = tier > 1) {
    this.pair = temporal ? new TemporalPair() : null;
    this.renderer = renderer; this.scene = scene; this.camera = camera; this.tier = tier; this.T = TIERS[tier];
    if (gpu) Object.assign(this, gpu.createPipeline(renderer, scene, camera, this.T, this.pair));
    else this.setupWebGL(renderer, scene, camera);
    this.scale = 1; this.frameTimes = []; this.lastAdapt = 0;
    this.resize();
  }
  setupWebGL(renderer, scene, camera) {
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: this.T.msaa });
    rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.FloatType);
    this.composer = new EffectComposer(renderer, rt);
    this.render = new RenderPass(scene, camera);
    this.composer.addPass(this.render);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.145, 0.5, 1.55);
    if (this.T.bloom) this.composer.addPass(this.bloom);
    this.grade = this.pair ? new TemporalGrade(GradeShader, this.pair, camera, !renderer.capabilities.reversedDepthBuffer) : new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    this.composer.addPass(new OutputPass());
    this.grain = new ShaderPass(GrainShader); this.composer.addPass(this.grain);
  }
  draw(key, seconds) {
    if (!this.pair) return this.composer.render();
    this.pair.begin(this.camera, key, seconds, this.pixel);
    try { this.composer.render(); }
    finally { this.camera.updateProjectionMatrix(); }
  }
  resize() {
    this.pair?.reset();
    const w = window.innerWidth, h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, this.T.dpr) * this.scale;
    this.renderer.setPixelRatio(dpr); this.renderer.setSize(w, h, false);
    if (!gpu) { this.composer.setPixelRatio(dpr); this.composer.setSize(w, h); }
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.grade.uniforms.uAspect.value = w / h;
    this.pixel = { w: Math.floor(w * dpr), h: Math.floor(h * dpr) };
    return this.pixel;
  }
  // adapt render scale to hold ~60 fps
  adapt(dt, now) {
    this.frameTimes.push(dt); if (this.frameTimes.length > 90) this.frameTimes.shift();
    if (now - this.lastAdapt < 2.5 || this.frameTimes.length < 60) return false;
    const sorted = [...this.frameTimes].sort((a, b) => a - b); const med = sorted[Math.floor(sorted.length * 0.6)];
    let s = this.scale;
    if (med > 1 / 50 && s > 0.72) s = Math.max(0.72, s * 0.85);
    else if (med < 1 / 58 && s < 1) s = Math.min(1, s * 1.1);
    if (s !== this.scale) { this.scale = s; this.lastAdapt = now; this.frameTimes.length = 0; this.resize(); return true; }
    this.lastAdapt = now; return false;
  }
}
