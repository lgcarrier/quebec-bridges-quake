// All dimensions in metres, in vehicle space. Keep the end returns inside
// the door cards, including the rolled edges of the leather and brightwork.
import * as THREE from 'three';
import { box, group, mesh, panel, tube, roundedPath } from './trim.js';

const outer = .759;
const vents = [[-.752,-.646],[-.112,.753]];
const hazard = [.015,.081];

// A single continuous lip, with a real opening and an inner wall deep
// enough to hide the ends of every vane at the driver's oblique angle.
function surround(g,mat,x0,x1,y,z,depth,w,h,r) {
  const width=x1-x0;
  const shape=roundedPath(new THREE.Shape(),width,h,r);
  shape.holes.push(roundedPath(new THREE.Path(),width-2*w,h-2*w,Math.max(.002,r-w)));
  const geo=new THREE.ExtrudeGeometry(shape,{depth,bevelThickness:.00065,
    bevelSize:.00065,bevelSegments:2,curveSegments:5});
  mesh(g,mat,geo,x0+width*.5,y,z);
}

function slider(g,m,x,y) {
  // The clip straddles a vane. The ribbed thumb wheel sits between
  // the two satin caps instead of passing through a single metal bar.
  box(g,m.lacquer,.051,.015,.014,x,y,-.496,.003);
  for(const s of [-1,1])
    box(g,m.alloy,.0145,.007,.004,x+s*.0167,y,-.488,.0017);
  box(g,m.plastic,.018,.011,.006,x,y,-.487,.0027);
  for(let i=-3;i<=3;i++)
    box(g,m.darkMetal,.00095,.0076,.0015,x+.00225*i,y,-.484,.00045);
}

// Split each bank at the fixed dividers and hazard switch, so even the
// end-on views show a clipped-in louvre seated inside the black reveal.
function louvres(g,m,left,right) {
  const n=Math.max(2,Math.round((right-left)/.014));
  for(let k=0;k<n;k++)
    box(g,m.shadow,.0026,.073,.009,left+(k+.5)*(right-left)/n,1.089,-.519,.0009);
  for(let j=0;j<5;j++) {
    const y=1.061+j*.014, x=(left+right)*.5;
    const row=group(g,x,y,-.5075,-.16);
    box(row,m.plastic,right-left+.001,.0046,.016,0,0,0,.0013);
    box(row,m.darkMetal,right-left,.00145,.0014,0,.00065,.0079,.00055);
  }
}

function outlets(g,m,left,right) {
  const width=right-left,x=(left+right)/2;
  const driver=x<-.5;
  box(g,m.black,width+.01,.142,.061,x,1.063,-.553,.008);
  box(g,m.shadow,width-.003,.082,.01,x,1.089,-.526,.004);
  surround(g,m.lacquer,left,right,1.089,-.528,.032,.008,.088,.013);
  surround(g,m.darkMetal,left+.002,right-.002,1.089,-.496,.001,.002,.084,.010);
  const a=left+.008,b=right-.008;
  if(driver) {
    louvres(g,m,a,b);
    slider(g,m,x,1.103);
  } else {
    const dividers=[.247,.61];
    let start=a;
    for(const [end,next] of [hazard,...dividers.map(d=>[d-.005,d+.005])]) {
      louvres(g,m,start,end);
      start=next;
    }
    louvres(g,m,start,b);
    for(const d of dividers){
      box(g,m.lacquer,.01,.074,.027,d,1.089,-.508,.002);
      box(g,m.darkMetal,.0017,.068,.002,d+.002,1.089,-.494,.0007);
    }
    // Use the fifth vane to leave room above the angled navigation screen.
    for(const pos of [-.045,.163,.547,.682]) slider(g,m,pos,1.117);
  }
  // End the veneer, light guide and polished edge inside the side cheeks.
  box(g,m.wood,width-.006,.054,.019,x,1.013,-.515,.003);
  box(g,m.copper,width-.011,.002,.004,x,1.039,-.506,.0008);
  box(g,m.glow,width-.014,.0017,.002,x,1.042,-.506);
  box(g,m.alloy,width-.011,.004,.012,x,.985,-.511,.0016);
  box(g,m.alloy,width-.013,.0026,.014,x,1.134,-.512,.0012);
  for(const side of [-1,1])
    box(g,m.black,.009,.058,.028,x+side*(width-.002)*.5,1.013,-.516,.003);
}

function gloveBox(g,m) {
  // Thin, visible shut line all around the lid. Mount the latch inside
  // a recessed escutcheon clear of the passenger door and centre stack.
  const left=.234,right=.749,x=(left+right)/2,width=right-left;
  box(g,m.shadow,width,.227,.019,x,.853,-.525,.009);
  box(g,m.hide,width-.008,.219,.024,x,.853,-.518,.011);
  box(g,m.plastic,.16,.041,.01,x,.915,-.504,.004);
  box(g,m.shadow,.145,.025,.005,x,.914,-.498,.002);
  box(g,m.alloy,.131,.008,.006,x,.92,-.495,.0027);
}

