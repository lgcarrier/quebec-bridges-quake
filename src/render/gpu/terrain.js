// Same OSM land channels, elevation grid and wall-clock-independent noise
// as the WebGL terrain. Return the roughness in W to reuse the canopy mask.
import { MeshStandardNodeMaterial, PhysicalLightingModel } from 'three/webgpu';
import {
  cameraPosition, float, mix, normalWorldGeometry, positionWorld, step, texture, vec4, wgslFn,
} from 'three/tsl';

const hash = wgslFn(/* wgsl */ `
fn landHash(p: vec2f) -> f32 {
  var q = fract(p * vec2f(123.34, 456.21));
  q += dot(q, q + 45.32);
  return fract(q.x * q.y);
}`);
const noise = wgslFn(/* wgsl */ `
fn landNoise(p: vec2f) -> f32 {
  let i = floor(p);
  let f = smoothstep(vec2f(0.), vec2f(1.), fract(p));
  return mix(mix(landHash(i), landHash(i + vec2f(1., 0.)), f.x),
             mix(landHash(i + vec2f(0., 1.)), landHash(i + 1.), f.x), f.y);
}`, [hash]);
const fbm = wgslFn(/* wgsl */ `
fn landFbm(p: vec2f) -> f32 {
  var q = p;
  var a = 0.5;
  var sum = 0.;
  for (var i = 0; i < 4; i++) {
    sum += a * landNoise(q);
    q *= 2.03;
    a *= 0.5;
  }
  return sum;
}`, [noise]);

const landSurface = wgslFn(/* wgsl */ `
fn landSurface(p: vec3f, slope: f32, dist: f32, land: vec4f, isFar: bool,
               drifts: vec3f, flakes: vec3f, rockMap: vec3f, asphaltMap: vec3f) -> vec4f {
  let wp = p.xz;
  let macroScale = landFbm(wp * 0.004) * 0.6 + landFbm(wp * 0.03) * 0.4;
  let powder = mix(drifts, flakes, smoothstep(.21,.76,macroScale));
  let snow = mix(powder * vec3f(.93,.96,1.), vec3f(.86,.9,.97), smoothstep(150.,900.,dist))
             * (.73 + .34 * macroScale);
  var forest: f32;
  if (isFar) {
    forest = smoothstep(0.35, 0.6, landFbm(wp * 0.0009)) * smoothstep(8., 60., p.y)
           + smoothstep(150., 400., p.y) * 0.9;
    forest = clamp(forest, 0., 0.95);
  } else {
    let wild = smoothstep(0.5, 0.75, landFbm(wp * 0.0035 + 3.1)) * (1. - land.g);
    forest = max(land.b, wild * 0.85);
  }
  let n = landNoise(wp * 0.35) * 0.6 + landNoise(wp * 1.3) * 0.4;
  let conif = mix(vec3f(0.035, 0.05, 0.045), vec3f(0.06, 0.075, 0.07), n);
  let bare = mix(vec3f(0.16, 0.14, 0.13), vec3f(0.24, 0.22, 0.21), n);
  var canopy = mix(bare, conif, smoothstep(0.35, 0.65, landNoise(wp * 0.02 + 7.)));
  canopy = mix(canopy, snow * 0.8, smoothstep(0.55, 0.9, n) * 0.5);
  let forestK = forest * smoothstep(0.2, 0.6, forest + n * 0.4 - 0.2);
  var col = mix(snow, canopy, clamp(forestK, 0., 1.) * mix(1., 0.75, smoothstep(600., 4000., dist)));
  col = mix(col, col * mix(0.65, 0.9, landNoise(wp * 0.2)), land.g * 0.5);
  let rockK = smoothstep(0.38, 0.62, slope + (macroScale - 0.5) * 0.2);
  let rock = mix(rockMap * vec3f(0.55, 0.52, 0.5), snow * 0.85,
                 smoothstep(0.5, 0.8, landNoise(wp * 0.4 + p.y * 0.3)) * 0.45);
  col = mix(col, rock, rockK);
  let road = smoothstep(0.25, 0.7, land.r);
  let asphalt = mix(asphaltMap * vec3f(0.38, 0.38, 0.4), vec3f(0.42, 0.42, 0.44),
                    smoothstep(0.5, 0.9, landNoise(wp * 0.7)) * 0.35);
  col = mix(col, asphalt, road * (1. - rockK) * .8);
  let shore = 1. - smoothstep(0.4, 3.5, p.y);
  col = mix(col, mix(vec3f(0.62, 0.68, 0.76), vec3f(0.4, 0.43, 0.48), landNoise(wp * 0.08)), shore * 0.8);
  let rough = mix(mix(0.82, 0.9, rockK), 0.38, road);
  return vec4f(col, mix(rough, 0.95, forestK));
}`, [fbm]);

