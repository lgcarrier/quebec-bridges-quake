// Packaged game, one document. The four Montréal routes share a station but
// must each change the traffic report, including when the intro is skipped.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { T_HANDOFF } from '../src/sim/constants.js';

const routes = [
  // route, area button, distinctive words in the French report, station, FM
  ['pl', 'pl', 'pierre laporte', 'Vigie', '91.3'],
  ['jc', 'jc', 'jacques cartier', 'Métro', '92.7'],
  ['ch', 'jc', 'champlain', 'Métro', '92.7'],
  ['vi', 'jc', 'victoria', 'Métro', '92.7'],
  ['hm', 'jc', 'mercier', 'Métro', '92.7'],
  ['lt', 'lt', 'laviolette', 'Le Cap', '90.9'],
  ['cf', 'cf', 'confederation', 'Marées', '89.7'],
  ['qb', 'pl', 'pont de quebec', 'Vigie', '91.3'],
];
const words = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ');
const quebec = /vigie|la jasette|quebec|pierre laporte|sainte foy|levis|limoilou|les deux ponts|both bridges/;
const sector = id => `#radio-wheel button[data-station="${id}"]`;
const errors = [];
const server = await preview({ build: { outDir: process.argv[2] || 'dist' }, preview: { host: '127.0.0.1', port: 8277 } });
let browser;

try {
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome',
    args: ['--mute-audio', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  await page.addInitScript(() => {
    localStorage.setItem('ponts.introSeen', '1');
    localStorage.setItem('ponts.radioSubs', 'on');
    localStorage.setItem('ponts.station', 'info');
  });
  await page.goto(server.resolvedUrls.local[0] + '?q=1&fixed=1&lang=fr&bridge=pl&bot=keys&renderer=' +
    (process.env.RENDERER || 'auto'), { timeout: 120000 });
  await page.waitForFunction(() => window.GAME?.ready || window.GAME?.error, null, { timeout: 180000 });
  assert.equal(await page.evaluate(() => GAME.error), undefined);
  const game = await page.evaluateHandle(() => GAME);
  const menu = () => page.locator('#title:not([inert])').waitFor({ timeout: 60000 });
  async function home() {
    await page.keyboard.press('Escape');
    await page.click('#b-home');
    await menu();
    assert.equal(await page.evaluate(() => GAME.started), false);
  }

  // Hold the game clock steady through language and station changes. Read
  // what the game displayed, never the caption table or a media filename.
  async function caption(time, area) {
    const text = await page.evaluate(async time => {
      GAME.skipTo(time, 'keys');
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
      return document.getElementById('radio-subtitle').textContent;
    }, time);
    if (area !== 'pl') assert.doesNotMatch(words(text), quebec, 'Unexpected Québec report at ' + time + ' s: ' + text);
    return text;
  }

  async function report(start, end, area, bridge) {
    const lines = new Set();
    for (let time = start; time <= end; time += .5) {
      const text = await caption(time, area);
      if (words(text).includes(bridge)) return { text, time };
      lines.add(text);
    }
    assert.fail(`Expected ${bridge} at ${start}–${end} s. Received ${[...lines].join(' / ')}`);
  }

  async function checkStation(expected, lang = 'fr') {
    const { id, name, fm, lang: current } = await page.evaluate(() => GAME.radio);
    assert.deepEqual({ id, name, fm }, expected);
    assert.equal(current, lang);
    assert.equal(await page.textContent('#b-radio span'), name);
    assert((await page.getAttribute('#b-radio', 'aria-label')).includes(name));
  }

  async function checkPlaying(id) {
    await page.evaluate(() => GAME.freeze(false));
    await page.waitForFunction(id => {
      const r = GAME.radio;
      return !r.open && r.id === id && r.status === 'playing' && Math.abs(r.position - GAME.S.time) < .35;
    }, id, { timeout: 15000 });
    await page.evaluate(() => GAME.freeze());
  }

  await page.evaluate(() => GAME.freeze());
  for (const [route, area, bridge, name, fm] of routes) {
    const info = { id: 'info', name, fm };
    const talk = area === 'pl' ? { id: 'talk', name: 'La Jasette', fm: '106.5' }
      : { id: 'talk', name: 'Relais', fm: '105.3' };
    console.log('Testing radio on', route, name, fm);
    if (!await page.isVisible('#route-' + route)) {
      await page.click(`#area button[data-bridge="${area}"]`);
      await menu();
    }
    if (!await page.isChecked('#route-' + route)) await page.click('#route-' + route);
    await menu();
    assert(await page.evaluate(initial => initial === GAME, game), 'same game across menu changes');
    assert.equal(await page.evaluate(() => GAME.stats().route), route);
    await page.click('#b-intro');
    assert.equal(await page.evaluate(() => GAME.S.phase), 'intro');
    await report(5, 9, area, bridge);
    await checkStation(info);
    const live = await report(22, 27, area, bridge);
    await home();

    await page.click('#b-play');
    assert.equal(await page.evaluate(() => GAME.S.phase), 'control');
    assert(Math.abs(await page.evaluate(() => GAME.S.time) - T_HANDOFF) < .02, 'direct start at handoff');
    assert.equal(await caption(live.time, area), live.text, 'same report after skipping the intro');
    await checkStation(info);
    await page.click('#b-lang2');
    const english = await caption(live.time, area);
    assert(english.trim() && english !== live.text, 'English subtitle at the same time');
    await checkStation(info, 'en');
    await page.click('#b-lang2');
    assert.equal(await caption(live.time, area), live.text, 'French restored');
    await checkPlaying('info');

    for (const [current, next] of [[info, talk], [talk, info]]) {
      await page.click('#b-radio');
      await page.waitForSelector('#radio-wheel[open]');
      assert.equal(await page.textContent('.rw-station'), current.name);
      for (const station of [info, talk]) {
        const button = sector(station.id);
        assert.equal(await page.textContent(button + ' b'), station.name);
        assert.equal(await page.textContent(button + ' small'), station.fm.replace('.', ',') + ' FM');
        assert.equal(await page.getAttribute(button, 'aria-pressed'), String(station === current));
      }
      await page.click(sector(next.id));
      await checkPlaying(next.id);
      await checkStation(next);
      // Probe the old Québec-only references to both bridges on both stations.
      await caption(next === talk ? 34 : 43, area);
    }
    await home();
  }
  assert.deepEqual(errors, []);
  console.log('Regional radio passed on all eight crossings');
} finally {
  await browser?.close();
  await server.close();
}
