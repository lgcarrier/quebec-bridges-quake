// The pier landing stays still. The steel shoes above it share the truss
// motion, with a recessed sole plate for the vertical stroke of the bearing.
import * as THREE from 'three';

export function granitePiers(group, tex, qb, halfAt, part) {
  const position = [], color = [], uv = [], index = [];
  const tint = new THREE.Color();
  function vertex(x,y,z,u,v) {
    position.push(x,y,z);
    uv.push(u/5,v/5);
    color.push(tint.r,tint.g,tint.b);
  }
  // Continuous rounded cutwaters, including the exposed cap. Each course
  // shares a perimeter coordinate so the blocks wrap around both noses.
  function pier(x,s,w,d,radius,courses) {
    const plan = [];
    for (let corner=0; corner<4; corner++) {
      const ox = Math.sign(Math.cos((corner+.5)*Math.PI/2))*(w*.5-radius);
      const oz = Math.sign(Math.sin((corner+.5)*Math.PI/2))*(d*.5-radius);
      for (let k=0; k<=5; k++) {
        const a=(corner+k/5)*Math.PI/2;
        plan.push([ox+radius*Math.cos(a),oz+radius*Math.sin(a)]);
      }
    }
    const at = ([u,v],scale) => [x+u*scale,-s+v*scale];
    for (let k=1; k<courses.length; k++) {
      const [y0,f0] = courses[k-1], [y1,f1,tone] = courses[k];
      tint.setHex(tone);
      let dist=0;
      for(let j=0;j<plan.length;j++){
        const a=plan[j], b=plan[(j+1)%plan.length];
        const len=Math.hypot(a[0]-b[0],a[1]-b[1]), start=position.length/3;
        for (const [p,y,f,u] of [[a,y0,f0,dist],[a,y1,f1,dist],[b,y1,f1,dist+len],[b,y0,f0,dist+len]]) {
          const [px,pz] = at(p,f);
          if (y1===y0) vertex(px,y,pz,px,pz);
          else vertex(px,y,pz,u,y);
        }
        index.push(start,start+1,start+2,start,start+2,start+3);
        dist+=len;
      }
    }
    const [top,f]=courses.at(-1);
    tint.setHex(0xd5cfc4);
    const center=position.length/3;
    vertex(x,top,-s,x,-s);
    plan.forEach((p,j)=>{
      const [px,pz]=at(p,f);
      vertex(px,top,pz,px,pz);
      index.push(center,center+1+(j+1)%plan.length,center+1+j);
    });
  }

  for(const dir of [-1,1]) {
    for (const main of [true,false]) {
      const s=dir*(main ? qb.cant : qb.anch);
      // Maintain the full 42 m landing under the roadway at each main pier.
      const top=main ? 12.5 : 43.05;
      pier(0,s,main ? 35 : 31.5,main ? 42 : 14,main ? 5.2 : 2.6,[
        [-6,1.14],[1.15,1.11,0x807d71],[1.45,1.105,0x9b9382],
        [1.45,1.078,0xc4baa8],[top-1.7,.978,0xbab4a8],
        [top-1.37,.992,0x8c887d],[top-1.22,.992,0x827e75],
        [top-1.22,1.019,0x918d80],[top-.19,1.019,0xcec7b8],[top,1,0xddd6c5],
      ]);
      for(const side of [-1,1]){
        const t=side*halfAt(s), w=main?4.8:3.8;
        part(t,top+.12,s,w,.5,5.65,0xa3aaa2);
        part(t,top+.46,s,w-.36,.24,4.84,0x626e70);
        part(t,top+.81,s,w-1.28,.57,3.62,0x85918f);
        part(t,top+1.23,s,w-.53,.42,4.7,0xabb9ae);
        part(t,top+1.56,s,w-1,.32,3.82,0x86928a);
        // End stiffeners and the anchor bolts along the projecting plate.
        for (const sign of [-1,1]) for (const ds of [-1.4,0,1.4]) {
          part(t+sign*(w*.5-.66),top+.8,s+ds,.59,.55,.19,0xa1afa7);
          part(t+sign*(w*.5-.22),top+.45,s+ds,.18,.24,.21,0xcdbca4);
        }
      }
    }
    // The south approach already has its own concrete road piers.
    for (const x of dir<0 ? [-8] : [-8,7])
      pier(x,dir*448,4.7,3.2,.55,[
        [3,1.25],[42.8,1,0xbcb4a8],[43.66,1.23,0xa09a8f],[44.63,1.23,0xcfc9bb]
      ]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setIndex(index);
  geo.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(color,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo,new THREE.MeshStandardMaterial({
    map: tex.rustic_stone_wall_diff, normalMap: tex.rustic_stone_wall_nor,
    roughnessMap: tex.rustic_stone_wall_rough, vertexColors:true, roughness:1,
  }));
  mesh.name='QB granite';
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
}
