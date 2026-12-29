// Les Ponts: entry point. Loads the baked world, builds the scene, runs the 120 Hz sim and the UI.
import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { createSim, stepSim, surfaceY, quakeIntensity, TYPES } from './sim/sim.js';
import { createBot, botInput } from './sim/bot.js';
import { DT, T_QUAKE, T_HANDOFF, WIN_S, PL, deckDisp, jointStep } from './sim/constants.js';
import { patchFog, makeSky, rotateEquirect, SUN_DIR, FOG } from './render/atmosphere.js';
import { Heightfield, buildTerrain, inflate } from './render/terrain.js';
import { buildCity } from './render/city.js';
import { buildPL, cableY } from './render/pl.js';
import { buildQB, shakeUniforms } from './render/qb.js';
import { Water } from './render/water.js';
import { FX } from './render/fx.js';
import { VehicleSet, vehicleMaterial, buildHero, buildCockpit } from './render/vehicles.js';
import { deckUniforms } from './render/deckShader.js';
import { bridgeFrame, setWorld } from './render/frame.js';
import { createRenderer, Post } from './render/post.js';
import { Audio } from './audio.js';
import { STR } from './i18n.js';

const qs = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
let lang = qs.get('lang') || localStorage.getItem('ponts.lang') || 'fr';
const T = () => STR[lang];
function applyLang() {
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-i]').forEach((el) => { const v = T()[el.dataset.i]; if (typeof v === 'string') el.textContent = v; });
  $('b-lang').textContent = T().lang; $('b-lang2').textContent = lang === 'fr' ? 'EN' : 'FR';
  $('camname').textContent = T().cam[camMode];
  document.title = lang === 'fr' ? 'Les Ponts — séisme fictif à Québec' : 'The Bridges — a fictional Québec earthquake';
}
function toggleLang() { lang = lang === 'fr' ? 'en' : 'fr'; localStorage.setItem('ponts.lang', lang); applyLang(); refreshMsg(); }

// ---------------------------------------------------------------- renderer + scene
patchFog();
const canvas = $('c');
const tier = Math.max(1, Math.min(3, +(qs.get('q') || (matchMedia('(pointer: coarse)').matches ? 1 : 2))));
const renderer = createRenderer(canvas, tier);
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(FOG.color, 1, 1e6);
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 90000);
const post = new Post(renderer, scene, camera, tier);
renderer.shadowMap.type = THREE.VSMShadowMap; // soft and avoids depth-compare samplers
if (qs.get('shadows') === 'off') renderer.shadowMap.enabled = false;
const audio = new Audio();

let camMode = qs.get('camera') || 'chase';
const CAMS = ['chase', 'hood', 'driver', 'drone'];
let S = null, world, hf, plG, qbG, water, fx, traffic, hero, cockpit, carNode, city, sun, lampFail, camLocal;
let started = false, frozen = false, ended = false, botDrive = qs.get('bot') || null, bot = null;

