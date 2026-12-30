import * as THREE from 'three';
import { gpu } from './backend.js';
import { finishes, batch, group, mesh, box, oval, panel, tube } from './trim.js';
import { loadGrip } from './hands.js';
import { steering } from './steering.js';
import { instruments } from './instruments.js';

function dashboard(g,m,lcd){
  box(g,m.black,1.84,.41,.68,0,.947,-.974,.063);
  box(g,m.hide,1.81,.083,.57,0,1.115,-.93,.037);
  box(g,m.vent,1.32,.006,.095,0,1.158,-.938,.002);
  // Central speaker, defrost registers and glove box. The perforated cover
  // sits just proud of the grain, within a recessed graphite trim ring.
  box(g,m.shadow,.346,.009,.149,.103,1.157,-.784,.004);
  box(g,m.darkMetal,.336,.01,.142,.103,1.158,-.784,.004);
  box(g,m.vent,.331,.009,.137,.103,1.159,-.784,.004);
  for(const side of [-1,1])for(let i=0;i<4;i++){
    box(g,m.plastic,.032,.0017,.003,.103+.139*side,1.164,-.814+i*.020);
  }
  box(g,m.darkMetal,.061,.0016,.016,.103,1.164,-.727);
  box(g,m.copper,.03,.0018,.0025,.103,1.165,-.727);
  for(let i=0;i<6;i++) box(g,m.plastic,1.26,.004,.005,0,1.162,-.975+i*.013);
  box(g,m.black,1.774,.54,.635,0,.653,-.85,.05);
  box(g,m.shadow,.64,.235,.033,.55,.855,-.511,.016);
  box(g,m.hide,.62,.217,.035,.55,.855,-.504,.015);
  box(g,m.plastic,.179,.045,.016,.55,.911,-.48,.008);
  box(g,m.alloy,.149,.009,.013,.55,.905,-.47,.004);
  box(g,m.lacquer,.375,.27,.136,.03,.848,-.49,.027,-.13,-.16);
  box(g,m.black,.345,.392,.775,.022,.606,-.102,.049,.22,-.096);
  box(g,m.shadow,1.82,.12,2.1,0,.397,0,.022);
  box(g,m.black,.444,.208,.505,.46,.625,.193,.076);
  box(g,m.shadow,.16,.173,.52,.80,.563,.041,.045);
  for(let i=0;i<8;i++) box(g,m.lacquer,.028,.01,.025,-.081+.033*i,.895,-.4,.003);
  for(const s of [-1,1]) {
    box(g,m.vent,.158,.006,.071,s*.753,1.156,-.791,.002,0,s*.12);
    // Wipers parked across the base of the windscreen.
    const x=s*.375;
    box(g,m.shadow,.679,.009,.01,x,1.149,-1.182,.003,0,-.082,-.013);
    box(g,m.darkMetal,.652,.006,.006,x,1.157,-1.182,.002,0,-.082,-.013);
    box(g,m.plastic,.049,.015,.025,x,1.161,-1.182,.004);
    tube(g,m.plastic,[[x+.304,1.12,-1.129],[x+.195,1.158,-1.139],[x,1.163,-1.18]],.007);
  }
  // Instrument brow and smoked lens
  const binnacle=group(g,-.38,1.15,-.584,-.24);
  box(binnacle,m.hide,.53,.212,.201,0,0,-.086,.051);
  box(binnacle,m.black,.499,.178,.084,0,.0,-.014,.028);
  box(binnacle,m.darkMetal,.464,.164,.041,0,0,.016,.018);
  panel(binnacle,m.shadow,.461,.161,.019,0,0,.037);
  panel(binnacle,lcd.panel,.439,.1535,.019,0,0,.038);
  box(binnacle,m.black,.503,.026,.158,0,.093,-.014,.012);
  for(let i=0;i<61;i++){
    box(binnacle,m.hemp,.0048,.00076,.0008,-.223+.00743*i,.096,.0649);
  }
  box(binnacle,m.darkMetal,.47,.0022,.002,0,.084,.064,.0009);
  tube(binnacle,m.plastic,[[-.24,.067,.06],[-.228,.079,.062],[0,.079,.062],[.227,.079,.062],[.241,.067,.06]],.003,53);
  for(const side of [-1,1]){
    tube(g,m.plastic,[[-.38,1.11,-.438],[-.38+side*.13,1.135,-.448],[-.38+side*.221,1.167,-.422]],.012);
    const x=-.38+side*.211;
    box(g,m.black,.065,.034,.033,x,1.162,-.425,.012,0,-side*.23,side*.22);
    for(let k=0;k<6;k++) box(g,k===0?m.alloy:m.darkMetal,.0016,.035,.034,x+side*(.019-k*.004),1.165-k*.0008,-.423,.0006,0,-side*.23,side*.22);
  }
  // Full width veneer, layered HVAC assembly and central emergency switch
  for(const [y,h,mat] of [[1.123,.006,m.alloy],[1.07,.083,m.shadow],[1.026,.006,m.darkMetal],[.993,.055,m.wood],[.959,.008,m.alloy]])
    box(g,mat,1.056,h,.048,.35,y+.021,-.535,.002);
  for(let j=0;j<5;j++) {
    const y=1.062+j*.014;
    box(g,m.plastic,1.035,.005,.020,.35,y,-.509,.002,-.18);
    box(g,m.darkMetal,1.035,.0014,.002,.35,y+.0025,-.499);
  }
  for(let k=0;k<69;k++)box(g,m.shadow,.0025,.068,.007,-.16+.015*k,1.09,-.508);
  for(const x of [-.135,.055,.264,.657,.812]){
    box(g,m.lacquer,.014,.085,.016,x,1.09,-.506,.004);
    box(g,m.darkMetal,.002,.071,.004,x+.004,1.09,-.497,.001);
  }
  box(g,m.glow,1.029,.0016,.0025,.349,1.037,-.506);
  box(g,m.lacquer,1.036,.008,.026,.349,1.135,-.506,.002);
  box(g,m.alloy,1.03,.0016,.003,.349,1.138,-.493);
  box(g,m.vent,.14,.069,.036,-.733,1.096,-.524,.01);
  for(const dy of [-.024,-.012,0,.012,.024]) box(g,m.darkMetal,.138,.004,.023,-.733,1.096+dy,-.499,.002);
  box(g,m.black,1.77,.15,.071,0,.923,-.561,.025);
  box(g,m.hide,1.05,.036,.126,.354,1.152,-.596,.013);
  box(g,m.black,.61,.064,.138,.553,1.131,-.599,.016);
  box(g,m.black,.175,.156,.153,-.74,1.055,-.59,.026);
  box(g,m.black,.194,.058,.181,-.744,1.126,-.606,.018);
  box(g,m.lacquer,.16,.008,.036,-.733,1.136,-.508,.002);
  box(g,m.alloy,.148,.0027,.008,-.733,1.136,-.49,.001);
  box(g,m.hide,.185,.036,.126,-.745,1.152,-.596,.013);
  // Stitched return on the top leather and a slim ambient light guide.
  for(const [x0,n] of [[-.829,19],[-.139,123]]){
    const width=n*.008;
    box(g,m.black,width,.00086,.002,x0+width/2,1.17,-.578);
    for(let j=0;j<n;j++){
      const x=x0+(j+.5)*.008;
      box(g,m.thread,.0047,.00083,.00079,x,1.1702,-.572);
      box(g,m.hemp,.0047,.00081,.0008,x,1.1702,-.584);
    }
  }
  for(const x of [-.747,-.052,.169,.549,.746]) {
    const z=x<-.5?-.485:-.492;
    box(g,m.lacquer,.068,.018,.018,x,1.109,z,.004);
    box(g,m.alloy,.064,.008,.006,x,1.11,z+.009,.002);
    box(g,m.plastic,.026,.011,.008,x,1.11,z+.011,.003);
    for(let i=-3;i<=3;i++)box(g,m.darkMetal,.001,.007,.001,x+i*.003,1.11,z+.015);
  }
  // Keep hazard switch above the screen and bank it toward the driver's eye.
  box(g,m.darkMetal,.056,.034,.029,.061,1.126,-.489,.006);
  box(g,m.lacquer,.05,.031,.015,.061,1.126,-.48,.005);
  const pts=[[.051,1.12,-.472],[.061,1.135,-.472],[.071,1.12,-.472]];
  for(let k=0;k<3;k++)tube(g,m.warning,[pts[k],pts[(k+1)%3]],.00125,2);
  const centre=group(g,.047,1.01,-.462,-.206,-.225,0);
  box(centre,m.darkMetal,.342,.191,.04,0,0,0,.017);
  box(centre,m.lacquer,.337,.185,.021,0,0,.014,.01);
  panel(centre,lcd.nav,.316,.1666,.009,0,0,.025);
  for(const s of [-1,1]){
    mesh(centre,m.alloy,new THREE.CylinderGeometry(.024,.024,.024,36),s*.116,-.136,.008,Math.PI/2);
    mesh(centre,m.black,new THREE.CylinderGeometry(.022,.022,.024,36),s*.116,-.136,.012,Math.PI/2);
  }
}
function shell(g,m) {
  // Cambered bonnet with two pressed ridges; no exterior roof or windshield in the eye camera.
  const hood=new THREE.PlaneGeometry(1.89,1.33,72,12).rotateX(-Math.PI/2);
  const p=hood.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i),a=Math.abs(x);
    p.setXYZ(i,x*(.97+z*.032),1.081+.128*z-.04*a*a+.028*Math.exp(-Math.pow((a-.658-z*.084)/.084,2)),z-1.73);
  }
  hood.computeVertexNormals(); mesh(g,m.paint,hood);
  for(const s of [-1,1]) {
    const pillar=group(g,s*.85,1.522,-.61,.666,0,.044*s);
    box(pillar,m.shadow,.137,1.04,.111,0,0,0,.022);
    box(pillar,m.black,.133,1.01,.125,-s*.012,0,.012,.029);
    box(pillar,m.cloth,.088,.992,.115,-s*.029,0,.043,.027);
    box(pillar,m.black,.069,.113,.035,-s*.028,-.312,.095,.017);
    box(pillar,m.copper,.059,.102,.025,-s*.028,-.312,.102,.011);
    box(pillar,m.vent,.054,.097,.02,-s*.028,-.312,.106,.009);
    box(pillar,m.darkMetal,.037,.011,.0018,-s*.028,-.344,.116,.0007);
    box(pillar,m.copper,.018,.001,.0015,-s*.028,-.344,.117);
    // Soft door top with inset trim, visible through the corner of the windscreen.
    box(g,m.black,.166,.693,1.97,s*.865,.793,.0,.032);
    box(g,m.black,.079,.134,.55,s*.764,.807,-.113,.032);
    box(g,m.shadow,.045,.083,.269,s*.777,.957,-.341,.02);
    box(g,m.alloy,.043,.028,.206,s*.749,.974,-.328,.013,.034,-s*.072);
    box(g,m.lacquer,.15,.12,.102,s*.767,1.097,-.581,.027);
    box(g,m.black,.064,.067,.339,s*.899,1.158,-.726,.021);
    for(const [y,mat,h] of [[1.134,m.hide,.042],[1.072,m.alloy,.007],[1.048,m.wood,.04],[1.025,m.copper,.004]])
      box(g,mat,.118,h,1.734,s*.831,y,.02,.003);
    box(g,m.black,.004,.002,1.50,s*.798,1.155,.033,.0005);
    for(let i=0;i<93;i++){
      box(g,m.thread,.0012,.001,.005,s*.771,1.096,-.75+i*.008);
      box(g,m.thread,.001,.001,.0048,s*.791,1.1555,-.72+i*.008);
    }
    box(g,m.glow,.003,.0018,1.25,s*.771,1.078,-.075,.0008);
    // Window lock and four rocker switches sit in a satin recess.
    box(g,m.darkMetal,.099,.027,.21,s*.732,.88,-.255,.013);
    box(g,m.plastic,.093,.026,.196,s*.732,.883,-.255,.01);
    for(const dx of [-.021,.021])for(const dz of [-.035,.035]){
      const x=s*.732+dx,z=-.247+dz;
      box(g,m.black,.034,.022,.054,x,.896,z,.005,.18);
      box(g,m.alloy,.033,.005,.006,x,.909,z-.019,.001);
      box(g,m.lettering,.011,.002,.001,x,.908,z);
    }
  }
  box(g,m.cloth,1.65,.078,1.1,0,1.746,.221,.033);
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
  let previous=-1;
  return function reflect(renderer,scene,car,t,shadow){
    if(t>=previous && t-previous < 1/[15,30,60][tier-1]-.001) return;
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
  windscreen(root);
  const steer=steering(root,m,await handMesh);
  root.userData.update=(S,lang,radio)=>{ steer(S.car.steer,S.time); lcd.update(S,lang,radio); };
  return root;
}

