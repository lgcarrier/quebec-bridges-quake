import { MeshBasicNodeMaterial, Vector2 } from 'three/webgpu';
import { uniform, uv, texture, vec4, vec3 } from 'three/tsl';
import { PANE } from '../../sim/shards.js';

export function impactMaterial(map) {
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false });
  const centre = uniform(new Vector2()), age = uniform(0), size = uniform(1);
  material.uniforms = { centre, age, size };
  const offset = uv().sub(.5);
  const pane = centre.add(offset.mul(size).div(uniform(new Vector2(PANE.width, PANE.height))));
  const radius = offset.length();
  const mark = texture(map);
  const flare = radius.mul(-17).sub(age.mul(18)).exp();
  const travel = age.mul(3.3).sub(radius).smoothstep(-.08, .015);
  const opacity = mark.a.mul(travel).mul(.89).add(flare).saturate();
  const bound = pane.sub(.5).abs();
  const mask = bound.x.max(bound.y).lessThanEqual(.5).and(opacity.greaterThanEqual(.008));
  const color = mark.rgb.mul(mark.rgb).mul(1.45).add(vec3(2.1, 1.85, 1.6).mul(flare));
  material.fragmentNode = vec4(color, mask.select(opacity, 0));
  return material;
}