function upperPad(g,m) {
  // Carry the padded eyebrow all the way down to the vent surround.
  // The wider section behind the hinges closes the base of the windshield.
  // Leave the bottom of the inclined instrument lens clear of the carrier.
  box(g,m.black,outer*2,.406,.744,0,.937,-.934,.027);
  box(g,m.black,.535,.101,.11,-.38,1.009,-.587,.019);
  box(g,m.hide,outer*2,.048,.609,0,1.1325,-.9245,.021);
  box(g,m.black,1.837,.258,.32,0,1.007,-1.15,.031);
  box(g,m.hide,1.812,.052,.231,0,1.13,-1.113,.017);
  for(const s of [-1,1]){
    box(g,m.shadow,.015,.159,.139,s*(outer-.0075),1.06,-.600,.007);
    box(g,m.black,.155,.049,.16,s*.832,1.128,-.928,.013);
  }
  for(const [left,right] of vents){
    const width=right-left+.001,x=(left+right)*.5;
    box(g,m.hide,width,.036,.133,x,1.152,-.5915,.011);
    const n=Math.floor((width-.03)/.008);
    box(g,m.black,n*.008,.00072,.0014,x,1.1701,-.579);
    for(let i=0;i<n;i++){
      const centre=x+(i+.5-n*.5)*.008;
      box(g,m.thread,.0047,.00076,.0008,centre,1.1702,-.574);
      box(g,m.hemp,.0047,.00076,.0008,centre,1.1702,-.584);
    }
  }
  // Shallow, seated grilles at the foot of the screen and beside each
  // pillar. Keep the corner demisters clear of the pillar loudspeakers.
  box(g,m.shadow,1.24,.005,.098,0,1.155,-.938,.0024);
  box(g,m.vent,1.231,.004,.091,0,1.1563,-.938,.0018);
  for(let i=0;i<6;i++) box(g,m.plastic,1.22,.003,.0038,0,1.159,-.975+i*.014,.0014);
  for(const s of [-1,1]){
    const port=group(g,s*.693,1.156,-.808,0,s*.12);
    box(port,m.shadow,.103,.0034,.055,0,0,0,.0015);
    box(port,m.vent,.098,.0027,.05,0,.001,0,.001);
  }
  // Centre speaker and its inset trim. The emblem and tabs touch the mesh.
  box(g,m.shadow,.346,.009,.149,.103,1.154,-.784,.004);
  box(g,m.darkMetal,.336,.009,.142,.103,1.155,-.784,.004);
  box(g,m.vent,.331,.009,.137,.103,1.156,-.784,.004);
  for(const side of [-1,1])for(let i=0;i<4;i++)
    box(g,m.plastic,.032,.0017,.003,.103+.139*side,1.1608,-.814+i*.020);
  box(g,m.darkMetal,.061,.0016,.016,.103,1.161,-.727);
  box(g,m.copper,.03,.0018,.0025,.103,1.162,-.727);
}

export function dashboardTrim(g,m,lcd) {
  upperPad(g,m);
  // Recess the driver's toe board under the knee bolster. Leave room
  // behind the accelerator for its full stroke and the front of the shoe.
  box(g,m.black,outer*2,.538,.415,0,.653,-.9405,.035);
  box(g,m.black,outer*2,.174,.269,0,.835,-.672,.028);
  box(g,m.black,.896,.394,.269,.311,.581,-.672,.032);
  box(g,m.black,outer*2,.166,.075,0,.915,-.5625,.022);
  for(const [left,right] of vents) outlets(g,m,left,right);
  gloveBox(g,m);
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
    // Start inside the column socket, drop under the instrument lens and
    // bring the handle back towards the fingertips beyond the cluster.
    tube(g,m.plastic,[[-.38,1.11,-.438],[-.38+side*.05,1.113,-.445],
      [-.38+side*.094,1.085,-.456],[-.38+side*.146,1.079,-.451],
      [-.38+side*.218,1.099,-.424]],.012,26);
    const head=group(g,-.38+side*.211,1.097,-.425,0,-side*.23,side*.22);
    box(head,m.black,.065,.034,.033,0,0,0,.012);
    // The collars follow the tilted stalk and share its radiused section.
    for(let k=0;k<6;k++){
      const rib=box(head,k===0?m.alloy:m.darkMetal,.028,.035,.034,side*(.018-k*.004),0,0,.0124);
      rib.scale.x=.056;
    }
  }
}
