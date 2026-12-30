// Sun, sky dome and a height/aerial fog patched into every three.js material.
import * as THREE from 'three';
import { gpu } from './backend.js';
export const SUN_AZ = 258; // art-directed low sun, west-southwest
export const SUN_EL = 8.5; // lift the key above the bridge parapet
const az = THREE.MathUtils.degToRad(SUN_AZ), el = THREE.MathUtils.degToRad(SUN_EL);
// world: X east, Z south
export const SUN_DIR = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
export const FOG = { color: new THREE.Color(0.58, 0.535, 0.51), sun: new THREE.Color(1.78, 0.97, 0.48), density: 0.00043, fall: 1 / 140, haze: 0.000014 };
const sunU = (Math.atan2(SUN_DIR.z, SUN_DIR.x) / (2 * Math.PI) + 0.5) % 1;

// The sun crosses the road nearly side-on. In play, favour the span ahead
// and use the short axis for tire and railing contact. The title camera
// needs the surrounding riverbank and buildings in the same shadow map.
export function fitSunShadow(shadow, driving) {
  const halfWidth = driving ? 50 : 190, halfHeight = driving ? 25 : 74;
  const camera = shadow.camera;
  camera.left = -halfWidth; camera.right = halfWidth;
  camera.top = halfHeight; camera.bottom = -halfHeight;
  camera.near = 1; camera.far = 620;
  camera.updateProjectionMatrix();
  shadow.bias = -0.000012;
  shadow.normalBias = 1.36 * halfHeight / shadow.mapSize.y;
  shadow.radius = Math.max(1.2, shadow.mapSize.y / 1024);
}

const across = new THREE.Vector3(SUN_DIR.z, 0, -SUN_DIR.x).normalize();
const up = new THREE.Vector3().crossVectors(SUN_DIR, across);
function snapToTexel(p, axis, size) {
  const at = p.dot(axis);
  p.addScaledVector(axis, Math.round(at / size) * size - at);
}

export function followSun(sun, car, [east, north]) {
  const target = car.getWorldPosition(sun.target.position);
  target.x += 20 * east; target.z -= 20 * north;
  // Stabilize the projection as the suspension moves between physics ticks.
  const {camera, mapSize} = sun.shadow;
  snapToTexel(target, across, (camera.right - camera.left) / mapSize.x);
  snapToTexel(target, up, (camera.top - camera.bottom) / mapSize.y);
  sun.position.copy(target).addScaledVector(SUN_DIR, 300);
  sun.target.updateMatrixWorld();
}

const glslVec = (v) => 'vec3(' + v.x.toFixed(5) + ',' + v.y.toFixed(5) + ',' + v.z.toFixed(5) + ')';
export const FOG_GLSL = /* glsl */ `
uniform vec3 uFogSunCol;
uniform vec4 uFogParams; // density, falloff, haze, unused
vec3 applyAtmos(vec3 col, vec3 viewPos, vec3 fogCol) {
  float dist = length(viewPos);
  vec3 wDir = normalize((vec4(viewPos, 0.0) * viewMatrix).xyz);
  float k = uFogParams.y;
  float h0 = max(cameraPosition.y, 0.0);
  float dy = wDir.y * dist;
  float integ = abs(dy) > 0.05 ? (exp(-k * h0) - exp(-k * max(h0 + dy, -20.0))) / (k * dy) : exp(-k * h0);
  float od = uFogParams.x * dist * max(integ, 0.0) + uFogParams.z * dist;
  float f = 1.0 - exp(-od);
  vec3 sunD = ${glslVec(SUN_DIR)};
  float s = max(dot(wDir, sunD), 0.0);
  vec3 c = mix(fogCol, uFogSunCol, pow(s, 4.0) * 0.65 + pow(s, 24.0) * 0.35);
  return mix(col, c, f);
}
`;
export const fogUniforms = { uFogSunCol: { value: FOG.sun }, uFogParams: { value: new THREE.Vector4(FOG.density, FOG.fall, FOG.haze, 0) } };

export function setupGPUFog(scene) { gpu.applyFog(scene, SUN_DIR, FOG); }

