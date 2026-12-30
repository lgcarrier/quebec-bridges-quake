import { temporalColor } from './temporal.js';
import { RenderPipeline } from 'three/webgpu';
import { pass, renderOutput, screenCoordinate, uniform, uv, vec3, vec4, wgslFn } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';

// Linear HDR until ACES. The final dithering is deliberately in display space,
// as in the original OutputPass -> GrainShader chain.
const grade = wgslFn(/* wgsl */ `
fn bridgeGrade(inputColor: vec3f, d: vec2f, aspect: f32, exposure: f32, red: f32, flash: f32) -> vec3f {
  let weights = vec3f(.2126,.7152,.0722);
  let c = max(inputColor * exposure, vec3f(0.));
  let lift = 1. + .065 * (1. - smoothstep(.018, .24, dot(c, weights)));
  let vignette = 1. - smoothstep(.25, .95, length(d * vec2f(aspect,1.) * .72));
  let color = c * lift * mix(.86,1.,vignette);
  return mix(color, color * vec3f(1.6,.5,.45), red * (1.-vignette) * .8) + vec3f(.9,.95,1.1) * flash;
}`);

const grain = wgslFn(/* wgsl */ `
fn bridgeGrain(color: vec3f, pixel: vec2f, time: f32, amount: f32) -> vec4f {
  let p = pixel + vec2f(fract(time) * 917.);
  var v = fract(p.xyx * .1031);
  v += vec3f(dot(v, v.yzx + vec3f(33.33)));
  let n = fract((v.x + v.y) * v.z) - .5;
  return vec4f(color + n * amount * (vec3f(1.) - color * .6), 1.);
}`);

export function createPipeline(renderer, scene, camera, quality, pair) {
  const g = { uShake:uniform(0), uFlash:uniform(0), uTime:uniform(0), uRed:uniform(0), uAspect:uniform(1), uExposure:uniform(1) };
  const film = { uTime:uniform(0), uAmt:uniform(.012) };
  const samples = renderer.backend.compatibilityMode ? 0 : quality.msaa;
  const scenePass = pass(scene, camera, { samples });
  const image = scenePass.getTextureNode();
  const d = uv().sub(.5);
  const offset = d.mul(g.uShake.mul(.00045));
  const split = vec3(image.sample(uv().sub(offset)).r, image.g, image.sample(uv().add(offset)).b);
  const stable = pair ? temporalColor(scenePass,split,pair) : split;
  // UnrealBloomPass multiplies its strength by three for legacy compatibility.
  const hdr = quality.bloom ? stable.add(bloom(image, .145 * 3, .5, 1.55).rgb) : stable;
  const linear = grade(hdr, d, g.uAspect, g.uExposure, g.uRed, g.uFlash);
  const output = renderOutput(vec4(linear, 1), renderer.toneMapping, renderer.outputColorSpace);
  const composer = new RenderPipeline(renderer, grain(output.rgb, screenCoordinate, film.uTime, film.uAmt));
  composer.outputColorTransform = false;
  return { composer, grade:{uniforms:g}, grain:{uniforms:film}, scenePass };
}
