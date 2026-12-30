// Roads and railway beyond the playable decks. Control points are simplified
// from OpenStreetMap (© OpenStreetMap contributors, ODbL 1.0), adjusted at
// the tie-ins to the game's straight decks. Each [s,t,h] is in metres in
// the Pierre-Laporte frame. Heights are scenic grades relative to the river.
import * as THREE from 'three';
import { bridgeFrame } from './frame.js';
import { deckBaseY } from '../sim/constants.js';
import { approachTraffic } from './approachTraffic.js';

// Each break is in its own deck frame on 8 m parapet joints. The playable
// interval (including both ends of the intro) keeps its original barriers.
const east73 = [[613.75,653.75]];
const west73 = [[693.75,749.75],[845.75,877.75]];
const east175 = [[-802.25,-754.25],[-658.25,-602.25],[765.75,805.75]];
export function rampMouths(qb,side) {
  return qb ? (side>0 ? east175 : []) : (side>0 ? east73 : west73);
}

// Clear the 8 m elevation samples under a corridor before terrain generation.
// Only cut downwards, so crossing decks retain their separate levels. Keep a
// small mask at the same resolution to clear tree trunks from the approaches.
function grading(hf, { c, u }) {
  const { n, cell, h } = hf;
  const half = (n - 1) * .5;
  const mask = new Uint8Array(n * n);
  // The original bake extended a straight, raised approach across the
  // valley. Restore the profile between unaffected DEM samples on either
  // side where Robert-Cliche now bends east onto the Risi spans.
  const lateralHeight = (s,t) => hf.sample(c[0]+u[0]*s+u[1]*t,c[1]+u[1]*s-u[0]*t);
  const cx = half + (c[0]-u[0]*1120)/cell, cy = half - (c[1]-u[1]*1120)/cell;
  const radius = Math.ceil(215/cell);
  for(let j=Math.round(cy)-radius;j<=cy+radius;j++) for(let i=Math.round(cx)-radius;i<=cx+radius;i++){
    const x=(i-half)*cell-c[0], y=(half-j)*cell-c[1];
    const s=x*u[0]+y*u[1], t=x*u[1]-y*u[0];
    if(s>-945 || s< -1305 || Math.abs(t)>56) continue;
    const grade=THREE.MathUtils.lerp(lateralHeight(s,-64),lateralHeight(s,64),.5+t/128);
    const fade=THREE.MathUtils.smoothstep(-s,945,1045)*(1-THREE.MathUtils.smoothstep(Math.abs(t),41,56));
    h[j*n+i]+=Math.min(grade-h[j*n+i],0)*fade;
  }
  function trim(s, t, height, width) {
    const cx = half + (c[0] + u[0]*s + u[1]*t) / cell;
    const cy = half - (c[1] + u[1]*s - u[0]*t) / cell;
    const radius = width + cell * 2.4;
    for (let j = Math.ceil(cy-radius/cell); j <= cy+radius/cell; j++) {
      for (let i = Math.ceil(cx-radius/cell); i <= cx+radius/cell; i++) {
        const edge = Math.hypot(cx-i,cy-j)*cell - width;
        const k = j*n+i;
        if (edge < cell*.94) mask[k] = 1;
        if (edge < cell*2.4) {
          const depth = h[k] - height + .45;
          const fade = THREE.MathUtils.smoothstep(edge, cell*.8, cell*2.4);
          if (depth > 0) h[k] -= depth*(1-fade);
        }
      }
    }
  }
  function onRoad(x,y) {
    if(mask[Math.round(half-y/cell)*n+Math.round(half+x/cell)]) return true;
    // Include the existing two decks: the source land map intentionally
    // omits bridge polygons. Leave space for the railway and anchor blocks.
    const s=(x-c[0])*u[0]+(y-c[1])*u[1];
    if(Math.abs(s)>900) return false;
    const t=(x-c[0])*u[1]-(y-c[1])*u[0];
    return Math.abs(t)<23 || Math.abs(t-197)<18;
  }
  return { trim, onRoad };
}

