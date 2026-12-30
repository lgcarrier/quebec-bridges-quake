import {
  AdditiveBlending, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry,
  Mesh, MeshBasicNodeMaterial, MeshLambertNodeMaterial, MeshStandardNodeMaterial, PlaneGeometry,
} from 'three/webgpu';
import {
  attribute, cameraProjectionMatrix, diffuseColor, modelViewMatrix, normalViewGeometry, positionGeometry,
  positionLocal, reference, screenSize, smoothstep, step, texture, uv, vec2, vec3, vec4, varying, wgslFn,
} from 'three/tsl';

// Same packed linear response as facades.js. Compute the floor counts
// at vertices so that integer bays and whole floors span each elevation.
const facadeUV = wgslFn(/* wgsl */ `
fn facadeUV(w: vec4f) -> vec4f {
  let kind = floor(w.w + .0001);
  let seed = w.w - kind;
  let storey = select(select(3.75, 6.8, kind == 4.), 3.1, kind <= 3. || kind == 7.);
  let h = max(w.z, 1.);
  let floors = max(1., floor(h / storey + .5));
  let level = w.y * floors / h;
  return vec4f(vec2f(w.x, level) + floor(seed * vec2f(8., 64.)), level, w.w);
}`);

const facadeLayer = wgslFn(/* wgsl */ `
fn facadeLayer(kind: f32, storey: f32) -> f32 {
  if (storey < 1.) {
    if (kind == 1.) { return 11.; }
    if (kind >= 5. && kind <= 7.) { return 10.; }
  } else if (kind == 4.) { return 8.; }
  return kind;
}`);

export function buildingMaterial(panels) {
  const m = new MeshStandardNodeMaterial();
  const w = varying(facadeUV(attribute('aWall', 'vec4')));
  const kind = w.w.add(.0001).floor();
  const seed = w.w.sub(kind);
  const panel = texture(panels, w.xy.div(8)).depth(facadeLayer(kind, w.z)).toVar();
  const sky = smoothstep(0, 8, w.z).mul(.72).add(.42);
  m.colorNode = attribute('color', 'vec3').mul(panel.r, 1.275)
    .add(vec3(.044, .081, .122).mul(sky, panel.g))
    .add(vec3(.56, .59, .64).mul(panel.b));
  m.emissiveNode = vec3(1.45, seed.mul(.28).add(.67), seed.mul(.3).add(.28)).mul(panel.a);
  m.roughnessNode = panel.g.mul(-.63).add(.84);
  m.metalnessNode = panel.g.mul(.16);
  return m;
}

// A WebGPU point covers a single pixel. Draw a single batch of quads with
// diameter in physical pixels for the glow and flicker during the quake.
export function streetlights(positions, colors, u) {
  const geom = new InstancedBufferGeometry().copy(new PlaneGeometry(1, 1));
  geom.instanceCount = positions.length / 3;
  geom.setAttribute('lampPos', new InstancedBufferAttribute(positions, 3));
  geom.setAttribute('lampColor', new InstancedBufferAttribute(colors, 3));
  const m = new MeshBasicNodeMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false,
  });
  const pos = attribute('lampPos', 'vec3');
  const view = modelViewMatrix.mul(vec4(pos, 1));
  const clip = cameraProjectionMatrix.mul(view);
  const px = reference('value', 'float', u.uPx).div(view.z.negate());
  const size = px.mul(2.2).clamp(1.5, 28);
  const offset = positionGeometry.xy.mul(size, 2, clip.w).div(screenSize);
  m.vertexNode = vec4(clip.xy.add(offset), clip.zw);

  const time = reference('value', 'float', u.uTime);
  const h = pos.xz.dot(vec2(12.9898, 78.233)).sin().mul(43758.5453).fract();
  const flicker = step(h, reference('value', 'float', u.uFlick).mul(0.6));
  const off = flicker.mul(step(0.5, time.mul(h.mul(9).add(3)).add(h).fract()));
  const intensity = px.mul(0.7).clamp(0.25, 1).mul(off.oneMinus());
  const tint = varying(attribute('lampColor', 'vec3').mul(intensity));
  const r = uv().mul(2).sub(1).lengthSq();
  m.maskNode = r.lessThanEqual(1);
  m.colorNode = tint.mul(r.mul(-5).exp().add(r.mul(-40).exp().mul(0.6)), 2.2);
  return new Mesh(geom, m);
}

export function foliageMaterial(map, time, near) {
  const m = new MeshLambertNodeMaterial({ map, side: DoubleSide, alphaTest: 0.34 });
  m.normalNode = normalViewGeometry;
  m.emissiveNode = diffuseColor.rgb.mul(0.34);
  if (near) {
    const t = reference('value', 'float', time);
    // In NodeMaterial, positionLocal already includes the instance transform.
    const bend = attribute('bend', 'vec3');
    const wind = t.mul(1.46).add(bend.z).sin().add(t.mul(3.72).add(bend.z.mul(1.71)).sin().mul(0.35));
    const d = bend.xy.mul(wind, positionGeometry.y, positionGeometry.y);
    m.positionNode = positionLocal.add(vec3(d.x, 0, d.y));
  }
  return m;
}
