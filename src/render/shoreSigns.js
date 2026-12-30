// Scenic advance signs, in the two bridge frames. Destinations follow the
// OSM approaches, with shortened legends for the game. Exit 132 on A-73
// leads to Route 136. Chemin Saint-Louis and Laurier are farther north.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { deckBaseY, QB_ROAD } from '../sim/constants.js';

const legends = [
  [73, 'NORD', 'Henri-IV', 'Sainte-Foy'],
  [136, 'EST', 'Boul. Champlain', 'Av. des Hôtels', '132'],
  [73, 'SUD', 'Robert-Cliche', 'Saint-Georges'],
  [20, 'EST', 'Lévis', 'Rivière-du-Loup', '131-E'],
  [175, 'NORD', 'Boul. Laurier', 'Québec'],
  [136, 'EST', 'Boul. Champlain', 'Av. des Hôtels', '22'],
  [175, 'SUD', 'Guillaume-Couture', 'Lévis'],
  [132, 'OUEST', 'Rte Marie-Victorin', 'St-Antoine-de-Tilly'],
];

// Two columns of 512 × 256 cells. The top strip holds the separate exit
// tab, leaving the through sign below at the same height as its neighbour.
function signAtlas() {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const g = c.getContext('2d');
  const white = '#f6f6e9';
  const text = (str,x,y,size,width) => {
    g.font = 'bold '+size+'px Arial';
    g.textAlign = 'center';
    g.fillStyle = white;
    g.fillText(str,x,y,width);
  };
  function outline(x,y,w,h,r,weight) {
    g.beginPath(); g.roundRect(x,y,w,h,r);
    g.strokeStyle = white; g.lineWidth = weight; g.stroke();
  }
  function shield(n) {
    if (n < 100) {
      g.beginPath(); g.moveTo(0,0); g.lineTo(72,0); g.lineTo(72,34);
      g.quadraticCurveTo(72,57,36,65); g.quadraticCurveTo(0,57,0,34); g.closePath();
      g.fillStyle='#124b94'; g.fill();
      g.fillStyle='#bf2428'; g.fillRect(0,0,72,18);
      g.lineWidth=3; g.strokeStyle=white; g.stroke();
      g.fillStyle=white; g.fillRect(18,6,36,3);
      for (const x of [23,46]) g.fillRect(x,9,3,6);
      text(n,36,51,36,59);
    } else {
      outline(0,0,72,63,6,3);
      for(const x of [16,36,56]) {
        g.beginPath(); g.moveTo(x,4); g.lineTo(x+4,11); g.lineTo(x+8,9);
        g.lineTo(x+6,15); g.lineTo(x+2,15); g.lineTo(x,20); g.lineTo(x-2,15);
        g.lineTo(x-6,15); g.lineTo(x-8,9); g.lineTo(x-4,11); g.closePath();
        g.fillStyle=white; g.fill();
      }
      text(n,36,53,36,61);
    }
  }
  function arrow(x,y,angle) {
    g.save(); g.translate(x,y); g.rotate(angle);
    g.beginPath(); g.moveTo(-7,30); g.lineTo(-7,0); g.lineTo(-23,8);
    g.lineTo(0,-32); g.lineTo(23,8); g.lineTo(7,0); g.lineTo(7,30);
    g.closePath(); g.fillStyle=white; g.fill(); g.restore();
  }
  g.fillStyle='#00633f'; g.fillRect(0,0,1024,1024);
  // A uniform texel patch for the vertex-coloured supporting steel.
  g.fillStyle='#fff'; g.fillRect(0,0,96,48);
  legends.forEach(([num,dir,a,b,exit],i)=>{
    g.save(); g.translate((i%2)*512,Math.floor(i/2)*256);
    outline(12,58,488,190,13,5);
    g.save(); g.translate(124,71); shield(num); g.restore();
    text(dir,275,119,40,142);
    arrow(422,102,i%2 ? Math.PI/4 : 0);
    text(a,256,183,50,445);
    text(b,256,232,48,443);
    if(exit) {
      outline(321,5,180,43,7,4);
      text('SORTIE',365,35,19,72);
      text(exit,449,38,31,85);
    }
    g.restore();
  });
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

// A portal and both of its panels share a single mesh and draw call.
// Local +Z points toward the reader, +X toward the reader's right.
function portal(frame, material, s, quebec, first) {
  const parts = [];
  const silver=0xabb1b4, dark=0x616b71, pale=0xd5d8d8;
  function add(geo,hex,face) {
    const color = new THREE.Color(hex);
    const uv = geo.attributes.uv;
    const values = new Float32Array(uv.count*3);
    for(let i=0;i<uv.count;i++){
      if(face) {
        const [u,v,w,h] = face;
        // Lift retroreflective sheeting in the low winter light.
        const gain = 2.08 + .25*uv.getY(i);
        uv.setXY(i,(u+uv.getX(i)*w)/1024,1-(v+(1-uv.getY(i))*h)/1024);
        values.fill(gain,i*3,i*3+3);
      } else {
        uv.setXY(i,48/1024,1-24/1024);
        color.toArray(values,i*3);
      }
    }
    geo.setAttribute('color',new THREE.BufferAttribute(values,3));
    parts.push(geo);
  }
  const box = (x,y,z,w,h,d,hex=silver,angle=0) =>
    add(new THREE.BoxGeometry(w,h,d).rotateZ(angle).translate(x,y,z),hex);
  const tube = (x,y,z,r,h,hex) =>
    add(new THREE.CylinderGeometry(r,r,h,8).translate(x,y,z),hex);
  const span = quebec ? 13.12 : 13.47;
  const end = span/2;
  // Twin uprights on anchor plates and two chords with alternating braces.
  for (const x of [-end,end]) {
    box(x,.79,0,.41,.38,1.34,dark);
    for(const z of [-.39,.39]){
      box(x,.99,z,.39,.07,.48,pale);
      tube(x,4.39,z,.133,6.8,silver);
      tube(x,1.36,z,.157,.64,dark);
      tube(x,7.81,z,.145,.069,pale);
    }
    for (const y of [1.87,4.36,6.66,7.59]) box(x,y,0,.148,.14,.84);
  }
  const pitch=span/12;
  for(const z of [-.39,.39]) {
    for(const y of [6.59,7.64]) box(0,y,z,span+.53,.144,.149,silver);
    for(let k=0;k<12;k++) box((k-5.5)*pitch,7.115,z,Math.hypot(pitch,1.05),.079,.084,
      dark,Math.atan2(k%2 ? -1.05 : 1.05,pitch));
  }
  for(let i=-4;i<=4;i++) box(i*span/8,7.64,0,.082,.09,.83);
  function plate(x,y,w,h,rect) {
    box(x,y,.655,w+.034,h+.034,.098,silver);
    box(x,y+h/2+.024,.652,w+.05,.026,.127,pale);
    add(new THREE.PlaneGeometry(w,h).translate(x,y,.708),0xffffff,rect);
  }
  for(let j=0;j<2;j++){
    const i=first+j, u=j*512, v=Math.floor(i/2)*256;
    const x=(j ? 1 : -1)*3.13;
    plate(x,7.1,5.94,2.4,[u+7,v+53,498,200]);
    if(legends[i][4]) plate(x+1.84,8.62,2.25,.58,[u+317,v+1,188,51]);
    // Vertical stiffeners and bolted channels are visible from the reverse.
    for(const dx of [-2.45,-.81,.81,2.45]) {
      const tab = dx>0 && legends[i][4];
      box(x+dx,tab ? 7.4 : 7.1,.533,.085,tab ? 2.89 : 2.31,.147,dark);
      for(const y of [6.59,7.64]) box(x+dx,y,.287,.17,.207,.089,pale);
    }
    for(const y of [6.06,7.13,8.11]) box(x,y,.569,5.84,.054,.071,pale);
  }
  const mesh=new THREE.Mesh(mergeGeometries(parts),material);
  mesh.name='Portique '+(quebec ? 'R-175' : 'A-73')+(s>0 ? ' nord' : ' sud');
  // Both posts land on the parapets, east of the train on the Québec bridge.
  mesh.position.set(quebec ? QB_ROAD.offset+6.89 : Math.sign(s)*end,
    quebec ? QB_ROAD.level : deckBaseY(s),-s);
  if(s<0) mesh.rotation.y=Math.PI;
  mesh.castShadow=mesh.receiveShadow=true;
  frame.add(mesh);
}

export function buildShoreSigns(plFrame,qbFrame) {
  const material=new THREE.MeshStandardMaterial({
    map:signAtlas(),vertexColors:true,roughness:.54,metalness:.21,
  });
  // Clear the existing lamps every 48 m and the lookout on the east side.
  portal(plFrame,material,558,false,0);
  portal(plFrame,material,-606,false,2);
  portal(qbFrame,material,558,true,4);
  portal(qbFrame,material,-557,true,6);
}
