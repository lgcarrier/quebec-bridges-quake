import * as THREE from 'three';
import { V, group, mesh, batch } from './trim.js';

const { sin, cos, PI } = Math;
const { smoothstep, lerp } = THREE.MathUtils;
const bell = x => Math.exp(-x*x);

// Right last in millimetres. The instep narrows on the inside and the toe
// box swings back towards the big toe. Each row is heel distance, half
// width at the welt, height over the sole, lateral offset.
const last = [
  [0,0,20,0],[2,14,20,0],[6,24,20,0],[10,30,20,0],[12,32,75,0],
  [17,36,108,0],[27,40,124,0],[49,43,134,0],[69,43,138,1],
  [91,41,137,3],[106,41,124,4],[124,44,103,3],[149,48,88,1],
  [176,50,78,-1],[195,50,75,-2],[214,48,74,-3],[228,44,72,-5],
  [240,38,69,-7],[248,31,64,-9],[254,23,57,-10],[258,14,45,-10],
  [260,0,20,-10],
];
function section(d) {
  const i=last.findIndex(row=>row[0]>=d);
  const a=last[Math.max(0,i-1)], b=last[i], t=i ? (d-a[0])/(b[0]-a[0]) : 0;
  return [lerp(a[1],b[1],t),lerp(a[2],b[2],t),lerp(a[3],b[3],t)];
}

// Lace paths and metal eyelets follow the very same folded surface as the
// quarters. Positive lift rounds the leather away from the last.
function upper(d,a,lift=0) {
  const [w,h,x]=section(d);
  const crease=(d-190-8*sin(2*a))/5;
  const wrinkle=2*bell(crease+1)-3*bell(crease)+1.5*bell(crease-1);
  const edge=Math.max(0,cos(a))**.76;
  return V(x+(w*.924+lift*smoothstep(w,0,30))*sin(a), 20+(h-20+wrinkle+lift)*edge, -d);
}

