// Indexed batches in deck coordinates [x, elevation, station]. A loft joins
// two convex sections with the same perimeter topology. This lets pier
// chamfers, bow-tie beams and variable-depth boxes share one construction.
import * as T from 'three';
import { deckDepthMaterial, patchDeckMaterial } from './deckShader.js';

export function concrete(tex) {
  return new T.MeshStandardMaterial({
    vertexColors:true, map:tex.concrete_wall_008_diff, normalMap:tex.concrete_wall_008_nor,
    roughnessMap:tex.concrete_wall_008_rough, normalScale:new T.Vector2(.44,.44), roughness:.92,
  });
}
export const metal = () => new T.MeshStandardMaterial({vertexColors:true,metalness:.33,roughness:.51});
export const luminous = () => new T.MeshBasicMaterial({vertexColors:true});

export function forms() {
  const position=[], uv=[], colors=[], index=[], panel=[], rise=[];
  const tint=new T.Color();
  let station, column, base;
  // Bind all vertices of a girder segment to the SAME 4 m panel, including
  // those on a joint. Their negative heights rotate them beneath the slab.
  function bind(s,x,height) {
    station=4*Math.floor(s/4)+2;
    column=x;
    base=height;
  }
  function face(points,tone) {
    const start=position.length/3;
    const [a,b,c]=points;
    const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2];
    const vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
    const nx=Math.abs(uy*vz-uz*vy), ny=Math.abs(uz*vx-ux*vz), nz=Math.abs(ux*vy-uy*vx);
    if (Array.isArray(tone)) tint.fromArray(tone);
    else tint.setHex(tone);
    for (const [x,y,s] of points) {
      position.push(x,y,-s);
      colors.push(tint.r,tint.g,tint.b);
      // World-scale formwork, with the UV axis aligned to the pour.
      uv.push((nx>Math.max(ny,nz)?s:x)/5,(ny>=Math.max(nx,nz)?s:y)/5);
      if (base) { panel.push(station,column); rise.push(y-base(s)); }
    }
    for(let i=2;i<points.length;i++) index.push(start,start+i-1,start+i);
  }
  // The first section winds outward, looking toward the second one.
  function loft(a,b,tone,caps=true) {
    for(let i=0;i<a.length;i++) {
      const j=(i+1)%a.length;
      face([a[i],b[i],b[j],a[j]],tone);
    }
    if (caps) { face(a,tone); face(b.slice().reverse(),tone); }
  }
  function beam(x,y,s,w,h,d,tone) {
    const cut=z=>[[x-w/2,y-h/2,z],[x+w/2,y-h/2,z],[x+w/2,y+h/2,z],[x-w/2,y+h/2,z]];
    loft(cut(s-d/2),cut(s+d/2),tone);
  }
  // Columns may change section, inclination or batter between lifts.
  function columnLift(s,low,high,tone,bevel=.15,caps=true) {
    const cut=([x,y,w,d])=>{
      const a=w/2,b=d/2,r=bevel;
      return [[-a+r,b],[a-r,b],[a,b-r],[a,-b+r],[a-r,-b],[-a+r,-b],[-a,-b+r],[-a,b-r]]
        .map(([u,v])=>[x+u,y,s+v]);
    };
    loft(cut(low),cut(high),tone,caps);
  }
  // Rod axis in [x,y,s]. Construct an orthonormal section without
  // converting to world -Z until face emission.
  function rod(a,b,r,tone,n=8,r2=r,caps=true) {
    const axis=new T.Vector3().fromArray(b).sub(new T.Vector3().fromArray(a)).normalize();
    const u=new T.Vector3(Math.abs(axis.x)<.95 ? 1:0,0,Math.abs(axis.x)<.95 ? 0:1);
    const v=new T.Vector3().crossVectors(axis,u).normalize();
    u.crossVectors(v,axis);
    const cut=(o,radius)=>Array.from({length:n},(_,i)=>{
      const ax=radius*Math.cos((i+.5)*2*Math.PI/n), ay=radius*Math.sin((i+.5)*2*Math.PI/n);
      return [o[0]+u.x*ax+v.x*ay,o[1]+u.y*ax+v.y*ay,o[2]+u.z*ax+v.z*ay];
    });
    loft(cut(a,r),cut(b,r2),tone,caps);
  }
  function finish(parent,name,material,motion) {
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(position,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    if (material.map || material.normalMap) g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    if (motion?.panel) {
      g.setAttribute('aPanel',new T.Float32BufferAttribute(panel,2));
      g.setAttribute('aHeight',new T.Float32BufferAttribute(rise,1));
    }
    g.setIndex(index);
    g.computeVertexNormals();
    const mesh=new T.Mesh(g,motion ? patchDeckMaterial(material,motion) : material);
    mesh.name=name;
    if (!material.isMeshBasicMaterial) {
      mesh.castShadow=mesh.receiveShadow=true;
      if (motion) mesh.customDepthMaterial=deckDepthMaterial(motion);
    }
    parent.add(mesh);
    return mesh;
  }
  return {bind,face,beam,loft,columnLift,rod,finish};
}
