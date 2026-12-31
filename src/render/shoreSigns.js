// Scenic advance signs, in the two bridge frames. Destinations follow the
// OSM approaches, with shortened legends for the game. Exit 132 on A-73
// leads to Route 136. Chemin Saint-Louis and Laurier are farther north.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { deckBaseY, QB_ROAD } from '../sim/constants.js';
import { deckDepthMaterial, patchDeckMaterial } from './deckShader.js';
import { shorePortals, portalHalf, railAxis, leftRail } from './bridgeStations.js';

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
function signAtlas(legends, coast=false) {
  const c = document.createElement('canvas');
  c.width = c.height = 2048;
  const g = c.getContext('2d');
  g.scale(2,2);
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
    if(coast) {
      outline(0,0,72,63,8,3);
      text('CANADA',36,19,13,62);
      text(n,36,52,37,61);
    } else if (n < 100) {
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
function portal(frame, material, s, quebec, first, legends, spec) {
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
  const left=quebec ? (spec ? leftRail(spec) : railAxis(true,-1)) : 0,right=railAxis(quebec,1);
  const span = right-left;
  const end = span/2;
  // Twin uprights on anchor plates and two chords with alternating braces.
  for (const x of [-end,end]) {
    const foot=!quebec && x<0 ? .803 : .855;
    box(x,(1.51+foot)/2,0,.335,1.51-foot,2*portalHalf,dark);
    box(x,1.538,0,.362,.064,2*portalHalf+.012,silver);
    for(const z of [-.39,.39]){
      box(x,1.588,z,.35,.062,.451,pale);
      tube(x,4.717,z,.133,6.18,silver);
      tube(x,1.764,z,.155,.301,dark);
      for(const dx of [-.131,.131]) for(const dz of [-.164,.164])
        tube(x+dx,1.639,z+dz,.024,.049,dark);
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
  // Store vertices in deck space for the same sway and expansion-joint
  // step as the parapets, including the reverse side of the bridge.
  const geo=mergeGeometries(parts);
  geo.rotateY(s<0?Math.PI:0).translate(quebec?left+end:Math.sign(s)*end,
    spec?.height(s) ?? (quebec?QB_ROAD.level:deckBaseY(s)),-s);
  const mesh=new THREE.Mesh(geo,material);
  mesh.name='Portique '+(quebec ? 'R-175' : 'A-73')+(s>0 ? ' nord' : ' sud');
  if(spec) mesh.name=spec.name + (s>0 ? " · "+spec.to : " · "+spec.from);
  if(quebec && !spec) mesh.position.x=QB_ROAD.offset;
  mesh.customDepthMaterial=deckDepthMaterial({qb:quebec});
  mesh.castShadow=mesh.receiveShadow=true;
  frame.add(mesh);
}

export function buildShoreSigns(plFrame,qbFrame) {
  const map=signAtlas(legends);
  for(const qb of [false,true]){
    const material=patchDeckMaterial(new THREE.MeshStandardMaterial({
      map,vertexColors:true,roughness:.54,metalness:.21,
    }),{qb});
    for(const p of shorePortals) if(p.qb===qb) portal(qb?qbFrame:plFrame,material,p.s,qb,p.first,legends);
  }
}

// Shortened destinations on the two approach gantries in travel order.
const regionalLegends={
  jc:[[134,'NORD','Montréal','De Lorimier'],[136,'OUEST','Centre-ville','Vieux-Montréal'],[134,'SUD','Longueuil','Taschereau'],[132,'EST','Boucherville','Sorel-Tracy']],
  ch:[[15,'NORD','Montréal','Décarie'],[10,'OUEST','Bonaventure','Centre-ville'],[10,'EST','Brossard','Sherbrooke'],[132,'OUEST','La Prairie','Châteauguay']],
  vi:[[112,'OUEST','Montréal','Bridge'],[10,'OUEST','Centre-ville','Bonaventure'],[112,'EST','Saint-Lambert','Longueuil'],[132,'EST','Boucherville','Québec']],
  hm:[[138,'EST','Montréal','LaSalle'],[20,'OUEST','Lachine','Dorval'],[138,'OUEST','Kahnawà:ke','Châteauguay'],[132,'EST','Sainte-Catherine','Saint-Constant']],
  lt:[[55,'NORD','Trois-Rivières','Shawinigan'],[138,'EST','Centre-ville','Boul. Gene-H.-Kruger'],[55,'SUD','Bécancour','Drummondville'],[132,'EST','Saint-Grégoire','Parc industriel']],
  cf:[[1,'EAST','Î.-P.-É.  /  P.E.I.','Charlottetown'],[10,'EAST','Borden-Carleton','Gateway Village'],[16,'WEST','N.-B.  /  N.B.','Moncton'],[955,'WEST','Cap-Jourimain','Cape Jourimain']],
};
export function buildRegionSigns(frame,spec) {
  const signs=regionalLegends[spec.id], qb=spec.narrow;
  const material=patchDeckMaterial(new THREE.MeshStandardMaterial({
    map:signAtlas(signs,spec.id==='cf'),vertexColors:true,roughness:.54,metalness:.21,
  }),{qb});
  for(const dir of [-1,1]) portal(frame,material,dir*(spec.half+44),qb,dir>0?0:2,signs,spec);
}
