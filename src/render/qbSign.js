// South portal. These are permanent lane directions. They do not expose
// upcoming failures or change state with the game's optional warning display.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function surface(width, height, draw) {
  const c = document.createElement('canvas');
  c.width = width; c.height = height;
  draw(c.getContext('2d'));
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}
function identifier(g) {
  g.fillStyle = '#075c40'; g.fillRect(0, 0, 2048, 384);
  g.strokeStyle = '#f2f4e3'; g.lineWidth = 15;
  g.beginPath(); g.roundRect(15, 15, 2018, 354, 35); g.stroke();
  g.strokeStyle = '#f9f9eb'; g.lineWidth = 9;
  g.beginPath(); g.roundRect(89, 64, 289, 256, 18); g.stroke();
  g.fillStyle = '#f9f9eb'; g.textAlign = 'center';
  g.font = 'bold 53px Arial'; g.fillText('QUÉBEC', 234, 142);
  g.font = 'bold 141px Arial'; g.fillText('175', 234, 278, 259);
  g.font = 'bold 196px Arial'; g.fillText('Pont de Québec', 1216, 255, 1452);
}
function signals(g) {
  g.fillStyle = '#090c0d'; g.fillRect(0, 0, 1024, 512);
  g.strokeStyle = '#3a3d3f'; g.lineWidth = 13;
  for (const x of [0, 512]) { g.beginPath(); g.roundRect(x + 10, 10, 492, 492, 31); g.stroke(); }
  g.lineWidth = 51; g.lineJoin = 'round'; g.lineCap = 'round';
  g.strokeStyle = '#ff2d19'; g.beginPath();
  g.moveTo(121, 121); g.lineTo(391, 391);
  g.moveTo(121, 391); g.lineTo(391, 121); g.stroke();
  g.strokeStyle = '#2eff9b'; g.beginPath();
  g.moveTo(768, 88); g.lineTo(768, 407);
  g.moveTo(622, 273); g.lineTo(768, 412); g.lineTo(914, 273); g.stroke();
  g.fillStyle = '#10151788';
  for (let y = 46; y < 465; y += 13) g.fillRect(0, y, 1024, 3);
}

export function portal(group, part, shake) {
  const s = -291.433;
  const xs = [-.275, 3.375, 7.025];
  const panel = new THREE.PlaneGeometry(10.32, 1.935).translate(xs[1], 56.35, -s + .517);
  const green = surface(2048, 384, identifier);
  const name = new THREE.Mesh(panel, shake(new THREE.MeshStandardMaterial({
    map: green, emissiveMap: green, emissive: 0xababab, roughness: .69,
  }), 'qb-name'));
  const leds = surface(1024, 512, signals);
  const boards = xs.map((x, i) => {
    part(x, 54.53, s - .44, 1.37, 1.37, .39, 0x353839);
    part(x, 55.26, s - .58, 1.46, .092, .76, 0x5c6063);
    const g = new THREE.PlaneGeometry(1.33, 1.33).translate(x, 54.53, -s + .644);
    const uv = g.attributes.uv;
    for (let j = 0; j < uv.count; j++) uv.setX(j, uv.getX(j) * .5 + (i ? .5 : 0));
    return g;
  });
  const traffic = new THREE.Mesh(mergeGeometries(boards), shake(new THREE.MeshBasicMaterial({
    map: leds, color: new THREE.Color(3.8, 2.36, 1.45),
  }), 'qb-leds'));
  group.add(name, traffic);
  part(xs[1], 56.35, s - .414, 10.38, 1.99, .19, 0xbabdb9);
  for (const x of xs) part(x, 55.76, s, .19, 3.69, .48, 0xbbb9b7);
  for (const y of [54.64, 55.36, 56.39]) part(0, y, s, 26.9, .16, .37, 0xc2c2b7);
}
