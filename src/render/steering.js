import * as THREE from 'three';
import { group, box, oval, mesh, tube, batch, V } from './trim.js';
import { driverHand, skinMaterial } from './hands.js';
const pi=Math.PI;
const ring=(g,m,r,t,x,y,z,segments=48)=>mesh(g,m,new THREE.TorusGeometry(r,t,22,segments),x,y,z);

// A trimmed rim, two rubberized wheel switches, and a recessed mountain emblem.
function rim(w,m){
  const r=.179;
  ring(w,m.black,r,.0188,0,0,0,112);
  const polar=(a,r,z)=>[Math.cos(a)*r,Math.sin(a)*r,z];
  for(const sign of [-1,1]){
    const angle=sign===1 ? 0 : pi;
    const patch=mesh(w,m.grip,new THREE.TorusGeometry(r,.0194,20,52,1.4));
    patch.rotation.z=angle-.7;
    for(const end of [-.7,.7]){
      const a=end+angle;
      const join=ring(w,m.darkMetal,.0193,.00085,...polar(a,r,0),24);
      join.rotation.set(-pi/2,0,a,'ZYX');
    }
    oval(w,m.grip,sign*.151,.046,.001,.021,.035,.018,0,0,sign*-.35);
    // sculpted spokes with metal reveals
    box(w,m.alloy,.123,.059,.029,sign*.106,-.009,-.003,.013,0,0,sign*.19);
    box(w,m.plastic,.121,.056,.03,sign*.107,-.012,0,.011,0,0,sign*.19);
    box(w,m.lacquer,.078,.043,.013,sign*.115,-.011,.014,.006,0,0,sign*.19);
    const buttons=group(w,sign*.115,-.011,.023,0,0,sign*.19);
    // Ribbed rocker with backlit cruise, lane and sound pictograms.
    for(const j of [-1,0,1]) {
      box(buttons,m.black,.021,.036,.008,j*.023,0,0,.002);
      const ink=(...points)=>tube(buttons,m.lettering,
        points.map(([x,y])=>[.023*j+x*.001,y*.001,.00464]),.0005,9,5);
      if(j===0){
        box(buttons,m.darkMetal,.016,.007,.004,0,0,.005,.002);
        for(let k=-3;k<=3;k++)box(buttons,m.alloy,.0008,.005,.0009,k*.002,0,.007);
        ink([-4,10],[4,10]);ink([0,6],[0,14]);ink([-4,-10],[4,-10]);
      }else if(j===sign){
        ink([-4,7],[0,10],[4,7]);ink([-4,-7],[0,-10],[4,-7]);
      }else if(sign<0){
        ink([-5,6],[-4,10],[0,12],[4,10],[5,6]);ink([0,6],[3,11]);
        ink([-3,-4],[-5,-13]);ink([3,-4],[5,-13]);ink([-1,-7],[1,-7]);
      }else{
        ink([-5,7],[-5,10],[-1,13],[-1,4],[-5,7]);
        ink([2,12],[4,9],[2,6]);ink([-5,-8],[-1,-11],[4,-8]);
      }
    }
    box(w,m.alloy,.018,.11,.019,sign*.027,-.119,-.006,.006,0,0,-sign*.21);
    box(w,m.black,.02,.116,.021,sign*.031,-.119,-.002,.006,0,0,-sign*.21);
  }
  // French seam inside the rim, centre witness stripe, and padded airbag
  for(let i=0;i<210;i++){
    const a=2*pi*i/210;
    box(w,m.thread,.0037,.00082,.00092,...polar(a,.1658,.0141),0,0,0,a+pi/2);
  }
  const stripe=mesh(w,m.copper,new THREE.TorusGeometry(r,.0191,24,5,.047));
  stripe.rotation.z=pi/2-.0235;
  box(w,m.plastic,.197,.161,.053,0,-.013,.011,.026);
  box(w,m.darkMetal,.188,.157,.045,0,-.012,.021,.022);
  box(w,m.black,.182,.154,.047,0,-.011,.026,.023);
  ring(w,m.alloy,.028,.0021,0,0,.0505);
  mesh(w,m.lacquer,new THREE.CircleGeometry(.027,52),0,0,.051);
  for(const k of [-1,1]){
    const tri=new THREE.Shape();
    tri.moveTo(-.019*k,-.011); tri.lineTo(.0,.019); tri.lineTo(.0,.004); tri.lineTo(-.01*k,-.011);
    mesh(w,k>0?m.alloy:m.copper,new THREE.ShapeGeometry(tri),0,0,.052);
  }
  box(w,m.alloy,.014,.002,.001,0,-.01,.052);
  // Sew the horn pad along a continuous return around the shoulders.
  for (const sign of [-1,1]){
    for(let i=0;i<20;i++){
      const y=.036-i*.0048;
      box(w,m.hemp,.00069,.0028,.00063,sign*.067,y,.04965);
    }
    for(let i=0;i<4;i++){
      const a=(i+.5)*pi/8;
      box(w,m.hemp,.0029,.00068,.00063,sign*(.054+.013*Math.cos(a)),
        .038+.013*Math.sin(a),.04965,0,0,-sign*(pi/2-a));
    }
    for(let i=0;i<11;i++)
      box(w,m.hemp,.0029,.00069,.00063,sign*(.0024+.00492*i),.051,.04965);
  }
  ring(w,m.darkMetal,.031,.0008,0,0,.0498);
  batch(w);
}

