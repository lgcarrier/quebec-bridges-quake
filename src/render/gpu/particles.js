// All effects share the original simulation buffers and event clocks. Native
// WebGPU points are one pixel, so screen-sized particles use instanced quads.
import {
  AdditiveBlending, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry,
  Mesh, NodeMaterial, NormalBlending, PlaneGeometry,
} from 'three/webgpu';
import {
  attribute, cameraProjectionMatrix, dot, exp, float, mix, modelViewMatrix,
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
  mat.vertexNode = cameraProjectionMatrix.mul(mv.add(vec4(rotated.mul(origin.w),0,0)));
  const mask = smoothstep(.8,4,mv.z.negate());
  const light = dot(rotated, vec2(-1,1)).mul(.4).add(.47);
  const params = varying(vec4(phase.x.mul(mask), phase.z, phase.w, light));
  const curl = texture(tile,corner.add(.5)).gb.sub(.5);
  const scale = params.y.mul(1.6).sin().mul(.12).add(.87);
  const field = texture(tile,corner.mul(scale).add(.5).add(curl.mul(.16))).r;
  const dist = dot(corner,corner);
  const density = smoothstep(.15,.84,field.add(.23).sub(dist.mul(3.1))).mul(smoothstep(.14,.25,dist).oneMinus());
  const lit = params.w.add(field.mul(.81)).sub(.32).saturate();
  const dust = mix(vec3(.073,.067,.066),vec3(.58,.435,.31),lit);
  const mist = mix(vec3(.27,.34,.43),vec3(1.64,1.37,1.2),lit);
  mat.fragmentNode = vec4(mix(dust,mist,params.z), density.mul(params.x));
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