// Batch everything on each shore into one indexed mesh. Vertices between
// faces are split to retain crisp edges on barrier caps and fascia beams.
function shore(group, material, trim, build, routes) {
  const pos = [], colors = [], uv = [], idx = [];
  const concrete = 0xa6a39d, dark = 0x53575b, snow = 0xeff6ff, steel = 0x78848a;
  const color = new THREE.Color();
  function quad(a,b,c,d,hex,light=1,low=1) {
    const k = pos.length/3;
    color.setHex(hex).multiplyScalar(light);
    const w = a.distanceTo(b)*.21, h = a.distanceTo(d)*.21;
    uv.push(0,0,w,0,w,h,0,h);
    for(const p of [a,b,c,d]) {
      pos.push(p.x,p.y,p.z);
      const shade = p===a || p===b ? low : 1;
      colors.push(color.r*shade,color.g*shade,color.b*shade);
    }
    idx.push(k,k+1,k+2,k,k+2,k+3);
  }

  // The section frame uses local x=t and z=-s. The right-hand vector stays
  // horizontal as the roadway climbs. Offset ribbons share exact edges.
  function sample(points, period=10) {
    const curve = new THREE.CatmullRomCurve3(points.map(([s,t,h])=>new THREE.Vector3(t,h,-s)));
    const count = Math.ceil(curve.getLength()/period);
    const path = curve.getSpacedPoints(count);
    return path.map((p,i)=>{
      const delta = new THREE.Vector3().subVectors(path[Math.min(i+1,count)],path[Math.max(i-1,0)]);
      const r = new THREE.Vector3(-delta.z,0,delta.x).normalize();
      return {p, at:(width,up)=>new THREE.Vector3(p.x+r.x*width,p.y+up,p.z+r.z*width)};
    });
  }
  function ribbon(path,x,y,x1,y1,hex,light=1,low=1) {
    for(let i=1;i<path.length;i++){
      const a=path[i-1], b=path[i];
      quad(a.at(x,y),b.at(x,y),b.at(x1,y1),a.at(x1,y1),hex,light,low);
    }
  }
  function beam(path,centre,y,w,h,hex,cap=hex) {
    const l=centre-w/2,r=l+w;
    ribbon(path,l,y,l,y+h,hex,1,.58);
    ribbon(path,r,y,r,y+h,hex,1,.58);
    ribbon(path,l,y+h,r,y+h,cap,1.2);
  }
  function post(s,t,y,w,d,h,hex=concrete) {
    const a=new THREE.Vector3(t-w/2,y,-s+d/2), b=a.clone(); b.x+=w;
    const c=b.clone(); c.z-=d; const e=a.clone(); e.z-=d;
    const top=p=>new THREE.Vector3(p.x,y+h,p.z);
    for(const [p,q] of [[a,b],[b,c],[c,e],[e,a]]) quad(p,q,top(q),top(p),hex,1,.48);
    quad(top(a),top(b),top(c),top(e),hex,1.23);
  }

  function clear(path,width) {
    for(const {p} of path) trim(-p.z,p.x,p.y,width);
  }
  function road(points,width,lanes=1,options={}) {
    const path=sample(points), w=width/2;
    if(options.traffic) routes.push({path,width,lanes});
    clear(path,w);
    ribbon(path,-w,0,w,0,0x535865);
    for(const side of [-1,1]){
      const edge=side*w;
      if(options.bridge) {
        ribbon(path,edge,-1.34,edge,0,concrete,.89,.38);
        ribbon(path,edge-side*.5,-1.96,edge-side*.5,-1.32,0x3c504b);
        ribbon(path,edge-side*.1,-1.32,edge-side*.1,-.83,0x46504f);
      } else {
        // Ploughed shoulders feather into the hillside, except on viaducts
        // where the vertical edge girder is exposed.
        ribbon(path,edge,0,edge+side*2.2,-1.77,0xc6ccd3,1.38,.56);
        ribbon(path,edge+side*2.2,-1.77,edge+side*6.4,-7.4,0xa4a4a2);
      }
      ribbon(path,edge-side*.85,.04,edge-side*.66,.04,0xdfe5ec);
      if(options.bridge) {
        // At the southern R-132 merge and northern Hôtels ramps the
        // barrier starts after the paved connection.
        const from=options.openSide===side?options.mergeLength:0;
        beam(path.slice(from),edge-side*.24,0,.44,.94,concrete,snow);
      }
      else ribbon(path,edge,.15,edge-side*.5,.055,snow);
    }
    if(options.bridge) ribbon(path,-w,-1.33,w,-1.33,0x393d42);
    for(let j=1;j<lanes;j++){
      const t= (j/lanes-.5)*(width-2);
      if(j*2===lanes && !options.oneWay){
        if(options.median) beam(path,0,.02,.69,.94,concrete,snow);
        else ribbon(path,t-.13,.05,t+.13,.05,0xf6c663);
      } else {
        for(let i=1;i<path.length;i++){
          const a=path[i-1], b=path[i];
          quad(a.at(t-.09,.045),a.at(t+.09,.045),
            a.at(t+.09,.045).lerp(b.at(t+.09,.045),.34),
            a.at(t-.09,.045).lerp(b.at(t-.09,.045),.34),0xeaf0f0);
        }
      }
    }
    if(options.lamps) {
      for(let i=2;i<path.length;i+=5){
        const side=i%2?1:-1, p=path[i].at(side*(w-.37),0);
        post(-p.z,p.x,p.y,.21,.21,11,steel);
        post(-p.z,p.x-side*1.1,p.y+10.8,2.4,.16,.16,steel);
        post(-p.z,p.x-side*2.1,p.y+10.62,.98,.42,.23,0xeaddbf);
      }
    }
    return path;
  }
  function track(points) {
    const path=sample(points,7);
    clear(path,3.2);
    ribbon(path,-3.5,-.43,3.5,-.43,0x554c43);
    for(const side of [-1,1]){
      ribbon(path,3.5*side,-.43,4.9*side,-2.3,0x817c75);
      beam(path,side*.72,-.26,.14,.27,0x786052,0xd7cebf);
    }
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i];
      for(let k=0;k<9;k++){
        const at=(x,j)=>a.at(x,-.25).lerp(b.at(x,-.25),(k+j)/9);
        quad(at(-1.42,0),at(1.42,0),at(1.42,.44),at(-1.42,.44),0x40362d);
      }
    }
    return path;
  }
  function pillars(s,t,y,count,spacing,depth) {
    for(let i=0;i<count;i++) post(s,t+(i-(count-1)*.5)*spacing,y-depth,1.65,2,depth-2);
    post(s,t,y-2.7,(count-1)*spacing+4,2.5,1.64);
  }
  // Interpolate pier heads on the actual tessellated deck chord. The
  // Chaudière crossings also need piles extending below the water plane.
  function viaduct(path,stations,columns,spacing) {
    for(const s of stations){
      const i=path.findIndex(({p},k)=>k>0 && (p.z+s)*(path[k-1].p.z+s)<=0);
      const a=path[i-1].p, b=path[i].p;
      const p=a.clone().lerp(b,(-s-a.z)/(b.z-a.z));
      pillars(s,p.x,p.y,columns,spacing,p.y+2);
    }
  }

  function deck(s0,s1,t,w,y) {
    // Continue the deck fascia over the cut beneath existing road meshes.
    const path=sample([[s0,t,y(s0)],[s1,t,y(s1)]]);
    ribbon(path,-w,-1.52,w,-1.52,0x45423e);
    for(const side of [-1,1]){
      ribbon(path,w*side,-1.56,w*side,-.12,concrete,.94,.38);
      ribbon(path,(w-.52)*side,-2.1,(w-.52)*side,-1.55,0x404a45);
    }
  }

  // Retaining walls alongside the cuts. Vertical seams, base staining,
  // a separate snow lip and a low galvanised fence catch the setting sun.
  function wall(points,base) {
    const path=sample(points,4.5);
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i], top=a.at(0,0), next=b.at(0,0);
      const bottom=p=>new THREE.Vector3(p.x,base,p.z);
      const foot=bottom(top),foot2=bottom(next);
      const seam=top.clone().lerp(next,.02);
      quad(foot,bottom(seam),seam,top,dark);
      quad(bottom(seam),foot2,next,seam,concrete,.88+.12*Math.sin(i*7.34),.28);
      post(-top.z,top.x,top.y,.095,.095,1.22,steel);
    }
    beam(path,0,-.23,.76,.36,0xb6b7b8,snow);
    for(const h of [.58,1.18]) beam(path,0,h,.08,.09,steel);
  }
  // Small paved or timber surfaces, with the edges sunk into the grade.
  function pad(s,t,level,length,width,tint) {
    const pts=sample([[s-length/2,t,level],[s+length/2,t,level]],6);
    const w=width/2;
    clear(pts,w);
    ribbon(pts,-w,0,w,0,tint);
    for(const side of [-1,1]){
      ribbon(pts,side*w,-2.6,side*w,0,concrete,.82,.25);
      const edge=side<0 ? pts[0] : pts.at(-1);
      quad(edge.at(-w,-2.6),edge.at(w,-2.6),edge.at(w,0),edge.at(-w,0),concrete,.82,.25);
    }
  }
  build({road,track,post,pillars,viaduct,deck,wall,beam,sample,ribbon,pad,clear});
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g,material);
  mesh.name=build.name;
  mesh.receiveShadow=true;
  mesh.castShadow=true;
  group.add(mesh);
}

