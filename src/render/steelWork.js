// Components of the steel crossings. Points are [lateral, elevation, station]
// in metres. The same station is used by the slab, the traffic and the rivets.
import * as T from 'three';
import { deckDepthMaterial, patchDeckMaterial } from './deckShader.js';
import { girderPaint, girderShader } from './pl.js';

export const sides = [-1, 1];
export const snow = 0xc7d2db, zinc = 0x8b989e, shadow = 0x293134;

// Give every face the same local axes as the unit boxes in pl.js. Keep one
// instance buffer per material, with no allocations in the animation loop.
function batch(group, name, material, depth, cast, floor) {
  const transforms = [], colors = [];
  const color = new T.Color(), matrix = new T.Matrix4();
  const x = new T.Vector3(), y = new T.Vector3(), z = new T.Vector3();
  function push(tint) {
    matrix.toArray(transforms, transforms.length);
    color.setHex(tint).toArray(colors, colors.length);
  }
  function box(x, y, s, w, h, length, tint) {
    matrix.makeScale(w,h,length).setPosition(x,y,-s);
    push(tint);
  }
  function beam([ax,ay,a], [bx,by,b], width, depth, tint) {
    z.set(bx-ax,by-ay,a-b);
    const length = z.length();
    if (length < .001) return;
    z.divideScalar(length);
    if (Math.abs(z.y) > .998) y.set(0,0,1);
    else y.set(0,1,0);
    x.crossVectors(y,z).normalize();
    y.crossVectors(z,x);
    matrix.makeBasis(x.multiplyScalar(width),y.multiplyScalar(depth),z.multiplyScalar(length))
      .setPosition((ax+bx)*.5,(ay+by)*.5,-(a+b)*.5);
    push(tint);
  }
  function finish() {
    const count = colors.length / 3;
    if (!count) return;
    const geometry = new T.BoxGeometry(1,1,1);
    if (floor) {
      // The WebGPU floor shader releases the entire member at once.
      const stations = new T.InstancedBufferAttribute(new Float32Array(count*2),2);
      for (let i=0;i<count;i++) stations.setXY(i,transforms[i*16+12],-transforms[i*16+14]);
      geometry.setAttribute('aMember',stations);
    }
    const mesh = new T.InstancedMesh(geometry,material,count);
    mesh.instanceMatrix.array.set(transforms);
    mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(colors),3);
    mesh.name = name;
    mesh.customDepthMaterial = depth;
    mesh.castShadow = cast;
    mesh.receiveShadow = !material.isMeshBasicMaterial;
    group.add(mesh);
  }
  return {box,beam,finish};
}

// Tapered shafts and flared cutwaters. Carry horizontal stone courses around
// each corner, with darker courses through the tidal zone and a pale cap.
function masonry(group, tex, stone) {
  const vertices = [], uv = [], colors = [], index = [];
  const color = new T.Color();
  function vertex(x,y,z,u,v,tint) {
    vertices.push(x,y,z); uv.push(u/4.5,v/4.5);
    color.setHex(tint).toArray(colors,colors.length);
  }
  function shaft(x,s,rings) {
    function corners([h,w,d]) {
      const a=w/2, b=d/2, cut=Math.min(b*.58,a*.39);
      return [[a-cut,b],[-a+cut,b],[-a,b-cut],[-a,-b+cut],[-a+cut,-b],[a-cut,-b],[a,-b+cut],[a,b-cut]];
    }
    let base = corners(rings[0]);
    for(let i=1;i<rings.length;i++) {
      const [y,,,tone]=rings[i], foot=rings[i-1][0], head=corners(rings[i]);
      let u=0;
      for(let j=0;j<8;j++) {
        const k=(j+1)%8, start=vertices.length/3;
        const next=u+Math.hypot(base[k][0]-base[j][0],base[k][1]-base[j][1]);
        for (const [[dx,dz],h,t] of [[base[j],foot,u],[head[j],y,u],[head[k],y,next],[base[k],foot,next]]) {
          vertex(x+dx,h,dz-s,foot===y?dx:t,foot===y?dz:h,tone);
        }
        index.push(start,start+1,start+2,start,start+2,start+3);
        u=next;
      }
      base=head;
    }
    const n=vertices.length/3, top=rings.at(-1)[0];
    for(const [dx,dz] of base) vertex(x+dx,top,dz-s,dx,dz,0xd6d2cb);
    for(let i=1;i<7;i++) index.push(n,n+i+1,n+i);
  }
  function pier(x,s,top,w,d,neck=w*.79) {
    const h=Math.min(top*.36,2.35);
    const profile=[
      [-3,w*1.24,d*1.53],[.72,w*1.18,d*1.37,0x776f62],[1.46,w*1.05,d*1.14,0x96897a],
      [1.55,w,d,0xc4bdb1]
    ];
    // Slender river piers are cast in lifts with a dark tie line. Keep the
    // older granite shafts continuous so courses wrap across each joint.
    const high=top-h-.22, lifts=stone?1:Math.ceil((high-1.55)/3.7);
    for(let k=1;k<=lifts;k++) {
      const t=k/lifts, y=1.55+(high-1.55)*t, width=w+(neck-w)*t, depth=d*(1-.23*t);
      profile.push([y,width,depth,stone?0xb6bbb9:k%2?0x9aa4af:0xa1abb6]);
      if(k<lifts) profile.push([y+.083,width,depth,0x6b707a]);
    }
    profile.push([top-h,neck,d*.77,0x777d84],
      [top-h*.6,w,d*.92,0xb3b3ad],[top-h*.49,w*1.03,d*.95,0x767c81],
      [top-.12,w*1.03,d*.95,0xb4b7ba],[top,w*1.01,d*.9,0xe3e6ed]);
    shaft(x,s,profile);
  }
  function finish() {
    const g = new T.BufferGeometry();
    g.setIndex(index);
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.computeVertexNormals();
    const k=stone?'rustic_stone_wall':'concrete_wall_008';
    const mesh = new T.Mesh(g,new T.MeshStandardMaterial({
      map:tex[k+'_diff'],normalMap:tex[k+'_nor'],roughnessMap:tex[k+'_rough'],vertexColors:true
    }));
    mesh.name='Cutwaters and bearing caps';
    mesh.castShadow=mesh.receiveShadow=true;
    group.add(mesh);
  }
  return {pier,finish};
}