export function patchFog() {
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogView;\n#endif\n';
  C.fog_vertex = '#ifdef USE_FOG\n vFogView = mvPosition.xyz;\n#endif\n';
  C.fog_pars_fragment = '#ifdef USE_FOG\n uniform vec3 fogColor; uniform float fogNear; uniform float fogFar; varying vec3 vFogView;\n' + FOG_GLSL + '\n#endif\n';
  C.fog_fragment = '#ifdef USE_FOG\n gl_FragColor.rgb = applyAtmos(gl_FragColor.rgb, vFogView, fogColor);\n#endif\n';
  // make every built-in material carry the shared fog uniforms
  for (const k of ['basic', 'lambert', 'phong', 'standard', 'physical', 'toon', 'matcap', 'points', 'sprite']) {
    const lib = THREE.ShaderLib[k]; if (!lib) continue;
    lib.uniforms.uFogSunCol = fogUniforms.uFogSunCol; lib.uniforms.uFogParams = fogUniforms.uFogParams;
  }
  // UniformsUtils.clone copies values per material; keep them in sync each frame instead (see syncFogUniforms)
}
const _mats = new Set();
export function trackFog(material) { _mats.add(material); }

// The panorama's sun sits lower than the key. Lift just that part of the
// photograph, fading into the haze before its mirrored lower hemisphere.
export function makeSky(tex, info) {
  const shift = sunU - info.sunU;
  const lift = el - (0.5 - info.sunV) * Math.PI;
  const mat = gpu ? gpu.skyMaterial(tex, info, shift, lift, SUN_DIR, FOG) : new THREE.ShaderMaterial({
    uniforms: {
      tSky: { value: tex }, uShift: { value: shift }, uMax: { value: info.bgMax }, uK: { value: info.bgK },
      uBelow: { value: info.bgBelowDeg }, uLift: { value: lift }, fogColor: { value: FOG.color }, ...fogUniforms,
      uSunDir: { value: SUN_DIR },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir; varying vec3 vView;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        vDir = normalize(position);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vView = mv.xyz;
        gl_Position = projectionMatrix * mv;
        gl_Position.z = gl_Position.w * 0.99999; // stay behind everything (also with reversed depth via depthFunc)
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tSky; uniform float uShift, uMax, uK, uBelow, uLift; uniform vec3 fogColor; uniform vec3 uSunDir;
      varying vec3 vDir; varying vec3 vView;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      ${FOG_GLSL}
      vec3 decode(vec3 v) { return (exp2(v * log2(1.0 + uMax * uK)) - 1.0) / uK; }
      void main() {
        #include <logdepthbuf_fragment>
        vec3 d = normalize(vDir);
        float u = atan(d.z, d.x) / (2.0 * PI) + 0.5 - uShift;
        float facing = max(dot(d, uSunDir), 0.0);
        float elev = asin(clamp(d.y, -1.0, 1.0)) - uLift * smoothstep(.6, .98, facing);
        float vmax = radians(90.0 + uBelow);
        float v = 1.0 - (radians(90.0) - elev) / vmax;
        vec3 plate = decode(texture2D(tSky, vec2(u, clamp(v, 0.002, 0.998))).rgb);
        float low = exp(-max(0.,d.y) * 7.);
        vec3 sky = plate * mix(vec3(.61,.53,.51), vec3(1.,.59,.32), low);
        vec3 air = applyAtmos(sky, normalize(vView) * 2.6e4, fogColor);
        vec3 col = mix(air, sky, smoothstep(-.012,.085,elev));
        col += vec3(1.,.39,.115) * low * (.54 + 5.5 * facing * facing * facing);
        // Limit the broad sky before bloom, preserving the small solar disc.
        col /= 1. + .64 * smoothstep(.76,.98,facing) * dot(col,vec3(.27,.62,.11));
        float angle = length(d - uSunDir);
        col += vec3(1.,.65,.28) * exp(-angle * 13.)
             + vec3(12.,9.,6.) * (1. - smoothstep(.0036,.0057,angle));
        gl_FragColor = vec4(col, 1.0);
      }`,
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1000, 64, 32), mat);
  mesh.frustumCulled = false; mesh.renderOrder = -1000;
  mesh.onBeforeRender = (r, s, cam) => { mesh.position.copy(cam.position); mesh.updateMatrixWorld(); };
  return mesh;
}

// Keep the broad glow in the probe, but let only the shadowed directional
// light supply the solar disc. The pure-sky HDRI also mirrors it below water.
export function rotateEquirect(tex, srcSunU) {
  const { width, height } = tex.image; const data = tex.image.data; const ch = data.length / (width * height);
  const shift = Math.round((sunU - srcSunU) * width);
  const out = new data.constructor(data.length);
  const limit = tex.type === THREE.HalfFloatType ? THREE.DataUtils.toHalfFloat(6) : 6;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const nx = ((x + shift) % width + width) % width;
    const si = (y * width + x) * ch, di = (y * width + nx) * ch;
    // Positive half floats have the same ordering as their unsigned bits.
    for (let c = 0; c < ch; c++) out[di + c] = Math.min(limit, data[si + c]);
  }
  tex.image.data = out; tex.needsUpdate = true; return tex;
}