// Sainte-Foy. The Champlain connector passes above the railway and R-175
// then doubles back below Henri-IV. The two viaducts further up carry the
// Chemin Saint-Louis over Laurier and the highway.
function sainteFoy({road,track,post,viaduct,deck,wall,beam,sample,ribbon,pad,clear}) {
  // Northbound A-73 and the two branches of the Champlain exit.
  const henriIV=road([[883,0,53.25],[901,1,54],[958,10,55.8],[1030,29,57.5],
    [1127,42,60],[1240,54,62],[1375,69,66],[1500,76,75],[1640,70,80],[1790,81,86]],
    29.4,6,{median:true,bridge:true,lamps:true,traffic:true});
  deck(858,884,0,14.55,deckBaseY);
  viaduct(henriIV,[899,964,1001,1109,1174],3,9);
  road([[613,13.9,47.66],[636,15.3,48.21],[653,17.8,48.73],[685,32,51.9],[713,58,54.1],[733,92,55.9],[735,124,56.9],[729,152,57],[723,170,57.4]],6.7);
  // This slip road goes *under* the eastbound branch of Champlain. The
  // 136 crosses both it and the R-175 on two successive short spans.
  road([[685,32,51.84],[719,49,50.7],[747,79,49.4],[781,116,48.8],
    [819,132,48.1],[859,128,47.8],[898,106,47.4],[920,78,47.2],[937,51,46.9]],6.4);
  road([[899,-175,46.8],[917,-134,46.5],[920,-55,46.2],[918,19,46.6],[900,74,49.7],
    [858,112,53.4],[831,116,55.2],[790,99,56.9]],7.5,2,{oneWay:true});
  road([[790,99,56.9],[771,117,57.1],[744,151,57.2]],7.5,2,{bridge:true,oneWay:true});
  for(const [s,t] of [[788,101],[755,137]]) post(s,t,46,3.4,6.6,10);
  road([[790,99,56.85],[808,56,55.8],[846,27,53.7],[908,19,54.1]],6.6);
  road([[693,-13.9,49.47],[731,-15.2,50.18],[773,-21,49.2],[806,-46,48.2],[819,-98,46.8],
    [844,-146,46.5],[899,-175,46.9]],6.7);
  road([[878,-14,53.08],[858,-17,52.85],[844,-43,49.5],[829,-81,47.3],[839,-125,46.8],[875,-151,46.8]],7.8);

  // Boulevard Champlain follows the bottom of the escarpment, then climbs
  // into the interchange west of the suspension bridge.
  road([[329,635,4.4],[340,385,4.4],[340,170,3.7],[359,5,4.6],[391,-124,4.6],
    [466,-287,8.3],[591,-394,17],[719,-400,27],[824,-321,41],[869,-246,46.4],
    [911,-171,46.8],[940,-104,46.6],[944,-26,46.3],[937,52,46.9],[895,117,50.1],
    [845,146,53.5],[767,146,56.7],[744,151,57.2]],11.8,3);
  const over=road([[744,151,57.2],[728,170,57.5],[715,198,57.7],[705,232,57.4],[704,266,55.8]],
    14.2,3,{bridge:true});
  // Edge girders and safety rails across the paired road and railway opening.
  for(const side of [-1,1]) {
    beam(over,side*6.23,-1.9,.64,.91,0x40514d);
    beam(over,side*6.84,1.39,.11,.105,0x626c72);
    for(const r of over) {
      const p=r.at(side*6.84,.88);
      post(-p.z,p.x,p.y,.104,.104,.55,0x747d80);
    }
  }
  for(const [s,t,h] of [[728,170,57.5],[705,232,57.4],[703,263,56]]) {
    post(s,t,h-12,14.7,2.4,10.62);
  }
  road([[704,266,55.8],[706,293,54.9],[726,350,51.7],[827,334,48.6],
    [929,333,50.9],[991,330,53.9],[1108,320,59.6],[1250,310,66.9]],11.8,2,{lamps:true});
  road([[744,208.6,47.8],[766,211,47.9],[779,219,49.1],[804,252,50.9],[820,293,49.3],[824,332,48.5]],6.4);
  road([[831,322,48.4],[821,256,50.8],[826,237,50.6],[856,217,49.9],[941,233,51],[1011,211,54.4]],6.5);

  // Route 175 through the rock cut beside the Aquarium. The game models
  // the east sidewalk to station 556 on the cantilever frame.
  const laurier=road([[861.4,201,47.92],[894,202,49],[976,202,53.1],[1042,201,55.7],
    [1126,200,57.5],[1265,200,60.6],[1380,200,67],[1480,200,74.9],[1710,200,83.5]],
    15.2,4,{bridge:true,lamps:true,traffic:true,openSide:1,mergeLength:17});
  viaduct(laurier,[949,993,1072,1127],2,8);
  road([[1320,-185,70.2],[1305,4,69.3],[1296,61,69.8],[1278,146,69.5],[1268,204,69.9],[1250,310,66.9],[1213,510,69.3]],
    11.8,2,{bridge:true,lamps:true});
  for(const [s,t,h] of [[1303,21,69.7],[1285,88,69.5],[1276,129,69.5],[1272,175,70],[1263,222,69.5]]) post(s,t,h-14,2.2,11,12.6);
  track([[660.8,189.8,48.19],[753,188,48.14],[837,185,48.1],[902,170,48],[971,134,47.9],
    [1022,91,47.8],[1064,24,47.7],[1089,-47,47.5],[1103,-143,47.5],[1125,-341,49.8]]);
  track([[1089,-47,47.5],[1065,69,47.3],[1037,186,46.3],[1003,275,45.9],[969,347,46.2],[891,525,46.8]]);
  // Multi-use path and lookout east of the deck, with railing returns.
  const promenade = sample([[533,209.8,48.12],[570,210.5,48.4],[632,211,49.2],[680,211,49.4],[729,211,49.6]],5);
  clear(promenade,1.7);
  ribbon(promenade,-1.7,0,1.7,0,0xced2d4);
  ribbon(promenade,-1.7,-2,-1.7,0,0xa7a499,1,.38);
  for(const h of [.5,.93,1.35]) beam(promenade,-1.61,h,.073,.09,0x586b75);
  for(const p of promenade) {
    const q=p.at(-1.61,0);
    post(-q.z,q.x,q.y,.086,.086,1.4,0x52636b);
  }
  wall([[483,219,49],[523,216,51.2],[575,214,54],[633,214,54.7],[677,214,54.5],[710,220,55.8]],46);
  wall([[456,179,48],[526,176,51.7],[608,174,55.6],[664,174,55],[726,169,55]],45);
  wall([[544,-20,47.5],[590,-20,51.3],[645,-21,53.5],[706,-25,52.4],[755,-32,49.8]],44);
  wall([[544,22,47.3],[598,24,51.8],[642,30,54.2],[680,48,54],[716,89,55.7]],44);

  const darkRail=0x52636b;
  // Lookout on the east cliff, reached by the path from the Aquarium.
  pad(470,221,48.5,12,20,0xbab4a8);
  function trail(points) {
    const path=sample(points,6);
    clear(path,1.65);
    ribbon(path,-1.65,0,1.65,0,0xb3b3ad);
    for(const side of [-1,1]) ribbon(path,side*1.65,0,side*3.3,-2.3,0xc3c5c3);
  }
  trail([[470,230,48.52],[494,240,49.4],[525,239,52.2],[562,244,55.6],
    [579,268,56.6],[574,291,56.1],[559,310,55],[535,326,52.2],[522,347,51.3],[507,376,49.85]]);
  trail([[559,310,55],[568,333,54.9],[587,345,56],[622,338,56.2],
    [676,354,53.2],[701,363,51.8],[726,350,51.77]]);
  for(const [start,end] of [[[464,211,48.5],[464,231,48.5]],[[464,211,48.5],[476,211,48.5]],
      [[476,211,48.5],[476,231,48.5]]]){
    const edge=sample([start,end],2.4);
    for(const {p} of edge) post(-p.z,p.x,p.y,.13,.13,1.27,darkRail);
    for(const y of [.24,.68,1.21]) beam(edge,0,y,.105,.09,darkRail);
  }
  for(const t of [215,221,227]) {
    post(473,t,48.5,2.4,.62,.45,0x755943);
    post(473.3,t,48.9,2.4,.13,.49,0x886850);
  }
}

