// Run after npm run build. Sweep the actual skinned meshes, including the
// pads hidden behind the rim. All distances below are measured in mm.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { rendererInfo } from './renderer-info.mjs';

const server = await preview({
  build: { outDir: process.argv[2] || 'dist' },
  preview: { host: '127.0.0.1', port: 8354 },
});
let browser;
try {
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome', args: ['--mute-audio'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0,500)); });
  await page.goto(server.resolvedUrls.local[0] + '?q=1&fixed=1&renderer=' + (process.env.RENDERER || 'auto'));
  await page.waitForFunction(() => window.GAME?.ready || window.GAME?.error, null, { timeout: 120000 });
  console.log(await page.evaluate(rendererInfo));
  await page.evaluate(() => { GAME.start(); GAME.freeze(); });
  const samples = await page.evaluate(async () => {
    const cabin = GAME.scene.getObjectByName('Cabin'), hands = [];
    cabin.traverse(o => { if (o.isSkinnedMesh) hands.push(o); });
    const wheel = cabin.getObjectByName('Steering wheel');
    const point = wheel.position.clone();
    const measures = [];
    // Cross-section of the metal backing behind the rocker switches.
    const cos = Math.cos(.19), sin = Math.sin(.19);
    function spokeDistance(x,y,z) {
      const dx = x-106, dy = y+18;
      return Math.hypot(Math.max(0,Math.abs(cos*dx+sin*dy)-48.5),
        Math.max(0,Math.abs(cos*dy-sin*dx)-16.5), Math.max(0,Math.abs(z+3)-1.5))-13;
    }
    for (let step = -12; step <= 12; step++) {
      GAME.S.car.steer = Math.atanh(step / 12 * .9993) / 6.9;
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
      for (const hand of hands) {
        const toWheel = wheel.matrixWorld.clone().invert().multiply(hand.matrixWorld);
        const digits = hand.geometry.userData.digits;
        const contacts = [0,0,0,0,0];
        const side = hand.name === 'Left hand' ? -1 : 1;
        const c = Math.cos(.35), s = Math.sin(.35);
        let nearest = Infinity, restClearance = Infinity, spokeClearance = Infinity;
        for (let i = 0; i < digits.length; i++) {
          hand.getVertexPosition(i,point).applyMatrix4(toWheel).multiplyScalar(1000);
          const radial = Math.hypot(point.x,point.y)-179;
          const r = Math.hypot(radial,point.z);
          spokeClearance = Math.min(spokeClearance,spokeDistance(side*point.x,point.y,point.z));
          nearest = Math.min(nearest,r);
          // Clearance from the raised thumb rest on the wheel spoke.
          const dx = side*point.x-155, dy = point.y-19;
          const distance = ((c*dx-s*dy)/14)**2 + ((s*dx+c*dy)/22)**2 + (point.z/11)**2;
          restClearance = Math.min(restClearance,distance);
          if (r > 19.4) continue;
          // Require contact on opposite sides of the rim. Count only the
          // thumb on the inside and the other four pads on the back.
          if (digits[i] === 1 && radial < -9 && point.z > -8) contacts[0]++;
          if (digits[i] >= 2 && point.z < -12) contacts[digits[i]-1]++;
        }
        const flex = hand.skeleton.getBoneByName('Forearm').quaternion;
        measures.push({ angle: wheel.rotation.z, contacts, nearest, restClearance, spokeClearance, bend: 360 * Math.acos(flex.w) / Math.PI });
      }
    }
    return measures;
  });
  assert.equal(samples.length,50);
  assert(samples[0].angle > 1.11 && samples.at(-1).angle < -1.11);
  for (const sample of samples) {
    // Permit slight compression of the leather, never a detached digit.
    assert(sample.nearest > 18 && sample.contacts.every(n => n >= 8), JSON.stringify(sample));
    assert(sample.restClearance >= 1 && sample.spokeClearance >= 0, JSON.stringify(sample));
    assert(sample.bend < 30, JSON.stringify(sample));
  }
  console.log({
    poses: samples.length/2,
    minimumContactVertices: Math.min(...samples.flatMap(s => s.contacts)),
    maxCompressionMm: 19.4-Math.min(...samples.map(s => s.nearest)),
    minSpokeClearanceMm: Math.min(...samples.map(s => s.spokeClearance)),
    maxBendDegrees: Math.max(...samples.map(s => s.bend)),
  });
  assert.deepEqual(errors,[]);
} finally {
  await browser?.close();
  await server.close();
}
