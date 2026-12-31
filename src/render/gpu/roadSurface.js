import { regionPaint, steelGrate } from '../roadPaint.js';
import { overhead } from '../bridgeStations.js';
// Asphalt in deck metres, anchored to the undeformed panels. Store wetness
// beside linear albedo so the normal, roughness and lamp response agree.
import {
  Fn, Loop, mix, normalGeometry, normalMap, positionLocal,
  smoothstep, texture, uniform, uv, vec2, wgslFn,
} from 'three/tsl';
import { PL, QB_ROAD } from '../../sim/constants.js';
import { regionalLampLookup } from '../bridgeLamps.js';

const asphaltUV = wgslFn(`
fn asphaltUV(p: vec2f) -> vec2f {
  return (p + 0.16*vec2f(sin(p.y*0.61) + 0.65*sin(p.x*1.4), sin(p.x*0.51))) * 0.26;
}`);

const damage = wgslFn(`
fn gapDistances(p: vec2f, g: vec4f, elapsed: f32, fatigue: f32) -> vec2f {
  if (fatigue <= 0.0) { return vec2f(5.0); }
  let delta = abs(p - 0.5*(g.xz + g.yw)) - 0.5*(g.yw - g.xz);
  let border = max(delta.x, delta.y);
  return vec2f(select(5.0, border, elapsed >= 0.0), abs(border) + 1.6*(1.0-fatigue));
}`);