// Lévis. Marie-Victorin passes beneath both routes. Guillaume-Couture
// curves around its eastern loop and continues over the Chaudière beside
// the railway, while the Robert-Cliche carriageways run on Pont Risi.
function levis({road,track,post,pillars,viaduct,deck,wall,pad,beam}) {
  road([[-648,-322,36.6],[-652,-240,36.7],[-692,-138,38.5],[-731,-60,40],
    [-746,10,40.1],[-746,112,39.7],[-745,203,39.8],[-751,264,42],[-776,307,43.4],[-808,329,44.9]],11,2);
  deck(-797,-676,0,14.5,deckBaseY);
  deck(-798,-689,201.1,6.8,()=>47.9);
  for(const s of [-769,-721]) {
    pillars(s,0,deckBaseY(s),3,9,14);
    pillars(s,201,47.9,2,7,13);
    post(s,191,36,3.1,2,10.8);
  }
  const risi=road([[-848,0,54.0],[-888,2,54.9],[-965,25,53.9],[-1049,55,50.8],[-1190,82,44.7],
    [-1350,111,37.4],[-1444,124,33.2],[-1554,125,29.1],[-1712,83,27]],
    29.1,6,{bridge:true,median:true,lamps:true,traffic:true});
  viaduct(risi,[-1015,-1077,-1139,-1201,-1263,-1325,-1387],3,9);
  const couture=road([[-873,200.7,47.92],[-933,205,47.6],[-1066,214,46.3],[-1197,214,42],
    [-1301,214,38.5],[-1499,214,37.3],[-1603,223,37],[-1715,268,33.3]],
    19.2,4,{bridge:true,lamps:true,traffic:true,openSide:-1,mergeLength:21});
  const crossings=[-1064,-1126,-1188,-1250,-1312];
  viaduct(couture,crossings,2,12);
  road([[-1062,220,46.4],[-984,258,46.9],[-930,308,46.8],[-886,329,46.4],
    [-810,331,44.9],[-757,314,43.1],[-717,280,44.2],[-671,224,46.5],[-638,210.9,47.8],[-624,208,47.8]],7.2,2);
  road([[-939,294,46.5],[-968,252,46.7],[-961,223,47.1],[-939,206,47.6]],8.5,2);
  road([[-749,244,41.3],[-776,271,44.3],[-809,272,46.7],[-842,224,47.7],[-882,210,47.8]],7.3,2);
  road([[-834,248,47.8],[-816,232,47.7],[-787,211,47.8],[-775,208,47.8]],6.3);
  const tracks=track([[-703.7,189.1,48.18],[-801,190,47.9],[-1062,198,46.7],[-1295,198,39.9],[-1614,194,37.3]]);
  beam(tracks,0,-1.75,6.55,1.28,0x564d47);
  viaduct(tracks,crossings,2,2);
  // Supports continue under the south railway trestle where the embankment falls away.
  deck(-570,-456,200.6,6.8,()=>47.98);
  for(const s of [-469,-508,-545]) pillars(s,201,47.95,2,8,42);
  wall([[-537,-19,47.1],[-595,-20,47.5],[-666,-20,48.9],[-709,-20,50.6]],35);
  wall([[-537,19,47.1],[-595,20,47.5],[-666,20,48.9],[-709,20,50.6]],35);
  wall([[-535,212,47.9],[-576,212,48.9],[-609,213,49.2],[-641,216,47.5]],39);

  // Service parking below the south abutments, accessed via Marie-Victorin.
  pad(-677,90,36.65,52,38,0x686970);
  for(const t of [75.5,86.5,93.5,104.5]) for(let i=0;i<16;i++) {
    post(-698+2.8*i,t,36.63,5,.12,.058,0xcfd0c6);
  }
  for(const s of [-700,-654]) for(const t of [73,107]){
    post(s,t,36.65,.37,.37,.78,0xb3b1ae);
    post(s,t,37.4,.15,.15,6.1,0x777f88);
    post(s,t,43.48,1.64,.36,.19,0xbebbb2);
  }
  road([[-746,64,39.95],[-723,66,38.4],[-708,76,37.3],[-702,81,36.66]],5.6);
  road([[-745,111,39.8],[-724,120,38.1],[-699,128,36.7],[-670,127,36.6],
    [-646,106,36.9],[-642,77,36.9],[-625,51,39],[-603,29,43.3]],5.8);
}

export function buildApproaches(group,hf,world,tex) {
  const {trim,onRoad}=grading(hf,world.pl);
  const frame=bridgeFrame(world.pl.c,world.pl.u);
  group.name='Approaches';
  group.add(frame);
  const material=new THREE.MeshStandardMaterial({
    map:tex.concrete_wall_008_diff,vertexColors:true,roughness:.85,side:THREE.DoubleSide,
  });
  // Compensate the baked warm beige tint where one map supplies the grain
  // of the whole batch, including colder asphalt and guardrail surfaces.
  material.color.setRGB(1.5,1.86,2.49);
  const routes=[];
  shore(frame,material,trim,sainteFoy,routes);
  shore(frame,material,trim,levis,routes);
  group.userData.update=approachTraffic(frame,routes);
  return onRoad;
}