// Fine road salt outside the wiper arc, a faint dashboard reflection, and a
// narrow ceramic border on the actual plane of the windscreen.
function windscreen(root) {
  const c=document.createElement('canvas'); c.width=2048; c.height=1024;
  const g=c.getContext('2d');
  let seed=271;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const halo=g.createRadialGradient(0,653,0,0,653,790);
  halo.addColorStop(0,'#ffb87517'); halo.addColorStop(.7,'#ffc88a05'); halo.addColorStop(1,'#ffe5ba00');
  g.fillStyle=halo; g.fillRect(0,0,2048,1024);
  for(let i=0;i<11000;i++){
    const x=rand()*2048,y=rand()*1024;
    const swept=Math.min(Math.hypot(x-780,y-1060),Math.hypot(x-1670,y-1060))<907;
    if(swept&&rand()<.89) continue;
    const a=rand()**2*(swept?.19:.24), r=.5+rand()**3*1.7;
    g.fillStyle='rgba(255,227,190,'+a+')'; g.beginPath(); g.arc(x,y,r,0,Math.PI*2); g.fill();
  }
  for(const x of [780,1670]) for(let i=0;i<35;i++){
    g.strokeStyle='rgba(210,207,184,'+rand()*.04+')'; g.lineWidth=.5+rand();
    g.beginPath(); g.arc(x,1060,885+rand()*40,3.54,4.82);g.stroke();
  }
  const v=g.createLinearGradient(0,904,0,1024);
  v.addColorStop(0,'#60585400'); v.addColorStop(.74,'#e2c69916'); v.addColorStop(1,'#0b0e18cb');
  g.fillStyle=v; g.fillRect(0,904,2048,120);
  for(let y=0;y<8;y++) for(let x=0;x<410;x++){
    g.fillStyle='#131112'; g.fillRect(5*x,1024-4*y,4-y*.49,4-y*.49);
  }
  const map=new THREE.CanvasTexture(c); map.colorSpace=THREE.SRGBColorSpace;
  const glass=mesh(root,new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false, fog:false}),
    new THREE.PlaneGeometry(1.75,1.08),0,1.542,-.776,.808);
  glass.renderOrder=30;
}
