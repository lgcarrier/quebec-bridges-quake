// All effects share the original simulation buffers and event clocks. Native
// WebGPU points are one pixel, so screen-sized particles use instanced quads.
import {
  AdditiveBlending, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry,
  Mesh, NodeMaterial, NormalBlending, PlaneGeometry,
} from 'three/webgpu';
import {
  attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, dot, exp, float, mix, modelViewMatrix,
  positionGeometry, reference, smoothstep, texture, uniform, varying, vec2,
  vec3, vec4, viewportSize, wgslFn,
} from 'three/tsl';

function transparent(additive = false) {
  return Object.assign(new NodeMaterial(), {
    transparent:true, depthWrite:false, fog:false, side:DoubleSide, forceSinglePass:true,
    blending:additive ? AdditiveBlending : NormalBlending,
  });
}

const q = positionGeometry.xy;
const corner = varying(q);

// Keep the same world-space snow volume and air motion as winterAir.js.
const blowingSnow = wgslFn(`
fn blowingSnow(seed: vec4f, corner: vec2f, air: vec4f, eye: vec3f, view: mat4x4f) -> vec4f {
  let scale=.8+.65*seed.w;
  let phase=air.z*(.7+seed.y)+seed.z*31.;
  let sink=.71+.84*seed.w;
  let box=vec3f(70.,25.,70.);
  let wind=vec3f(scale*air.x,0.,scale*air.y);
  let start=seed.xyz*box+vec3f(sin(phase)*.55,-air.z*sink+.27*cos(phase),.46*cos(phase));
  let p=(fract((start+wind-eye)/box+.5)-.5)*box;
  let v=(view*vec4f(p,0.)).xyz;
  let flow=(view*vec4f(air.w*scale+.44*cos(phase),-sink,-.4*air.w*scale,0.)).xy;
  let u=normalize(flow+vec2f(.0001));
  let w=.028+.044*seed.w;
  let shift=corner.x*u*(w+.027*length(flow))+corner.y*vec2f(-u.y,u.x)*w;
  let opacity=(.27+.46*seed.w)*smoothstep(1.65,4.,-v.z)*
    (1.-smoothstep(.64,1.,max(abs(p.y)*.08,max(abs(p.x),abs(p.z))/35.)));
  return vec4f(v.xy+shift,v.z,opacity);
}`);

export function flurryMaterial(wind) {
  const mat = transparent();
  const p = blowingSnow(attribute('seed','vec4'), q, uniform(wind), cameraPosition, cameraViewMatrix).toVar();
  mat.vertexNode = cameraProjectionMatrix.mul(vec4(p.xyz,1));
  const k = dot(corner,corner).mul(4).oneMinus().max(0);
  mat.fragmentNode = vec4(1.14,1.1,1.04,k.mul(k).mul(varying(p.w)));
  return mat;
}

export function shaftMaterial() {
  const mat = transparent(true);
  const mv = modelViewMatrix.mul(vec4(positionGeometry,1));
  const light = varying(vec4(attribute('sampleRay','vec3'),mv.z.negate()));
  mat.vertexNode = cameraProjectionMatrix.mul(mv);
  const k = light.y.mul(light.y).oneMinus();
  const f = smoothstep(3,14,light.w).mul(smoothstep(33,104,light.w).oneMinus());
  const d = smoothstep(0,.16,light.x).mul(smoothstep(.22,1,light.x).oneMinus());
  mat.fragmentNode = vec4(1,.56,.26,f.mul(k).mul(k).mul(d).mul(light.z));
  return mat;
}

export function particleQuads(source, px, additive, soft) {
  const geo = new InstancedBufferGeometry().copy(new PlaneGeometry(1, 1));
  for (const [key, attr] of Object.entries(source.attributes)) {
    const instanced = new InstancedBufferAttribute(attr.array, attr.itemSize).setUsage(attr.usage);
    geo.setAttribute(key === 'position' ? 'centerPosition' : key, instanced);
  }
  geo.instanceCount = source.attributes.position.count;
  const mat = transparent(additive);
  const mv = modelViewMatrix.mul(vec4(attribute('centerPosition','vec3'), 1));
  const clip = cameraProjectionMatrix.mul(mv);
  const size = attribute('aSize','float').mul(reference('value','float',px))
    .div(mv.z.negate().max(.5)).clamp(0,256);
  mat.vertexNode = clip.add(vec4(q.mul(size).mul(2).div(viewportSize).mul(clip.w), 0, 0));
  const color = varying(attribute('aCol','vec4'));
  const r = dot(corner, corner).mul(4).min(1);
  const alpha = soft ? exp(r.mul(-2.6)).mul(r.oneMinus()) : exp(r.mul(-6)).mul(r.lessThan(1).select(1,0));
  mat.fragmentNode = vec4(soft ? color.rgb : color.rgb.mul(alpha), color.a.mul(alpha));
  return new Mesh(geo, mat);
}