const landLights = wgslFn(/* wgsl */ `
fn landLights(p: vec3f, built: f32, isFar: bool) -> vec3f {
  if (isFar) {
    let town = smoothstep(0.62, 0.75, landFbm(p.xz * 0.0012 + 11.)) * (1. - smoothstep(40., 160., p.y));
    let cell = floor(p.xz / 40.);
    let r = distance(p.xz, (cell + 0.5) * 40.);
    return vec3f(1., 0.66, 0.38) * (1. - smoothstep(0., 9., r)) * step(0.55, landHash(cell)) * town * 2.;
  }
  let cell = floor(p.xz / 14.);
  let centre = (cell + 0.5 + (vec2f(landHash(cell + 3.1), landHash(cell + 7.7)) - 0.5) * 0.7) * 14.;
  let glow = 1. - smoothstep(0.2, 1.6, distance(p.xz, centre));
  return vec3f(1., 0.62, 0.32) * glow * step(0.82, landHash(cell)) * built * 3.;
}`, [fbm]);

// The terrain horizon can hide the winter sun without blocking the skylight.
class TerrainLighting extends PhysicalLightingModel {
  constructor(visibility) {
    super();
    this.visibility = visibility;
  }
  direct(light, builder) {
    super.direct({ ...light, lightColor: light.lightColor.mul(this.visibility) }, builder);
  }
}

export function landMaterial(tex, landmap, sunVis, world, far) {
  const m = new MeshStandardNodeMaterial();
  const p = positionWorld;
  const n = normalWorldGeometry;
  const size = world.near.size;
  const edge = p.x.abs().max(p.z.abs());
  m.maskNode = p.y.greaterThanEqual(-0.3);
  let land = vec4(0), visibility = float(1);
  if (far) {
    m.maskNode = m.maskNode.and(edge.greaterThanEqual(size / 2 - 30));
  } else {
    const inside = step(edge, float(size / 2 - 8));
    const uv = p.xz.div(size).add(0.5);
    land = texture(landmap, uv).mul(inside);
    visibility = mix(1, texture(sunVis, uv).r, inside).toVar();
    m.setupLightingModel = () => new TerrainLighting(visibility);
  }

  // Triplanar mapping keeps rock detail in the vertical banks.
  const weight = n.abs().pow(4).toVar();
  const rock = coord => texture(tex.rock_face_diff, coord.mul(0.06)).rgb;
  const cliff = rock(p.zy).mul(weight.x).add(rock(p.xz).mul(weight.y), rock(p.xy).mul(weight.z))
    .div(weight.x.add(weight.y, weight.z));
  const drift = p.xz.mul(.103).add(p.zx.mul(.094).sin().mul(.36));
  const snow = coord => far ? vec4(0).rgb : texture(tex.snow_02_diff, coord).rgb;
  const surface = landSurface(p, n.y.oneMinus(), p.distance(cameraPosition), land, far,
    snow(drift), snow(p.zx.mul(.157)), cliff, texture(tex.asphalt_02_diff, p.xz.mul(0.2)).rgb).toVar();
  m.colorNode = surface.rgb.mul(visibility.mul(.25).add(.75));
  m.roughnessNode = surface.a;
  m.emissiveNode = landLights(p, land.g, far);
  return m;
}
