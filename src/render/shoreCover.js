// Extend the static terrain sun mask with the horizon formed by rooftops
// and tree crowns. The dynamic lights and moving shadow map stay on the road.
import { SUN_DIR } from './atmosphere.js';

export function neighbourhoods(hf,world,landmap,visibility,blocks,trees,onRoad) {
  const size=world.near.size, n=world.landmap.px, cell=size/n, half=n/2;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=n;
  const g=canvas.getContext('2d');
  g.drawImage(landmap.image,0,0);
  const masks=g.getImageData(0,0,n,n).data;
  const ix=(x,y)=>Math.floor(half-y/cell)*n+Math.floor(half+x/cell);
  const obstructions=new Uint8Array(n*n);
  // Rasterize actual building silhouettes, including offset towers on plinths.
  const scan=[];
  for(const b of blocks) {
    let min=n, max=0;
    const pts=b.pts.map(([x,y])=>{
      const row=half-y/cell;
      min=Math.min(min,row);max=Math.max(max,row);
      return [half+x/cell,row];
    });
    for(let row=Math.max(0,Math.ceil(min-.5));row<Math.min(n,max-.5);row++) {
      scan.length=0;
      const y=row+.5;
      for(let i=0,j=pts.length-1;i<pts.length;j=i++){
        const [ax,ay]=pts[i],[bx,by]=pts[j];
        if((ay>y)!==(by>y))scan.push(ax+(bx-ax)*(y-ay)/(by-ay));
      }
      if(scan.length>2)scan.sort((a,b)=>a-b);
      else if(scan[0]>scan[1])scan.reverse();
      for(let k=0;k+1<scan.length;k+=2){
        const end=Math.min(n,scan[k+1]-.5);
        for(let col=Math.max(0,Math.ceil(scan[k]-.5));col<end;col++){
          const p=row*n+col;
          obstructions[p]=Math.max(obstructions[p],b.h);
        }
      }
    }
  }
  const original=new DataView(trees);
  const shadeTree=(x,y,s,bare)=>{
    const i=ix(x,y);
    obstructions[i]=Math.max(obstructions[i],s*(bare?5:8));
  };
  for(let i=0;i<original.byteLength;i+=6){
    const x=original.getInt16(i,true)*.25,y=original.getInt16(i+2,true)*.25;
    if(!onRoad(x,y))shadeTree(x,y,original.getUint8(i+5)/100,original.getUint8(i+4));
  }
  // Street trees and secondary woods. The original bake samples forest
  // polygons, leaving the private yards and the Aquarium enclosure bare.
  let state=541;
  const random=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296);
  const extra=[];
  const {c,u}=world.pl;
  for(let row=-2550;row<2920;row+=9)for(let col=-2450;col<2700;col+=9){
    const x=col+9*random(),y=row+9*random();
    const i=ix(x,y);
    if(masks[i*4]>32||obstructions[i]||onRoad(x,y))continue;
    const s=(x-c[0])*u[0]+(y-c[1])*u[1], t=(x-c[0])*u[1]-(y-c[1])*u[0];
    const park=s>342 && s<715 && t>220 && t<560;
    const cliff=s>350&&s<625&&t>-370&&t<210 && (s<492||t< -100||t>80);
    const south=s< -397 && s> -1120 && t> -450 && t<755;
    const grove=south && (s> -580||s< -790||t>310||t< -235);
    const river=y< -780 && y> -2000 && x> -165 && x<1120 && hf.sample(x,y)<24;
    const yard=masks[i*4+1]>0;
    const chance=park ? .73 : cliff ? .76 : grove ? .69 : river ? .73 : yard ? .41 : masks[i*4+2]>145 ? .28 : .034;
    if(random()>chance || hf.sample(x,y)<2.3) continue;
    if(obstructions[i-1]||obstructions[i+1]||obstructions[i+n]||obstructions[i-n])continue;
    const bare=random()<(yard||park ? .81 : .56)?1:0;
    const scale=(.73+random()*.8)*(yard ? .91 : 1);
    extra.push(x,y,bare,scale);
    shadeTree(x,y,scale,bare);
  }
  // Propagate the highest occluder along parallel sun rays, one pass
  // from the west. Allow diffuse skylight through the bare branches.
  const {data,width}=visibility.image;
  const out=new Uint8Array(n*n), incoming=new Float32Array(n);
  const dz=SUN_DIR.z/-SUN_DIR.x, fall=cell*SUN_DIR.y/-SUN_DIR.x;
  for(let x=0;x<n;x++){
    const step=Math.round(x*dz)-Math.round((x-1)*dz);
    for(let j=0;j<n;j++){
      const k=j*n+x, r=j*(width-1)/n, col=x*(width-1)/n;
      const at=(r|0)*width+(col|0), f=r%1, t=col%1;
      const horizon=(data[at]*(1-t)+data[at+1]*t)*(1-f)+(data[at+width]*(1-t)+data[at+width+1]*t)*f;
      const h=hf.sample((x-half+.5)*cell,(half-j-.5)*cell);
      const ray=(incoming[j+step]??0)-fall;
      const occ=obstructions[k];
      const above=ray-h;
      const shade=occ>0 ? .17 : above>0 ? Math.max(.15,1-above*.27) : 1;
      out[k]=Math.round(horizon*shade);
      incoming[j]=Math.max(ray,occ>0?h+occ:h-50);
      // The column is never needed again. Reuse it for roof overshadowing.
      obstructions[k]=Math.min(255,Math.max(0,above));
    }
  }
  visibility.image={width:n,height:n,data:out};
  visibility.needsUpdate=true;
  const shadeAt=(x,y,h)=>1-.48*Math.min(1,Math.max(0,(obstructions[ix(x,y)]-h+1)*.23));
  return {extra,shadeAt};
}
