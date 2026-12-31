import * as THREE from 'three';
import { winterGlass } from './winterGlass.js';
import { sideGlass } from './sideGlass.js';
import { glazingFrame, PILLAR } from './glazingFrame.js';
import { gpu } from './backend.js';
import { finishes, batch, group, mesh, box, oval, panel, tube } from './trim.js';
import { loadGrip } from './hands.js';
import { dashboardTrim } from './dashboard.js';
import { centreConsole } from './centreConsole.js';
import { doorTrim } from './doorTrim.js';
import { steering } from './steering.js';
import { driver } from './driver.js';
import { instruments } from './instruments.js';

function dashboard(g,m,lcd){
  dashboardTrim(g,m,lcd);
  centreConsole(g,m,lcd);
  box(g,m.shadow,1.82,.12,2.1,0,.397,0,.022);
  box(g,m.black,.444,.208,.505,.46,.625,.193,.076);
  box(g,m.shadow,.085,.173,.52,.747,.563,.041,.035);
  for(const s of [-1,1]) {
    // Wipers parked across the base of the windscreen.
    const x=s*.375;
    box(g,m.shadow,.679,.009,.014,x,1.175,-1.188,.003,0,-.068,-.013);
    box(g,m.darkMetal,.652,.006,.006,x,1.18,-1.188,.002,0,-.068,-.013);
    box(g,m.plastic,.049,.015,.025,x,1.178,-1.188,.004);
    tube(g,m.plastic,[[x+.304,1.127,-1.218],[x+.195,1.172,-1.201],[x,1.178,-1.186]],.007);
  }
}
function shell(g,m) {
  // Cambered bonnet with two pressed ridges.
  const hood=new THREE.PlaneGeometry(1.89,1.33,72,12).rotateX(-Math.PI/2);
  const p=hood.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i),a=Math.abs(x);
    // Fold the pressed ridges down under the cowl before they can enter the cabin.
    const fold=.078*THREE.MathUtils.smoothstep(z,.48,.62);
    p.setXYZ(i,x*(.97+z*.032),1.081+.128*z-.04*a*a+.028*Math.exp(-Math.pow((a-.658-z*.084)/.084,2))-fold,z-1.73);
  }
  hood.computeVertexNormals(); mesh(g,m.paint,hood);
  for(const s of [-1,1]) {
    const pillar=group(g,s*PILLAR.x,PILLAR.y,PILLAR.z,PILLAR.pitch,0,PILLAR.rake*s);
    box(pillar,m.shadow,.137,1.04,.111,0,0,0,.022);
    box(pillar,m.black,.133,1.01,.125,-s*.012,0,.012,.029);
    box(pillar,m.cloth,.088,.992,.115,-s*.029,0,.043,.027);
    box(pillar,m.black,.069,.113,.035,-s*.028,-.312,.095,.017);
    box(pillar,m.copper,.059,.102,.025,-s*.028,-.312,.102,.011);
    box(pillar,m.vent,.054,.097,.02,-s*.028,-.312,.106,.009);
    box(pillar,m.darkMetal,.037,.011,.0018,-s*.028,-.344,.116,.0007);
    box(pillar,m.copper,.018,.001,.0015,-s*.028,-.344,.117);
    doorTrim(g,m,s);
  }
  glazingFrame(g,m);
}
function mirrors(g,m,tier) {
  // One wide-angle rear camera. Each convex side lens crops its own flank.
  const rt=new THREE.RenderTarget(...[[512,144],[896,252],[1280,360]][tier-1],{type:THREE.HalfFloatType});
  // The rear camera writes to a top-left-origin render target on WebGPU.
  if (gpu) { rt.texture.repeat.y=-1; rt.texture.offset.y=1; }
  const glass=new THREE.MeshBasicMaterial({map:rt.texture,color:0xe5e9ec,fog:false});
  const mirror=group(g,-.031,1.53,-.535,.055,-.215,.017);
  box(mirror,m.shadow,.145,.146,.182,0,.113,-.093,.031,.48);
  box(mirror,m.plastic,.04,.086,.046,0,.057,-.015,.013);
  box(mirror,m.plastic,.303,.093,.039,0,0,0,.018);
  panel(mirror,m.darkMetal,.297,.087,.015,0,0,.0196);
  panel(mirror,glass,.289,.079,.013,0,0,.02,0,0,(u,v)=>[.872-.744*u,.141+.718*v]);
  box(mirror,m.plastic,.071,.017,.031,0,-.049,0,.007);
  oval(mirror,m.led,.019,-.051,.016,.002,.002,.001);
  for(const s of [-1,1]){
    const wing=group(g,s*1.032,1.234,-.686,.03,-.37*s);
    box(wing,m.black,.147,.042,.079,-s*.122,-.049,-.035,.019);
    box(wing,m.paint,.227,.145,.123,0,0,-.031,.048);
    box(wing,m.plastic,.227,.143,.057,0,0,.009,.027);
    panel(wing,glass,.205,.119,.027,0,0,.038,0,0,(u,v)=>[.5-.283*s+.2-.4*u,.04+.84*v]);
  }
  const camera=new THREE.PerspectiveCamera(23,rt.width/rt.height,.12,2200);
  camera.layers.set(1);
  const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(-.054,Math.PI,0,'YXZ'));
  let previous=-1, previousRoad;
  return function reflect(renderer,scene,car,t,shadow){
    if(car.parent===previousRoad && t>=previous && t-previous < 1/[15,30,60][tier-1]-.001) return;
    previousRoad=car.parent;
    camera.position.set(0,1.42,1.48); car.localToWorld(camera.position);
    car.getWorldQuaternion(camera.quaternion).multiply(q);
    const old=renderer.getRenderTarget(), shadows=renderer.shadowMap.autoUpdate;
    const updateSun=shadow.autoUpdate;
    shadow.autoUpdate=false;
    renderer.shadowMap.autoUpdate=false;
    try {
      renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene,camera); previous=t;
    } finally {
      shadow.autoUpdate=updateSun;
      renderer.setRenderTarget(old); renderer.shadowMap.autoUpdate=shadows;
    }
  };
}

export async function buildCockpit(tier){
  const handMesh=loadGrip();
  const root=new THREE.Group(), cabin=group(root), m=finishes(), lcd=instruments();
  root.name='Cabin';
  shell(cabin,m); dashboard(cabin,m,lcd);
  root.userData.reflect=mirrors(cabin,m,tier);
  batch(cabin);
  sideGlass(root);
  const glass=winterGlass(root);
  const steer=steering(root,m,await handMesh);
  const pedals=driver(root,m);
  root.userData.update=(S,lang,radio)=>{
    glass(S);
    steer(S.car.steer,S.time);
    pedals(S.car,S.time);
    lcd.update(S,lang,radio);
  };
  return root;
}
