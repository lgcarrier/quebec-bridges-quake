// Background traffic only. Each carriageway uses the exact vertices from
// its paved ribbon in approaches.js, beyond the simulation's traffic bounds.
// One low-detail car silhouette, with wheels and glass, serves both shores.
import * as THREE from 'three';

function car() {
  const pos=[], colors=[], index=[];
  const body=[.88,.89,.91], rubber=[.015,.018,.021], glass=[.062,.096,.14];
  const face=(a,b,c,d,tint)=>{
    const i=pos.length/3;
    for(const p of [a,b,c,d]) {
      pos.push(...p);
      colors.push(...tint);
    }
    index.push(i,i+1,i+2,i,i+2,i+3);
  };
  const ring=(w,y,front,rear)=>[[-w,y,front],[w,y,front],[w,y,rear],[-w,y,rear]];
  const strip=(a,b,tint)=>{
    for(let i=0;i<4;i++){
      const j=(i+1)%4;
      face(a[i],b[i],b[j],a[j],tint);
    }
  };
  const skirts=ring(.91,.21,-2.18,2.15), waist=ring(.97,.89,-2.26,2.22);
  const sill=ring(.89,.93,-1.45,1.98), top=ring(.72,1.55,-.74,1.48);
  strip(skirts,waist,body);
  strip(waist,sill,body);
  strip(sill,top,glass);
  face(top[3],top[2],top[1],top[0],[1.15,1.15,1.15]);
  for(const z of [-1.42,1.43]) strip(ring(.94,.01,z-.32,z+.32),ring(.985,.54,z-.28,z+.28),rubber);
  for(const side of [-1,1]){
    const x=.67*side;
    face([x-.21,.57,-2.28],[x-.21,.78,-2.28],[x+.21,.78,-2.28],[x+.21,.57,-2.28],[4.6,4.4,3.7]);
    face([x-.18,.54,2.23],[x+.18,.54,2.23],[x+.18,.82,2.23],[x-.18,.82,2.23],[4.5,.07,.03]);
  }
  const shadow=ring(1.02,.023,-2.23,2.25);
  face(shadow[3],shadow[2],shadow[1],shadow[0],[.022,.024,.028]);
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

export function approachTraffic(frame,routes) {
  const palette=[0xe6e7e7,0x77818d,0x494e57,0xc4c6cc,0x415473,0xe7e7e3,0xb5a28e,0x91392b];
  const lanes=[];
  let count=0;
  for(const {path,width,lanes:n} of routes) {
    // Leave one complete chord at either end for the vehicle overhang.
    const length=path.length-3;
    for(let j=0;j<n;j++) {
      const side=(j+.5)/n-.5;
      const pts=path.slice(1,-1).map(p=>p.at(side*(width-2),.018));
      const distance=pts.reduce((d,p,i)=>i?d+p.distanceTo(pts[i-1]):0,0);
      // The increasing parameter points south on the Robert-Cliche and
      // Guillaume-Couture, so the positive-side lanes are always outbound.
      const dir=Math.sign(side), cars=n===6?4:3;
      const speed=(n===6?16:12.3)-Math.abs(side)*5;
      lanes.push({pts,dir,length,cars,rate:speed/distance,phase:(count*.137+lanes.length*.317)%1});
      count+=cars;
    }
  }
  const mesh=new THREE.InstancedMesh(car(),new THREE.MeshStandardMaterial({
    vertexColors:true,roughness:.48,metalness:.21,
  }),count);
  mesh.name='Approach traffic';
  mesh.frustumCulled=false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  frame.add(mesh);
  for(let i=0;i<count;i++)mesh.setColorAt(i,new THREE.Color(palette[(i*17+Math.floor(i/3))%palette.length]));
  const forward=new THREE.Vector3(), right=new THREE.Vector3(), up=new THREE.Vector3(), center=new THREE.Vector3();
  const matrix=new THREE.Matrix4();
  let previous;
  function update(time) {
    if(time===previous) return;
    previous=time;
    let i=0;
    for(const lane of lanes){
      const {pts,dir,length,cars,rate,phase}=lane;
      // All vehicles in a lane share speed and retain their spacing. The
      // clock is absolute so pause, seek and retry reproduce the same view.
      for(let j=0;j<cars;j++,i++) {
        const fraction=(phase+j)/cars+time*rate*dir;
        const station=(fraction-Math.floor(fraction))*length;
        const k=Math.floor(station), t=station-k;
        center.lerpVectors(pts[k],pts[k+1],t);
        forward.subVectors(pts[k+1],pts[k]).normalize().multiplyScalar(dir);
        right.set(-forward.z,0,forward.x).normalize();
        up.crossVectors(right,forward);
        const suv=i%3===0;
        up.multiplyScalar(suv?1.14:.93);
        forward.multiplyScalar(suv?-1.07:-(.92+.026*(i%6)));
        mesh.setMatrixAt(i,matrix.makeBasis(right,up,forward).setPosition(center));
      }
    }
    mesh.instanceMatrix.needsUpdate=true;
  }
  update(0);
  return update;
}
