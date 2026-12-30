// positionLocal already includes the instance transform in WebGPURenderer.
// All displacements below use bridge coordinates, in metres. The shadow pass
// consumes the same positionNode, including the falling slabs and floor beams.
import { MeshBasicNodeMaterial, MeshStandardNodeMaterial } from 'three/webgpu';
import {
  Fn, Loop, attribute, float, instanceIndex, materialColor, mix, normalLocal, normalViewGeometry, positionGeometry, positionLocal,
  positionView, smoothstep, texture, uniform, uniformArray, uv, varyingProperty, vec2, vec3, vec4, wgslFn,
} from 'three/tsl';
import { PL } from '../../sim/constants.js';
import { roadSurface } from './roadSurface.js';

const convert = material => Object.assign(material.isMeshBasicMaterial
  ? new MeshBasicNodeMaterial() : new MeshStandardNodeMaterial(), material);
const live = ref => uniform(ref.value).onRenderUpdate(() => ref.value);
const controls = new WeakMap();
function motion(source) {
  if (!controls.has(source)) {
    const nodes = { time: live(source.uDTime), quake: live(source.uQuake) };
    if (source.uRear) Object.assign(nodes, {
      step: live(source.uStep), rear: uniform(source.uRear.value),
      cuts: uniformArray(source.uGapRect.value), open: uniformArray(source.uGapOpen.value),
      fatigue: uniformArray(source.uFatigue.value),
    });
    controls.set(source, nodes);
  }
  return controls.get(source);
}

// Match sim/constants.js deckDisp and roadDisp. The fourth argument to the
// suspension bridge motion selects which side of the joint a whole slab is on.
const laporte = wgslFn(`
fn laporteDrift(p: vec3f, time: f32, quake: f32, panel: f32, drop: f32) -> vec3f {
  let s = -p.z;
  let a = abs(s);
  var vert = 0.0;
  var side = 0.0;
  if (a < ${PL.tower}) {
    vert = cos(3.14159265 * s / ${2 * PL.tower});
    side = 0.3 + 0.7 * vert;
  } else if (a < ${PL.anch}) {
    let k = (a - ${PL.tower}) / ${PL.side};
    vert = 0.45 * sin(3.14159265 * k);
    side = 0.3 * (1.0 - k);
  }
  let dy = quake * vert * (1.25 * sin(0.02856*s - 2.417*time) +
    0.55 * sin(0.0698*s + 3.696*time + 1.3) + 0.035*p.x*sin(2.856*time + s*0.0125));
  let dx = quake * side * 0.9 * sin(2.027*time + s*0.0042);
  return vec3f(dx, dy + select(0.0, drop, panel > ${PL.tower}), 0.0);
}`);

const quebec = wgslFn(`
fn quebecDrift(p: vec3f, time: f32, quake: f32, height: f32) -> vec3f {
  let s = -p.z;
  let a = abs(s);
  let e = select(select(0.15, 0.25 + 0.75 * (274.5 - a) / 177.0, a < 274.5), 1.0, a < 97.5);
  let hk = clamp(height / 104.0, 0.0, 1.2);
  return quake * vec3f((0.9*e + 0.6*hk) * sin(1.83*time + s*0.006),
    e*0.9*sin(2.61*time - s*0.017 + 0.4), 0.0);
}`);

// xyz is the displacement, w identifies the torn face in the asphalt shader.
const slabCut = wgslFn(`
fn slabCut(p: vec3f, panel: vec2f, g: vec4f, elapsed: f32, height: f32) -> vec4f {
  if (elapsed < 0.0 || panel.x <= g.x || panel.x >= g.y || panel.y <= g.z || panel.y >= g.w) {
    return vec4f(0.0);
  }
  let seed = fract(sin(panel.x * 3.13 + panel.y * 7.21) * 471.7);
  let across = (panel.y-g.z)/(g.w-g.z);
  let age = max(0.0,elapsed - .055*(panel.x-g.x) - .16*across - .1*seed);
  let lift = sin(min(1.,age*2.4)*3.14159);
  let ft = max(0.,age - .49 - .19*seed);
  let roll = (seed-.5)*min(3.8,ft*2.6);
  let side = p.x-panel.y;
  let angle = min(1.4,age*age*(1.3+1.2*seed)) + ft*(.48+.61*seed);
  let r = panel.x + 2.0 + p.z;
  var d = vec3f(side*(cos(roll)-1.) + ft*(seed-.5)*2.4,
    (.19+seed*.31)*lift - r*sin(angle) + side*sin(roll)*cos(angle) - 4.9*ft*ft,
    r*(cos(angle)-1.) + side*sin(roll)*sin(angle) + ft*(.1+seed));
  // Rotate mounted hardware with the slab around its hinge.
  d += height*vec3f(-sin(roll),cos(roll)*cos(angle)-1.,cos(roll)*sin(angle));
  if (age > 5.0) { d = vec3f(0.0, -500.0, 0.0) - p; }
  return vec4f(d, clamp(elapsed, 0.0, 1.0));
}`);

