// Local ENU metres aligned to the playable deck. Relief from AWS Terrain
// Tiles, land use and footprints © OpenStreetMap contributors (ODbL 1.0).
// See tools/regional.mjs and tools/regional_dem.py for the two projections.
import * as T from 'three';
import { regionBank, sideStreet } from '../sim/regionFloor.js';
import { Heightfield, buildTerrain, addSectors, inflate } from './terrain.js';
import { buildingMat, facadePanels } from './facades.js';
import { districtMesh } from './districts.js';
import { buildForest, loadCanopies } from './forest.js';
import { neighbourhoods } from './shoreCover.js';
import { approaches } from './regionalRoads.js';
import { landmarks } from './regionalLandmarks.js';

const smooth = T.MathUtils.smoothstep, mix = T.MathUtils.lerp;
const waterLevel = { jc:7, ch:17, hm:20, vi:7, lt:6, cf:0 };
const world = {
  near:{size:8192,n:1025,scale:1}, far:{size:98304,n:257,scale:.5},
  landmap:{px:2048}, pl:{c:[0,0],u:[0,1]},
};

// The original DEM uses 32 m samples. Interpolate into the same 8 m
// terrain grid as Québec, then carve the two abutments and their roads.
// A flat water plane replaces the DEM's stepped watercourse elevations.
export function regionalRelief(bytes, spec) {
  const {id,half}=spec, level=waterLevel[id];
  const source = new Heightfield(bytes,{...world,near:{size:8192,n:257,scale:.5}});
  const hf = new Heightfield(new ArrayBuffer(2*(1025**2+257**2)),world);
  for(let i=0;i<hf.fh.length;i++) hf.fh[i]=source.fh[i]-level;
  for(let j=0;j<1025;j++) {
    const s=(512-j)*8,d=Math.abs(s)-half;
    const road=spec.height(s)-.55;
    for(let i=0;i<1025;i++) {
      const x=(i-512)*8,a=Math.abs(x);
      let h=source.sample(x,s)-level;
      if(h<=.01)h=-1.9;
      // Let the irregular relief take over beyond the corridor. Keep the
      // two approach roads clear of the coarse river and bridge samples.
      if(a<1350 && d<1080) {
        h=regionBank(spec,s,x,h);
        if (id==='cf' && s>0 && x<=2 && x>=-72 && d>140 && d<457) {
          // Outbound lanes spread out from the island portal to the booths.
          h=mix(h,road,smooth(d,140,221)*(1-smooth(d,354,457))*(1-smooth(-x,49,72)));
        }
        if (d>175) {
          // Ramp fills rise only beyond the cross street under the deck.
          const fill=smooth(d,185,320)*(1-smooth(d,735,1050));
          const x0=id==='ch'?-34:id==='vi'||id==='hm'?-22:spec.center-spec.width/2;
          const shoulder=Math.max(0,x0-x,x-16);
          h=mix(h,road,fill*(1-smooth(shoulder,3,34)));
        }
        if (d>0 && a<38) h=Math.min(h,road-.08);
      }
      hf.h[j*1025+i]=h;
    }
  }
  return hf;
}