async function loadTex(name, srgb) {
  const t = await new THREE.TextureLoader().loadAsync('assets/' + name + '.jpg');
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

async function load() {
  world = await (await fetch('data/world.json')).json(); setWorld(world);
  const skyInfo = await (await fetch('assets/sky.json')).json();
  const mats = ['asphalt_02', 'concrete_wall_008', 'metal_plate', 'rock_face', 'rustic_stone_wall', 'rusty_painted_metal', 'snow_02'];
  const tex = {};
  const jobs = [];
  for (const m of mats) for (const k of ['diff', 'nor', 'rough']) jobs.push(loadTex(m + '_' + k, k === 'diff').then((t) => { tex[m + '_' + k] = t; }));
  const [terrBuf, landmap, skyBg, env] = await Promise.all([
    inflate('data/terrain.bin'),
    new THREE.TextureLoader().loadAsync('data/landmap.png'),
    new THREE.TextureLoader().loadAsync('assets/sky_bg.jpg'),
    new HDRLoader().loadAsync('assets/sky_env_1k.hdr'),
    ...jobs,
  ]);
  hf = new Heightfield(terrBuf, world);

  // sky + image-based light, both rotated so the HDRI sun matches SUN_DIR
  skyBg.colorSpace = THREE.NoColorSpace; skyBg.wrapS = THREE.RepeatWrapping; skyBg.minFilter = THREE.LinearFilter; skyBg.generateMipmaps = false;
  scene.add(makeSky(skyBg, skyInfo));
  rotateEquirect(env, skyInfo.sunU); env.mapping = THREE.EquirectangularReflectionMapping;
  const pm = new THREE.PMREMGenerator(renderer); const envRT = pm.fromEquirectangular(env); pm.dispose();
  scene.environment = envRT.texture; scene.environmentIntensity = 0.9;

  // low winter sun with a shadow box that follows the car
  sun = new THREE.DirectionalLight(new THREE.Color(1.0, 0.72, 0.5), 3.2);
  sun.castShadow = true; const sz = post.T.shadow;
  sun.shadow.mapSize.set(sz, sz); const sc = sun.shadow.camera; sc.left = -70; sc.right = 70; sc.top = 70; sc.bottom = -70; sc.near = 10; sc.far = 4000;
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04; sun.shadow.radius = 3; sun.shadow.blurSamples = 8;
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(0x8fa4c8, 0x3a3430, 0.25); scene.add(hemi);

  const terr = buildTerrain(hf, tex, landmap, world); scene.add(terr.group);
  water = new Water(renderer, { scale: post.T.reflect }); scene.add(water.mesh);

  lampFail = { value: 0 }; camLocal = { value: new THREE.Vector3() };
  plG = bridgeFrame(world.pl.c, world.pl.u); plG.add(buildPL(tex, { lampFail, camLocal })); scene.add(plG);
  qbG = bridgeFrame(world.qb.c, world.qb.u); qbG.add(buildQB(tex)); scene.add(qbG);
  qbG.userData.train = qbG.children[0].userData.train;

  const vmat = vehicleMaterial(envRT.texture);
  const counts = {}; const S0 = createSim();
  for (const a of S0.ai) counts[a.type] = (counts[a.type] || 0) + 1;
  traffic = new VehicleSet(plG, counts, vmat);
  carNode = new THREE.Object3D(); plG.add(carNode);
  hero = buildHero(vmat); hero.receiveShadow = false; hero.userData.uni.uPaint.value.setRGB(0.32, 0.03, 0.035); carNode.add(hero);
  cockpit = buildCockpit(); carNode.add(cockpit);
  fx = new FX(plG, scene, { surface: (s, t) => (S ? surfaceY(S, s, t) : 50), cableY });

  city = await buildCity(hf, world, tier); scene.add(city);
  reset();
  onResize();
  // pre-warm every program before play
  renderer.compile(scene, camera);
}

// ---------------------------------------------------------------- game state
let msgKey = 'm_intro', subKey = 's_intro', msgUntil = 0, flash = 0, shakeKick = 0, lastAfter = 0;
function reset() {
  S = createSim(); ended = false; fx.reset(); bot = botDrive ? createBot(botDrive) : null;
  const hi = plG.children[0].userData.hangers, idx = plG.children[0].userData.hangerIndex;
  for (const h of idx) hi.setMatrixAt(h.i, h.m); hi.instanceMatrix.needsUpdate = true;
  setMsg('m_intro', 's_intro', 6); $('end').classList.add('hidden');
  chase.init = false;
}
function setMsg(m, s, dur = 4) { msgKey = m; subKey = s; msgUntil = (S ? S.time : 0) + dur; refreshMsg(); }
function refreshMsg() {
  const show = S && S.time < msgUntil;
  $('msg').textContent = show && msgKey ? T()[msgKey] : ''; $('sub').textContent = show && subKey ? T()[subKey] : '';
  if (S && S.phase === 'intro' && started && !show) $('sub').textContent = T().skip;
}
function hideHanger(c) {
  const g = plG.children[0].userData; const z = new THREE.Matrix4().makeScale(0, 0, 0);
  for (const h of g.hangerIndex) if (Math.abs(h.s - c.s) < 1 && Math.sign(h.side) === Math.sign(c.side)) g.hangers.setMatrixAt(h.i, z);
  g.hangers.instanceMatrix.needsUpdate = true;
}
function handleEvents(live) {
  for (const e of S.events) {
    if (e.type === 'quake') { setMsg('m_quake', 's_quake', 5); if (live) { audio.quakeHit(); flash = 0.25; } }
    else if (e.type === 'handoff') { setMsg('m_hand', 's_hand', 5); if (live) audio.alert(); }
    else if (e.type === 'gap') { const g = S.gaps[e.id]; fx.gapOpen(g, S.time); if (live) { const d = Math.abs(g.s0 - S.car.s); audio.breakDeck(d, 0); if (S.phase === 'control' && g.s0 > S.car.s) setMsg('m_gap', null, 2.2); } }
    else if (e.type === 'cable') { const c = S.cables[e.id]; fx.cableSnap(c, S.time); hideHanger(c); if (live) audio.snap(Math.abs(c.s - S.car.s), c.side * 0.6); }
    else if (e.type === 'hit') { if (live) { audio.crash(Math.min(1, e.amt / 20)); shakeKick = Math.min(1, e.amt / 15); } fx.sparkBurst(e.s ?? S.car.s, e.t ?? S.car.t, S.car.y + 0.6, 30, 5); }
    else if (e.type === 'horn') { if (live) audio.horn(Math.abs(e.s - S.car.s), 0); }
    else if (e.type === 'land') { if (live) audio.thud(0.5 * e.k + 0.2, 0, 60); }
    else if (e.type === 'stuck') { setMsg('m_stuck', null, 3); }
    else if (e.type === 'win' || e.type === 'lose') { finish(e.type === 'win'); if (live) audio.chime(e.type === 'win'); }
  }
  const I = quakeIntensity(S.time, S.limitAt);
  if (S.phase === 'control' && I > 0.5 && S.time - lastAfter > 15 && S.time > T_HANDOFF + 10) { lastAfter = S.time; setMsg('m_after', 's_after', 3); if (live) audio.quakeHit(); }
}
function finish(win) {
  if (ended) return; ended = true;
  setTimeout(() => {
    $('end-title').textContent = win ? T().win : T().lose;
    $('end-text').textContent = win ? T().win_t(S.stats) : T()['lose_' + S.reason];
    $('end').classList.remove('hidden');
  }, 1600);
}

// ---------------------------------------------------------------- input
const keys = {};
const touch = { left: false, right: false, gas: false, brake: false };
addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (e.code === 'KeyC') cycleCam();
  if (e.code === 'KeyR' && started) reset();
  if (e.code === 'KeyM') toggleMute();
  if (e.code === 'Space' && S && S.phase === 'intro' && started) skipIntro();
  if (e.code === 'Enter' && !started && !$('b-play').disabled) startGame();
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
function readInput() {
  if (bot) return botInput(bot, S);
  const L = keys.ArrowLeft || keys.KeyA || touch.left, R = keys.ArrowRight || keys.KeyD || touch.right;
  return { steer: (R ? 1 : 0) - (L ? 1 : 0), throttle: keys.ArrowUp || keys.KeyW || touch.gas ? 1 : 0, brake: keys.ArrowDown || keys.KeyS || touch.brake ? 1 : 0, hand: !!keys.Space };
}
document.querySelectorAll('#touch button').forEach((b) => {
  const k = b.dataset.k;
  const on = (v) => (e) => { e.preventDefault(); touch[k] = v; b.classList.toggle('on', v); };
  b.addEventListener('pointerdown', on(true)); b.addEventListener('pointerup', on(false)); b.addEventListener('pointercancel', on(false)); b.addEventListener('pointerleave', on(false));
});
if (matchMedia('(pointer: coarse)').matches || qs.get('touch')) document.body.classList.add('touch');
function cycleCam() { camMode = CAMS[(CAMS.indexOf(camMode) + 1) % CAMS.length]; $('camname').textContent = T().cam[camMode]; chase.init = false; }
function toggleMute() { audio.setMuted(!audio.muted); $('b-mute').textContent = audio.muted ? '🔇' : '🔊'; }
$('b-cam').onclick = cycleCam; $('b-mute').onclick = toggleMute; $('b-lang').onclick = toggleLang; $('b-lang2').onclick = toggleLang;
$('b-retry').onclick = () => reset();
$('b-play').onclick = () => startGame();
function startGame() { started = true; audio.start(); $('title').classList.add('hidden'); $('hud').classList.remove('hidden'); reset(); }
function skipIntro() { while (S.time < T_QUAKE - 2.5) { stepSim(S, readInput()); handleEvents(false); } }

// ---------------------------------------------------------------- cameras
const chase = { init: false, pos: new THREE.Vector3(), look: new THREE.Vector3() };
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion();
const _e = new THREE.Euler(0, 0, 0, 'YXZ'); const _d = { dy: 0, dl: 0 };
let titleT = 0;
function placeCar() {
  const c = S.car; const I = quakeIntensity(S.time, S.limitAt); deckDisp(c.s, c.t, S.time, I, _d);
  carNode.position.set(c.t + _d.dl, c.y, -c.s);
  carNode.rotation.set(c.pitch || 0, -c.psi, c.roll || 0, 'YXZ');
  carNode.updateMatrixWorld(true);
  hero.userData.uni.uState.value.set(camMode === 'hood' ? 0 : 1, c.brake > 0.1 ? 1 : 0, S.phase !== 'intro' && (S.time * 1.6) % 1 < 0.5 ? 1 : 0, c.damage / 100);
  cockpit.userData.wheel.rotation.z = -c.steer * 4;
}
function updateCamera(dt) {
  const I = quakeIntensity(S.time, S.limitAt);
  if (!started) { // slow aerial establishing move
    titleT += dt;
    const a = titleT * 0.012;
    _v.set(-150 + Math.sin(a) * 60, 72 + Math.sin(a * 0.7) * 8, 760 - titleT * 2.0);
    _w.set(70, 70, -60);
    camera.position.copy(plG.localToWorld(_v)); camera.lookAt(plG.localToWorld(_w)); camera.fov = 52; camera.updateProjectionMatrix();
    hero.visible = true; cockpit.visible = false; return;
  }
  hero.visible = camMode !== 'driver'; cockpit.visible = camMode === 'driver';
  if (camMode === 'drone') {
    _v.set(9, 16, 26); carNode.localToWorld(_v); _w.set(-2, 0, -45); carNode.localToWorld(_w);
    if (!chase.init) { chase.pos.copy(_v); chase.init = true; }
    chase.pos.lerp(_v, 1 - Math.exp(-dt * 3)); camera.position.copy(chase.pos); camera.lookAt(_w); camera.fov = 55;
  } else if (camMode === 'chase') {
    const spd = Math.max(0, S.car.vx);
    _v.set(0, 2.9 + spd * 0.02, 8.2 + spd * 0.06); carNode.localToWorld(_v);
    _w.set(0, 1.3, -9); carNode.localToWorld(_w);
    if (!chase.init) { chase.pos.copy(_v); chase.look.copy(_w); chase.init = true; }
    const k = 1 - Math.exp(-dt * 5.5), kl = 1 - Math.exp(-dt * 9);
    chase.pos.lerp(_v, k); chase.look.lerp(_w, kl);
    camera.position.copy(chase.pos); camera.lookAt(chase.look); camera.fov = 62 + Math.min(10, spd * 0.25);
  } else {
    const p = camMode === 'hood' ? [0, 1.62, -0.55] : [-0.4, 1.42, 0.06];
    _v.set(...p); carNode.localToWorld(_v); camera.position.copy(_v);
    _w.set(p[0], p[1] - 0.05, p[2] - 20); carNode.localToWorld(_w); camera.lookAt(_w);
    camera.fov = camMode === 'hood' ? 66 : 70;
  }
  // quake shake + impact kick
  const sh = I * 0.5 + shakeKick; const t = S.time;
  camera.rotation.x += sh * 0.006 * Math.sin(t * 23.1) ; camera.rotation.z += sh * 0.008 * Math.sin(t * 17.3 + 1.1); camera.rotation.y += sh * 0.004 * Math.sin(t * 19.7 + 2);
  camera.updateProjectionMatrix();
}

// ---------------------------------------------------------------- per-frame render state
function syncWorld(dt) {
  const time = S.time, I = quakeIntensity(time, S.limitAt);
  deckUniforms.uDTime.value = time; deckUniforms.uQuake.value = I; deckUniforms.uStep.value = jointStep(PL.tower + 1, time);
  S.gaps.forEach((g, i) => { deckUniforms.uGapRect.value[i].set(g.s0, g.s1, g.t0, g.t1); deckUniforms.uGapOpen.value[i] = g.open < 0 ? -1 : time - g.open; });
  shakeUniforms.uDTime.value = time; shakeUniforms.uQuake.value = I;
  water.uniforms.uTime.value = performance.now() / 1000; water.uniforms.uQuake.value = I;
  lampFail.value = Math.min(0.35, Math.max(0, (time - T_QUAKE) * 0.03));
  city.userData.glow.uFlick.value = Math.min(1, I); city.userData.glow.uTime.value = performance.now() / 1000;
  // traffic
  traffic.begin();
  for (const a of S.ai) {
    if (a.fell) continue;
    deckDisp(a.s, a.t, time, I, _d);
    const y = surfaceY(S, a.s, a.t);
    const h = a.dir > 0 ? a.psi : Math.PI + a.psi;
    const blink = (a.hazard || a.crashed || (S.phase !== 'intro' && a.mode !== 'drive')) && (time * 1.5 + a.id * 0.37) % 1 < 0.5 ? 1 : 0;
    traffic.push(a.type, a.t + _d.dl, y, -a.s, h, 0, 0, a.paint, [1, a.brake > 0.1 ? 1 : 0, blink, a.crashed ? 0.6 : 0]);
  }
  traffic.end();
  placeCar();
  // freight train crossing the Pont de Québec, brakes to a stop when the shaking starts
  const tr = qbG.userData.train;
  if (tr) { tr.userData.s = (tr.userData.s ?? -620) ; tr.userData.v = time < T_QUAKE ? 11 : Math.max(0, (tr.userData.v ?? 11) - dt * 1.4); tr.userData.s += tr.userData.v * dt; if (tr.userData.s > 900) tr.userData.s = -900; tr.position.z = -tr.userData.s; }
  // sun shadow box follows the car
  carNode.getWorldPosition(_v);
  sun.target.position.copy(_v); sun.position.copy(_v).addScaledVector(SUN_DIR, 1800); sun.target.updateMatrixWorld();
  plG.worldToLocal(camLocal.value.copy(camera.position));
  // post
  flash = Math.max(0, flash - dt * 1.5); shakeKick = Math.max(0, shakeKick - dt * 2.5);
  const G = post.grade.uniforms; G.uShake.value = I * 0.6 + shakeKick; G.uFlash.value = flash * 0.15; G.uTime.value = time; G.uRed.value = Math.min(1, S.car.damage / 100) * 0.6;
  post.grain.uniforms.uTime.value = performance.now() / 1000;
  fx.update(dt, time); fx.updateSnow(camera, dt, [1.5, 0.6]);
}
function updateHUD() {
  const c = S.car;
  $('kmh').textContent = Math.round(Math.abs(c.vx) * 3.6);
  $('dist').textContent = Math.max(0, Math.round(WIN_S - c.s)) + ' m';
  $('timer').textContent = S.phase === 'control' ? Math.max(0, S.limitAt - S.time).toFixed(0) + ' s' : '—';
  $('dmg').style.width = Math.min(100, c.damage) + '%';
  refreshMsg();
}
function onResize() {
  const px = post.resize(); water.setSize(px.w, px.h);
  const f = px.h / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
  fx.setPx(f); city.userData.glow.uPx.value = f;
}
addEventListener('resize', () => { if (water) onResize(); });

// ---------------------------------------------------------------- loop
let last = performance.now(), acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (!S || !city) { last = now; return; }
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (started && !frozen) {
    acc += dt; let n = 0;
    while (acc >= DT && n < 24) { stepSim(S, readInput()); handleEvents(true); acc -= DT; n++; }
    if (n >= 24) acc = 0;
  }
  syncWorld(frozen ? 0 : dt);
  updateCamera(dt);
  if (started) {
    updateHUD();
    const c = S.car, I = quakeIntensity(S.time, S.limitAt);
    audio.update({ speed: c.vx, throttle: S.autopilot ? 0.3 : readInput().throttle, inside: camMode !== 'chase', air: c.air, slip: Math.min(1.5, Math.abs(c.vy) * 0.4 + (readInput().hand ? 0.6 : 0) * Math.min(1, c.vx / 5)), quake: I, control: S.phase === 'control' });
  }
  water.render(scene, camera);
  post.composer.render();
  if (post.adapt(dt, now / 1000)) onResize();
}

