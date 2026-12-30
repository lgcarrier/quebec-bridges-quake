import * as THREE from 'three';
import { box, group, mesh, panel } from './trim.js';

// The rear of the stack meets the flat dash. Only the face turns towards
// the driver, so the passenger side doesn't flare into the glove box.
function housing(stack,m) {
  const shell=box(stack,m.black,.332,.200,.052,0,-.144,-.008,.016);
  const p=shell.geometry.attributes.position;
  const v=new THREE.Vector3(), inverse=stack.quaternion.clone().invert();
  for(let i=0;i<p.count;i++){
    if(p.getZ(i)>0) continue;
    const depth=p.getZ(i)+.026;
    // Drop the rear shoulder straight back from the lip along cabin Z.
    v.set(p.getX(i),p.getY(i),.026).add(shell.position).applyQuaternion(stack.quaternion);
    v.z=-.539+depth-stack.position.z;
    v.applyQuaternion(inverse).sub(shell.position);
    p.setXYZ(i,v.x,v.y,v.z);
  }
}

function controls(stack,m) {
  const row=group(stack,0,-.136,.018);
  box(row,m.darkMetal,.319,.069,.006,0,0,.002,.0028);
  box(row,m.plastic,.315,.065,.006,0,0,.0038,.0028);
  for(const side of [-1,1]){
    const dial=group(row,side*.122,0,0);
    const disc=(material,r,back,front)=>mesh(dial,material,
      new THREE.CylinderGeometry(r,r,front-back,40),0,0,(back+front)/2,Math.PI/2);
    disc(m.shadow,.025,.006,.008);
    disc(m.alloy,.022,.007,.021);
    disc(m.black,.020,.009,.0225);
    disc(m.lacquer,.017,.022,.023);
    box(dial,m.lettering,.0018,.005,.0007,0,.013,.0231,.0003);
    // Ribbed rubber sleeve between the two exposed metal lips.
    const segments=80;
    const sleeve=new THREE.CylinderGeometry(.023,.023,.008,segments);
    const p=sleeve.attributes.position;
    for(let i=0;i<p.count;i++){
      const step=Math.round(Math.atan2(p.getX(i),p.getZ(i))*segments/(2*Math.PI));
      if(step%2) p.setXYZ(i,p.getX(i)*.97,p.getY(i),p.getZ(i)*.97);
    }
    const ribs=sleeve.toNonIndexed();
    ribs.computeVertexNormals();
    mesh(dial,m.plastic,ribs,0,0,.014,Math.PI/2);
  }
  // Eight keys between the bezels, with a wider split between banks.
  box(row,m.shadow,.187,.035,.002,0,0,.007,.0008);
  for(let i=0;i<8;i++){
    const x=(i-3.5)*.022+(i<4?-.002:.002);
    box(row,m.lacquer,.020,.029,.008,x,0,.011,.002);
    box(row,m.alloy,.017,.0018,.0018,x,-.009,.015,.0008);
    box(row,i===2||i===6?m.led:m.darkMetal,.006,.0016,.0006,x,.006,.0151);
  }
}

export function centreConsole(g,m,lcd) {
  // Recess in the central register. The upper edge stops below its trim.
  box(g,m.plastic,.066,.086,.021,.048,1.088,-.5095);
  box(g,m.darkMetal,.056,.031,.016,.048,1.112,-.493,.004);
  box(g,m.lacquer,.051,.027,.009,.048,1.112,-.482,.003);
  const symbol=new THREE.Shape();
  symbol.moveTo(0,.011).lineTo(-.011,-.008).lineTo(.011,-.008).closePath();
  const inner=new THREE.Path();
  inner.moveTo(0,.006).lineTo(.0066,-.0055).lineTo(-.0066,-.0055).closePath();
  symbol.holes.push(inner);
  mesh(g,m.warning,new THREE.ShapeGeometry(symbol),.048,1.112,-.477);

  // The tunnel runs under the switch bank. All controls share the LCD's
  // local frame, including the button faces and the two rotary collars.
  box(g,m.black,.334,.324,.873,.013,.582,-.151,.049,.178,-.074);
  const stack=group(g,.041,1.011,-.454,-.206,-.225);
  housing(stack,m);
  // Retain the corner radii while thinning the rim behind the upper left
  // corner, clear of the air outlet and its metal edge.
  box(stack,m.darkMetal,.342,.191,.030,0,0,.0195,.014).scale.z=.2;
  box(stack,m.lacquer,.337,.185,.020,0,0,.023,.009).scale.z=.15;
  panel(stack,lcd.nav,.316,.1666,.009,0,0,.025);
  controls(stack,m);
}
