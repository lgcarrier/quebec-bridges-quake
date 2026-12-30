// Run on the packaged game. A hardware run can require the native path with
// REQUIRE_WEBGPU=1. All environments exercise the original WebGL renderer.
import { strict as assert } from 'node:assert';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { rendererChoice } from '../src/render/backend.js';

assert.equal(rendererChoice('bad','bad'),'auto');
assert.equal(rendererChoice(null,'webgl'),'webgl');
assert.equal(rendererChoice('auto','webgl'),'auto');
assert.equal(rendererChoice('webgpu','webgl'),'webgpu');

const out = 'qa-out/webgpu/modes';
await mkdir(out, {recursive:true});
const server = await preview({ preview:{host:'127.0.0.1',port:8277} });
const base = server.resolvedUrls.local[0] + '?q=1&fixed=1';
const browser = await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',args:['--mute-audio']});
const errors = [];
async function pageFor(options) {
  const p = await browser.newPage(options ?? {viewport:{width:1024,height:600}});
  await p.addInitScript(() => localStorage.setItem('ponts.introSeen', '1'));
  p.on('pageerror',e => errors.push(e.message));
  p.on('console',m => {
    if (m.type()==='error' && m.text()!=='Renderer simulated loss') errors.push(m.text().slice(0,500));
  });
  return p;
}

async function check(p, requested, active, route='pl') {
  await p.waitForFunction(() => window.GAME?.ready || window.GAME?.error, null, {timeout:120000});
  const state = await p.evaluate(async () => {
    if (GAME.error) throw new Error(GAME.error);
    for (let i=0; i<3; i++) await new Promise(requestAnimationFrame);
    const r = GAME.renderer;
    return {
      ...GAME.graphics, mode:document.getElementById('graphicsBackend').value,
      route:GAME.stats().route, calls:GAME.stats().calls,
      native:r.backend?.isWebGPUBackend === true && !r.backend.device.adapterInfo?.isFallbackAdapter,
      gl:r.isWebGLRenderer && r.getContext() instanceof WebGL2RenderingContext,
      chunks:performance.getEntriesByType('resource').filter(e=>e.name.includes('/assets/gpu-')).length,
    };
  });
  console.log(requested,'→',state.active,route,state.fallback ?? '');
  assert.equal(state.requested,requested);
  assert.equal(state.mode,requested);
  assert.equal(state.active,active,state.fallback);
  assert.equal(state.route,route);
  assert.ok(state.ready && state.calls > 100, 'a complete scene was rendered');
  assert.ok(active === 'webgpu' ? state.native : state.gl, 'actual renderer matches the label');
  assert.deepEqual(state.errors,[]);
  assert.deepEqual(errors,[]);
  return state;
}

async function choose(page, mode) {
  await Promise.all([
    page.waitForURL(url => url.searchParams.get('renderer') === mode),
    page.selectOption('#graphicsBackend',mode),
  ]);
}

try {
  const p = await pageFor();
  await p.goto(base);
  const hardware = await p.evaluate(async () => {
    const adapter = await navigator.gpu?.requestAdapter({powerPreference:'high-performance'});
    return Boolean(adapter && !adapter.info?.isFallbackAdapter);
  });
  if (process.env.REQUIRE_WEBGPU) assert.ok(hardware,'hardware WebGPU required');
  const best = hardware ? 'webgpu' : 'webgl';
  await check(p,'auto',best);
  await p.screenshot({path:out+'/auto.png'});
  await p.locator('label:has(#route-qb)').click();
  await p.click('#b-lang');
  await choose(p,'webgl');
  const gl = await check(p,'webgl','webgl','qb');
  assert.equal(gl.chunks,0,'WebGL did not load the WebGPU bundle');
  assert.equal(await p.textContent('#graphics-active'),'WebGL 2 active');
  await p.click('#b-play');
  await p.waitForFunction(() => GAME.S.time > 21.6);
  await p.keyboard.press('Escape');
  await p.click('#b-home');
  await choose(p,'webgpu');
  const explicit = await check(p,'webgpu',best,'qb');
  assert.equal(await p.evaluate(()=>localStorage.getItem('ponts.renderer')),'webgpu');
  if (hardware) {
    assert.ok(explicit.chunks > 0);
    assert.equal(explicit.fallback,null);
    await p.click('#b-play');
    await p.waitForFunction(() => GAME.S.time > 21.6);
    await p.setViewportSize({width:1120,height:630});
    await p.waitForFunction(() => GAME.stats().px.w === 1120);
    await p.keyboard.press('KeyT');
    await p.evaluate(() => { GAME.freeze(); GAME.skipTo(39); });
    await p.waitForFunction(() => GAME.stats().cam==='train' && GAME.stats().calls>200);
    await p.screenshot({path:out+'/train-qb.png'});
    assert.deepEqual(await p.evaluate(()=>GAME.graphics.errors),[]);
    assert.deepEqual(errors,[]);

    // Simulate Three's native device-loss callback. An active run waits for
    // player input, and no background shortcuts should change the game.
    const step = await p.evaluate(() => {
      GAME.renderer.onDeviceLost({message:'simulated loss'});
      return GAME.S.step;
    });
    await p.waitForSelector('#graphics-failure[open]');
    await p.keyboard.press('Escape');
    await p.keyboard.press('KeyR');
    assert.equal(await p.evaluate(()=>GAME.S.step),step);
    assert.equal(await p.isVisible('#pause'),false);
    await p.click('#b-recover');
    await p.waitForURL(url=>url.searchParams.get('renderer')==='webgl');
    await check(p,'webgl','webgl','qb');

    // A menu failure has no run to discard. Recover once, retaining the
    // requested selection, the language and the bridge across the reload.
    await choose(p,'auto');
    await check(p,'auto','webgpu','qb');
    await Promise.all([
      p.waitForEvent('domcontentloaded'),
      p.evaluate(() => GAME.renderer.onDeviceLost({message:'simulated loss'})),
    ]);
    const recovered = await check(p,'auto','webgl','qb');
    assert.equal(recovered.fallback,'simulated loss');
    assert.match(await p.textContent('#graphics-active'), /WebGL 2 active/);
    await p.reload();
    await check(p,'auto','webgpu','qb');
  }
  await p.close();

  const phone = await pageFor({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  await phone.addInitScript(()=>Object.defineProperty(navigator,'gpu',{value:undefined}));
  await phone.goto(base+'&renderer=webgpu');
  const missing = await check(phone,'webgpu','webgl');
  assert.match(missing.fallback,/WebGPU/);
  assert.equal(missing.chunks,0);
  assert.match(await phone.textContent('#graphics-active'),/WebGL 2 actif/);
  await phone.screenshot({path:out+'/unavailable.png'});
  await choose(phone,'auto');
  assert.ok((await check(phone,'auto','webgl')).fallback);
  await phone.close();

  // Three can return its own WebGL backend when a WebGPU adapter is denied.
  // A fresh canvas must instead run the game's original WebGLRenderer.
  const denied = await pageFor();
  await denied.addInitScript(()=>Object.defineProperty(navigator,'gpu',{value:{requestAdapter:async()=>null}}));
  await denied.goto(base+'&renderer=auto&bridge=qb');
  const fallback = await check(denied,'auto','webgl','qb');
  assert.ok(fallback.fallback);
  assert.equal(await denied.locator('canvas#c').count(),1);
  await denied.click('#b-play');
  await denied.waitForFunction(()=>GAME.S.time>21.6);
  await denied.close();
  assert.deepEqual(errors,[]);
  console.log('Renderer selection, playback and fallback passed.');
} finally {
  await browser.close();
  await server.close();
}
