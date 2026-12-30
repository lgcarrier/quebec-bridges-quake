import { uniform, uv, vec2, wgslFn } from 'three/tsl';

// NDC y points upwards, but WebGPU target rows begin at the top. A surface
// within ~2 m belongs to the camera rig, which follows the car, not the world.
const previousUV = wgslFn(`
fn previousUV(coord: vec2f, depth: f32, reproject: mat4x4f) -> vec2f {
  let p = reproject * vec4f((coord-.5)*vec2f(2.,-2.),depth,1.);
  let h = p.xy * vec2f(.5,-.5)/max(.001,p.w)+.5;
  return select(h,coord,depth>.0275);
}`);

const resolve = wgslFn(`
fn resolvePair(current: vec3f, history: vec3f, a: vec3f, b: vec3f, c: vec3f, d: vec3f,
               coord: vec2f, old: vec2f, texel: vec2f, weight: f32) -> vec3f {
  let low = min(current,min(min(a,b),min(c,d)));
  let high = max(current,max(max(a,b),max(c,d)));
  let delta = abs(history-current)/(.055+abs(current)+abs(history));
  let reject = smoothstep(.15,.68,max(delta.x,max(delta.y,delta.z)));
  let motion = smoothstep(1.,12.,length((old-coord)/texel));
  let visible = all(abs(old-.5)<vec2f(.5));
  let trust = (1.-reject*(.58+.42*motion))*(1.-motion*.67);
  return mix(current,clamp(history,low,high),select(0.,weight*trust,visible));
}`);

export function temporalColor(scenePass, current, pair) {
  const texel=uniform(pair.texel);
  const weight=uniform(0).onRenderUpdate(()=>pair.weight);
  const dx=vec2(texel.x,0), dy=vec2(0,texel.y);
  const image=scenePass.getTextureNode();
  const depth=scenePass.getTextureNode('depth');
  const old=previousUV(uv(),depth.r,uniform(pair.reproject)).toVar();
  const history=scenePass.getPreviousTextureNode().sample(old).rgb;
  return resolve(current,history,image.sample(uv().add(dx)).rgb,image.sample(uv().sub(dx)).rgb,
    image.sample(uv().add(dy)).rgb,image.sample(uv().sub(dy)).rgb,uv(),old,texel,weight);
}