const asphaltFor = layout => wgslFn(`
fn asphalt(p: vec2f, base: vec3f, roadRough: f32, snow: vec3f, joint: f32, joints: f32, cuts: vec2f,
           gap: f32, top: f32, qb: f32) -> vec4f {
  let grit = saturate(0.5 + (roadRough-0.77)*3.0);
  let t = abs(p.x);
  let s = p.y;
  let aa = fwidth(t)*0.7 + 0.004;
  let patches = roadNoise(p * vec2f(0.65, 0.18));
  let footprint = fwidth(p) * vec2f(18.,1.35);
  let spray = mix(roadNoise(p * vec2f(18.,1.35)), .5, smoothstep(.45,1.4,max(footprint.x,footprint.y)));
  let brine = .38*roadNoise(p*vec2f(4.4,.56) + patches) + .26*spray + .36*patches;
  let lane = fract((t - 0.9 + 0.08*sin(s*0.21) + 0.16*(patches-0.5))/3.65)*3.65;
  let path = abs(abs(lane - 1.825) - 0.86);
  let track = 1.0 - smoothstep(0.07, 0.46, path + 0.32*(brine-0.5) + 0.12*(grit-0.5));
  // Damp curves left by different sets of wheels. A dry salt lip
  // outlines the wet tracks, while remelted snow collects at the curb.
  let rim = 1. - smoothstep(.03,.2,abs(path - .33 + .17*(brine-.5)));
  let salt = brine*brine * (1. - track*.94) * (.31 + .83*grit + .53*rim) * smoothstep(.12,.6,patches);
  let curb = ${layout==='reversible'?'min(13.2-p.x,p.x+6.96)':'min(13.2-t,t-.6)'};
  let fringe = curb + .58*(patches-.5) + .38*(spray-.5) + .34*(grit-.5);
  let runout = select(1.38,.51,t<6.);
  let slush = (1. - smoothstep(.055,runout,fringe)) * (.21 + 1.47*brine*brine);
  let bank = 1. - smoothstep(.05,runout*.47,fringe);
  let pool = smoothstep(.43,.74,1. - patches + .24*(.5-spray) + .23*(.5-grit));
  var wet = saturate(.19 + .44*track + .24*(.5-spray) + .22*(.5-grit)
                   + pool*(.40+.065*track) - .26*slush - bank);
  var col = base * (.61-.36*wet) * vec3f(.94,.97,1.);
  col += vec3f(.142,.14,.134)*salt;
  col = mix(col, snow*vec3f(.68,.64,.6)*(.48+grit), min(slush,1.));
  col = mix(col, snow*vec3f(1.07,1.1,1.17)*(.53+.67*brine), bank);
  col *= .21+.79*smoothstep(runout*.34,runout*.68,curb);
  // Québec has two-way traffic with double yellow paint. Pierre-Laporte
  // carries two separated carriageways, each with two dashed white lines.
  let wear = (0.52 + 0.38*spray) * smoothstep(0.04, 0.54, grit + 0.14*patches);
  let spacing = select(12.0, 9.0, qb > 0.5);
  let dashDist = abs((s + 998.5 + spacing*0.5) % spacing - spacing*0.5);
  let dashAA = 0.5*fwidth(s) + 0.005;
  let stripe = mix(1.0-smoothstep(1.5-dashAA,1.5+dashAA,dashDist),
                   3.0/spacing,smoothstep(1.5,spacing*0.5,dashAA));
  var yellow = roadBand(t, 0.86, 1.0, aa);
  var dash = (roadBand(t, 4.47, 4.62, aa) + roadBand(t, 8.12, 8.27, aa)) * stripe;
  var edge = roadBand(t, 11.86, 12.01, aa);
  if (qb > 0.5) {
    edge += yellow;
    yellow = roadBand(t, 4.37, 4.50, aa) + roadBand(t, 4.62, 4.75, aa);
    dash = roadBand(t, 8.12, 8.27, aa) * stripe;
  }
  ${regionPaint(layout,true)}
  ${layout==='single'?steelGrate(true):''}
  let paint = select(vec3f(0.8, 0.8, 0.78), vec3f(0.78, 0.6, 0.12), yellow > 0.0);
  col = mix(col, paint, saturate((yellow+dash+edge)*wear) * (1.0 - saturate(slush)*0.6));

  let finger = 0.03 + 0.065*smoothstep(0.41, 0.55, fract(t*10.0));
  var steel = mix(vec3f(0.035), vec3f(0.16, 0.15, 0.14), smoothstep(finger, finger+0.009, joint))*(0.42+roadRough);
  steel *= 0.13 + 0.87*smoothstep(0.008, 0.022, abs(joint-0.295));
  col = mix(col, steel, joints);

  let split = abs(cuts.x);
  let fissure = cuts.y;
  if (fissure < 2.0) {
    let crack = abs(fissure - 0.49*roadNoise(p*3.0) - 0.25*roadNoise(p*10.0));
    col *= 0.055 + 0.945*smoothstep(0.032, 0.135, crack);
    col += vec3f(0.07, 0.06, 0.05) * (1.0-smoothstep(0.13, 0.19, crack)) * smoothstep(0.08, 0.14, crack);
  }
  if (cuts.x < 0.) {
    let row = abs(fract((s+2.)*.25)*4.-2.);
    col *= 1.-.78*(1.-smoothstep(.016,.125,row+.085*(grit-.5)))*smoothstep(0.,.23,gap);
  }
  let lip = 1.-smoothstep(.17,.69,split);
  if (split < 1.15) {
    let fracture = split - 0.22*roadNoise(p*8.5) - 0.46*roadNoise(p*2.3);
    col = mix(0.11*vec3f(0.85, 0.76, 0.63)*(0.3+roadRough), col, smoothstep(0.0, 0.17, fracture));
    col *= 0.21 + 0.79*smoothstep(0.02, 0.18, abs(fracture));
    let torn = (1.0-smoothstep(0.08, 0.42, abs(fracture))) * (0.35 + 0.65*roadRough);
    col *= 0.16 + 0.84*smoothstep(0.01, 0.29, split);
    let aggregate = vec3f(0.21, 0.175, 0.13) * (0.21 + 0.9*roadRough + 0.45*roadNoise(p*24.0));
    col = mix(col, aggregate, torn*.77);
    col *= 1. - lip*.52;
    col += vec3f(.13,.122,.1)*torn*smoothstep(.57,.77,grit);
  }
  col *= 1.-.32*gap;

  if (top < 0.5) { return vec4f(vec3f(.023,.022,.024)*(.32 + roadRough + patches*.51), 0.01); }
  return vec4f(col, wet*(1.-lip)*(1.-gap));
}

fn roadBand(x: f32, a: f32, b: f32, aa: f32) -> f32 {
  return smoothstep(a-aa, a+aa, x) * (1.0 - smoothstep(b-aa, b+aa, x));
}

fn roadNoise(p: vec2f) -> f32 {
  let f = smoothstep(vec2f(0.0), vec2f(1.0), fract(p));
  let i = floor(p);
  let h = fract(sin(vec4f(dot(i, vec2f(41.3, 289.1)), dot(i+vec2f(1.0, 0.0), vec2f(41.3, 289.1)),
    dot(i+vec2f(0.0, 1.0), vec2f(41.3, 289.1)), dot(i+1.0, vec2f(41.3, 289.1))))*15731.743);
  return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y);
}`);