const slabWave = wgslFn(`
fn slabWave(p: vec3f, panel: vec2f, rear: vec4f, d: vec4f, height: f32) -> vec4f {
  if (panel.x < rear.y || panel.x >= rear.z || d.w > 0.0) { return d; }
  let time = (rear.x - panel.x) / rear.w;
  let seed = fract(sin(panel.x*6.18 + panel.y*3.1) * 751.2);
  let age = max(0.0, time - 0.14*seed);
  let rest = select(6.28318, 3.14159, seed < 0.5);
  let angle = mix(age*(1.18 + seed), rest, smoothstep(2.17, 2.87, age)) *
    select(1.0, -1.0, seed < 0.28);
  let r = panel.x + p.z;
  var delta = d.xyz + vec3f(age * sign(panel.y - 5.0) * (1.8 + seed*2.4),
    0.36 * sin(9.0*time + seed) * smoothstep(-0.66, 0.0, time) * exp(-age*2.0) -
      r * sin(angle) - 4.905*age*age,
    r*(cos(angle) - 1.0) + age*(3.2 + seed*2.4));
  delta += height*vec3f(0.,cos(angle)-1.,sin(angle));
  if (age > 4.3) { delta.y = -500.0; }
  return vec4f(delta, max(d.w, smoothstep(-0.3, 0.07, time)));
}`);

const floorCut = wgslFn(`
fn floorCut(s: f32, cut: vec4f, elapsed: f32) -> f32 {
  return select(-1.0, elapsed - 0.03*max(0.0, s - cut.x),
    s > cut.x - 4.6 && s < cut.y + 4.6 && elapsed >= 0.0);
}`);

const floorBreak = wgslFn(`
fn floorBreak(p: vec3f, center: vec2f, rear: vec4f, cut: f32) -> vec3f {
  let s = center.y;
  let age = max(cut, select(-1.0, (rear.x - s) / rear.w, s >= rear.y && s < rear.z));
  if (abs(center.x) >= 13.0 || age <= 0.0) { return vec3f(0.0); }
  let angle = min(age, 2.0) * 0.51;
  return vec3f(p.x*(cos(angle)-1.0),
    -abs(p.x)*sin(angle) - 5.0*age*age - select(0.0, 500.0, age > 3.0), 0.0);
}`);

export function deckMaterial(source, opts, uniforms) {
  const mat = convert(source);
  const u = motion(uniforms);
  const gap = opts.road && varyingProperty('float', 'vDeckGap');
  const sheet = opts.floor && girderSurface(mat);
  mat.positionNode = Fn(() => {
    const p = positionLocal;
    const panel = opts.panel && attribute('aPanel', 'vec2');
    let drift = opts.qb ? quebec(p, u.time, u.quake.mul(.38), 48)
      : laporte(p, u.time, u.quake, panel ? panel.x : p.z.negate(), u.step);
    if (opts.cable) {
      const saddle = towerDrift(p.y, p.z.sub(p.z.sign().mul(PL.tower)), u);
      const free = smoothstep(PL.anch - 12, PL.anch - 3, p.z.abs()).oneMinus();
      drift = mix(drift, saddle, smoothstep(61, 127, p.y)).mul(free);
    }
    if (panel) {
      const height=opts.upright ? attribute('aHeight','float') : float(0);
      const displacement = vec4(drift, 0).toVar();
      Loop(uniforms.uGapRect.value.length, ({ i }) => {
        displacement.addAssign(slabCut(p, panel, u.cuts.element(i), u.open.element(i), height));
      });
      const wave = slabWave(p, panel, u.rear, displacement, height).toVar();
      if (gap) gap.assign(wave.w);
      return p.add(wave.xyz);
    }
    if (opts.floor) {
      sheet.assign(girderUV(p));
      // The midpoint, shared by all vertices, keeps the two outer trusses intact.
      const center = attribute('aMember', 'vec2');
      const age = float(-1).toVar();
      Loop(uniforms.uGapRect.value.length, ({ i }) => {
        age.assign(age.max(floorCut(center.y, u.cuts.element(i), u.open.element(i))));
      });
      drift = drift.add(floorBreak(p, center, u.rear, age));
    }
    if (opts.edge) {
      const tear = attribute('aTear','vec2');
      const s = tear.y, cut = tear.x.toUint();
      const dt = u.open.element(cut).sub(p.z.negate().sub(u.cuts.element(cut).x).mul(.055));
      const lift = smoothstep(.02,.29,dt).oneMinus().mul(1.25);
      const gone = s.greaterThanEqual(u.rear.y).and(s.lessThan(u.rear.z.min(u.rear.x)));
      drift = drift.sub(vec3(0, lift.add(gone.select(500, 0)), 0));
    }
    return p.add(drift);
  })();
  if (opts.road) roadSurface(mat, u, gap, opts.road, opts.qb);
  return mat;
}

