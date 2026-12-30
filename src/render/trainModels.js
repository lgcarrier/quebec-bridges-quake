// Rive Nord, a fictional freight operator. All measurements in metres above the
// rail head. Positive z is the direction of travel. One instanced batch per car type.
import * as THREE from 'three';
import { gpu } from './backend.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const black = 0x242328, frame = 0x423f3e, dark = 0x20242a, rubber = 0x161515;
const zinc = 0x999796, brass = 0xad8553, snow = 0xe0dfd7, yellow = 0xffbf37;
const orange = 0xe94415, navy = 0x17283f, glass = 0x21384a;
const pi = Math.PI;
function carGeometry(type) {
  const parts = [];
  const paint = new THREE.Color();
  function put(geometry, color, x, y, z, rx = 0, ry = 0, rz = 0) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz); g.translate(x, y - 2.5, z);
    const p = g.attributes.position, n = g.attributes.normal;
    const ink = new Float32Array(p.count * 3);
    paint.setHex(color);
    // Weather lower panels and leave a fine salt line along top-facing edges.
    for (let i = 0; i < p.count; i++) {
      const value = (.66 + .34 * THREE.MathUtils.smoothstep(p.getY(i), -2.43, -.04))
        * (.92 + .08 * n.getY(i));
      ink[i * 3] = paint.r * value;
      ink[i * 3 + 1] = paint.g * value;
      ink[i * 3 + 2] = paint.b * value;
    }
    g.setAttribute('color', new THREE.BufferAttribute(ink, 3));
    parts.push(g);
  }
  const box = (c, x, y, z, w, h, l, rx, ry, rz, r = 0) =>
    put(r ? new RoundedBoxGeometry(w, h, l, 1, r) : new THREE.BoxGeometry(w, h, l), c, x, y, z, rx, ry, rz);
  const cylinder = (c, x, y, z, radius, length, axis, segments = 12) =>
    put(new THREE.CylinderGeometry(radius, radius, length, segments), c, x, y, z, axis === 'z' ? pi / 2 : 0, 0, axis === 'x' ? pi / 2 : 0);
  const engine = type === 'engine', tank = type === 'tank';
  const L = engine ? 10.14 : 7.67;
  const coat = tank ? 0x34373e : type === 'oxide' ? 0xb34725 : 0x1f667d;
  box(frame, 0, .99, 0, 1.7, .37, L * 2);
  box(dark, 0, 1.27, 0, 3.03, .28, L * 2);
  for (const side of [-1, 1]) {
    const end = side * L;
    const truck = end * .711;
    box(black, 0, .86, end, .44, .36, 1.36);
    box(frame, 0, .84, end + side * .54, .71, .44, .38);
    for (const axle of engine ? [-1.48, 0, 1.48] : [-1, 1]) {
      cylinder(black, 0, .48, truck + axle, .18, 2.25, 'x');
      for (const sign of [-1, 1]) {
        cylinder(black, sign * .72, .48, truck + axle, .47, .23, 'x', 16);
        cylinder(zinc, sign * .72, .48, truck + axle, .479, .11, 'x', 16);
        cylinder(frame, sign * 1.09, .48, truck + axle, .22, .34, 'x');
        cylinder(brass, sign * 1.28, .48, truck + axle, .105, .08, 'x');
      }
    }
    for (const sign of [-1, 1]) {
      box(frame, sign * 1.01, .72, truck, .32, .34, engine ? 3.96 : 2.95);
      for (const k of [-1, 1]) box(zinc, sign * 1.11, .82, truck + k * .45, .22, .54, .15);
    }
    box(engine ? snow : 0x544e48, side * 1.51, 1.28, 0, .059, .094, L * 2);
    for (let k = -3; k <= 3; k++) {
      box(yellow, side * 1.546, 1.23, 2.31 * k, .025, .11, .51);
    }
  }
  if (engine) {
    // Radiator housing, louvres, roof fans and two-chamber fuel tank.
    box(navy, 0, 3.01, -2.24, 2.33, 3.48, 14.69, 0, 0, 0, .12);
    box(0x2d3944, 0, 4.81, -2.42, 2.41, .16, 14.55);
    box(0x2c3441, 0, 4.22, -7.44, 3, 1.38, 4.38, 0, 0, 0, .12);
    for (const z of [-8.59, -6.3, -2.82]) {
      cylinder(frame, 0, 4.94, z, 1.02, .12, 'y', 28);
      cylinder(black, 0, 5.02, z, .935, .068, 'y', 24);
      for (let k = 0; k < 6; k++) box(zinc, 0, 5.06, z, .058, .041, 1.825, 0, k * pi / 6);
    }
    cylinder(dark, 0, 4.96, 1.1, .36, .72, 'y');
    box(dark, 0, .8, 0, 2.74, 1.3, 7.69, 0, 0, 0, .28);
    for (const z of [-3.24, -1.82, 2.14, 3.24]) box(frame, 0, .78, z, 2.8, 1.29, .132, 0, 0, 0, .1);
    // Wide cab, chamfered nose, sun shield and paired windows.
    box(orange, 0, 3.12, 6.29, 3.21, 3.44, 3.56, 0, 0, 0, .23);
    box(navy, 0, 4.92, 6.36, 3.38, .36, 3.86, 0, 0, 0, .162);
    box(black, 0, 4.55, 8.21, 3.27, .12, .76, .08);
    box(orange, 0, 2.3, 8.44, 2.99, 2.15, 2.26, 0, 0, 0, .275);
    box(navy, 0, 3.41, 8.72, 2.93, .136, 1.77, 0, 0, 0, .064);
    box(black, 0, 1.46, 9.64, 3.18, .26, .92);
    box(navy, 0, .795, 9.95, 3.18, .98, .39);
    box(frame, 0, .41, 10.18, 3.26, .52, .32, .24);
    for (const side of [-1, 1]) {
      box(dark, side * .758, 4, 8.066, 1.357, .974, .185, -.066);
      box(glass, side * .758, 4, 8.15, 1.236, .816, .064, -.066);
      box(rubber, side * .716, 3.878, 8.209, .913, .037, .026, 0, 0, side * .38);
      box(dark, side * 1.588, 4.03, 6.569, .119, .972, 2.221);
      box(glass, side * 1.65, 4.03, 6.569, .05, .826, 2.079);
      box(black, side * 1.684, 4.03, 6.557, .038, .87, .119);
      box(black, side * 1.799, 4.135, 7.72, .239, .43, .107);
      box(zinc, side * 1.732, 4.412, 7.72, .396, .056, .079);
      box(snow, side * 1.602, 2.992, 6.237, .045, .175, 3.068, -.2);
      box(snow, side * .697, 2.37, 9.59, 1.493, .22, .065, 0, 0, side * .47);
      box(navy, side * .67, 2.041, 9.59, 1.493, .33, .064, 0, 0, side * .47);
      box(black, side * 1.222, 1.9, 9.724, .436, .44, .51);
      cylinder(zinc, side * 1.222, 1.9, 9.997, .166, .1, 'z', 16);
      for (let k = 0; k < 4; k++) box(frame, side * 1.441, .433 + k * .246, 9.46, .56, .069, .84);
      box(snow, side * 1.532, 2.46, -2.69, .045, .056, 14.36);
      for (let k = 0; k < 11; k++) box(yellow, side * 1.532, 1.902, 4.45 - k * 1.425, .045, 1.137, .053);
      box(orange, side * 1.17, 1.99, -2.035, .055, .45, 14.05);
      for (let k = 0; k < 6; k++) box(frame, side * 1.171, 3.09, 4.22 - k * 1.74, .048, 3.04, .048);
      box(black, side * 1.48, 4.15, -7.52, .089, 1.119, 3.81);
      for (let k = 0; k < 12; k++) box(zinc, side * 1.535, 3.643 + k * .092, -7.52, .025, .034, 3.75);
      for (let k = 0; k < 3; k++) box(snow, side * 1.205, 3.22, 1.42 - k * .72, .05, 1.744, .32, .57);
      cylinder(zinc, side * .456, 4.99, 6.14, .022, 1.05, 'y', 6);
    }
    box(dark, 0, 3.008, 9.542, .784, .36, .235);
    for (const side of [-1, 1]) cylinder(zinc, side * .166, 3.01, 9.69, .15, .141, 'z', 16);
    box(black, 0, 1.959, 10.116, 2.94, .067, .065);
    for (const x of [-1.45, -.65, .65, 1.45]) box(yellow, x, 1.681, 10.113, .06, .615, .068);
  } else if (tank) {
    cylinder(coat, 0, 2.97, 0, 1.51, 13.97, 'z', 32);
    for (const z of [-6.95, 6.95]) put(new THREE.SphereGeometry(1, 24, 12).scale(1.5, 1.5, .51), coat, 0, 2.97, z);
    for (const z of [-6.78, -4, -.68, .68, 4, 6.78]) cylinder(0x4a4847, 0, 2.97, z, 1.538, .075, 'z', 32);
    cylinder(black, 0, 4.653, 0, .44, .473, 'y', 18);
    for (const side of [-1, 1]) {
      box(zinc, side * 1.445, 4.5, 0, .049, .065, 2.3);
      for (const z of [-.33, .33]) box(frame, side * 1.539, 3, z, .079, 3.17, .075);
      for (let k = 0; k < 10; k++) box(zinc, side * 1.55, 1.55 + k * .286, 0, .05, .043, .681);
      for (const z of [-5.3, 5.3]) {
        box(snow, side * 1.53, 2.91, z, .048, .531, 1.76);
        box(yellow, side * 1.545, 2.93, z + .3, .05, .43, .82);
      }
    }
  } else {
    box(coat, 0, 3.05, 0, 2.99, 3.37, 15.18, 0, 0, 0, .09);
    box(zinc, 0, 4.75, 0, 3.06, .162, 15.35);
    for (let k = 0; k < 29; k++) box(snow, 0, 4.834, -7.1 + k * .505, 2.91, .043, .085);
    for (const side of [-1, 1]) {
      for (let k = 0; k < 28; k++) {
        const z = -7.35 + k * .545;
        if (Math.abs(z) > 2) box(coat, side * 1.52, 3.009, z, .12, 3.29, .13);
      }
      box(black, side * 1.524, 3.04, 0, .088, 3.358, 4.01);
      box(coat, side * 1.552, 3.021, 0, .116, 3.179, 3.78);
      for (let k = 0; k < 11; k++) box(coat, side * 1.634, 1.504 + k * .302, 0, .065, .054, 3.764);
      box(black, side * 1.628, 3.013, 0, .131, 3.244, .114);
      for (let k = 0; k < 9; k++) box(zinc, side * 1.59, 1.04 + .417 * k, 7, .055, .063, .68);
      box(snow, side * 1.604, 3.54, -5.63, .029, .64, 1.4);
      for (let k = 0; k < 3; k++) box(black, side * 1.635, 3.389 + k * .13, -5.63, .056, .045, 1.12);
    }
  }
  return mergeGeometries(parts);
}