// Analytic lights for the three nearest lamp pairs. Add their combined diffuse
// and specular contribution before the material goes through fog and bloom.
const lampsFor = spec=>wgslFn(`
fn roadLamps(deck: vec2f, top: f32, p: vec3f, eye: vec3f, failure: f32, qb: f32,
             surface: vec4f, rough: f32) -> vec3f {
  if (top <= 0.5) { return vec3f(0.0); }
  let v = normalize(eye - p);
  let x = deck.x + qb*(${QB_ROAD.offset.toFixed(1)});
  let r = max(rough, 0.08);
  let a2 = r*r*r*r;
  var light = vec3f(0.0);
  for (var k = -1; k <= 1; k++) {
    for (var side = -1; side <= 1; side += 2) {
      let lamp=bridgeLamp(deck.y,f32(side),f32(k),qb>.5,failure);
      if(lamp.w==0. || abs(deck.y-lamp.z)>lamp.y*2.68) { continue; }
      let ray = vec3f(lamp.x-x, lamp.y, deck.y-lamp.z);
      let d2 = dot(ray, ray);
      let l = ray * inverseSqrt(d2);
      let h = normalize(l + v);
      let nh = max(h.y, 0.0);
      let d = nh*nh*(a2-1.0) + 1.0;
      let distribution = a2 / (3.14159*d*d);
      let fresnel = 0.04 + 0.96*pow(1.0 - saturate(dot(v, h)), 5.0);
      let falloff = smoothstep(0.35, 0.75, l.y) * max(l.y, 0.0) * 83.0 / (d2 + 1.0);
      light += vec3f(1.0, 0.74, 0.46) * falloff *
        (surface.rgb / 3.14159 + distribution*fresnel*0.25*(0.4 + surface.a));
    }
  }
  return light;
}`,[wgslFn(regionalLampLookup(spec,true))]);

export function roadSurface(mat, u, gap, road, qb) {
  const p = uv();
  const joint = p.y.abs().sub(PL.tower).abs().min(p.y.abs().sub(PL.anch).abs());
  const joints = smoothstep(.32, .38, joint).oneMinus();
  const duv = asphaltUV(p).toVar();
  const base = mix(texture(mat.map, duv).rgb, texture(mat.map, duv.yx.mul(.41).add(.32)).rgb, .24);
  const roadRough = texture(mat.roughnessMap, duv).g.toVar();
  const snow = texture(road.snow, p.mul(vec2(.32, .14))).rgb;
  const distances = Fn(() => {
    const closest = vec2(5).toVar();
    Loop(u.cuts.array.length, ({ i }) => {
      const dist = damage(p.yx, u.cuts.element(i), u.open.element(i), u.fatigue.element(i));
      closest.assign(closest.min(dist));
    });
    return closest;
  })();
  const surface = asphaltFor(road.spec?.layout)(p, base, roadRough, snow, joint, joints, distances,
    gap, normalGeometry.y, qb ? 1 : 0).toVar();
  const rough = mix(.88, .245, surface.a).mul(roadRough.mul(.5).add(.61));
  const roof=overhead[road.spec?.id ?? (qb?'qb':'pl')];
  if (roof) mat.aoNode = mix(.76, 1, smoothstep(roof[1]-32, roof[1], p.y.sub(roof[0]).abs()));
  mat.colorNode = surface.rgb;
  mat.roughnessNode = mix(rough, .37, joints);
  mat.normalNode = normalMap(texture(mat.normalMap, duv).xyz,
    uniform(mat.normalScale).mul(surface.a.mul(.62).oneMinus()));
  const failure = uniform(0).onRenderUpdate(() => road.lampFail.value);
  mat.emissiveNode = lampsFor(road.spec)(p, normalGeometry.y, positionLocal, uniform(road.camLocal.value),
    failure, qb && !road.spec ? 1 : 0, surface, mat.roughnessNode);
}