// debug / QA surface
window.GAME = {
  get S() { return S; }, renderer, camera, scene,
  stats: () => ({ tier, cam: camMode, phase: S.phase, time: +S.time.toFixed(2), s: +S.car.s.toFixed(1), kmh: Math.round(S.car.vx * 3.6), damage: S.car.damage, calls: renderer.info.render.calls, tris: renderer.info.render.triangles, px: post.pixel, scale: post.scale }),
  start: startGame, reset, setCam: (m) => { camMode = m; chase.init = false; }, freeze: (v = true) => { frozen = v; }, lang: (l) => { lang = l; applyLang(); },
  hideUI: (v = true) => { for (const id of ['hud', 'title', 'end']) $(id).style.visibility = v ? 'hidden' : ''; },
  skipTo: (t, mode = 'win') => { const b0 = bot; bot = createBot(mode); while (S.time < t && !['won', 'lost'].includes(S.phase)) { stepSim(S, readInput()); handleEvents(false); } bot = b0; chase.init = false; },
};

applyLang();
$('b-play').disabled = true;
load().then(() => {
  $('loading').textContent = T().ready; $('b-play').disabled = false; window.GAME.ready = true;
  if (qs.get('autostart')) startGame();
}).catch((e) => { console.error(e); $('loading').textContent = 'Erreur : ' + e.message; window.GAME.error = String(e); });
requestAnimationFrame(frame);
