// Run against the packaged game. The bot drives, but station changes, volume
// and pause use real browser input. Seek near the quake and the first aftershock.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { T_QUAKE, T_HANDOFF, TIME_LIMIT } from '../src/sim/constants.js';

const server = await preview({ build: { outDir: process.argv[2] || 'dist' }, preview: { host: '127.0.0.1', port: 8274 } });
const url = server.resolvedUrls.local[0] + '?q=1&fixed=1&bot=keys&renderer=' + (process.env.RENDERER || 'auto');
const errors = [];
let browser;

// Passive taps before the radio fader and at the final mix. These still see
// actual decoded samples when the Chrome process itself is muted for CI.
function meterAudio() {
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (target, ...rest) {
    const report = this instanceof AudioBufferSourceNode && [24, 30].some(d => Math.abs(this.buffer?.duration - d) < .1);
    if (report || target === this.context.destination || this instanceof MediaElementAudioSourceNode) {
      const analyser = this.context.createAnalyser();
      const data = new Float32Array(analyser.fftSize);
      connect.call(this, analyser);
      const peak = () => {
        analyser.getFloatTimeDomainData(data);
        return data.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
      };
      if (this instanceof MediaElementAudioSourceNode) {
        window.radioPeak = peak;
        window.tuner = this.mediaElement;
        window.studio = target;
      } else if (report) window.trafficPeak = peak;
      else window.mixPeak = peak;
    }
    return connect.call(this, target, ...rest);
  };
}

async function load(page, suffix = '') {
  await page.goto(url + suffix, { timeout: 120000 });
  await page.waitForFunction(() => window.GAME?.ready || window.GAME?.error, null, { timeout: 180000 });
  assert.equal(await page.evaluate(() => GAME.error), undefined);
  console.log('Renderer', await page.evaluate(() => GAME.stats().backend));
}

async function openGame(mobile = false) {
  const page = await browser.newPage(mobile
    ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
    : { viewport: { width: 1280, height: 720 } });
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  await page.addInitScript(meterAudio);
  if (mobile) await page.addInitScript(() => localStorage.setItem('ponts.station', 'off'));
  await load(page, mobile ? '&bridge=qb&touch=1&lang=en' : '');
  return page;
}

async function playing(page, id, buffered = false, programme = id) {
  await page.waitForFunction(id => {
    const r = GAME.radio;
    return !r.open && r.id === id && r.status === 'playing' &&
      window.tuner && !tuner.paused && !tuner.seeking && radioPeak() > 0.001 &&
      Math.abs(tuner.currentTime - (tuner.loop ? GAME.S.time % 125 : GAME.S.time)) < 0.35 &&
      Math.abs(tuner.currentTime - r.position) < 0.1;
  }, id, { timeout: 15000 }).catch(async error => {
    console.error('Expected playback on', id, await page.evaluate(() => ({
      ...GAME.radio, time: GAME.S.time, paused: window.tuner?.paused,
      src: window.tuner?.currentSrc, peak: window.radioPeak?.(),
    })));
    throw error;
  });
  const sample = await page.evaluate(() => ({
    phase: GAME.S.phase, time: GAME.S.time, position: tuner.currentTime, volume: GAME.radio.volume,
    source: tuner.currentSrc, duration: tuner.duration,
  }));
  assert(sample.duration >= T_HANDOFF + TIME_LIMIT, id + ' covers the full drive');
  if (buffered) assert.match(sample.source, /^blob:/, 'local copy allows seeking without HTTP ranges');
  else assert(sample.source.endsWith('/' + programme + '.mp3'), 'tuned the expected station');
  console.log(id, sample.phase, 'game', sample.time.toFixed(2), 'radio', sample.position.toFixed(2));
  return sample;
}

async function checkFrozen(page) {
  const read = () => page.evaluate(() => [GAME.S.step, GAME.peer.step, tuner.currentTime]);
  const before = await read();
  await page.waitForTimeout(350);
  const after = await read();
  assert.deepEqual(after.slice(0, 2), before.slice(0, 2), 'both crossings wait');
  assert(Math.abs(after[2] - before[2]) < 0.05, 'the broadcast waits too');
}

const sector = id => `#radio-wheel button[data-station="${id}"]`;
const shot = (page, name) => page.screenshot({ path: `qa-out/radio/${name}.png`, animations: 'disabled' });

