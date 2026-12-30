// Linear HDR sky and exponential height fog. The sky integrates a longer ray
// than the dome's geometry so that its horizon blends into the far terrain.
import { BackSide, MeshBasicNodeMaterial } from 'three/webgpu';
import { cameraPosition, fog, positionGeometry, positionWorld, texture, uniform, wgslFn } from 'three/tsl';

const airAlongRay = wgslFn(/* wgsl */ `
fn airAlongRay(ray: vec3f, eyeHeight: f32, sun: vec3f, haze: vec3f, warmth: vec3f,
               density: f32, falloff: f32, dust: f32) -> vec4f {
  let dist = max(0.00001, length(ray));
  let h = max(eyeHeight, 0.);
  var integral = exp(-falloff * h);
  if (abs(ray.y) > 0.05) {
    integral = (integral - exp(-falloff * max(h + ray.y, -20.))) / (falloff * ray.y);
  }
  let transmission = exp(-dist * (density * max(integral, 0.) + dust));
  let s = max(dot(ray / dist, sun), 0.);
  let tint = mix(haze, warmth, pow(s, 4.) * 0.65 + pow(s, 24.) * 0.35);
  return vec4f(tint, 1. - transmission);
}`);

function air(ray, sun, params) {
  return airAlongRay(ray, cameraPosition.y, uniform(sun), uniform(params.color), uniform(params.sun),
    params.density, params.fall, params.haze).toVar();
}

export function applyFog(scene, sun, params) {
  const sample = air(positionWorld.sub(cameraPosition), sun, params);
  scene.fogNode = fog(sample.rgb, sample.a);
}

// Carry the source elevation into the blend, so we never see the
// reflected sun below the horizon of the pure-sky photograph.
const skyUV = wgslFn(/* wgsl */ `
fn skyUV(d: vec3f, facing: f32, shift: f32, lift: f32, below: f32) -> vec3f {
  let u = atan2(d.z, d.x) / 6.28318530718 + 0.5 - shift;
  let elev = asin(clamp(d.y, -1., 1.)) - lift * smoothstep(.6, .98, facing);
  let v = 1. - (1.57079632679 - elev) / radians(90. + below);
  return vec3f(u, clamp(v, 0.002, 0.998), elev);
}`);

const skyColor = wgslFn(/* wgsl */ `
fn skyColor(d: vec3f, sun: vec3f, plate: vec3f, facing: f32, elev: f32, air: vec4f) -> vec3f {
  let low = exp(-max(0., d.y) * 7.);
  let sky = plate * mix(vec3f(.61,.53,.51), vec3f(1.,.59,.32), low);
  var col = mix(mix(sky, air.rgb, air.a), sky, smoothstep(-.012,.085,elev));
  col += vec3f(1.,.39,.115) * low * (.54 + 5.5 * facing * facing * facing);
  col /= 1. + .64 * smoothstep(.76,.98,facing) * dot(col,vec3f(.27,.62,.11));
  let angle = length(d - sun);
  return col + vec3f(1.,.65,.28) * exp(-angle * 13.)
             + vec3f(12.,9.,6.) * (1. - smoothstep(.0036,.0057,angle));
}`);

export function skyMaterial(tex, info, shift, lift, sun, params) {
  const m = new MeshBasicNodeMaterial({ side: BackSide, depthWrite: false, depthTest: false, fog: false });
  const d = positionGeometry.normalize();
  const sunDir = uniform(sun);
  const facing = d.dot(sunDir).max(0);
  const source = skyUV(d, facing, shift, lift, info.bgBelowDeg).toVar();
  const encoded = texture(tex, source.xy).rgb;
  const plate = encoded.mul(Math.log2(1 + info.bgMax * info.bgK)).exp2().sub(1).div(info.bgK);
  m.colorNode = skyColor(d, sunDir, plate, facing, source.z, air(d.mul(26000), sun, params));
  return m;
}