// Compose the opaque RGB terrain channels used by both graphics backends.
// Reserve a separate mask to prevent planted trees and building footprints
// from entering a graded road even when it crosses another street.
function plan(spec, hf, osm) {
  const n=world.landmap.px, half=n/2;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=n;
  const g=canvas.getContext('2d',{alpha:false});
  g.setTransform(.25,0,0,-.25,half,half);
  g.lineCap='round'; g.lineJoin='round';
  const pixels=new Uint8Array(n*n);
  function reserve(x,s,w,d=w) {
    const left=Math.max(0,Math.floor(half+(x-w*.5)/4));
    const right=Math.min(n,Math.ceil(half+(x+w*.5)/4));
    const top=Math.max(0,Math.floor(half-(s+d*.5)/4));
    const end=Math.min(n,Math.ceil(half-(s-d*.5)/4));
    for(let j=top;j<end;j++)pixels.fill(1,j*n+left,j*n+right);
  }
  const blocked=(x,s)=>!!pixels[Math.floor(half-s/4)*n+Math.floor(half+x/4)];
  const {id}=spec;
  reserve(0,0,id==='ch'?86:58,2*spec.half+2060);
  if(id==='ch')reserve(0,-60,2200,64);
  if(id==='jc')reserve(0,-200,122,104);
  function unpack(record) {
    const points=[];
    const offset=Math.sign(record[2])*(spec.half-1000);
    for(let i=1;i<record.length;i+=2)points.push([record[i]/4,record[i+1]/4+offset]);
    return points;
  }
  function outline(points) {
    g.beginPath();
    for(const [x,s] of points) g.lineTo(x,s);
  }
  for (const record of osm.green) {
    outline(unpack(record)); g.fillStyle='rgb(0,0,'+record[0]+')'; g.fill();
  }
  for (const record of osm.roads) {
    const points=unpack(record);
    outline(points); g.strokeStyle='#fa0000'; g.lineWidth=record[0]; g.stroke();
  }
  const blocks=[];
  function addBuildings() {
    g.globalCompositeOperation='lighter'; g.fillStyle='#007b00';
    for (const record of osm.buildings) {
      const pts=unpack(record);
      const s=pts[0][1];
      if (Math.abs(s)<spec.half-90 || pts.length<3 || pts.some(([a,b])=>blocked(a,b)||hf.sample(a,b)<.64))continue;
      const h=record[0]/10;
      blocks.push({pts,h});
      outline(pts); g.fill();
    }
    // The Mauricie road extract has many residential streets without
    // mapped houses. Infill only their unoccupied frontages, aligned to
    // the actual road segments, staying clear of the park and commercial lots.
    if (id!=='lt')return;
    const land=g.getImageData(0,0,n,n).data;
    const open=(x,s)=>{
      const k=4*(Math.floor(half-s/4)*n+Math.floor(half+x/4));
      return !blocked(x,s)&&!land[k]&&!land[k+1]&&land[k+2]<115&&hf.sample(x,s)>1.1;
    };
    for(const road of osm.roads) {
      if(road[0]!==7)continue;
      const pts=unpack(road);
      for(let i=1;i<pts.length;i++){
        const [x,s]=pts[i-1],dx=pts[i][0]-x,ds=pts[i][1]-s;
        const len=Math.hypot(dx,ds);
        if(s<spec.half+105 || len<27)continue;
        const at=(u,v)=>[x+(u*dx-v*ds)/len,s+(u*ds+v*dx)/len];
        for(let u=12;u<len-10;u+=24) for(const side of [-1,1]) {
          const d=side*(18+Math.sin(x+u)*3);
          const lot=[at(u-6,d-5),at(u+6,d-5),at(u+6,d+5),at(u-6,d+5)];
          if(!lot.every(p=>open(...p)))continue;
          const centre=at(u,d);
          reserve(...centre,16,16);
          blocks.push({pts:lot,h:6.3+1.7*Math.sin(x+u+s)});
          outline(lot);g.fill();
        }
      }
    }
  }
  return {reserve,blocked,blocks,addBuildings,map:new T.CanvasTexture(canvas)};
}

export async function buildRegionalShores(group, tex, spec, tier) {
  const path='data/regional-'+spec.id;
  const [dem,raw,canopies,city]=await Promise.all([
    inflate(path+'-height.bin'),inflate(path+'.bin'),loadCanopies(),
    ['jc','vi','ch'].includes(spec.id)?inflate('data/regional-skyline.bin'):null
  ]);
  const hf=regionalRelief(dem,spec);
  const osm=JSON.parse(new TextDecoder().decode(raw));
  const land=plan(spec,hf,osm), wind={value:0};
  const traffic=approaches(group,tex,spec,hf,sideStreet[spec.id],land.reserve);
  landmarks(group,spec,hf,land.blocks,land.reserve,city&&JSON.parse(new TextDecoder().decode(city)).buildings);
  land.addBuildings();
  const terrain=buildTerrain(hf,tex,land.map,world);
  group.add(terrain.group);
  const sites=[];
  let seed=3288+spec.id.charCodeAt(0)*213+spec.id.charCodeAt(1);
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const masks=land.map.image.getContext('2d').getImageData(0,0,2048,2048).data;
  // Seed dense crowns on the approaches, then the more distant woods.
  for(let j=0;j<7500;j++){
    const u=random(), v=random();
    const x=Math.round(4*(u-.5)*840)/4;
    const island=spec.id==='jc' && j<2000;
    const s=island?-284+v*216:(j%2?1:-1)*(spec.half+Math.round(4*v*580)/4);
    const k=4*(Math.floor(1024-s/4)*2048+Math.floor(1024+x/4));
    if(masks[k]||masks[k+1]||land.blocked(x,s)||hf.sample(x,s)<1.3)continue;
    const park=.5+.25*Math.sin(x*.055+s*.015)+.25*Math.sin(x*.015-s*.054);
    if (!island&&Math.abs(x)>160&&spec.id!=='cf' && spec.id!=='lt' && random()>.2)continue;
    if (!island&&random()>park*(spec.id==='cf' ? .97 : 1.24))continue;
    sites.push([x,s,j%5<2,.63+(j*31%79)*.011]);
  }
  const trees=new ArrayBuffer(sites.length*6), data=new DataView(trees);
  sites.forEach(([x,s,bare,size],i)=>{
    data.setInt16(i*6,x*4,true); data.setInt16(i*6+2,s*4,true);
    data.setUint8(i*6+4,+bare); data.setUint8(i*6+5,Math.round(size*100));
  });
  const {extra,shadeAt}=neighbourhoods(hf,world,land.map,terrain.sunVis,land.blocks,trees,land.blocked);
  const panels=facadePanels();
  terrain.group.userData.disposables=[land.map,terrain.sunVis,panels,...canopies];
  const mesh=districtMesh(land.blocks,hf,buildingMat(panels),shadeAt);
  mesh.receiveShadow=true; mesh.castShadow=tier>1;
  addSectors(group,mesh,1024);
  buildForest(group,world,hf,trees,canopies,tier,wind,land.blocked,extra);
  return time=>{wind.value=time;traffic(time);};
}
