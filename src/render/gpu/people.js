import { MeshStandardNodeMaterial } from 'three/webgpu';
import { attribute, texture, uv, vertexColor, wgslFn } from 'three/tsl';

const fabric = wgslFn(`
fn fabric(s: vec3f, st: vec2f, base: vec3f, face: vec3f) -> vec4f {
  let cloth = i32(s.x+.5);
  let foot = fwidth(st);
  let fiber = cos(st * vec2f(1470.,2540.)) * (1.-smoothstep(vec2f(.0006), vec2f(.003), foot));
  let yarn = sin(dot(st, vec2f(3260.,-1870.))) * (1.-smoothstep(.0003,.0014,foot.x+foot.y));
  var grain = (fiber.x+fiber.y)*.068+yarn*.12;
  if (cloth == 2) { grain = fiber.x*.25+fiber.y*.08+yarn*.18; }
  if (cloth == 6) {
    let seam = (st.y+.005*cos(st.x*21.))*13.;
    let centerDist = abs(fract(seam)-.5);
    let yarnWidth = max(.015,foot.y*13.);
    let stitch = 1.-smoothstep(0.,yarnWidth+.014,centerDist);
    grain += (1.-smoothstep(0.,.021,foot.y)) *
      (.043*cos(seam*6.283)-.33*stitch+.07*stitch*sin(st.x*960.));
  }
  if (cloth == 7) {
    grain = .16*sin(st.x*2197.+st.y*117.)*(1.-smoothstep(.0005,.003,foot.x));
  }
  if (cloth == 1) { return vec4f(mix(base,face*s.z,s.y),.58); }
  var rough = .72-grain*.34;
  if (cloth == 5) { rough = .27; }
  if (cloth == 3) { rough = .39; }
  if (cloth == 2) { rough = .91; }
  return vec4f(base*(1.+grain),rough);
}`);

export function winterFabric(atlas) {
  const m = new MeshStandardNodeMaterial();
  const surface = attribute('surface', 'vec3');
  const yarn = fabric(surface, uv(), vertexColor().rgb, texture(atlas).rgb).toVar();
  const cloth = surface.x.round();
  m.colorNode = yarn.rgb;
  m.roughnessNode = yarn.a;
  m.metalnessNode = cloth.equal(5).select(.8, 0);
  m.emissiveNode = yarn.rgb.mul(cloth.equal(3).select(.18, 0));
  return m;
}
