// Two-sided galvanized frames. The green face is on the approach side,
// with the mast, stiffeners and paired support channels behind it.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { deckBaseY } from '../sim/constants.js';
import { markers, markerHalf, railAxis, regionMarkers } from './bridgeStations.js';
import { patchDeckMaterial, deckDepthMaterial } from './deckShader.js';

function legends(list,spec) {
  const c=document.createElement('canvas');
  c.width=2048; c.height=1792;
  const g=c.getContext('2d'),ink='#f2f6ea';
  for(const [i,{title,place}] of list.entries()) {
    g.save();g.translate(0,i*896);
    g.fillStyle='#075638';g.fillRect(0,0,2048,896);
    g.strokeStyle=ink;g.lineWidth=17;g.beginPath();g.roundRect(29,29,1990,838,64);g.stroke();
    if(spec && !spec.road.startsWith('A-')) {
      g.fillStyle=ink;
      g.beginPath();g.roundRect(125,230,422,411,34);g.stroke();
      g.font='bold 74px Arial';g.textAlign='center';
      g.fillText(spec.id==='cf'?'CANADA':'QUÉBEC',336,337,369);
      g.font='bold 182px Arial';g.fillText(spec.id==='cf'?(i?'1':'16'):spec.road,336,552,364);
    } else {
    // Québec autoroute shield, sized to stay legible from the driving view.
    g.save();g.translate(159,245);
    g.beginPath();g.moveTo(0,0);g.lineTo(392,0);g.lineTo(392,204);
    g.quadraticCurveTo(392,336,196,386);g.quadraticCurveTo(0,336,0,204);g.closePath();
    g.fillStyle='#13549a';g.fill();
    g.fillStyle='#b1342f';g.fillRect(0,0,392,96);
    g.strokeStyle=ink;g.lineWidth=13;g.stroke();
    g.fillStyle=ink;g.fillRect(88,36,216,14);
    for(const x of [121,251])g.fillRect(x,47,18,26);
    g.font='bold 210px Arial';g.textAlign='center';g.fillText(spec?.road.slice(2) ?? '73',196,286);g.restore();
    }
    g.fillStyle=ink;g.textAlign='left';
    g.font='600 188px Arial';g.fillText(title,673,376,1242);
    g.font='bold 211px Arial';g.fillText(place,665,636,1272);
    g.restore();
  }
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  return map;
}

export function plSigns(group,spec) {
  const list=spec ? regionMarkers(spec) : markers;
  const height=spec?.height ?? deckBaseY;
  const frames=[],faces=[],x=railAxis(false,1),w=4.48,h=1.96;
  const alloy=0xbec5c6,steel=0x787f83,shadow=0x454b50;
  for(const [i,{s}] of list.entries()) {
    const south=height(s-2), grade=(height(s+2)-south)/4;
    const level=south+grade*2;
    const place=(g,t,y,d,color,foot=false)=>{
      g.translate(x+t,level+y,-s+d);
      const p=g.attributes.position,panel=[],rise=[],tint=[];
      for(let j=0;j<p.count;j++) {
        const offset=p.getZ(j)+s;
        if(foot)p.setY(j,p.getY(j)-offset*grade);
        rise.push(p.getY(j)-level+offset*grade);
        panel.push(s,spec?.narrow ? 13.17 : 13.6);
        if(color)color.toArray(tint,tint.length);
      }
      g.setAttribute('aPanel',new T.Float32BufferAttribute(panel,2));
      g.setAttribute('aHeight',new T.Float32BufferAttribute(rise,1));
      if(color)g.setAttribute('color',new T.Float32BufferAttribute(tint,3));
      (color?frames:faces).push(g);
    };
    const box=(t,y,d,width,height,depth,hex=steel,foot=false)=>
      place(new T.BoxGeometry(width,height,depth),t,y,d,new T.Color(hex),foot);
    box(0,1.186,0,.326,.67,2*markerHalf,shadow,true);
    box(0,1.54,0,.345,.068,2*markerHalf+.014,alloy,true);
    for(const dir of [-1,1]) {
      const z=dir*.302;
      box(0,3.972,z,.144,4.96,.152);
      box(0,1.608,z,.226,.147,.253);
      for(const px of [-.14,.14]) box(px,1.586,z,.034,.032,.068,shadow);
      box(0,6.434,z,.16,.061,.169,alloy);
    }
    for(const y of [1.77,3.38,5.1,6.18])box(0,y,0,.119,.095,.65,alloy);
    for(const y of [5.1,6.18])box(0,y,.427,w-.143,.112,.12,steel);
    for(const dx of [-1.93,-1.06,0,1.06,1.93]){
      box(dx,5.64,.529,.074,h-.12,.094,alloy);
      for(const y of [5.1,6.18])box(dx,y,.355,.144,.174,.038,shadow);
    }
    box(0,5.64,.606,w+.056,h+.056,.077,steel);
    for(const dir of [-1,1])box(0,5.64+dir*(h/2+.013),.616,w+.055,.032,.091,alloy);
    const face=new T.PlaneGeometry(w,h), uv=face.attributes.uv;
    for(let j=0;j<uv.count;j++)uv.setY(j,(uv.getY(j)+1-i)/2);
    place(face,0,5.64,.648);
  }
  const map=legends(list,spec),opts={panel:true,upright:true,qb:!!spec?.narrow};
  const frame=new T.MeshStandardMaterial({vertexColors:true,metalness:.54,roughness:.49});
  const green=new T.MeshStandardMaterial({map,emissiveMap:map,emissive:0x9c9c9c,roughness:.62});
  const depth=deckDepthMaterial(opts);
  for(const [parts,mat,name] of [[frames,frame,'A-73 channels'],[faces,green,'A-73 signs']]){
    const mesh=new T.Mesh(mergeGeometries(parts),patchDeckMaterial(mat,opts));
    mesh.name=spec?name.replace('A-73',spec.road):name;mesh.castShadow=mat===frame;mesh.customDepthMaterial=depth;mesh.receiveShadow=true;group.add(mesh);
  }
}