function towerDrift(y, localZ, u) {
  const height = y.div(127).clamp();
  const x = u.time.mul(1.7).add(.7).sin().mul(.6);
  const z = u.time.mul(1.31).add(localZ.mul(.01)).sin().mul(1.1);
  return vec3(x, 0, z).mul(height.mul(height)).mul(u.quake);
}

export function towerMaterial(source, uniforms) {
  const mat = convert(source);
  const u = motion(uniforms);
  mat.positionNode = positionLocal.add(towerDrift(positionLocal.y, positionLocal.z, u));
  const band = positionGeometry.y.sub(10).div(5.75).add(.5).fract().sub(.5).abs();
  const splice = smoothstep(.008, .026, band).oneMinus();
  const runoff = smoothstep(.78, .91, texture(mat.roughnessMap, uv().mul(vec2(1.67, .47))).g);
  mat.colorNode = materialColor.rgb.mul(mix(vec3(1), vec3(.81,.72,.63), runoff)).mul(splice.mul(.33).oneMinus());
  return mat;
}

function girderUV(p) {
  const n = normalLocal.normalize().abs();
  const planar = n.x.greaterThan(.6).select(p.zy, n.y.greaterThan(.6).select(p.xz, p.xy));
  return planar.mul(vec2(.23, .28)).add(vec2(.618034, .414214).mul(float(instanceIndex)).fract());
}

function girderSurface(mat) {
  const sheet = varyingProperty('vec2', 'vSteelUV');
  const rough = texture(mat.roughnessMap, sheet).g;
  const splice = smoothstep(.41, .5, positionGeometry.z.abs());
  const oxide = smoothstep(.84, .96, rough).mul(splice.mul(.58).add(.42));
  mat.colorNode = materialColor.rgb.mul(mix(vec3(1), vec3(.88, .54, .36), oxide), splice.mul(.21).oneMinus());
  mat.roughnessNode = rough.mul(mat.roughness);
  // NormalMapNode derives its frame from the unit box UVs. Use the same
  // projected steel coordinates for the tangent frame and the normal map.
  const n = normalViewGeometry;
  const a = positionView.dFdy().cross(n), b = n.cross(positionView.dFdx());
  const du = sheet.dFdx(), dv = sheet.dFdy();
  const tangent = a.mul(du.x).add(b.mul(dv.x));
  const bitangent = a.mul(du.y).add(b.mul(dv.y));
  const scale = tangent.dot(tangent).max(bitangent.dot(bitangent)).max(1e-20).inverseSqrt();
  const detail = texture(mat.normalMap, sheet).xyz.mul(2).sub(1);
  const xy = detail.xy.mul(uniform(mat.normalScale)).mul(scale);
  mat.normalNode = tangent.mul(xy.x).add(bitangent.mul(xy.y)).add(n.mul(detail.z)).normalize();
  return sheet;
}

export function trussMaterial(source, uniforms, amp, steel) {
  const mat = convert(source);
  const u = motion(uniforms);
  const sheet = steel && girderSurface(mat);
  mat.positionNode = Fn(() => {
    const p = positionLocal;
    if (sheet) sheet.assign(girderUV(p));
    return p.add(quebec(p, u.time, u.quake.mul(amp), p.y));
  })();
  return mat;
}
