import { overhead } from './bridgeStations.js';
// All marks belong to the inclined pane, behind the mirror and impact
// decals. No screen overlays on the other cameras.
import * as THREE from 'three';
import { PANE, fragmentRandom } from '../sim/shards.js';
import { windshieldDust } from './shards.js';

function plate(w,h) {
  const canvas=document.createElement('canvas');
  canvas.width=w; canvas.height=h;
  return canvas.getContext('2d');
}

function film(g,r) {
  const w=g.canvas.width,h=g.canvas.height;
  const sky=g.createRadialGradient(72,565,0,72,565,680);
  sky.addColorStop(0,'#ffbb721b'); sky.addColorStop(.67,'#ffdba505'); sky.addColorStop(1,'#fae9d000');
  g.fillStyle=sky; g.fillRect(0,0,w,h);
  // Ice grows in fine needles from the cold seals. Keep the dense clusters
  // below the dash sightline, at the pillar and outside the two wiper arcs.
  function fern(x,y,a,len,alpha) {
    const dx=Math.cos(a),dy=Math.sin(a);
    g.strokeStyle='rgba(201,228,248,'+alpha+')';
    g.lineWidth=.45+r()*.85;
    g.beginPath(); g.moveTo(x,y); g.lineTo(x+len*dx,y+len*dy);
    for (let i=0; i<10; ++i) {
      const t=(i+r())*.085, ax=x+len*dx*t, ay=y+len*dy*t;
      const l=len*(.18+.21*r())*(1.-t);
      for (const side of [-1,1]) {
        const b=a+side*(.58+r()*.46);
        g.moveTo(ax,ay); g.lineTo(ax+l*Math.cos(b),ay+l*Math.sin(b));
      }
    }
    g.stroke();
  }
  for (let i=0; i<1180; ++i) {
    const side=r()<.57, k=r(), span=r();
    const x=side ? (r()<.5 ? 1 : -1)*(45-26*span+96*k**3) : w*span;
    const px=x<0?w+x:x;
    const y=side ? h*span : (r()<.76 ? h-11-42*k*k : 98+131*k*k);
    const a=side ? (x<0 ? Math.PI : 0) : (y>500 ? -1 : 1)*Math.PI/2;
    const swept=Math.min(Math.hypot(px-826,y-1077),Math.hypot(px-1660,y-1077));
    const outer = swept>857 || y>952 || px<150 || px>w-150;
    if (!outer) continue;
    const size=9+38*r()**2;
    const mist=g.createRadialGradient(px,y,0,px,y,size);
    mist.addColorStop(0,'#c9dcf017'); mist.addColorStop(1,'#bddeed00');
    g.fillStyle=mist; g.fillRect(px-size,y-size,2*size,2*size);
    for(let j=0;j<3;j++) fern(px+7*r(),y+7*r(),a+2.4*(r()-.5),size*(.5+r()),.1+.32*r());
  }
  // Thin concentric streaks of dried washer fluid, not solid semicircles.
  for(const x of [826,1660]) {
    const arc=(radius,from,to,weight,alpha)=>{
      g.lineWidth=weight; g.strokeStyle='rgba(240,232,214,'+alpha+')';
      g.beginPath(); g.arc(x,1077,radius,from,to); g.stroke();
    };
    for(let i=0;i<115;i++){
      const a=3.2+r()*1.53;
      arc(848+23*r(),a,a+.17+r()*.34,.6+2*r(),r()*.052);
    }
    for(let i=0;i<180;i++){
      const a=3.23+r()*1.52;
      arc(290+550*r(),a,a+.05+r()*.21,.4+1.7*r(),r()*.042);
    }
  }
  for(let i=0;i<18200;i++){
    const x=r()*w,y=r()*h;
    const swept=Math.min(Math.hypot(x-826,y-1077),Math.hypot(x-1660,y-1077))<854;
    if (swept&&r()<.92) continue;
    const a=r()**2*(swept?.17:.37), radius=.33+r()**4*2.3;
    g.fillStyle='rgba(247,233,206,'+a+')';
    g.beginPath(); g.ellipse(x,y,radius,radius*(.83+.7*r()),0,0,Math.PI*2); g.fill();
  }
  const fade=g.createLinearGradient(0,960,0,h);
  fade.addColorStop(0,'#abcbe000'); fade.addColorStop(.54,'#bed4d626'); fade.addColorStop(1,'#0b0e18cf');
  g.fillStyle=fade; g.fillRect(0,960,w,64);
  for(let y=0;y<8;y++) for(let x=0;x<410;x++){
    g.fillStyle='#131112'; g.fillRect(5*x,h-4*y,4-y*.49,4-y*.49);
  }
}