export function concretePlume(tile) {
  const mat = transparent();
  const origin = attribute('origin','vec4'), phase = attribute('phase','vec4');
  const mv = modelViewMatrix.mul(vec4(origin.xyz,1));
  const c = phase.y.cos(), s = phase.y.sin();
  const rotated = vec2(c.mul(q.x).sub(s.mul(q.y)), s.mul(q.x).add(c.mul(q.y)));
  const shift = rotated.mul(origin.w);
  mat.vertexNode = cameraProjectionMatrix.mul(mv.add(vec4(shift,0,0)));
  const clearance = varying(origin.y.add(dot(shift,modelViewMatrix.element(1).xy)).add(phase.w.min(0)));
  const mask = smoothstep(1.4,origin.w.mul(.54).add(5),mv.z.negate());
  const light = dot(rotated, vec2(-1,.6)).mul(.71).add(.46);
  const params = varying(vec4(phase.x.mul(mask), phase.z, phase.w.max(0), light));
  const curl = texture(tile,corner.add(.5)).gb.sub(.5);
  const scale = params.y.mul(1.3).sin().mul(.11).add(.81);
  const coord = corner.mul(scale).add(.5).add(curl.mul(.26));
  const field = texture(tile,coord).r;
  const shadow = texture(tile,coord.add(vec2(-.052,.029))).r;
  const dist = dot(corner,corner);
  const density = smoothstep(.21,.92,field.add(.24).sub(dist.mul(2.8))).mul(smoothstep(.14,.25,dist).oneMinus());
  const lit = params.w.add(field.sub(shadow).mul(.91)).add(dist.mul(.26)).saturate();
  const dust = mix(vec3(.052,.055,.062),vec3(.84,.62,.43),lit.mul(lit));
  const mist = mix(vec3(.27,.34,.43),vec3(1.64,1.37,1.2),lit);
  mat.fragmentNode = vec4(mix(dust,mist,params.z), density.mul(params.x).mul(smoothstep(0,.73,clearance.abs())));
  return mat;
}

// Rotating mist, stretched filings and flat ripples emitted by the train
// and by vehicles entering the river. All positions are in the bridge frame.
const plumePosition = wgslFn(/* wgsl */ `
fn plumePosition(place: vec4f, motion: vec4f, life: vec4f, age: f32, rel: vec2f,
                 view: mat4x4f, projection: mat4x4f) -> vec4f {
  let k = age / life.x;
  var p = place.xyz + motion.xyz * age;
  p.y -= .5 * motion.w * age * age;
  if (k <= 0. || k >= 1. || p.y < -.6) { return vec4f(2.,2.,2.,1.); }
  let d = life.y + life.z * k;
  var mv = view * vec4f(p,1.);
  if (life.w < 0.) {
    mv += view * vec4f(rel.x * d, 0., rel.y * d, 0.);
  } else if (life.w > 0.) {
    let vel = (view * vec4f(motion.xyz - vec3f(0.,age*motion.w,0.),0.)).xy;
    let u = normalize(vel + vec2f(.0001));
    mv += vec4f(d * (rel.x * u * life.w + rel.y * vec2f(-u.y,u.x)),0.,0.);
  } else {
    let a = place.x * 31.9 + place.z * 4. + k * 2.;
    let rot = mat2x2f(cos(a),sin(a),-sin(a),cos(a));
    mv += vec4f(rot * (rel * d),0.,0.);
  }
  return projection * mv;
}`);

export function sprayMaterial(additive, sheet) {
  const mat = transparent(additive);
  const clock = uniform(0);
  mat.uniforms = { clock };
  const place = attribute('place','vec4'), motion = attribute('motion','vec4');
  const life = attribute('life','vec4'), tint = attribute('tint','vec4');
  const age = clock.sub(place.w), k = age.div(life.x);
  mat.vertexNode = plumePosition(place, motion, life, age, q, modelViewMatrix, cameraProjectionMatrix);
  const opacity = tint.a.mul(smoothstep(0,.069,k)).mul(smoothstep(.28,1,k).oneMinus());
  const color = varying(vec4(tint.rgb, opacity));
  const xy = corner.mul(2), r = dot(xy,xy);
  let w = float(1).sub(r).max(0);
  if (!additive) {
    const mode = varying(life.w);
    const n = texture(sheet,xy.mul(.47).add(.5)).r;
    const grit = texture(sheet,xy.mul(2.61).add(.5)).r;
    const edge = r.add(n.sub(.5).mul(.3)).add(grit.sub(.5).mul(.23));
    const ring = smoothstep(.45,.91,edge).mul(smoothstep(.77,1,edge).oneMinus()).mul(smoothstep(.35,.81,grit));
    const vapor = smoothstep(.13,.66,w.mul(n.add(n.mul(n)).add(grit.mul(.38)))).mul(w.pow(.82));
    const spray = w.mul(smoothstep(.09,.76,n.mul(grit).mul(2)));
    w = mode.lessThan(0).select(ring,mode.equal(0).select(vapor,spray));
  }
  mat.fragmentNode = vec4(color.rgb, color.a.mul(r.greaterThan(1).select(0,w)));
  return mat;
}