function makeBoot(m) {
  const boot=new THREE.Group();
  const p=[], uv=[], rgb=[], indices=[], tint=new THREE.Color();
  function patch(cols,rows,sample) {
    for(let i=0;i<=rows;i++) for(let j=0;j<=cols;j++) {
      const [point,color,shade=1]=sample(j/cols,i/rows,i,j);
      const k=p.length/3;
      p.push(point.x*.001,point.y*.001,point.z*.001);
      uv.push((point.x+.63*point.y)/142,(point.z-.33*point.y)/142);
      tint.setHex(color).multiplyScalar(shade).toArray(rgb,k*3);
      if(i && j) indices.push(k-cols-2,k-cols-1,k-1,k-1,k-cols-1,k);
    }
  }

  // The tread rises under the arch and curls up at the toe. Keep a flat
  // contact patch under the ball for the moving pedals.
  const sole = [[0,.88,0x171617],[1,.98,0x292526],[9,1,0x232124],[11,.97,0x16161a],
    [12,.986,0x58483c],[17,.988,0x736252],[18,.968,0x322b29],[20,.99,0x382f29],
    [22,.985,0x594335],[23,.90,0x2b211c]];
  const rocker=d=>6*bell((d-97)/28)+10*smoothstep(d,216,260);
  const lug=d=>cos(d*.42)>.76;
  for(const s of [-1,1]) {
    patch(104,sole.length-1,(u,v,i)=>{
      const d=260*(s>0 ? u : 1-u), [w,,x]=section(d), [y,r,c]=sole[i];
      const notch=i<3 && lug(d);
      return [V(x+s*w*(r-(notch ? .063 : 0)),y+rocker(d),-d),c,notch ? .47 : 1];
    });
    patch(1,104,(u,v)=>{
      const d=260*v, [w,,x]=section(d), top=s>0;
      const r=top ? .90 : .88-(lug(d) ? .063 : 0);
      return [V(x+s*(2*u-1)*w*r,rocker(d)+(top?23:0),-d),0x19181a];
    });
  }
  const cap=a=>221-39*(1-cos(a))**2;
  // Oiled leather, padded ankle collar, and a separate wraparound rubber
  // toe guard with a rolled edge and a fine seam just below the lip.
  patch(40,65,(u,v)=>{
    const a=(u-.5)*PI, d=lerp(10,cap(a),v);
    const collar=d<95-24*sin(a)**2;
    const shade=(.55+.45*cos(a))*(1-.49*bell((cap(a)-d)/3));
    return [upper(d,a),collar?0x443731:0xb16c3d,shade];
  });
  patch(40,14,(u,v,i)=>{
    const a=(u-.5)*PI, d=lerp(cap(a),260,v);
    return [upper(d,a,i===0 ? .4 : 2),i===1?0x49403b:0x312e2d,.73+.27*cos(a)];
  });

  // Short waxed stitches follow the curved toe seam and each eye stay.
  for(let i=-16;i<=16;i++) patch(2,1,(u,v)=>{
    const a=.081*(i+.73*(u-.5));
    return [upper(cap(a)-3.4+v,a,.65),0xd2975f];
  });

  const fittings=group(boot);
  const lace=new THREE.MeshStandardMaterial({color:0xefbb72,roughness:.91,envMapIntensity:.32});
  // Use millimetres throughout the curve, including its radius.
  const cord=path=>mesh(fittings,lace,
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path),16,2.25,7).scale(.001,.001,.001));
  const holes=[108,124,143,162,180];
  patch(20,23,(u,v)=>{
    const a=(u-.5)*.84, d=lerp(88,186,v);
    const roll=bell((d-184)/2);
    return [upper(d,a,2.7-1.7*roll),0x573521,(.55+.4*cos(5*a))*(1-.38*roll)];
  });
  for(const s of [-1,1]) {
    patch(9,28,(u,v,i,j)=>{
      const a=s*(.635+(u-.5)*s*.61);
      const d=lerp(87,185-39*(a*s-.42)**2,v);
      const rim=j===0 || j===9 || i===28;
      return [upper(d,a,rim?-.3:4),0x90532f,rim ? .32 : 1];
    });
    for(let d=95;d<173;d+=4) patch(1,1,(u,v)=>
      [upper(d+2.85*v,s*.808+.014*(u-.5),4.6),0xd2975f]);
    for(const d of holes) {
      const a=s*.51, pt=upper(d,a,4.5).multiplyScalar(.001);
      const side=upper(d,a+.01).sub(upper(d,a-.01));
      const normal=side.cross(upper(d+1,a).sub(upper(d-1,a))).normalize();
      const q=new THREE.Quaternion().setFromUnitVectors(V(0,0,1),normal);
      mesh(fittings,m.copper,new THREE.TorusGeometry(.004,.001,6,14),...pt).quaternion.copy(q);
      mesh(fittings,m.shadow,new THREE.CircleGeometry(.0037,14),...pt).quaternion.copy(q);
    }
    for(let i=1;i<holes.length;i++) {
      const path=[];
      for(let j=0;j<=10;j++){
        const t=j/10, a=s*(1-2*t)*.51, d=lerp(holes[i-1],holes[i],t);
        path.push(upper(d,a,4+5*sin(PI*t)**.5+s*2.6*sin(PI*t)**3));
      }
      cord(path);
    }
  }
  cord([-.51,-.4,-.2,0,.2,.4,.51].map(a=>upper(180,a,8-4*(a/.51)**6)));
  batch(fittings);

  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const hide=new THREE.MeshStandardMaterial({vertexColors:true,bumpMap:m.hide.bumpMap,
    bumpScale:.00025,roughness:.69,envMapIntensity:.3});
  mesh(boot,hide,geometry).receiveShadow=true;
  return boot;
}

// The origin is the rear edge of the outsole, not the ankle. Mirroring
// the last shares both geometry and materials between the two shoes.
const patterns=new WeakMap();
export function driverBoot(parent,m,side) {
  if(!patterns.has(m)) patterns.set(m,makeBoot(m));
  const boot=patterns.get(m).clone();
  boot.name=side<0?'Left boot':'Right boot';
  boot.scale.x=side;
  parent.add(boot);
  return boot;
}
