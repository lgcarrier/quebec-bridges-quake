// Run with node tests/lamps.mjs. Build the actual instanced hardware. Only
// sign lettering and the train's canvas textures need a browser substitute.
import assert from 'node:assert/strict';
import {Box3,Color,Group,Matrix4,Vector3} from 'three';
import {deckBaseY,roadDisp} from '../src/sim/constants.js';
import {buildQB,QB} from '../src/render/qb.js';
import {pierreLaporteLamps,lampLookup,lampSway,LAMP_T} from '../src/render/bridgeLamps.js';

const pl=new Group(),lampFail={value:0};
pierreLaporteLamps(pl,{lampFail});
const ctx=new Proxy({},{get:()=>()=>{}});
globalThis.document={createElement:()=>({getContext:()=>ctx})};
const qb=buildQB(new Proxy({},{get:()=>null}),{lampFail});
delete globalThis.document;
const close=(a,b)=>assert.ok(Math.abs(a-b)<.0005,`${a} versus ${b}`);
const bounds=(mesh,i)=>{
  const m=new Matrix4();
  mesh.getMatrixAt(i,m);
  return new Box3().setFromBufferAttribute(mesh.geometry.attributes.position).applyMatrix4(m);
};
const boxes=qb.children.filter(m=>m.isInstancedMesh && m.geometry.type==='BoxGeometry')
  .flatMap(m=>Array.from({length:m.count},(_,i)=>bounds(m,i)));

// The shared shader bodies are scalar arithmetic. Evaluate each dialect
// against the meshes and CPU quake motion without requiring a GPU.
function scalar(code,args) {
  const body=code.slice(code.indexOf('{')+1,-1).replace(/\bfloat /g,'let ');
  return new Function(args,`const {abs,floor,sign,sin,cos,max}=Math, step=(a,b)=>+(b>=a),
    clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),fract=x=>x-floor(x),vec4=(...v)=>v,vec4f=vec4;
    ${body}`);
}
for(const wgsl of [false,true]){
  const lamp=scalar(lampLookup(wgsl),'s,x,offset,truss,failure');
  const sway=scalar(lampSway(wgsl),'s,truss,time,quake');
  for(const g of [pl,qb]){
    const truss=g===qb, {lamps,lens}=g.userData;
    assert.equal(lamps.length,truss?52:70);
    const mast=g.getObjectByName(truss?'QB consoles':'PL lampadaires');
    lampFail.value=wgsl ? .35 : 0;
    lens.onBeforeRender();
    for(const {s,side,id} of lamps){
      const center=bounds(lens,id).getCenter(new Vector3()),color=new Color();
      const [x,h,station,on]=lamp(s,side,0,truss,lampFail.value);
      lens.getColorAt(id,color);
      close(x,center.x); close(station,-center.z); close(on,+(color.r>.2));
      const motion=roadDisp(truss?'qb':'pl',s,x,24,1,{});
      const head=truss ? .38*(.6*h/104)*Math.sin(1.83*24+s*.006) : 0;
      close(sway(station,truss,24,1),motion.dl+head);
      const steel=bounds(mast,id);
      if(truss){
        close(center.y,48+h-.015);
        // Each arm must meet a plate that in turn touches the post.
        const post=boxes.find(b=>b.max.z-b.min.z<1 && b.max.y-b.min.y>9 &&
          b.containsPoint(new Vector3(side*QB.half,54.7,-s)));
        for(const d of [-1,1]){
          const arm=boxes.find(b=>b.max.y-b.min.y<.2 && b.containsPoint(new Vector3(side*11.98,54.416,-s+d*.72)));
          assert.ok(arm.intersectsBox(steel));
          assert.ok(boxes.some(b=>b!==arm && b!==post && b.intersectsBox(arm) && b.intersectsBox(post)));
        }
      } else {
        const a=Math.floor(s/4)*4;
        const y=deckBaseY(a)+(s-a)/4*(deckBaseY(a+4)-deckBaseY(a));
        close(center.y,y+h-.015);
        close(steel.min.y,y+.841); close(side>0?steel.max.x:-steel.min.x,LAMP_T+.177);
        assert.ok(steel.min.z>=-a-4 && steel.max.z<=-a);
        for(const mesh of [mast,lens]){
          const {aPanel,aHeight,position}=mesh.geometry.attributes;
          close(aPanel.getX(id),a+2); close(aPanel.getY(id),side*13.6);
          assert.equal(aHeight.count,position.count);
          if(id===0)for(let j=0;j<position.count;j++) close(aHeight.getX(j),position.getY(j));
        }
      }
    }
  }
}
console.log('70 Pierre-Laporte and 52 Québec lamps, brackets, outages and reflected sway verified');
