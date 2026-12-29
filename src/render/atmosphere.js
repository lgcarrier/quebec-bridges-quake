// Sun, sky dome and a height/aerial fog patched into every three.js material.
import * as THREE from 'three';
export const SUN_AZ = 232; // degrees from north, clockwise (SW): late-afternoon winter sun
export const SUN_EL = 2.3; // degrees, matches the HDRI sun
const az = THREE.MathUtils.degToRad(SUN_AZ), el = THREE.MathUtils.degToRad(SUN_EL);
// world: X east, Z south
export const SUN_DIR = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
export const FOG = { color: new THREE.Color(0.30, 0.36, 0.48), sun: new THREE.Color(1.05, 0.62, 0.38), density: 0.00022, fall: 1 / 140, haze: 0.0000105 };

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
  vec3 c = mix(fogCol, uFogSunCol, pow(s, 5.0) * 0.85 + pow(s, 32.0) * 0.6);
  return mix(col, c, f);
}
`;
export const fogUniforms = { uFogSunCol: { value: FOG.sun }, uFogParams: { value: new THREE.Vector4(FOG.density, FOG.fall, FOG.haze, 0) } };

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

// Sky dome sampling the upper-hemisphere background plate (log-encoded JPEG) rotated to the sun azimuth.
export function makeSky(tex, info) {
  const sunU = (Math.atan2(SUN_DIR.z, SUN_DIR.x) / (2 * Math.PI) + 0.5 + 1) % 1;
  const shift = sunU - info.sunU;
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      tSky: { value: tex }, uShift: { value: shift }, uMax: { value: info.bgMax }, uK: { value: info.bgK },
      uBelow: { value: info.bgBelowDeg }, uExposure: { value: 1.0 }, fogColor: { value: FOG.color }, ...fogUniforms,
      uSunDir: { value: SUN_DIR }, uFlash: { value: 0 },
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
      uniform sampler2D tSky; uniform float uShift, uMax, uK, uBelow, uExposure, uFlash; uniform vec3 fogColor; uniform vec3 uSunDir;
      varying vec3 vDir; varying vec3 vView;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      ${FOG_GLSL}
      vec3 decode(vec3 v) { return (exp2(v * log2(1.0 + uMax * uK)) - 1.0) / uK; }
      void main() {
        #include <logdepthbuf_fragment>
        vec3 d = normalize(vDir);
        float u = atan(d.z, d.x) / (2.0 * PI) + 0.5 - uShift;
        float elev = asin(clamp(d.y, -1.0, 1.0));
        float vmax = radians(90.0 + uBelow);
        float v = 1.0 - (radians(90.0) - elev) / vmax;
        vec3 c = decode(texture2D(tSky, vec2(fract(u), clamp(v, 0.002, 0.998))).rgb);
        // haze toward and below the horizon
        float below = smoothstep(0.02, -0.06, d.y);
        vec3 col = mix(c, fogColor * 1.05, below * 0.85);
        col = applyAtmos(col, normalize(vView) * 2.6e4, fogColor) ;
        col = mix(c, col, 0.55 + 0.45 * smoothstep(0.25, -0.02, d.y));
        col += vec3(0.6, 0.65, 0.8) * uFlash;
        gl_FragColor = vec4(col * uExposure, 1.0);
      }`,
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1000, 64, 32), mat);
  mesh.frustumCulled = false; mesh.renderOrder = -1000;
  mesh.onBeforeRender = (r, s, cam) => { mesh.position.copy(cam.position); mesh.updateMatrixWorld(); };
  return mesh;
}

// Rotate an equirect DataTexture horizontally so its sun lands on SUN_DIR.
export function rotateEquirect(tex, srcSunU) {
  const sunU = (Math.atan2(SUN_DIR.z, SUN_DIR.x) / (2 * Math.PI) + 0.5 + 1) % 1;
  const { width, height } = tex.image; const data = tex.image.data; const ch = data.length / (width * height);
  const shift = Math.round((sunU - srcSunU) * width);
  const out = new data.constructor(data.length);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const nx = ((x + shift) % width + width) % width;
    const si = (y * width + x) * ch, di = (y * width + nx) * ch;
    for (let c = 0; c < ch; c++) out[di + c] = data[si + c];
  }
  tex.image.data = out; tex.needsUpdate = true; return tex;
}
