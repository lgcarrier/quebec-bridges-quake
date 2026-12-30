// The river uses the same projected reflection, Voronoi ice pack and expanding
// impact rings in both renderers. WebGPU render targets have their origin at
// the top left, so the final reflection lookup inverts its projected Y.
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { cameraPosition, positionWorld, reference, texture, uniform, wgslFn } from 'three/tsl';

const shadeRiver = wgslFn(/* wgsl */ `
fn shadeRiver(p: vec3f, eye: vec3f, t: f32, quake: f32, ripple: vec4f, flow: vec2f,
              sun: vec3f, sunlight: vec3f, sky: vec3f, horizon: vec3f, projection: mat4x4f,
              reflection: texture_2d<f32>, mirror: sampler, reflectOn: f32) -> vec3f {
  let wp = p.xz;
  // Metres per pixel, including foreshortening. Filter each scale independently.
  let px = min(20., max(length(dpdx(wp)), length(dpdy(wp))));
  let detail = 1. - smoothstep(.23, 1.25, px);
  let fade = smoothstep(2., 13., px);
  let adv = vec2f(dot(wp, flow) - t * 1.35, dot(wp, vec2f(-flow.y, flow.x)));
  let cov = .65 * riverNoise(adv * vec2f(.009, .025) + vec2f(13.1, 20.5)).x
          + .35 * riverNoise(adv * vec2f(.035, .07) + vec2f(.6, 5.1)).x;
  let broad = riverNoise(adv * vec2f(.11, .21));
  let fine = mix(vec2f(.5), riverNoise(adv * vec2f(.7, 1.3)), detail);
  let grain = .6 * broad.x + .4 * fine.x;
  let drift = adv + vec2f(6., 3.) * (broad - .5) + (fine - .5);
  let v1 = floes(drift / vec2f(23., 14.));
  let v2 = floes(drift / vec2f(6., 4.) + 13.7);
  let edge = v1.y * 7. + .56 * (fine.x - .5);
  let sheet = smoothstep(.54, .59 + .021 * px, cov + .31 * (v1.z - .5) + .17 * (grain - .5) - .21 * v1.x)
            * smoothstep(.11, .40 + .6 * px, edge);
  let brash = smoothstep(.54, .69, cov + .38 * (v2.z - .5) + .42 * (grain - .5) - .18 * v2.x)
            * smoothstep(.04, .19 + .6 * px, v2.y * 2.);
  let ice = mix(max(sheet, .87 * brash), .82 * smoothstep(.32, .84, cov), fade);

  var nrm = (riverNoise(adv * vec2f(.28, .53) + t * vec2f(.12, .21)) - .5) * .19
          + (riverNoise(adv * vec2f(1.6, 3.9) + t * vec2f(1.4, -.78)) - .5) * .16 * detail;
  nrm *= 1. - .78 * fade;
  let rd = length(wp - ripple.xy);
  let rt = t - ripple.z;
  let ring = sin(rd * 0.35 - rt * 9.) * exp(-abs(rd - rt * 25.) * 0.02) * exp(-rt * 0.25) * step(0., rt);
  nrm += normalize(wp - ripple.xy + 0.001) * ring * 0.15 * ripple.w;
  nrm += vec2f(sin(wp.x * 0.05 + t * 3.1), cos(wp.y * 0.06 - t * 2.7)) * 0.05 * quake;

  let n = normalize(vec3f(nrm.x, 1., nrm.y));
  let v = normalize(eye - p);
  let fres = 0.02 + 0.98 * pow(1. - clamp(dot(n, v), 0., 1.), 5.);
  var refl: vec3f;
  if (reflectOn > 0.5) {
    let rc = projection * vec4f(p, 1.);
    let uv = rc.xy / rc.w + nrm * 0.035;
    refl = textureSampleLevel(reflection, mirror, vec2f(uv.x, 1. - uv.y), 0.).rgb;
  } else {
    let r = reflect(-v, n);
    refl = mix(horizon, sky, smoothstep(0., 0.35, r.y)) + sunlight * pow(max(dot(r, sun), 0.), 220.) * 6.;
  }
  let water = mix(vec3f(0.009, 0.021, 0.031), refl, fres);
  let snow = mix(.48, smoothstep(.22, .79, grain) * (.55 + .45 * sheet * smoothstep(.22, 1.1, edge)), 1. - fade);
  let albedo = mix(vec3f(.21, .32, .42), vec3f(.84, .89, .94), snow);
  let sunK = max(dot(normalize(vec3f((fine.x - .5) * .22, 1., (fine.y - .5) * .22)), sun), 0.);
  let iceLit = albedo * (sky * 1.15 + sunlight * sunK * 1.55) + refl * (.09 - .075 * snow);
  var col = mix(water, iceLit, ice);
  if (rd < 32. && rt > 0. && rt < 3.5) {
    let crest = rd - (1.8 + rt * 5.1) + (grain - 0.5) * 1.45;
    var froth = (1. - smoothstep(0.32, 1.5, abs(crest))) * (0.42 + grain);
    froth += 0.74 * (1. - smoothstep(-3., 0., crest)) * smoothstep(0.32, 0.74, riverNoise(wp * 2. + rt).x);
    col = mix(col, vec3f(0.93, 0.95, 0.98), clamp(froth * (1. - smoothstep(0., 3.5, rt)), 0., 1.));
  }
  return col;
}

fn riverHash(p: vec2f) -> vec2f {
  let i = vec2u(vec2i(p));
  var q = (i.x * 0x8da6b343u) ^ (i.y * 0xd8163841u);
  q = (q ^ (q >> 16u)) * 0x7feb352du;
  q ^= q >> 15u;
  return vec2f(vec2u(q & 65535u, q >> 16u)) / 65536.;
}

fn riverNoise(p: vec2f) -> vec2f {
  let i = floor(p);
  let f = smoothstep(vec2f(0.), vec2f(1.), fract(p));
  return mix(mix(riverHash(i), riverHash(i + vec2f(1., 0.)), f.x),
             mix(riverHash(i + vec2f(0., 1.)), riverHash(i + 1.), f.x), f.y);
}

// F2-F1 is sufficient for a chipped ice margin and saves a second cell search.
fn floes(p: vec2f) -> vec3f {
  let n = floor(p);
  let f = fract(p);
  var closest = 8.;
  var id = vec2f(0.);
  var second = 8.;
  for (var j = -1; j <= 1; j++) {
    for (var i = -1; i <= 1; i++) {
      let g = vec2f(f32(i), f32(j));
      let r = g + 0.11 + 0.78 * riverHash(n + g) - f;
      let d = dot(r, r);
      if (d < closest) { second = closest; closest = d; id = n + g; }
      else { second = min(second, d); }
    }
  }
  return vec3f(sqrt(closest), sqrt(second) - sqrt(closest), riverHash(id + vec2f(53., -17.)).x);
}`);

export function riverMaterial(u, sun) {
  const m = new MeshBasicNodeMaterial();
  const mirror = texture(u.tReflect.value);
  m.colorNode = shadeRiver(positionWorld, cameraPosition, reference('value', 'float', u.uTime),
    reference('value', 'float', u.uQuake), uniform(u.uRipple.value), uniform(u.uFlow.value),
    uniform(sun), uniform(u.uSunCol.value), uniform(u.uSkyCol.value), uniform(u.uHorizon.value),
    uniform(u.uTexMat.value), mirror, mirror, reference('value', 'float', u.uReflOn));
  return m;
}
