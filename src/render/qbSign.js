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
  for (let x = 46; x < 986; x += 13) g.fillRect(x, 44, 2, 422);
}

export function portal(group, part, shake, truss) {
  const s = -291.433;
  const xs = [-.275, 3.375, 7.025];
  const silver=0xd3d7d4, steel=0x9ba7a4, dark=0x4e595c;
  // The diagonals share the bridge's steel batch. Keep the entire lower
  // chord above the two cantilever lights on these same uprights.
  const low=55.48,high=56.99,half=12.76;
  for (const y of [low,high]) {
    part(0,y,s,2*half,.148,.29,steel);
    for(const side of [-1,1])part(0,y+side*.083,s,2*half,.029,.387,silver);
  }
  const node=i=>new THREE.Vector3(half*(i/7-1),i%2?high:low,-s);
  for(let i=0;i<14;i++)truss(node(i),node(i+1),.15,.134);
  for(let i=1;i<14;i++) {
    const {x,y}=node(i);
    for(const side of [-1,1])part(x,y+(i%2?-.07:.07),s+side*.149,.37,.254,.032,silver);
  }
  for(const side of [-1,1]) {
    part(side*12.767,56.23,s,.094,1.882,.49,steel);
    for(const y of [low,high]) {
      part(side*12.666,y,s,.153,.34,.421,silver);
      for(const z of [-.204,.204])part(side*12.693,y+(y===low?.245:-.245),s+z,.082,.069,.062,silver);
    }
  }
  // The face, backing sheet and stiffeners sit in front of both flanges.
  part(xs[1],56.35,s-.526,10.38,1.99,.18,0xbabdb9);
  for(const y of [55.83,56.4,57.18])part(xs[1],y,s-.413,10.25,.053,.055,silver);
  for(const dx of [-4.92,-3.65,-1.83,0,1.83,3.65,4.92]){
    const x=xs[1]+dx;
    part(x,56.32,s-.34,.1,1.91,.195,steel);
    for(const y of [low,high]) {
      part(x,y,s-.211,.175,.239,.082,silver);
      part(x,y,s+.211,.175,.239,.054,steel);
    }
  }
  const panel = new THREE.PlaneGeometry(10.32, 1.935).translate(xs[1], 56.35, -s + .621);
  const green = surface(2048, 384, identifier);
  const name = new THREE.Mesh(panel, shake(new THREE.MeshStandardMaterial({
    map: green, emissiveMap: green, emissive: 0xababab, roughness: .69,
  }), 'qb-name'));
  const leds = surface(1024, 512, signals);
  const boards = xs.map((x, i) => {
    for(const dx of [-.423,.423]){
      part(x+dx,55.115,s-.107,.093,.81,.116,steel);
      part(x+dx,54.84,s-.212,.156,.345,.139,dark);
      part(x+dx,55.485,s+.156,.168,.27,.094,silver);
    }
    part(x,54.53,s-.456,1.37,1.37,.386,0x353839);
    part(x,55.245,s-.583,1.46,.076,.69,dark);
    for(const dx of [-.687,.687])part(x+dx,54.89,s-.714,.042,.646,.252,dark);
    part(x,54.91,s-.243,1.17,.08,.067,steel);
    part(x,54.2,s-.243,1.17,.08,.067,steel);
    const g = new THREE.PlaneGeometry(1.33, 1.33).translate(x, 54.53, -s + .654);
    const uv = g.attributes.uv;
    for (let j = 0; j < uv.count; j++) uv.setX(j, uv.getX(j) * .5 + (i ? .5 : 0));
    return g;
  });
  const traffic = new THREE.Mesh(mergeGeometries(boards), shake(new THREE.MeshBasicMaterial({
    map: leds, color: new THREE.Color(3.8, 2.36, 1.45),
  }), 'qb-leds'));
  group.add(name, traffic);
}
