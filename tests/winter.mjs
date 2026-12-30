// Native and fallback checks at the regular desktop tier. Drive a controlled
// clock to inspect single frames, including the first frame after each cut.
// For real frame delivery use tests/frames.mjs instead.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { Group, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { rendererInfo } from './renderer-info.mjs';
import { PANE } from '../src/sim/shards.js';
import { glazingFrame } from '../src/render/glazingFrame.js';

// Every free edge of the windshield must be hidden by opaque trim, including
// the outermost impact decal, even when the driver leans in a turn or brakes.
function checkWindshieldFit() {
  const frame = new Group(), material = new MeshBasicMaterial();
  glazingFrame(frame, {shadow:material, plastic:material, black:material, cloth:material});
  frame.updateMatrixWorld();
  const ray = new Raycaster(), axis = new Vector3(1,0,0);
  for (const [x,z] of [[-.38,.15],[-.41,.11],[-.35,.19],[-.35,.11],[-.41,.19]]) {
    const eye = new Vector3(x,1.4,z);
    function covered(u,v) {
      const p = new Vector3(u*PANE.width,v*PANE.height,.0015).applyAxisAngle(axis,PANE.pitch);
      p.y+=PANE.up;
      p.z-=PANE.forward;
      const d = p.sub(eye);
      ray.far=d.length();
      ray.set(eye,d.normalize());
      return ray.intersectObject(frame).length>0;
    }
    for (let i=0;i<=80;i++) {
      const t=i/80-.5;
      for (const side of [-.5,.5]) {
        assert.ok(covered(t,side) && covered(side,t), `Exposed glass edge at ${side}, ${t} from ${x}, ${z}`);
      }
    }
  }
}
checkWindshieldFit();

const server=await preview({build:{outDir:process.argv[2]||'dist'},preview:{host:'127.0.0.1',port:8279}});
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',args:['--mute-audio','--ignore-gpu-blocklist']});
try {
  for (const mode of (process.env.RENDERER||'webgl,webgpu').split(',')) {
    const page=await browser.newPage({viewport:{width:1152,height:648}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if (m.type()==='error'||/INVALID_|Validation Error/.test(m.text())) errors.push(m.text().slice(0,550));});
    await page.addInitScript(()=>{
      let t=0, id=0;
      const callbacks=new Map();
      window.requestAnimationFrame=f=>{ callbacks.set(++id,f); return id; };
      window.cancelAnimationFrame=i=>callbacks.delete(i);
      window.nextFrame=()=>{
        t=Math.max(t+1000/60,1);
        const jobs=[...callbacks.values()];
        callbacks.clear();
        for (const fn of jobs) fn(t);
      };
    });
    await page.goto(server.resolvedUrls.local[0]+'?q=2&fixed=1&renderer='+mode);
    await page.waitForFunction(()=>window.GAME?.ready||window.GAME?.error,null,{polling:100,timeout:120000});
    const info=await page.evaluate(rendererInfo);
    const run=await page.evaluate(()=>{
      nextFrame();
      const title=GAME.stats().taa;
      GAME.freeze();
      GAME.start();
      const item=name=>GAME.scene.getObjectByName(name);
      const state=()=>{
        nextFrame();
        const {taa,glass,cam}=GAME.stats();
        const ice=item('Saint-Laurent / glaces à la dérive');
        const born=GAME.S.gaps.filter(g=>g.open>=0);
        const torn=born.filter(g=>item('Torn slab pl '+g.id)?.visible);
        const top=item('Boréal').userData.uni;
        return {
          taa,cam,glass,ice:ice.visible,drift:ice.children[0].position.x,
          active:torn.length,broken:born.length,
          frost:item('Wiper arcs and edge frost').material.opacity,
          dash:item('Dashboard reflection').material.opacity,
          spray:item('Vapour and tire spray').geometry.instanceCount,
          snow:item('Windborne snow').geometry.instanceCount,
          shards:item('Tempered glass').count, dent:Math.max(top.uDent.value.z,top.uFold.value.z)
        };
      };
      const a=state(),b=state();
      const side=item('Side windows');
      const windows=side.geometry.attributes.position;
      const sides=Array.from({length:windows.count},(_,i)=>Math.sign(windows.getX(i)));
      const panes=side.material.map.image.width>0 && sides.includes(1) && sides.includes(-1)
        && !!item('Window belt seals') && item('Cabin').visible;
      GAME.reset(); GAME.skipTo(25.38,'wreck'); GAME.setCam('chase');
      const hit=state();
      const hidden=!item('Cabin').visible;
      GAME.skipTo(26.6,'wreck');
      const later=state();
      GAME.reset(); GAME.setCam('driver'); GAME.skipTo(33);
      const hole=state();
      GAME.skipTo(39.8); GAME.setCam('train');
      const river=state(),stable=state();
      GAME.skipTo(40.1);
      const flow=state();
      GAME.setCam('driver'); GAME.reset(true);
      const retry=state();
      return {title,panes,hidden,a,b,hit,later,hole,river,stable,flow,retry};
    });
    const {a,b,hit,later,hole,river,stable,flow,retry}=run;
    assert.equal(run.title,0);
    assert.ok(run.panes && run.hidden);
    assert.ok(a.frost>0 && a.dash>0 && b.spray>0 && b.snow>0);
    assert.equal(a.taa,0);
    assert.ok(b.taa>0 && b.taa<=.5);
    assert.ok(hit.shards>20 && hit.dent>0);
    assert.equal(later.shards,0);
    assert.ok(later.dent>=hit.dent);
    assert.ok(hole.glass>=1 && hole.active>=1);
    assert.ok(river.ice && river.taa===0 && stable.taa>0 && flow.drift>river.drift);
    assert.ok(!retry.ice && !retry.shards && !retry.dent && !retry.glass && !retry.taa);
    await page.setViewportSize({width:960,height:540});
    const resized=await page.evaluate(()=>{
      const frame=()=>{ nextFrame(); return GAME.stats(); };
      frame();
      window.dispatchEvent(new Event('resize'));
      const first=frame(), next=frame();
      return [first.px, first.taa, next.taa];
    });
    assert.deepEqual(resized,[{w:960,h:540},0,b.taa]);
    await page.evaluate(async()=>{await GAME.renderer.backend?.device.queue.onSubmittedWorkDone();});
    assert.deepEqual(errors,[]);
    console.log(info,{torn:hole.active,shards:hit.shards,dent:hit.dent,spray:a.spray,drift:flow.drift-river.drift,resize:resized});
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
