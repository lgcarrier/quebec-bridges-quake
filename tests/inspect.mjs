import { chromium } from 'playwright-core';
import fs from 'node:fs';
const [out = 'qa-out/current', port = 8240, poses = 'driver:9,chase:9,hood:20,driver:24', w = '1600', h = '900', q = 2, bench = 0] = process.argv.slice(2);
fs.mkdirSync(out, { recursive:true });
const browser = await chromium.launch({ channel:process.env.CHROME_CHANNEL || 'chrome', args:['--mute-audio','--ignore-gpu-blocklist'] });
try {
  const p = await browser.newPage({ viewport:{ width:+w, height:+h } });
  const errors = [];
  p.on('console', m => { if(m.type() === 'error' || m.type() === 'warning') { console.log(m.text().slice(0,1400)); if (m.type()==='error') errors.push(m.text()); } });
  p.on('pageerror', e => { console.error(e); errors.push(e.message); });
  await p.addInitScript(() => {
    let seed = 771;
    Math.random = () => (seed = Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
  });
  const before = Date.now();
  await p.goto('http://127.0.0.1:'+port+'/?fixed=1&q='+q+'&camera=driver'+(process.env.ARGS||''));
  await p.waitForFunction(() => window.GAME?.ready || window.GAME?.error, null, { timeout:120000 });
  await p.evaluate(() => { if(GAME.error) throw Error(GAME.error); GAME.freeze(); GAME.start(); });
  const data = await p.evaluate(() => {
    const gl = GAME.renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info');
    GAME.renderer.info.autoReset = false;
    return { userAgent:navigator.userAgent, renderer:info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL), images:{} };
  });
  data.loadMs = Date.now() - before;
  console.log(data);
  for (const pose of poses.split(',')) {
    const [cam,t,ui] = pose.split(':');
    await p.evaluate(({cam,t,ui})=>{
      GAME.reset(); GAME.setCam(cam); GAME.hideUI(!ui);
      GAME.skipTo(+t,'win');
    },{cam,t,ui});
    const result = await p.evaluate(async()=>{
      for(let i=0; i<5; i++){GAME.renderer.info.reset(); await new Promise(requestAnimationFrame);}
      return {...GAME.stats(), pos:GAME.camera.position.toArray(), fov:GAME.camera.fov, textures: GAME.renderer.info.memory.textures};
    });
    console.log(pose,result); data.images[pose]=result;
    await p.screenshot({path:out+'/'+pose.replaceAll(':','-')+'.png',timeout:90000});
  }
  if (+bench) {
    data.frames = await p.evaluate(async n=>{
      GAME.reset(); GAME.setCam('driver'); GAME.hideUI(false); GAME.freeze(false);
      let t=await new Promise(requestAnimationFrame), frames=[];
      for(let i=0;i<n+15;i++){
        const next=await new Promise(requestAnimationFrame);
        if(i>=15) frames.push([+(next-t).toFixed(2),GAME.stats().scale]);
        t=next;
      }
      return frames;
    },+bench);
    const f=data.frames.map(x=>x[0]).sort((a,b)=>a-b);
    console.log({avgFPS:1000*f.length/f.reduce((a,b)=>a+b),p50:f[Math.floor(f.length*.5)],p95:f[Math.floor(f.length*.95)],over16:f.filter(t=>t>16.67).length,scale:data.frames.at(-1)[1]});
  }
  fs.writeFileSync(out+'/capture.json',JSON.stringify({...data,errors},null,2));
  if (errors.length) process.exitCode=1;
} finally { await browser.close(); }