export function steelWork(group,tex,spec,tier,paint) {
  const {narrow:qb,height,half,id}=spec;
  const options={qb}, floorOpt={qb,floor:true};
  const depth=deckDepthMaterial(options);
  const steel=batch(group,'Rolled steel',patchDeckMaterial(girderPaint(tex,0xffffff),options,girderShader),depth,true);
  const floor=batch(group,'Breakaway transverse members',patchDeckMaterial(girderPaint(tex,0xffffff),floorOpt,girderShader),
    deckDepthMaterial(floorOpt),true,true);
  const trim=batch(group,'Splice plates and hardware',patchDeckMaterial(new T.MeshStandardMaterial({
    metalness:.32,roughness:.68
  }),options),depth,false);
  const lights=batch(group,'Channel signals and architectural lighting',patchDeckMaterial(new T.MeshBasicMaterial({
    color:new T.Color(3.2,3.2,3.2)
  }),options),depth,false);
  const concrete=masonry(group,tex,id==='vi'||id==='jc');
  const {box,beam}=steel;
  // Splice plates, bolt rows, a shaded mating face and a dusting on the ledge.
  function collar(x,y,s,w,d,h=.84) {
    trim.box(x,y,s,w,h,d,paint.edge);
    trim.box(x,y+h*.52,s,w+.08,.065,d+.08,snow);
    trim.box(x,y-h*.52,s,w+.06,.074,d+.06,paint.dark);
    if(tier===1) return;
    for(const side of sides) for(const off of [-.36,0,.36])
      trim.box(x,y+side*.32*h,s+off*d,w+.066,.068,.068,zinc);
  }
  function column(x,s,lo,hi,w,d,tint=paint.main) {
    box(x,(lo+hi)/2,s,.78*w,hi-lo,d,tint);
    for(const face of sides) box(x+face*w*.425,(lo+hi)/2,s,.15*w,hi-lo,d*1.16,paint.edge);
  }
  function shoe(x,s,top,w=2.55) {
    box(x,top+.09,s,w,.24,1.4*w,shadow);
    box(x,top+.39,s,w*.73,.46,1.14*w,paint.dark);
    box(x,top+.72,s,w,.2,1.36*w,paint.edge);
    for(const side of sides) for(const k of [-1,0,1])
      trim.box(x+side*w*.41,top+.46,s+k*w*.48,w*.085,.82,.14,zinc);
  }
  function channel(x,s,y,side) {
    box(x,y,s,1.4,1.3,.18,shadow);
    trim.box(x,y+.73,s,1.6,.18,.48,snow);
    lights.box(x,y,s,.47,.48,.23,side<0?0xff3611:0x23ff89);
  }
  // Shared breakaway stringers. Keep spans below the shader's 4.6 m half
  // length limit. The five-lane Jacques-Cartier has one continuous deck.
  function stringers() {
    const [lo,hi]=id==='jc'?[-7.5,13.74]:qb?[.05,13.74]:[-14.6,14.6];
    const n=id==='jc'?6:qb?4:8;
    for(let a=-half;a<half;a+=8) {
      const b=Math.min(half,a+8);
      for(let j=0;j<=n;j++){
        const x=lo+(hi-lo)*j/n;
        const batch=j===0||j===n?steel:floor;
        batch.beam([x,height(a)-1.25,a],[x,height(b)-1.25,b],.38,1.62,paint.dark);
        batch.beam([x,height(a)-2,a],[x,height(b)-2,b],.82,.17,paint.edge);
      }
      floor.box((lo+hi)/2,height(a)-2.45,a,hi-lo,.84,.54,paint.main);
    }
  }
  function finish() {
    stringers();
    for(const item of [steel,trim,floor,lights,concrete]) item.finish();
  }
  return {spec,tier,paint,box,beam,trim,lights,collar,column,shoe,channel,pier:concrete.pier,finish};
}
