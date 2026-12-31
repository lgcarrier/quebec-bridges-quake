// Built-client review. Uses ordinary menu input plus the existing clock/driver
// hooks for repeatable vistas, approach shots, key-only escapes and losses.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { REGIONS } from '../src/sim/regions.js';
import { rendererInfo } from './renderer-info.mjs';

const [out='qa-out/expansion/webgl',port='8241',mode='webgl',list='pl,jc,ch,vi,hm,lt,cf,qb',quality='2']=process.argv.slice(2);
const routes=list.split(',');
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',args:['--mute-audio','--ignore-gpu-blocklist']});
const errors=[],data={};
try {
  const page=await browser.newPage({viewport:{width:1440,height:810}});
  page.on('pageerror',e=>{console.error(e);errors.push(e.message);});
  page.on('console',m=>{if(m.type()==='error'||/INVALID_|Validation Error/.test(m.text())){console.error(m.text().slice(0,1200));errors.push(m.text().slice(0,1800));}});
  await page.addInitScript(()=>{
    let seed=771;
    Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  });
  async function grab(name) {
    await page.evaluate(async()=>{
      for(let i=0;i<5;i++) await new Promise(requestAnimationFrame);
    });
    await page.screenshot({path:out+'/'+name+'.jpg',quality:91});
  }
  const start='http://127.0.0.1:'+port+'/?renderer='+mode+'&q='+quality+'&fixed=1&bridge=';
  await page.goto(start+routes[0]);
  await page.waitForFunction(()=>window.GAME?.ready || window.GAME?.error,null,{timeout:120000});
  console.log(await page.evaluate(rendererInfo));
  for(const route of routes){
    const begin=Date.now();
    if(!await page.isVisible('#route-'+route)){
      const region=['pl','qb'].includes(route)?'pl':['lt','cf'].includes(route)?route:'jc';
      await page.click('#area button[data-bridge='+region+']');
    }
    await page.locator('#title:not([inert])').waitFor({timeout:60000});
    if(!await page.isChecked('#route-'+route)) await page.click('#route-'+route);
    await page.locator('#title:not([inert])').waitFor({timeout:60000});
    const ready=await page.evaluate(()=>GAME.stats());
    console.log(route,'menu',Date.now()-begin,ready.tris,ready.calls);
    assert.equal(ready.route,route);
    await grab(route+'-menu');
    await page.click('#b-explore');
    if(REGIONS[route]) {
      assert.equal(await page.textContent('#view-from'),REGIONS[route].from);
      assert.equal(await page.textContent('#view-to'),REGIONS[route].to);
    }
    for(const [btn,view] of [['from','departure'],['span','bridge'],['to','arrival']]){
      await page.click('#view-'+btn);
      assert.equal(await page.getAttribute('#view-'+btn,'aria-pressed'),'true');
      await page.evaluate(()=>GAME.hideUI());
      await grab(route+'-'+view);
      await page.evaluate(()=>GAME.hideUI(false));
    }
    await page.keyboard.press('Escape');
    assert(await page.isVisible('#b-play'));
    if(!REGIONS[route]) continue;
    await page.evaluate(()=>GAME.freeze());
    await page.click('#b-play');
    await page.evaluate(()=>{GAME.reset(false); GAME.setCam('hood');GAME.hideUI();});
    await grab(route+'-entry');
    await page.evaluate(()=>GAME.setCam('train'));
    await grab(route+'-start');
    await page.evaluate(()=>{GAME.skipTo(21.6,'keys');GAME.setCam('driver');});
    await grab(route+'-driver');
    const t=route==='cf'?99:49;
    await page.evaluate(t=>{GAME.skipTo(t,'keys');GAME.setCam('chase');},t);
    await grab(route+'-road');
    await page.evaluate(()=>GAME.setCam('train'));
    await grab(route+'-span');
    await page.evaluate(()=>{GAME.skipTo(310,'keys');GAME.setCam('hood');});
    const result=await page.evaluate(()=>GAME.stats());
    console.log(route,result.phase,result.time,result.damage,'damage');
    assert.equal(result.phase,'won');
    assert.equal(result.damage,0);
    data[route]=result;
    await grab(route+'-exit');
    await page.evaluate(()=>GAME.setCam('train'));
    await grab(route+'-finish');
    await page.evaluate(()=>{
      GAME.reset(false); GAME.setCam('driver'); GAME.skipTo(32.35,'idle');
      GAME.skipTo(GAME.S.car.fall.time+1.25,'idle');
    });
    await grab(route+'-fall');
    await page.evaluate(()=>GAME.skipTo(45,'idle'));
    assert.equal(await page.evaluate(()=>GAME.S.reason),'collapse');
    await page.evaluate(()=>{GAME.hideUI(false);GAME.reset(false);GAME.freeze(false);});
    await page.keyboard.press('Escape');
    await page.click('#b-home');
    assert.equal(errors.length,0);
  }
  assert.deepEqual(errors,[]);
  await writeFile(out+'/results.json',JSON.stringify({data,errors},null,2));
}finally{await browser.close();}