try {
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome',
    args: ['--mute-audio', '--ignore-gpu-blocklist'] });
  const page = await openGame();
  const key = page.keyboard;
  await shot(page, 'title');
  assert.equal(await page.isVisible('#b-intro'), false);
  await page.click('#b-play');
  assert.equal((await playing(page, 'info')).phase, 'intro');
  await key.down('KeyQ');
  assert.equal(await page.evaluate(() => GAME.radio.open), false, 'Vigie stays tuned during the first intro');
  await key.up('KeyQ');
  await key.press('Escape');
  await page.locator('#radio-subs').check();
  await shot(page, 'pause');
  await key.press('Escape');
  await page.evaluate(t => GAME.skipTo(t), T_QUAKE - 1);
  await page.waitForFunction(() => GAME.S.phase === 'quake');
  assert.equal((await playing(page, 'info')).phase, 'quake');
  await page.waitForSelector('#radio-subtitle:text("Ça brasse")');
  assert.equal(await page.evaluate(() => localStorage.getItem('ponts.introSeen')), null);
  await shot(page, 'quake');
  await page.waitForFunction(() => GAME.S.phase === 'control', null, { timeout: 60000 });
  assert.equal(await page.evaluate(() => localStorage.getItem('ponts.introSeen')), '1');
  const info = await playing(page, 'info');
  assert(info.position >= T_HANDOFF - 0.35);
  await page.waitForFunction(() => window.trafficPeak?.() > .01 && studio.gain.value < .01);
  const streams = new Set([info.source]);
  await page.waitForSelector('#radio-subtitle:text("les deux ponts")');
  await page.waitForFunction(() => studio.gain.value > .99);
  await playing(page, 'info');
  await shot(page, 'report');

  await key.down('KeyQ');
  await page.waitForSelector('#radio-wheel[open]');
  await key.press('ArrowRight');
  await checkFrozen(page);
  await shot(page, 'desktop');
  await key.up('KeyQ');
  streams.add((await playing(page, 'rock')).source);
  assert.equal(await page.textContent('#radio-subtitle'), '');
  await key.down('KeyQ');
  await page.mouse.wheel(0, 120);
  await page.waitForSelector(sector('synth') + '.is-highlighted');
  await key.press('Escape');
  await key.up('KeyQ');
  assert(await page.evaluate(() => !GAME.paused && !GAME.radio.open && GAME.radio.id === 'rock'),
    'Escape cancels the wheel without pausing or changing station');

  await key.down('KeyQ');
  const aim = await page.locator(sector('synth')).boundingBox();
  await page.mouse.move(aim.x + aim.width / 2, aim.y + aim.height / 2, { steps: 4 });
  await page.waitForSelector(sector('synth') + '.is-highlighted');
  await key.up('KeyQ');
  streams.add((await playing(page, 'synth')).source);
  for (const id of ['country', 'off', 'jazz', 'hiphop', 'talk']) {
    await page.click('#b-radio');
    await page.click(sector(id));
    if (id === 'off') {
      await page.waitForFunction(() => GAME.radio.status === 'off' && tuner.paused && mixPeak() > 0.001);
    } else streams.add((await playing(page, id)).source);
  }
  assert.equal(streams.size, 7, 'seven distinct broadcasts');
  await page.waitForSelector('#radio-subtitle:text("les deux ponts")');
  await playing(page, 'talk');
  await shot(page, 'talk');
  await key.press('KeyM');
  await page.waitForFunction(() => GAME.radio.muted && mixPeak() < 0.0001);
  await key.press('KeyM');
  await page.waitForFunction(() => !GAME.radio.muted && mixPeak() > 0.001);
  await key.press('Escape');
  await page.waitForSelector('#pause[open]');
  await checkFrozen(page);
  const volume = page.locator('#radio-volume');
  await volume.press('Home');
  assert.equal(await page.evaluate(() => GAME.radio.volume), 0);
  await volume.press('End');
  await volume.press('ArrowLeft');
  const level = Number(await volume.inputValue()) / 100;
  assert(level > 0 && level < 1);
  await key.press('Escape');
  assert.equal((await playing(page, 'talk')).volume, level);
  await key.press('Shift+KeyR');
  assert.equal((await playing(page, 'talk')).phase, 'intro');
  await key.press('Space');
  assert.equal((await playing(page, 'talk')).phase, 'control');
  await load(page);
  await page.click('#b-play');
  const direct = await playing(page, 'talk');
  assert.equal(direct.phase, 'control');
  assert.equal(direct.volume, level, 'station and volume survive reload');
  await page.waitForSelector('#radio-subtitle:text("bureau")');
  await page.click('#b-lang2');
  await page.waitForSelector('#radio-subtitle:text("office")');
  await page.evaluate(t => GAME.skipTo(t, 'keys'), T_QUAKE + 37.5);
  await page.waitForSelector('#radio-subtitle:text("shaking again")');
  await playing(page, 'talk');
  await key.press('Escape');
  await page.click('#b-home');
  assert(await page.evaluate(() => !GAME.started && tuner.paused), 'home stops playback');
  await page.click('#b-intro');
  assert.equal((await playing(page, 'talk')).phase, 'intro', 'replay keeps the chosen station');
  await page.close();

  const phone = await openGame(true);
  await shot(phone, 'phone-title');
  await phone.tap('#b-play');
  assert.equal((await playing(phone, 'info')).phase, 'intro');
  await phone.waitForSelector('#radio-subtitle:not(:empty)');
  await phone.tap('#b-pause');
  await phone.locator('#radio-subs').check();
  await shot(phone, 'phone-pause');
  await phone.tap('#b-resume');
  await phone.waitForSelector('#radio-subtitle:not(:empty)');
  await shot(phone, 'phone');
  await phone.evaluate(t => GAME.skipTo(t), T_HANDOFF - .2);
  await phone.waitForFunction(() => GAME.S.phase === 'control');
  assert.equal(await phone.evaluate(() => localStorage.getItem('ponts.station')), 'off',
    'the first broadcast does not overwrite an existing radio preference');
  await phone.tap('#b-radio');
  await phone.waitForSelector('#radio-wheel[open]');
  await shot(phone, 'portrait');
  await phone.tap(sector('talk'));
  await playing(phone, 'talk');
  await phone.setViewportSize({ width: 844, height: 390 });
  await phone.waitForSelector('#radio-subtitle:not(:empty)');
  await shot(phone, 'phone-wide');
  await phone.tap('#b-radio');
  await phone.waitForSelector('#radio-wheel[open]');
  await shot(phone, 'landscape');
  await phone.tap(sector('rock'));
  await playing(phone, 'rock');
  await phone.close();

  // Some static hosts ignore Range and always return HTTP 200 with the entire file.
  const full = await browser.newPage({ viewport: { width: 960, height: 540 } });
  full.on('pageerror', e => errors.push(e.message));
  await full.addInitScript(meterAudio);
  await full.addInitScript(() => localStorage.setItem('ponts.introSeen', '1'));
  await full.route('**/assets/radio/*.mp3', route => route.fulfill({
    status: 200, contentType: 'audio/mpeg',
    path: (process.argv[2] || 'dist') + new URL(route.request().url()).pathname,
  }));
  await load(full);
  await full.click('#b-play');
  assert((await playing(full, 'info', true)).position >= T_HANDOFF - .35);
  await full.click('#b-radio');
  await full.click(sector('talk'));
  await playing(full, 'talk', true);
  await full.keyboard.press('Escape');
  await checkFrozen(full);
  await full.keyboard.press('Escape');
  await playing(full, 'talk', true);
  await full.close();

  // Both Strait shows continue past the point where music starts looping.
  const long = await browser.newPage({ viewport: { width: 960, height: 540 } });
  long.on('pageerror', e => errors.push(e.message));
  await long.addInitScript(meterAudio);
  await long.addInitScript(() => localStorage.setItem('ponts.introSeen', '1'));
  await load(long,'&bridge=cf');
  await long.click('#b-play');
  const strait = await playing(long,'info',false,'cf');
  assert(strait.duration >= await long.evaluate(()=>GAME.S.limitAt));
  await long.waitForFunction(() => window.trafficPeak?.() > .01 && studio.gain.value < .01);
  await long.evaluate(()=>GAME.skipTo(130,'keys'));
  assert((await playing(long,'info',false,'cf')).position >= 129.65);
  await long.click('#b-radio');
  await long.click(sector('talk'));
  assert((await playing(long,'talk',false,'relais-cf')).position >= 129.65);
  await long.click('#b-radio');
  await long.click(sector('synth'));
  await playing(long,'synth');
  await long.keyboard.press('Escape');
  await long.keyboard.press('Escape');
  await playing(long,'synth');
  await long.close();
  assert.deepEqual(errors, []);
  console.log('Radio audio, sync, wheel, settings and touch passed');
} finally {
  await browser?.close();
  await server.close();
}
