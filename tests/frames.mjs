import { rendererInfo } from './renderer-info.mjs';
import { REGIONS } from '../src/sim/regions.js';
// Headless wall-clock delivery, including the driver's seat, traffic and handoff.
// Excludes startup and capture readbacks. Run against a static preview server.
import { chromium } from 'playwright-core';
import { mkdir, writeFile } from 'node:fs/promises';
const out=process.argv[2]||'qa-out/frames', port=process.argv[3]||8241;
const w=Number(process.argv[4]||1600), h=Number(process.argv[5]||900);
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',args:['--mute-audio','--ignore-gpu-blocklist']});
try {
  const route=REGIONS[process.argv[6]]?.id ?? (process.argv[6]==='qb' ? 'qb' : 'pl');
  const mode=process.argv[7] || 'auto';
  if (!['auto','webgl','webgpu'].includes(mode)) throw new Error('Invalid renderer');
  for(const adaptive of [false,true]) {
    const p=await browser.newPage({viewport:{width:w,height:h}});
    const errors=[];
    p.on('pageerror', e=>errors.push(String(e)));
    p.on('console', m=>{if(m.type()==='error')errors.push(m.text().slice(0,500));});
    const start=Date.now();
    await p.goto('http://127.0.0.1:'+port+'/?q=2&bot=keys&camera=driver&bridge='+route+'&renderer='+mode+(adaptive?'':'&fixed=1'));
    await p.waitForFunction(()=>window.GAME?.ready||window.GAME?.error,null,{timeout:120000});
    const readyMs=Date.now()-start;
    const info=await p.evaluate(rendererInfo);
    await p.keyboard.press('Enter');
    const run=await p.evaluate(async info=>{
      const samples=[],scales=[];
      let previous=await new Promise(requestAnimationFrame),start=previous;
      let minTris=Infinity,maxTris=0,maxCalls=0;
      while(previous-start<32000) {
        const t=await new Promise(requestAnimationFrame);
        const metrics=GAME.stats();
        if(scales.at(-1)?.scale!==metrics.scale) scales.push({ms:t-start,scale:metrics.scale,px:metrics.px});
        if(previous-start>=2000) {
          samples.push(+(t-previous).toFixed(3));
          maxTris=Math.max(maxTris,metrics.tris); minTris=Math.min(minTris,metrics.tris);
          maxCalls=Math.max(maxCalls,metrics.calls);
        }
        previous=t;
      }
      return {...info, agent:navigator.userAgent, dpr:devicePixelRatio, scales, end:GAME.stats(), minTris,maxTris,maxCalls,samples};
    },info);
    const sorted=run.samples.slice().sort((a,b)=>a-b), n=sorted.length;
    const round=n=>+n.toFixed(3);
    const summary={route,backend:info.backend,adaptive,readyMs,n,fps:round(n*1000/sorted.reduce((a,b)=>a+b)),p50:sorted[Math.floor(n*.5)],p95:sorted[Math.floor(n*.95)],p99:sorted[Math.floor(n*.99)],max:sorted.at(-1),over16ms67:round(sorted.filter(x=>x>16.67).length/n),over25ms:sorted.filter(x=>x>25).length};
    console.log(summary,run.renderer,run.scales,run.end,errors);
    await writeFile(out+'/'+(adaptive?'adaptive':'fixed')+'.json',JSON.stringify({summary,...run,errors},null,2));
    if(errors.length) process.exitCode=1;
    await p.close();
  }
} finally {await browser.close();}
