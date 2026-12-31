import { plSigns } from './plSigns.js';
import { buildRoad } from './pl.js';
import { pierreLaporteLamps } from './bridgeLamps.js';
import { buildRegionSigns } from './shoreSigns.js';
import { buildSteel } from './steelCrossings.js';
import { buildConcrete } from './concreteCrossings.js';
import { buildRegionalShores } from './regionalShores.js';

export async function buildRegionalRoad(deck,approaches,tex,spec,tier,opts) {
  buildRoad(deck,tex,{...opts,spec},spec.narrow);
  pierreLaporteLamps(deck,{...opts,spec});
  buildRegionSigns(deck,spec);
  plSigns(deck,spec);
  const build=['cf','ch'].includes(spec.id) ? buildConcrete : buildSteel;
  const animate=build(deck,tex,spec,tier);
  const shore=await buildRegionalShores(approaches,tex,spec,tier);
  return (time,intensity)=>{
    animate?.(time,intensity);
    shore(time,intensity);
  };
}

// Each pair is [eye x, elevation, station, target x, elevation, station].
// Aim into port districts and the PEI plaza from the water. Look back
// along the steelwork from the interchange on the other side.
const banks={
  jc:[[-171,131,-735,0,22,-562],[161,123,319,-62,25,626]],
  ch:[[-223,159,-797,13,27,-560],[-115,127,262,26,29,596]],
  vi:[[166,89,-691,27,15,-561],[253,132,366,-37,18,646]],
  hm:[[-124,94,-734,-67,19,-546],[206,103,342,-36,16,646]],
  lt:[[-147,89,-672,31,26,-535],[133,136,818,-77,19,608]],
  cf:[[225,58,-1534,70,13,-1413],[-206,109,1364,-12,10,1583]],
  pl:[[-171,147,-735,0,33,-562],[171,147,735,0,33,562]],
  qb:[[-171,147,-652,0,33,-479],[171,147,652,0,33,479]],
};
export function bankCamera(camera,road,route,view,time,eye,target){
  const [x,y,s,tx,ty,ts]=banks[route][view==='arrival'?1:0];
  target.set(tx,ty,-ts);
  eye.set(x+13*Math.sin(time*.034),y,-s);
  if(camera.aspect<.85) eye.lerp(target,-.42);
  camera.position.copy(road.localToWorld(eye));
  camera.lookAt(road.localToWorld(target));
  camera.fov=57;
  camera.updateProjectionMatrix();
}

// Regional worlds are built directly in bridge coordinates.
export function regionCamera(camera,spec,mode,S,time) {
  const {height,half,center,id}=spec;
  const portrait=camera.aspect<.85;
  const a=time*.025;
  if(mode==='title' || mode==='span') {
    // Anchor each shot to the navigation span. Keep the silhouette
    // clear of the selection panel and the upstream railway lift bridge.
    const [crest,d,elevation,side,rise,run]={
      jc:[115,268,53,1,12,1.21],
      ch:[-100,255,51,-1,31,1.17],
      vi:[-96,121,28,-1,3,1.32],
      hm:[128,122,25,-1,4,1.14],
      lt:[0,242,44,-1,8,1.14],
      cf:[-half*.41,275,58,-1,-6,1.69],
    }[id];
    const distance=portrait ? d*1.44 : d;
    camera.position.set(side*distance*(.94+.11*Math.sin(a)),height(crest)+elevation+5*Math.sin(a*.8),-crest+distance*run);
    camera.lookAt(-distance*(portrait || mode==='span' ? .015 : .23),height(crest)+rise,-crest-12);
    if(id==='jc' && !portrait && mode==='title') camera.rotateY(.16);
    if(portrait && mode==='title') camera.rotateX(-.19);
    camera.fov=51;
  } else if(mode==='overview') {
    const s=S.car.s;
    camera.position.set(center-127-22*Math.sin(a*3),height(s)+60,118-s);
    camera.lookAt(center,height(s)+4,-s-28);
    camera.fov=53;
  } else {
    const s=S.car.s;
    camera.position.set(center+57,height(s)+9,20-s);
    camera.lookAt(center,height(s)+3,-s-8);
    camera.fov=54;
  }
  camera.updateProjectionMatrix();
}

// The vehicle, HDR environment and texture library outlive the crossing.
// Free level-specific resources before replacing a scene on the same GPU.
export function disposeLevel(group,tex) {
  group.removeFromParent();
  const retained=new Set(Object.values(tex)),resources=new Set();
  group.traverse(o=>{
    if(o.isInstancedMesh) resources.add(o);
    if(o.skeleton) resources.add(o.skeleton);
    if(o.geometry) resources.add(o.geometry);
    for(const res of o.userData.disposables ?? []) resources.add(res);
    for(const m of [o.material,o.customDepthMaterial].flat()){
      if(!m) continue;
      resources.add(m);
      for(const value of Object.values(m)) if(value?.isTexture) resources.add(value);
    }
  });
  for(const res of resources) if(res && !retained.has(res)) res.dispose();
  group.clear();
}
