import * as THREE from 'three';
import { gpu } from './backend.js';

// Integer bays keep piers at the corners of the footprint. A very short
// return samples just the opaque jamb at the edge of the bay.
const widths = [1, 3.8, 4.3, 3.1, 7.5, 3.4, 2.9, 3.65, 3.2, 4.5];
export function facadeBays(length, style) {
  return length < 1.55 ? 0 : Math.max(1, Math.round(length / widths[style]));
}

// One texture lookup per facade fragment in either renderer. Each array
// layer has its own mip chain, including the average of all 64 rooms when
// a block is only a few pixels wide. These are linear contributions, not
// a colour photo: wall albedo scale, glazing, neutral trim, indoor light.
function facadePanels() {
  const size = 256, layers = 12;
  const pixels = new Uint8Array(size * size * layers * 4);
  let seed = 4093;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  for (let style = 0; style < layers; style++) {
    for (let row = 0; row < 8; row++) for (let col = 0; col < 8; col++) {
      const offset = ((style * size + row * 32) * size + col * 32) * 4;
      // Coordinates within a bay, from the lower left.
      const rect = (x, y, w, h, wall, glass = 0, trim = 0, light = 0) => {
        for (let v = y; v < y + h; v++) {
          let p = offset + (v * size + x) * 4;
          for (let u = 0; u < w; u++) {
            pixels[p++] = wall; pixels[p++] = glass;
            pixels[p++] = trim; pixels[p++] = light;
          }
        }
      };
      const pane = (x, y, w, h, chance, divisions = 2) => {
        const lit = random() < chance ? 98 + 114 * random() : 0;
        const shade = 2 + random() * 22;
        const blind = random() < .35 ? Math.floor(h * (.25 + random() * .65)) : 0;
        rect(x, y, w, h, 0, 240, shade, lit);
        rect(x, y, w, 2, 0, 185, shade * .42, lit * .52);
        rect(x, y + h - 2, w, 2, 0, 155, 0, lit * .62);
        if (blind) rect(x, y + h - blind, w, blind, 0, 115, 28 + random() * 55, lit * .37);
        for (let j = 1; j < divisions; j++) rect(x + Math.floor(w * j / divisions), y, 1, h, 24, 24, 8);
      };
      if (!style) {
        rect(0, 0, 32, 32, 200);
        continue;
      }
      const base = 176 + 22 * random();
      rect(0, 0, 32, 32, base);
      switch (style) {
        case 1: // Clapboard, paired casements and snow on the sill.
        case 11: { // Entrance storey of a house.
          for (let y = 0; y < 32; y += 3) rect(0, y, 32, 1, base - 23);
          const entry = style === 11 && col % 3 === 1;
          const x = entry ? 10 : random() < .5 ? 5 : 7;
          const y = entry ? 2 : 9, w = 32 - 2 * x;
          rect(x - 2, y - 2, w + 4, 30 - y, 59);
          rect(x - 1, y - 1, w + 2, 28 - y, 30, 0, 144);
          if (entry) {
            rect(x, y, w, 24, 45);
            pane(x + 2, 13, w - 4, 11, .28, 1);
            rect(x - 4, 27, w + 8, 2, 0, 0, 174);
          } else {
            pane(x, y, w, 17, .18);
            rect(x - 2, y - 1, w + 4, 1, 0, 0, 228);
          }
          rect(0, 30, 32, 2, 105);
          break;
        }
        case 2: // Precast slab, loggia shadow and railings.
          rect(0, 21, 32, 10, 99);
          rect(2, 4, 28, 24, 53);
          pane(4, 5, 13, 21, .12, 1);
          pane(18, 10, 10, 16, .15, 1);
          for (let x = 1; x < 32; x += 5) rect(x, 2, 1, 10, 25, 52);
          rect(0, 12, 32, 1, 31, 86);
          rect(0, 0, 32, 2, 90, 0, 72);
          rect(0, 2, 32, 1, 0, 0, 215);
          break;
        case 3: // Running bond, pale lintel, recessed sash.
          for (let y = 0; y < 32; y += 2) {
            rect(0, y, 32, 1, base - 18);
            for (let x = y % 4; x < 32; x += 4) rect(x, y + 1, 1, 1, base - 35);
          }
          rect(5, 6, 22, 23, 47);
          rect(4, 28, 24, 2, 75, 0, 62);
          pane(7, 8, 18, 18, .12);
          rect(7, 20, 18, 1, 44);
          rect(4, 7, 24, 1, 0, 0, 218);
          break;
        case 4: // Loading bays, overhead sectional doors and clerestories.
        case 8: // Ribbed steel siding.
          for (let x = 0; x < 32; x += 3) rect(x, 0, 1, 32, base - 38, 52);
          rect(0, 0, 1, 32, 65);
          rect(0, 31, 32, 1, 98);
          if (style === 4) {
            rect(0, 0, 32, 5, 88);
            pane(2, 24, 28, 5, .17, 5);
            if (col % 4 < 2) {
              rect(5, 0, 22, 21, 31);
              rect(7, 0, 18, 19, 56, 27, 36);
              for (let y = 2; y < 19; y += 4) rect(7, y, 18, 1, 40);
              pane(8, 8, 16, 3, .2, 4);
            }
          }
          break;
        case 5: // Long ribbon glazing between horizontal spandrels.
          rect(0, 5, 32, 22, 27, 36);
          pane(1, 6, 30, 19, .17, 3);
          rect(0, 4, 32, 1, 39, 0, 96);
          rect(0, 30, 32, 2, 117);
          break;
        case 6: // Vertical curtain wall with tinted slab covers.
          rect(0, 0, 32, 32, 36, 104);
          rect(1, 0, 30, 6, 95 + random() * 34, 130);
          pane(1, 7, 30, 24, .10);
          rect(16, 0, 1, 32, 47, 94);
          if (!(col % 2)) rect(0, 0, 2, 32, 50, 53, 88);
          break;
        case 7: // Hotel piers with paired rooms and deep dark reveals.
          rect(0, 0, 2, 32, 91);
          rect(2, 0, 2, 32, 115, 0, 55);
          rect(6, 2, 22, 30, 53);
          pane(7, 7, 20, 21, .14);
          rect(6, 6, 22, 1, 0, 0, 122);
          break;
        case 9: // Precast seams and vertical streaks.
          rect(0, 0, 1, 32, 85);
          rect(0, 31, 32, 1, 102);
          rect(1, 12, 3, 19, base - 28);
          rect(26, 22, 2, 9, base - 18);
          break;
        case 10: // Recessed lobby glazing behind the columns.
          rect(2, 0, 28, 32, 34);
          pane(3, 2, 26, 23, .34, 3);
          pane(3, 26, 26, 4, .28, 3);
          rect(0, 30, 32, 2, 86);
          break;
      }
    }
  }
  const map = new THREE.DataArrayTexture(pixels, size, size, layers);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

export function buildingMat() {
  const panels = facadePanels();
  if (gpu) return gpu.buildingMaterial(panels);
  const m = new THREE.MeshStandardMaterial({ vertexColors: true });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.tFacade = { value: panels };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aWall; varying vec4 vPanel;')
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
        float kind = floor(aWall.w + .0001);
        float seed = aWall.w - kind;
        float storey = kind <= 3. || kind == 7. ? 3.1 : (kind == 4. ? 6.8 : 3.75);
        float h = max(aWall.z, 1.);
        float floors = max(1., floor(h / storey + .5));
        float level = aWall.y * floors / h;
        // Offset both axes by whole bays and floors. Adjacent buildings
        // see different rooms while the street-level entrances stay put.
        vPanel = vec4(vec2(aWall.x, level) + floor(seed * vec2(8., 64.)), level, aWall.w);
      `);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', /* glsl */ `#include <common>
      uniform highp sampler2DArray tFacade;
      varying vec4 vPanel;`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        float kind = floor(vPanel.w + .0001);
        float seed = vPanel.w - kind;
        float layer = kind;
        if (vPanel.z < 1.) {
          if (kind == 1.) layer = 11.;
          if (kind >= 5. && kind <= 7.) layer = 10.;
        } else if (kind == 4.) layer = 8.;
        vec4 panel = texture(tFacade, vec3(vPanel.xy / 8., layer));
        float sky = .42 + .72 * smoothstep(0., 8., vPanel.z);
        diffuseColor.rgb = diffuseColor.rgb * (panel.r * 1.275)
          + vec3(.044, .081, .122) * (sky * panel.g)
          + vec3(.56, .59, .64) * panel.b;
        totalEmissiveRadiance += vec3(1.45, .67 + .28 * seed, .28 + .3 * seed) * panel.a;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = .84 - .63 * panel.g;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = .16 * panel.g;');
  };
  return m;
}