// A curved taper with varying cross section. Rings are in the plane spanned
// by the local side vector and its cross product with the path tangent.
function loft(parent,mat,rows,side=[1,0,0],soft=0) {
  const curve = new THREE.CatmullRomCurve3(rows.map(p=>V(...p.slice(0,3))));
  const count=(rows.length-1)*4, ringSize=20;
  const p=[],uv=[],index=[];
  for(let k=0;k<=count;k++){
    const t=k/count,i=Math.min(Math.floor(k/4),rows.length-2),f=k/4-i;
    const a=rows[i],b=rows[i+1];
    const center=curve.getPoint(t), tan=curve.getTangent(t), up=tan.clone().cross(V(...side)).normalize();
    const axis=up.clone().cross(tan);
    for(let j=0;j<=ringSize;j++){
      const u=j/ringSize, theta=u*2*pi;
      const fold=1+soft*(Math.sin(t*29+2*Math.sin(theta*2))+.55*Math.sin(t*45-theta*3));
      const pt=center.clone().addScaledVector(axis,Math.cos(theta)*fold*(a[3]+(b[3]-a[3])*f))
        .addScaledVector(up,Math.sin(theta)*fold*(a[4]+(b[4]-a[4])*f));
      p.push(...pt.toArray()); uv.push(u,t);
      if(k&&j) { const d=p.length/3-1,c=d-1,B=d-ringSize-1,A=B-1; index.push(A,B,c,c,B,d); }
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3)); geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(index); geo.computeVertexNormals(); return mesh(parent,mat,geo);
}
function arm(parent,m,s,geometry,skin){
  const hold=driverHand(parent,m,s,geometry,skin);
  const sleeve=group(parent);
  // Local -Y joins the moving wrist to an elbow anchored beside the seat.
  loft(sleeve,m.coatEdge,[[0,.014,0,.016,.013],[0,.011,0,.032,.029],
    [0,.008,0,.036,.032],[0,-.011,0,.04,.037],[0,-.036,0,.044,.042]],[1,0,0],.023);
  for(let i=0;i<4;i++){
    const edge=mesh(sleeve,m.coatEdge,new THREE.TorusGeometry(.036+i*.001,.0016,8,42),0,.008-.004*i,0,pi/2);
    edge.scale.y=.91;
  }
  loft(sleeve,m.coat,[[0,.001,0,.035,.035],[0,.001,0,.048,.046],
    [0,-.003,0,.051,.047],[0,-.018,0,.049,.044],[0,-.042,0,.048,.049],
    [0,-.048,0,.052,.054],[0,-.072,0,.058,.059],[0,-.079,0,.055,.055],
    [0,-.089,0,.059,.061],[0,-.134,0,.063,.064],[0,-.23,0,.071,.074],
    [0,-.36,0,.078,.078]],[1,0,0],.042);
  for(const y of [-.008,-.034]){
    const seam=mesh(sleeve,m.coatEdge,new THREE.TorusGeometry(.05,.00155,8,48),0,y,0,pi/2);
    seam.scale.y=.94;
    for(let i=0;i<47;i++){
      const a=i*2*pi/47;
      box(sleeve,m.hemp,.0039,.0005,.00062,.0515*Math.cos(a),y,.0485*Math.sin(a),0,0,-a-pi/2);
    }
  }
  batch(sleeve);
  const down=V(0,-1,0), end=V(s*.30,-.35,.22), direction=V();
  return (angle,time)=>{
    hold(angle,time,sleeve.position);
    direction.subVectors(end,sleeve.position); sleeve.scale.y=direction.length()/.36;
    sleeve.quaternion.setFromUnitVectors(down,direction.normalize());
  };
}
export function steering(root,m,geometry) {
  const column=group(root,-.38,1.121,-.354,-.32);
  const wheel=group(column); rim(wheel,m);
  const skin=skinMaterial();
  const left=arm(column,m,-1,geometry,skin),right=arm(column,m,1,geometry,skin);
  let previousTime=-1,previousSteer=0;
  return (steer,time)=>{
    // Progressive steering ratio keeps both grips planted even at parking lock.
    const target=-1.12*Math.tanh(steer*6.9);
    const dt=time-previousTime;
    // A key release can reverse the rack within a few physics ticks. Limit
    // arm speed and damp that impulse without varying with refresh rate.
    if(dt<0 || dt>.16 || (dt===0 && steer!==previousSteer)) wheel.rotation.z=target;
    else if(dt>0) {
      const response=1-Math.exp(-dt*24);
      wheel.rotation.z+=THREE.MathUtils.clamp((target-wheel.rotation.z)*response,-dt*5.9,dt*5.9);
    }
    previousTime=time; previousSteer=steer;
    left(wheel.rotation.z,time); right(wheel.rotation.z,time);
  };
}