// Reflect the instrument brow, vents, centre speaker and seam in the pane.
// Project the reflected eye rays at the height of the dash top (1.16 m).
// Stored in vehicle space so the reflection has parallax under head motion.
function dashboard() {
  const g=plate(1024,384);
  g.translate(512,0); g.scale(512,512);
  const rect=(x,z,w,d,tint)=>{
    g.fillStyle=tint;
    g.beginPath(); g.roundRect(x-w/2,z+1.22-d/2,w,d,.006); g.fill();
  };
  rect(0,-.9245,1.518,.609,'#9d8c7975');
  rect(0,-.938,1.24,.098,'#151c28bc');
  for(let j=0;j<6;j++)rect(0,-.975+j*.014,1.22,.004,'#a9b7c6a1');
  rect(.103,-.784,.34,.14,'#273442c3');
  rect(.103,-.784,.32,.12,'#61697990');
  rect(-.38,-.68,.52,.21,'#1b223298');
  rect(-.38,-.784,.49,.008,'#ffe4cdbc');
  for(const side of [-1,1]) rect(.693*side,-.808,.103,.055,'#0d131ed9');
  rect(0,-.66,1.50,.005,'#fbd7a9a1');
  return g;
}

export function winterGlass(root){
  const r=fragmentRandom(271), layers=new THREE.Group();
  layers.position.set(0,PANE.up,-PANE.forward); layers.rotation.x=PANE.pitch;
  root.add(layers);
  function layer(g,order,name,divisions=1){
    const map=new THREE.CanvasTexture(g.canvas);
    map.colorSpace=THREE.SRGBColorSpace;
    const mat=new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,fog:false});
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(PANE.width,PANE.height,divisions,divisions),mat);
    mesh.name=name; mesh.renderOrder=order; layers.add(mesh);
    return mesh;
  }
  const marks=plate(2048,1024);
  film(marks,r);
  layer(marks,29,'Wiper arcs and edge frost').material.opacity=.74;
  const dash=layer(dashboard(),28,'Dashboard reflection',12);
  const dust=plate(1024,512);
  for(let i=0;i<2900;i++){
    const x=r()*1024,y=r()*512,d=.3+r()**4*2.5;
    dust.fillStyle=r()<.45?'#241b1399':'#fddeb98f';
    dust.beginPath(); dust.ellipse(x,y,d,d*(.65+r()),0,0,Math.PI*2); dust.fill();
  }
  const deposit=layer(dust,30,'Concrete dust on glass');
  const sn=Math.sin(PANE.pitch), cs=Math.cos(PANE.pitch);
  const {position,uv}=dash.geometry.attributes;
  function project(x,z) {
    for(let i=0;i<position.count;i++){
      const px=position.getX(i),py=PANE.up+cs*position.getY(i),pz=-PANE.forward+sn*position.getY(i);
      const dot=(pz-z)*cs-(py-1.4)*sn;
      const dt=(py-1.16)/Math.max(.01,1.4-py-2*sn*dot);
      const X=px+(px-x)*dt, Z=pz+(pz-z-2*cs*dot)*dt;
      uv.setXY(i,.5+X/2,1-(Z+1.22)/.75);
    }
    uv.needsUpdate=true;
  }
  project(-.38,.15);
  let prevX=-.38,prevZ=.15;
  return S=>{
    const x=-.38-(S.car.ay||0)*.002,z=.15+(S.car.ax||0)*.0028;
    if(Math.abs(x-prevX)+Math.abs(z-prevZ)>.001) {
      project(x,z); prevX=x; prevZ=z;
    }
    const s=S.car.s;
    const roof=overhead[S.route];
    const shade=roof&&Math.abs(s-roof[0])<roof[1] ? .38+.38*THREE.MathUtils.smoothstep(Math.cos(s*.37),-.4,.38) : 1;
    dash.material.opacity=.061*shade;
    deposit.material.opacity=.56*windshieldDust(S);
    deposit.visible=deposit.material.opacity>.006;
  };
}