// A planar water reflection renders with a second camera under the river.
// Cull submerged triangles there as well, so they cannot reflect above water.
export function waterline(material) {
  if (gpu) {
    const dry = gpu.positionWorld.y.greaterThanEqual(0);
    material.maskNode = material.maskNode ? material.maskNode.and(dry) : dry;
    return;
  }
  const previous = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.onBeforeCompile = function (sh, r) {
    previous.call(this, sh, r);
    sh.vertexShader = 'varying float vWaterline;\n' + sh.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      #ifdef USE_INSTANCING
        vWaterline = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).y;
      #else
        vWaterline = (modelMatrix * vec4(transformed, 1.)).y;
      #endif`);
    sh.fragmentShader = 'varying float vWaterline;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', `
      #include <clipping_planes_fragment>
      if(vWaterline < 0.) discard;`);
  };
  material.customProgramCacheKey = () => key + '-river';
}

export function rollingStock(group, cars) {
  const Standard = gpu ? gpu.MeshStandardNodeMaterial : THREE.MeshStandardMaterial;
  const Basic = gpu ? gpu.MeshBasicNodeMaterial : THREE.MeshBasicMaterial;
  const material = new Standard({ vertexColors: true, roughness: .56, metalness: .29 });
  waterline(material);
  const batches = {};
  for (const type of new Set(cars.map(c => c.type))) {
    const mesh = new THREE.InstancedMesh(carGeometry(type), material, cars.filter(c => c.type === type).length);
    mesh.count = 0; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
    mesh.name = 'Rive Nord / ' + type;
    group.add(mesh);
    batches[type] = mesh;
  }
  const lights = new THREE.Group();
  const marker = new Basic({ color: new THREE.Color(20, 13, 6) });
  waterline(marker);
  for (const sign of [-1, 1]) {
    for (const [x, y, z, r] of [[.166, .509, 9.776, .124], [1.222, -.597, 10.068, .138]]) {
      const head = new THREE.Mesh(new THREE.CircleGeometry(r, 18), marker);
      head.position.set(sign * x, y, z); lights.add(head);
    }
  }
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 256;
  const ink = canvas.getContext('2d');
  ink.fillStyle = '#0f151e'; ink.fillRect(0, 0, 1024, 256);
  ink.fillStyle = '#fff7e8'; ink.textAlign = 'center';
  ink.font = '900 182px Arial'; ink.fillText('6142', 508, 200);
  const plate = new THREE.CanvasTexture(canvas); plate.colorSpace = THREE.SRGBColorSpace; plate.anisotropy = 4;
  const m = new Standard({ map: plate, emissiveMap: plate, emissive: 0x777777 });
  waterline(m);
  for (const sign of [-1,1]) {
    const number = new THREE.Mesh(new THREE.PlaneGeometry(1.24, .307), m);
    number.position.set(sign * .778, 2.401, 8.311); lights.add(number);
  }
  group.add(lights);
  const offsets = {};
  return {
    set(car, pose, visible) {
      const {type} = car;
      if (!car.index) {
        lights.visible = visible;
        lights.position.copy(pose.position); lights.quaternion.copy(pose.quaternion);
      }
      if (!visible) return;
      const n = offsets[type] || 0;
      batches[type].setMatrixAt(n, pose.matrix); offsets[type] = n + 1;
    },
    commit() {
      for (const [type, mesh] of Object.entries(batches)) {
        mesh.count = offsets[type] || 0; mesh.instanceMatrix.needsUpdate = true;
        offsets[type] = 0;
      }
    },
  };
}
