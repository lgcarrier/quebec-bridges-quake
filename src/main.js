import { REGIONS, narrowRoad, twoWay, deckIndicators } from './sim/regions.js';
import { showCrossing, initViews } from './crossingMenu.js';
import { snowfall } from './render/winterAir.js';
import { buildRegionalRoad, regionCamera, bankCamera, disposeLevel } from './render/regionScene.js';
import grids from 'virtual:starting-grids';
import { createMenu } from './menu.js';
import { Windshield } from './render/glass.js';
import { fallCamera, trainCamera, rearCamera, adjacentCamera, trackedCar } from './render/cameraEvents.js';
import { bridgeEvent, soundTrain } from './render/incident.js';
import { buildPeople } from './render/people.js';
import { buildCockpit } from './render/cockpit.js';
// Les Ponts: entry point. Loads the baked world, builds the scene, runs the 120 Hz sim and the UI.
import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { roadWarning } from './sim/failure.js';
import { cloneSim, createSim, stepSim, surfaceY, quakeIntensity } from './sim/sim.js';
import { createBot, botInput } from './sim/bot.js';
import { DT, T_QUAKE, T_HANDOFF, QB_ROAD, PL, roadDisp, jointStep } from './sim/constants.js';
import { setupGPUFog, patchFog, makeSky, rotateEquirect, fitSunShadow, followSun, FOG } from './render/atmosphere.js';
import { Heightfield, buildTerrain, inflate } from './render/terrain.js';
import { cutChaudiere } from './render/chaudiere.js';
import { buildShoreSigns } from './render/shoreSigns.js';
import { buildPylons } from './render/pylons.js';
import { buildApproaches } from './render/approaches.js';
import { buildCity } from './render/city.js';
import { buildPL, buildRoad, cableY } from './render/pl.js';
import { buildQB, shakeUniforms } from './render/qb.js';
import { Water } from './render/water.js';
import { FX } from './render/fx.js';
import { VehicleSet, vehicleMaterial, buildHero } from './render/vehicles.js';
import { deckUniforms, qbUniforms, syncRoad } from './render/deckShader.js';
import { bridgeFrame, setWorld } from './render/frame.js';
import { createWebGL, configureRenderer, Post } from './render/post.js';
import { gpu, openRenderer } from './render/backend.js';
import { graphics, graphicsFailure, showRenderer } from './graphics.js';
import { Audio } from './audio.js';
import { Radio } from './radio.js';
import { createRadioWheel } from './radioWheel.js';
import { STR } from './i18n.js';
import { preference, remember } from './preferences.js';
import { progress, stage, revealMenu, showLoadError, loadingArt } from './loading.js';

const qs = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
let route=REGIONS[qs.get('bridge')]?.id ?? (qs.get('bridge')==='qb' ? 'qb' : 'pl');
let region=REGIONS[route], changing=false;
const cameraName = key => region && key==='train' ? 'Panorama' : T().cam[key];
let lang = (qs.get('lang') || preference('ponts.lang')) === 'en' ? 'en' : 'fr';
let introSeen = preference('ponts.introSeen') === '1';
const audio = new Audio();
const radio = new Radio(audio, route, !introSeen);
const T = () => STR[lang];
const direction = () => !region ? T().lead : lang==='fr'
  ? 'Rejoins '+region.to+' avant que le pont s’effondre.'
  : 'Reach '+region.to+' before the bridge collapses.';
function updateStartOptions() {
  document.body.classList.toggle('opening', !introSeen);
  $('b-intro').hidden = !introSeen;
  $('b-play').textContent = introSeen ? T().direct : T().play;
  const { name, fm } = radio.stations[0];
  const station = name + ' ' + (lang === 'fr' ? fm.replace('.', ',') : fm) + ' FM';
  $('broadcast').querySelector('span').textContent = station;
  $('start-hint').textContent = introSeen ? direction() : T().listen(station);
}
function translatePage() {
  document.documentElement.lang = lang;
  updateStartOptions();
  document.querySelectorAll('[data-i]').forEach((el) => { const v = T()[el.dataset.i]; if (typeof v === 'string') el.textContent = v; });
  $('b-lang').textContent = T().lang; $('b-lang2').textContent = lang === 'fr' ? 'EN' : 'FR';
  document.title = lang === 'fr' ? 'Les Ponts — séisme fictif' : 'The Bridges — a fictional earthquake';
  if ($('route-jc')) showCrossing(route,lang);
  if(region) {
    const place=document.querySelector('[data-i=place]');
    if(place) place.textContent=region.from+(lang==='fr'?' · 16 h 17':' · 4:17 PM');
    document.querySelector('[data-i=cameraHint]').textContent=lang==='fr'?'Glisse vers le haut pour voir les pédales. Touche la caméra pour changer de vue.':'Drag up to see the pedals. Tap the camera to change views.';
    document.querySelector('[data-i=dist]').textContent=region.to;
  }
}
function applyLang() {
  translatePage();
  showRenderer(T());
  if (preference('ponts.radioSubs') === null) subs.checked = lang === 'en';
  $('camname').textContent = cameraName(camMode);
  wheel.update();
}
function toggleLang() { lang = lang === 'fr' ? 'en' : 'fr'; remember('ponts.lang', lang); applyLang(); refreshMsg(); }

translatePage();
progress(4);

// ---------------------------------------------------------------- renderer + scene
function onRendererFailure(error) {
  const inRun = graphics.ready && started;
  graphicsFailure(error, inRun);
  if (inRun) {
    clearTimeout(finishTimer);
    wheel.close();
    syncPlayback();
  }
}
const renderer = await openRenderer($('c'), graphics, createWebGL, onRendererFailure)
  .catch(error => { graphicsFailure(error); throw error; });
const canvas = renderer.domElement;
configureRenderer(renderer);
const tier = [1,2,3].includes(+qs.get('q')) ? +qs.get('q') : (matchMedia('(pointer: coarse)').matches ? 1 : 2);
renderer.info.autoReset = false;
const scene = new THREE.Scene();
let level, approaches, updateRegion, updateSnow;
const tex = {};
if (gpu) setupGPUFog(scene);
else {
  patchFog();
  scene.fog = new THREE.Fog(FOG.color, 1, 1e6);
}
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.055, 90000);
const post = new Post(renderer, scene, camera, tier, qs.has('taa') ? qs.get('taa')==='1' : tier>1);
if (qs.get('shadows') === 'off') renderer.shadowMap.enabled = false;

const CAMS = ['driver', 'hood', 'chase', 'drone', 'train'];
let camMode = CAMS.includes(qs.get('camera')) ? qs.get('camera') : 'driver';
let S = null, people, world, hf, plG, qbG, water, fx, traffic, hero, cockpit, carNode, city, sun, lampFail, camLocal;
let started = false, frozen = false, ended = false, botDrive = qs.get('bot') || null, bot = null;

const roads = {}, effects = {}, runs = {};
const otherTransform = new THREE.Matrix4();
let activeKeys, states;
let glass, fleet, peer, peerDriver, paused=false, viewBeforeTrain='driver';
const qbLocal={ value:new THREE.Vector3() };
const menu=createMenu({ route, select:selectRoute, pause, resume, home, retry, sound:toggleMute, lang:toggleLang,
  changeIndicators(value){ if(S) S.indicators=value; }
});

const wheel = createRadioWheel({
  getStations: () => radio.stations, getState: () => radio.display(lang),
  canOpen: () => introSeen && started && !paused && !ended && !graphics.errors.length,
  onSelect: id => radio.select(id),
  onOpenChange(open) {
    if (open) {
      if (look.id !== null && canvas.hasPointerCapture(look.id)) canvas.releasePointerCapture(look.id);
      centerView();
    }
    syncPlayback();
  },
});
const volumeSlider = $('radio-volume'), subs = $('radio-subs');
volumeSlider.value = Math.round(100 * radio.volume);
$('radio-value').value = volumeSlider.value + ' %';
volumeSlider.oninput = () => {
  radio.setVolume(volumeSlider.valueAsNumber / 100);
  $('radio-value').value = volumeSlider.value + ' %';
  wheel.update();
};
subs.checked = preference('ponts.radioSubs') === 'on';
subs.onchange = () => remember('ponts.radioSubs', subs.checked ? 'on' : 'off');

// Suspending Web Audio alone would leave the media clock running.
function syncPlayback() {
  last = performance.now();
  const active = started && !paused && !document.hidden && !wheel.open && !graphics.errors.length;
  if (active) audio.ctx?.resume();
  else audio.ctx?.suspend();
  if (active && !ended && !frozen) radio.play(S);
  else radio.pause();
}

function updateRadio() {
  if (!ended && !frozen) radio.sync(S);
  wheel.update();
  const silentOpening = !introSeen && (radio.status !== 'playing' || audio.muted || !radio.volume);
  const el = $('radio-subtitle');
  const text = (subs.checked || silentOpening) && !ended ? radio.caption(S, lang) : '';
  if (el.textContent !== text) el.textContent = text;
}

async function loadTex(name, srgb) {
  const t = await new THREE.TextureLoader().loadAsync('assets/' + name + '.jpg');
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = gpu ? renderer.getMaxAnisotropy() : renderer.capabilities.getMaxAnisotropy();
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

async function load() {
  progress(10);
  world = await (await fetch('data/world.json')).json(); setWorld(world);
  const skyInfo = await (await fetch('assets/sky.json')).json();
  const mats = ['asphalt_02', 'concrete_wall_008', 'rock_face', 'rustic_stone_wall', 'rusty_painted_metal', 'snow_02'];
  const jobs = [];
  for (const m of mats) for (const k of ['diff', 'nor', 'rough']) jobs.push(loadTex(m + '_' + k, k === 'diff').then((t) => { tex[m + '_' + k] = t; }));
  const assets = [
    new THREE.TextureLoader().loadAsync('assets/sky_bg.jpg'),
    new HDRLoader().loadAsync('assets/sky_env_1k.hdr'),
    ...jobs,
  ];
  let complete = 0;
  const [skyBg, env] = await Promise.all(assets.map(async job => {
    const asset = await job;
    progress(10 + 35 * ++complete / assets.length);
    return asset;
  }));


  // sky + image-based light, both rotated so the HDRI sun matches SUN_DIR
  skyBg.colorSpace = THREE.NoColorSpace; skyBg.wrapS = THREE.RepeatWrapping; skyBg.minFilter = THREE.LinearFilter; skyBg.generateMipmaps = false;
  const sky = makeSky(skyBg, skyInfo); scene.add(sky);
  rotateEquirect(env, skyInfo.sunU); env.mapping = THREE.EquirectangularReflectionMapping;
  const Generator = gpu ? gpu.PMREMGenerator : THREE.PMREMGenerator;
  const pm = new Generator(renderer);
  const envRT = pm.fromEquirectangular(env);
  pm.dispose();
  scene.environment = envRT.texture; scene.environmentIntensity = 0.49; env.dispose();

  // low winter sun with a shadow box that follows the car
  sun = new THREE.DirectionalLight(new THREE.Color(1.0, 0.57, 0.285), 7.45);
  sun.castShadow = true; const sz = post.T.shadow;
  sun.shadow.mapSize.set(sz, sz);
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(0xe6eeff, 0xd8c8b9, 0.51); scene.add(hemi);

  water = new Water(renderer, { scale: post.T.reflect }); scene.add(water.mesh);
  lampFail = { value: 0 }; camLocal = { value: new THREE.Vector3() };
  updateSnow=snowfall(scene);
  await stage(54);
  await buildLevel();
  await stage(66);

  const vmat = vehicleMaterial(envRT.texture);
  const counts = { suv: 1 };
  // Keep one reusable fleet sized for the largest simultaneous set.
  for (const ids of [['pl','qb'],...Object.keys(REGIONS).map(id=>[id])]) {
    const needed={suv:1};
    for(const id of ids) for(const a of grids[id].ai) needed[a.type]=(needed[a.type]||0)+1;
    for(const [type,n] of Object.entries(needed)) counts[type]=Math.max(counts[type]||0,n);
  }
  fleet = new THREE.Group();
  traffic = new VehicleSet(fleet, counts, vmat);
  carNode = new THREE.Object3D();
  hero = buildHero(vmat); hero.receiveShadow = true; hero.userData.uni.uPaint.value.setRGB(0.32, 0.03, 0.035); carNode.add(hero);
  cockpit = await buildCockpit(tier); carNode.add(cockpit);
  progress(75);
  glass=new Windshield(cockpit);
  fleet.traverse(o=>o.layers.enable(1));
  for (const obj of [sky, sun, hemi]) obj.traverse(o => o.layers.enable(1));
  await stage(88);
  reset();
  onResize();
  // Warm the actual HDR render target and wait for submitted work before play.
  if (gpu) {
    draw(performance.now());
    warmDriverView();
    await renderer.backend.device.queue.onSubmittedWorkDone();
  } else {
    renderer.compile(scene, camera);
    draw(performance.now());
    post.pair?.reset();
  }
  if (!introSeen) {
    progress(96);
    await radio.waitForSignal();
  }
}

// Ship the original pair as one scene. Regional scenes share the car,
// lighting, river, textures and renderer but allocate only one crossing.
async function buildQuebec() {
  const [terrBuf,landmap]=await Promise.all([inflate('data/terrain.bin'),
    new THREE.TextureLoader().loadAsync('data/landmap.png')]);
  hf = new Heightfield(terrBuf, world);
  const inRiver = cutChaudiere(hf);
  const onRoad = buildApproaches(approaches, hf, world, tex);
  buildPylons(approaches, hf);
  const terr = buildTerrain(hf, tex, landmap, world); level.add(terr.group);

  plG = bridgeFrame(world.pl.c, world.pl.u); plG.add(buildPL(tex, { lampFail, camLocal })); level.add(plG);
  qbG = bridgeFrame(world.qb.c, world.qb.u); qbG.add(buildQB(tex, {lampFail})); level.add(qbG);
  buildShoreSigns(plG, qbG);
  roads.pl=plG;
  roads.qb=new THREE.Group();
  roads.qb.position.x=QB_ROAD.offset;
  qbG.add(roads.qb);
  buildRoad(roads.qb,tex,{lampFail,camLocal:qbLocal},true);
  qbG.updateMatrixWorld(true);

  people = await buildPeople(plG,tier);
  city = await buildCity(hf, world, tier, (x,y) => onRoad(x,y) || inRiver(x,y), terr.sunVis, landmap);
  level.add(city);
}

async function buildLevel() {
  activeKeys=region ? [route] : ['pl','qb'];
  level=new THREE.Group();
  approaches=new THREE.Group();
  level.add(approaches);
  if(region) {
    const deck=roads[route]=new THREE.Group();
    deck.name=region.name;
    level.add(deck);
    updateRegion=await buildRegionalRoad(deck,approaches,tex,region,tier,{lampFail,camLocal});
  } else await buildQuebec();
  for(const key of activeKeys) {
    effects[key]=new FX(roads[key],scene,{route:key,cableY,surface:(s,t)=>surfaceY(runs[key],s,t)});
  }
  for(const obj of region ? [roads[route]] : [plG,qbG]) obj.traverse(o=>o.layers.enable(1));
  scene.add(level);
  level.updateMatrixWorld(true);
}

async function selectRoute(value) {
  if (started || changing || route===value) return;
  const rebuild=!!region || !!REGIONS[value];
  route=value; region=REGIONS[value];
  radio.setRoute(route);
  wheel.update();
  const url=new URL(location.href);
  url.searchParams.set('bridge',route);
  history.replaceState(history.state,'',url);
  translatePage();
  if(!rebuild){reset(); return;}
  changing=true;
  const title=$('title');
  title.style.setProperty('--crossing','url("'+loadingArt(route)+'")');
  title.setAttribute('aria-busy','true');
  title.inert=true;
  $('b-intro').disabled=$('b-play').disabled=true;
  $('b-play').textContent=T().loading;
  try {
    await new Promise(resolve=>setTimeout(resolve,30));
    carNode.removeFromParent(); fleet.removeFromParent();
    disposeLevel(level,tex);
    for (const key of activeKeys) {delete roads[key];delete effects[key];delete runs[key];}
    city=hf=people=plG=qbG=updateRegion=null;
    await buildLevel();
    titleT=0;
    reset();
    onResize();
    changing=false;
    draw(performance.now());
    if(gpu) await renderer.backend.device.queue.onSubmittedWorkDone();
    updateStartOptions();
    title.inert=false;
    title.removeAttribute('aria-busy');
    $('b-intro').disabled=$('b-play').disabled=false;
    $('route-'+route).focus({preventScroll:true});
  } catch(error) {
    onRendererFailure(error);
  }
}

// Compile driver-only materials on the real HDR target, including the first
// glass fracture. The title image stays on screen and neither simulation ticks.
function warmDriverView() {
  const target = renderer.getRenderTarget();
  const eye = camera.clone();
  carNode.localToWorld(eye.position.set(-.38,1.4,.15));
  carNode.getWorldQuaternion(eye.quaternion);
  const mark = glass.decal(0).mesh;
  // Include the normally hidden water and train particles. The first
  // splash otherwise creates new HDR and mirror pipelines mid-crossing.
  const hidden = [];
  scene.traverse(o => {
    if (!o.userData.warmPlume) return;
    for (const node of [o, o.parent]) {
      if (!node.visible) { hidden.push(node); node.visible = true; }
    }
  });
  cockpit.visible = true;
  hero.visible = false;
  try {
    renderer.setRenderTarget(post.scenePass.renderTarget);
    renderer.render(scene, eye);
    cockpit.userData.reflect(renderer, scene, carNode, -2, sun.shadow);
  } finally {
    // Warming the cockpit overwrote the frame saved for the title view.
    post.pair?.reset();
    renderer.setRenderTarget(target);
    for (const node of hidden) node.visible = false;
    mark.visible = false;
    cockpit.visible = false;
    hero.visible = true;
  }
}

// ---------------------------------------------------------------- game state
let finishTimer, laneCells=[];
let msgKey = 'm_intro', subKey = 's_intro', msgUntil = 0, flash = 0, shakeKick = 0, lastAfter = 0;
function reset(direct=false) {
  // Every entry point (including keyboard and pause retries) uses this gate.
  direct = direct && introSeen;
  if (introSeen) radio.restorePreset();
  fitSunShadow(sun.shadow, started);
  centerView(); clearInputs();
  $('hud').classList.remove('minimal'); clearTimeout(finishTimer);
  lastAfter=0; flash=shakeKick=acc=0; chase.init=false; ended=false;
  water.uniforms.uRipple.value.z=-100;
  traffic.reset();
  post.pair?.reset();
  $('end').classList.add('hidden');
  if(!region) {
    const {hangers,hangerIndex}=plG.children[0].userData;
    for (const h of hangerIndex) hangers.setMatrixAt(h.i,h.m);
    hangers.instanceMatrix.needsUpdate=true;
  }
  for(const key of activeKeys) {
    const state=runs[key]=direct ? cloneSim(grids[key]) : createSim({route:key});
    const f=effects[key]; f.reset();
    for (const g of state.gaps) if (g.open>=0) f.edges.open(g);
    for (const c of state.cables) if (c.open>=0) {
      f.ropes.push({c,t0:c.open}); hideHanger(c);
    }
  }
  S=runs[route]; S.indicators=menu.indicators;
  for (const cell of laneCells) cell.remove();
  laneCells=deckIndicators[route].map(({glyph})=>{
    const cell=document.createElement('i');
    cell.classList.toggle('opposing',glyph==='↓');
    $('lip').before(cell);
    return cell;
  });
  peer=region ? null : runs[route==='qb'?'pl':'qb']; peerDriver=createBot('keys');
  states=peer ? [S,peer] : [S];
  fx=effects[route];
  bot=botDrive?createBot(botDrive):null;
  roads[route].add(carNode,fleet);
  if(peer) otherTransform.copy(roads[route].matrixWorld).invert().multiply(roads[peer.route].matrixWorld);
  if(direct) setMsg('m_hand',twoWay(route)?'s_hand_qb':'s_hand',2.25);
  else setMsg('m_intro',route==='qb'?'s_intro_qb':'s_intro',6);
  syncPlayback();
}
function retry() {
  if (paused) { paused = false; menu.setPaused(false); }
  if(camMode==='train') changeView(viewBeforeTrain);
  reset(true);
  if (introSeen) audio.alert();
}
function pause() {
  if (!started || paused || ended) return;
  paused=true; clearInputs(); menu.setPaused(true);
  syncPlayback();
}
function resume() {
  if(!paused) return;
  paused=false; clearInputs(); menu.setPaused(false);
  syncPlayback();
}
function home() {
  started=false; resume();
  changeView('driver'); reset();
  $('title').classList.remove('hidden'); $('hud').classList.add('hidden');
  titleT=0;
  $('route-'+route).focus({preventScroll:true});
}
function setMsg(m, s, dur = 4) { msgKey = m; subKey = s; msgUntil = (S ? S.time : 0) + dur; refreshMsg(); }
function refreshMsg() {
  const show = S && S.time < msgUntil;
  $('msg').textContent = show && msgKey ? T()[msgKey] : '';
  let sub = subKey==='lead' ? direction() : T()[subKey];
  if(region && msgKey==='m_intro') sub=(lang==='fr'?region.name:region.english)+' · '+region.to+' · −14 °C';
  $('sub').textContent = show && subKey ? sub : '';
  if (introSeen && S && S.autopilot && started && !show) $('sub').textContent = document.body.classList.contains('touch') ? T().skipTouch : T().skip;
}
function hideHanger(c) {
  const g = plG.children[0].userData; const z = new THREE.Matrix4().makeScale(0, 0, 0);
  for (const h of g.hangerIndex) if (Math.abs(h.s - c.s) < 1 && Math.sign(h.side) === Math.sign(c.side)) g.hangers.setMatrixAt(h.i, z);
  g.hangers.instanceMatrix.needsUpdate = true;
}
function tick(live) {
  stepSim(S,readInput());
  if(peer) stepSim(peer,botInput(peerDriver,peer));
  for (const state of states) {
    const f=effects[state.route];
    for(const event of state.events) {
      if(state===peer) {
        if(event.type==='gap') f.gapOpen(state.gaps[event.id],state.time);
        if(event.type==='cable') {
          f.cableSnap(state.cables[event.id],state.time);
          hideHanger(state.cables[event.id]);
        }
      }
      if(event.type==='ground') {
        f.dustPuff(event.s,event.t,event.y,38,2.7);
        if(event.player && state===S && live) audio.crash(.9);
      }
      if(event.type==='slab' || event.type==='lip' || event.type==='splash') {
        bridgeEvent(state,event,f,roads[state.route],water);
        const d=Math.abs(S.car.s-event.s);
        if (live && keys.KeyV && state===peer && event.type==='splash') {
          const watching = trackedCar(peer);
          const distance = Math.hypot(16, (watching?.s ?? peer.car.s)-event.s);
          if (distance < 95) audio.splash(distance,0);
        }
        if(state===S && live && !keys.KeyV && d<95) {
          if(event.type==='splash') audio.splash(d,(event.t-S.car.t)*.08);
          else if(event.type==='lip') audio.thud(.5/(1+d/18),0,80);
          else audio.breakDeck(d*2.1,0);
        }
      }
    }
  }
  if(peer) soundTrain(S,qbG,water,audio,camMode==='train',live);
  handleEvents(live);
}
function handleEvents(live) {
  for (const e of S.events) {
    if (e.type === 'quake') { setMsg('m_quake', 's_quake', 5); if (live) { audio.quakeHit(); flash = 0.25; } }
    else if (e.type === 'handoff') {
      if (!introSeen && started && live) {
        introSeen = true;
        remember('ponts.introSeen', '1');
        updateStartOptions();
        setMsg('m_hand', 'lead', 4);
      } else setMsg('m_hand', twoWay(route)?'s_hand_qb':'s_hand', 2.25);
      if (live) audio.alert();
    }
    else if (e.type === 'crack') {
      fx.cracks(S.gaps[e.id]);
      if (live && Math.abs(e.s - S.car.s) < 165) audio.groan(.22, (e.t - S.car.t) * .1);
    }
    else if (e.type === 'skid' && Math.abs(e.s - S.car.s) < 160) {
      fx.dustPuff(e.s, e.t, surfaceY(S,e.s,e.t) - .35, 6, .8);
    }
    else if (e.type === 'bump' && Math.abs(e.s - S.car.s) < 65) {
      fx.sparkBurst(e.s,e.t,surfaceY(S,e.s,e.t) + .15,12,3);
      if (live) audio.thud(.23 * e.k, 0, 95);
    }
    else if (e.type === 'gap') { const g = S.gaps[e.id]; fx.gapOpen(g, S.time); if (live) { const d = Math.abs(g.s0 - S.car.s); audio.breakDeck(d, THREE.MathUtils.clamp((e.t-S.car.t)/10,-1,1)); } }
    else if (e.type === 'cable') { const c = S.cables[e.id]; fx.cableSnap(c, S.time); hideHanger(c); if (live) audio.snap(Math.abs(c.s - S.car.s), c.side * 0.6); }
    else if (e.type === 'hit') {
      traffic.impact(e, S);
      if (live) { audio.crash(Math.min(1, e.amt / 20)); shakeKick = Math.min(1, e.amt / 15); }
      fx.sparkBurst(e.s ?? S.car.s, e.t ?? S.car.t, S.car.y + 0.6, 30, 5);
    }
    else if (e.type === 'horn') { if (live && Math.abs(e.s-S.car.s) < 85) audio.horn(Math.abs(e.s - S.car.s), (e.t-S.car.t)*.12); }
    else if (e.type === 'land') { if (live) audio.thud(0.5 * e.k + 0.2, 0, 60); }
    else if(e.type==='glass') {
      shakeKick=Math.max(shakeKick,e.strength*.54);
      if(live) audio.glass(e.strength,e.u);
    }
    else if(e.type==='rear') setMsg('m_rear','s_rear',2.5);
    else if(e.type==='fall' && e.player) {
      setMsg(e.gap<0?'m_collapse':'m_fall',null,2.3);
      if(live) audio.breakDeck(0,0);
    }
    else if (e.type === 'win' || e.type === 'lose') { finish(e.type === 'win'); if (live) audio.chime(e.type === 'win'); }
  }
  const I = quakeIntensity(S.time, S.limitAt);
  if (S.phase === 'control' && !S.rear.alerted && I > 0.5 && S.time - lastAfter > 15 && S.time > T_HANDOFF + 10) { lastAfter = S.time; setMsg('m_after', 's_after', 3); if (live) audio.quakeHit(); }
}
function finish(win) {
  if (ended) return; ended = true;
  radio.pause();
  finishTimer = setTimeout(() => {
    $('end-title').textContent = win ? T().win : T().lose;
    $('end-text').textContent = win ? T().win_t(S.stats,region?.to) : T()['lose_' + S.reason];
    $('end').classList.remove('hidden');
  }, S.car.fall ? 370 : 1600);
}

// ---------------------------------------------------------------- input
const keys = {};
const touch = { left: false, right: false, gas: false, brake: false, hand: false };
addEventListener('keydown', (e) => {
  if (graphics.errors.length) return;
  if (e.code==='Escape' && started && !ended) {
    e.preventDefault(); if (!e.repeat) paused?resume():pause(); return;
  }
  if (paused) return;
  if (!started) {
    if (e.code==='Enter' && !e.repeat && !e.target.matches?.('button, select, summary') && !$('b-play').disabled) {
      e.preventDefault(); startGame();
    }
    return;
  }
  if (e.repeat) { if(e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault(); return; }
  keys[e.code] = true;
  if (e.code === 'KeyC') cycleCam();
  if (e.code === 'KeyR' && started) e.shiftKey ? reset() : retry();
  if (e.code === 'KeyH' && started) $('hud').classList.toggle('minimal');
  if (e.code === 'KeyM') toggleMute();
  if (e.code === 'Space' && S && S.autopilot && started) { skipIntro(); keys.Space = false; }
  if (e.code==='KeyT') changeView(camMode==='train'?viewBeforeTrain:'train');
  if (e.code==='KeyB') $('camname').textContent=T().cam.rear;
  if (e.code==='KeyV') $('camname').textContent=region ? $('area-side').textContent : T().cam.other;
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
});
addEventListener('keyup', (e) => {
  keys[e.code] = false;
  if (e.code==='KeyB'||e.code==='KeyV') $('camname').textContent=cameraName(camMode);
});
addEventListener('blur', clearInputs);
function clearInputs() {
  for (const k in keys) keys[k] = false;
  for (const k in touch) touch[k] = false;
  document.querySelectorAll('#touch .on').forEach(b=>b.classList.remove('on'));
  centerView(); $('camname').textContent=cameraName(camMode);
}
document.addEventListener('visibilitychange', syncPlayback);
function readInput() {
  if (bot) return botInput(bot, S);
  const L = keys.ArrowLeft || keys.KeyA || touch.left, R = keys.ArrowRight || keys.KeyD || touch.right;
  return { steer: (R ? 1 : 0) - (L ? 1 : 0), throttle: keys.ArrowUp || keys.KeyW || touch.gas ? 1 : 0, brake: keys.ArrowDown || keys.KeyS || touch.brake ? 1 : 0, hand: !!keys.Space || touch.hand };
}
document.querySelectorAll('#touch button').forEach((b) => {
  const k = b.dataset.k;
  const on = (v) => (e) => {
    e.preventDefault();
    if (k === 'hand' && v && started && S.autopilot) { skipIntro(); return; }
    touch[k] = v; b.classList.toggle('on', v);
  };
  b.addEventListener('pointerdown', on(true)); b.addEventListener('pointerup', on(false)); b.addEventListener('pointercancel', on(false)); b.addEventListener('pointerleave', on(false));
});
if (matchMedia('(pointer: coarse)').matches || qs.get('touch')) document.body.classList.add('touch');
// Hold and drag to check the mirrors, the side of the road, or the bodywork.
const look={ id:null, yaw:0, pitch:0, glance:0, sx:0, sy:0 };
canvas.addEventListener('pointerdown',e=>{
  if(!started || paused || ended || look.id!==null) return;
  look.id=e.pointerId; look.sx=e.clientX; look.sy=e.clientY;
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove',e=>{
  if(e.pointerId!==look.id) return;
  const limit=camMode==='chase'?Math.PI:1.49;
  look.yaw=THREE.MathUtils.clamp((look.sx-e.clientX)/innerWidth*limit*2.4,-limit,limit);
  const rise=(look.sy-e.clientY)/innerHeight;
  // Keep small mirror checks shallow. A longer upward drag brings the
  // driver's lap and pedals into view, even on a short touch screen.
  look.pitch=camMode==='driver'
    ? THREE.MathUtils.clamp(rise*.76+Math.max(0,rise-.085)*2.55,-.18,1.15)
    : THREE.MathUtils.clamp(rise*.76,-.18,.17);
});
canvas.addEventListener('lostpointercapture',e=>{if(e.pointerId===look.id) look.id=null;});
function centerView(){look.id=null; look.yaw=look.pitch=look.glance=0;}
function changeView(next) {
  centerView();
  if(next==='train' && camMode!=='train') viewBeforeTrain=camMode;
  camMode=next; $('camname').textContent=cameraName(next); chase.init=false;
}
function cycleCam() { changeView(CAMS[(CAMS.indexOf(camMode)+1)%CAMS.length]); }
function toggleMute() { audio.setMuted(!audio.muted); menu.setMuted(audio.muted); }
$('b-cam').onclick = cycleCam; $('b-mute').onclick = toggleMute; $('b-lang').onclick = toggleLang; $('b-lang2').onclick = toggleLang;
$('b-retry').onclick = retry;
$('b-replay').onclick = () => reset();
$('b-play').onclick = () => startGame(false);
$('b-intro').onclick = () => startGame(true);
function startGame(intro = qs.has('intro')) {
  if (!graphics.ready || changing || $('title').inert) return;
  started=true; audio.start(); $('title').classList.add('hidden'); $('hud').classList.remove('hidden');
  reset(!intro);
}
function skipIntro() { if (introSeen) retry(); }

// ---------------------------------------------------------------- cameras
const chase = { origin: new THREE.Vector3(), init: false, pos: new THREE.Vector3(), look: new THREE.Vector3() };
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _origin = new THREE.Vector3();
const eyeLevel = new THREE.Quaternion();
const eyeTilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(-.116,0,0));
const _d = { dy: 0, dl: 0 };
let titleT = 0;
const menuView=initViews();
function placeCar() {
  const c = S.car; const I = quakeIntensity(S.time, S.limitAt); roadDisp(route,c.s,c.t,S.time,I,_d);
  carNode.position.set(c.t + _d.dl, c.y, -c.s);
  carNode.rotation.set(c.pitch || 0, -c.psi, c.roll || 0, 'YXZ');
  carNode.updateMatrixWorld(true);
  hero.userData.uni.uState.value.set(camMode === 'hood' ? 0 : 1, c.brake > 0.1 ? 1 : 0, S.phase !== 'intro' && (S.time * 1.6) % 1 < 0.5 ? 1 : 0, c.damage / 100);
  hero.userData.update(c);
  glass.update(S);
  if (started && camMode === 'driver') cockpit.userData.update(S, lang, radio.display(lang));
}
function updateCamera(dt) {
  if (look.id===null) {
    const release=Math.exp(-dt*8);
    look.yaw*=release; look.pitch*=release;
  }
  const I = quakeIntensity(S.time, S.limitAt);
  if (!started) { // slow aerial establishing move
    titleT += dt;
    hero.visible=true; cockpit.visible=false;
    const view=menuView();
    const a = titleT * 0.012;
    if(view==='departure' || view==='arrival'){
      return bankCamera(camera,roads[route],route,view,titleT,_v,_w);
    }
    _v.set(-150 + Math.sin(a) * 60, 72 + Math.sin(a * 0.7) * 8, 760 - titleT * 2.0);
    _w.set(70, 70, -60);
    if(region) {
      return regionCamera(camera,region,view,S,titleT);
    }
    if(route==='qb') {
      _v.set(-112+Math.sin(a)*32,87+7*Math.sin(a),520+36*Math.cos(a));
      _w.set(-25,49,109);
    } else _v.z=710+50*Math.cos(a);
    camera.position.copy(roads[route].localToWorld(_v)); camera.lookAt(roads[route].localToWorld(_w));
    if(camera.aspect<.74 && view==='title') camera.rotateX(-.20);
    camera.fov=52; camera.updateProjectionMatrix();
    hero.visible = true; cockpit.visible = false; return;
  }
  const falling=S.car.fall && S.time-S.car.fall.time>.41;
  cockpit.visible=camMode==='driver' && !keys.KeyB && !keys.KeyV && !falling;
  hero.visible=!cockpit.visible && (!S.car.fell || S.car.fall.floor>1);
  if(falling) return fallCamera(camera,S,roads[route]);
  if(region && (keys.KeyV || (camMode==='train' && !keys.KeyB)))
    return regionCamera(camera,region,keys.KeyV?'side':'overview',S,S.time);
  if(keys.KeyV) return adjacentCamera(camera,peer,roads[peer.route]);
  if(keys.KeyB) return rearCamera(camera,S,roads[route]);
  if(camMode==='train') return trainCamera(camera,S.time,qbG);
  if (camMode === 'drone') {
    if(narrowRoad(route) && route!=='cf') _v.set(-3,region?5.5:7.2,14); else _v.set(9, 16, 26); carNode.localToWorld(_v); _w.set(-2, 0, -45); carNode.localToWorld(_w);
    if (!chase.init) { chase.pos.copy(_v); chase.init = true; }
    chase.pos.lerp(_v, 1 - Math.exp(-dt * 3)); camera.position.copy(chase.pos); camera.lookAt(_w); camera.fov = 55;
  } else if (camMode === 'chase') {
    const spd = Math.max(0, S.car.vx);
    const orbit = Math.min(1, Math.abs(look.yaw)*2);
    const distance = 8.16 + spd*.052 - orbit*1.9;
    _v.set(Math.sin(look.yaw)*distance, 2.72 + spd * 0.015 + look.pitch*5, Math.cos(look.yaw)*distance); carNode.localToWorld(_v);
    _w.set(0, 1.22, -8 * (1-orbit)); carNode.localToWorld(_w);
    // Smooth camera rotation in the moving car frame. A world-space lag can
    // put an orbiting camera inside the engine compartment at motorway speed.
    const origin=carNode.getWorldPosition(_origin);
    if (!chase.init) { chase.pos.copy(_v); chase.look.copy(_w); chase.init = true; }
    else {
      const delta=chase.origin.sub(origin);
      chase.pos.sub(delta); chase.look.sub(delta);
    }
    chase.origin.copy(origin);
    const k = 1 - Math.exp(-dt * (7.5 + orbit*10)), kl = 1 - Math.exp(-dt * 9);
    chase.pos.lerp(_v, k); chase.look.lerp(_w, kl);
    if (chase.pos.distanceTo(origin)<4.9) chase.pos.copy(_v);
    camera.position.copy(chase.pos); camera.lookAt(chase.look); camera.fov = 55 + Math.min(7, spd * 0.19);
  } else {
    const driver = camMode === 'driver';
    const c = S.car;
    const p = driver ? [-0.38 - (c.ay || 0) * .002, 1.40, .15 + (c.ax || 0) * .0028] : [0, 1.52, -1.35];
    const target=driver && keys.KeyP ? 1.10 : 0;
    look.glance+=THREE.MathUtils.clamp(target-look.glance,-dt*5.8,dt*5.8);
    const pitch=look.glance>0 ? Math.max(look.pitch,look.glance) : look.pitch;
    const down=driver ? THREE.MathUtils.smoothstep(pitch,.28,1.07) : 0;
    _v.set(...p);
    // Dip under the rim and lean slightly away from the descending
    // glove. Blend into car space so the gaze stays centred on the lap.
    if(down) _v.lerp(_origin.set(-.38-.038*Math.tanh(c.steer*6),1.255,.06),down);
    carNode.localToWorld(_v); camera.position.copy(_v);
    _w.set(p[0] + (driver ? .92 : 0), p[1] - (driver ? 2.34 : 1.34), p[2] - 20); carNode.localToWorld(_w); camera.lookAt(_w);
    if(down) {
      carNode.getWorldQuaternion(eyeLevel);
      eyeLevel.multiply(eyeTilt);
      camera.quaternion.slerp(eyeLevel,down);
    }
    camera.rotateY(look.yaw*(1-.92*down));
    camera.rotateX(-pitch+down*.11*Math.max(0,1-camera.aspect));
    camera.rotateZ((c.roll || 0) * .54);
    camera.fov = driver ? THREE.MathUtils.clamp(54 + (1.77 - camera.aspect) * 15, 50, 76) : 63;
    if(down) camera.fov=THREE.MathUtils.lerp(camera.fov,THREE.MathUtils.clamp(77+(1-camera.aspect)*36,77,98),down);
  }
  // quake shake + impact kick
  const sh = I * 0.5 + shakeKick; const t = S.time;
  camera.rotation.x += sh * 0.006 * Math.sin(t * 23.1) ; camera.rotation.z += sh * 0.008 * Math.sin(t * 17.3 + 1.1); camera.rotation.y += sh * 0.004 * Math.sin(t * 19.7 + 2);
  camera.updateProjectionMatrix();
}

// ---------------------------------------------------------------- per-frame render state
function syncWorld(dt) {
  const time = S.time, I = quakeIntensity(time, S.limitAt);
  for(const u of [deckUniforms,qbUniforms]){
    u.uDTime.value = time; u.uQuake.value = I; u.uStep.value = jointStep(PL.tower + 1, time);
  }
  syncRoad(S); if(peer) syncRoad(peer);
  shakeUniforms.uDTime.value = time; shakeUniforms.uQuake.value = I;
  const clock = started ? time : titleT;
  approaches.userData.update?.(clock);
  updateRegion?.(clock,I);
  water.update(clock, I, started && !region);
  lampFail.value = Math.min(0.35, Math.max(0, (time - T_QUAKE) * 0.03));
  if(city) {city.userData.glow.uFlick.value = Math.min(1,I); city.userData.glow.uTime.value = clock;}
  // traffic
  const otherFocus = !peer ? null : keys.KeyV ? (trackedCar(peer)?.s ?? peer.car.s+65)
    : camMode==='train' && peer.route==='qb' ? (36-time)*13-40 : null;
  traffic.begin(S.car.s,time,S.car,route,otherFocus);
  for (const state of states) {
    const transform = state===S ? null : otherTransform;
    for (const a of state.ai) {
      if (a.fell || a.s < (region?.min ?? -820) || a.s > (region?.max ?? 835)) continue;
      roadDisp(state.route,a.s,a.t,time,I,_d);
      const y=a.fall ? a.fall.y : surfaceY(state,a.s,a.t);
      const h=a.dir>0 ? a.psi : Math.PI+a.psi;
      const blink=(a.hazard||a.crashed) && (time*1.5+a.id*.37)%1<.5 ? 1 : 0;
      traffic.push(a.type,a.t+_d.dl,y,-a.s,h,a.fall?.tilt??a.acc*.003,a.fall?.roll??-a.lat*.012,
        a.paint,[1,a.brake>.1?1:0,blink,a.crashed?.6:0],a.id,!!a.fall,transform,a.v);
    }
  }
  if(peer) {
    const p=peer.car;
    roadDisp(peer.route,p.s,p.t,time,I,_d);
    if(!p.fell) traffic.push('suv',p.t+_d.dl,p.y,-p.s,p.psi,p.pitch,p.roll,0x8c2025,[1,0,0,0],300,!!p.fall,otherTransform,p.vx);
    people.update(runs.pl, dt);
    qbG.children[0].userData.update(time,I);
  }
  traffic.end();
  placeCar();
  followSun(sun, carNode, region ? [0,1] : world[route].u);
  // post
  flash = Math.max(0, flash - dt * 1.5); shakeKick = Math.max(0, shakeKick - dt * 2.5);
  const G = post.grade.uniforms; G.uShake.value = I * 0.6 + shakeKick; G.uFlash.value = flash * 0.15; G.uTime.value = time; G.uRed.value = Math.min(1, S.car.damage / 100) * 0.6;
  post.grain.uniforms.uTime.value = clock;
  for (const state of states) effects[state.route].update(dt,time,state);
}
function updateHUD() {
  const c = S.car;
  $('hud').classList.toggle('driver', camMode === 'driver');
  $('hud').classList.toggle('falling',!!c.fall);
  $('kmh').textContent = Math.round(Math.abs(c.vx) * 3.6);
  $('dist').textContent = Math.max(0, Math.round(S.winS - c.s)) + ' m';
  $('timer').textContent = S.phase === 'control' ? Math.max(0, Math.ceil(S.limitAt - S.time)) + ' s' : '—';
  $('dmg').style.width = Math.min(100, c.damage) + '%';
  refreshMsg();
  const warning = S.indicators && S.phase === 'control' && roadWarning(S);
  const sign = $('lanes');
  sign.hidden = !warning;
  if (warning) {
    const slots = deckIndicators[route];
    const here = slots.findIndex(slot => c.t < slot.right);
    laneCells.forEach((lane, i) => {
      const closed = !!(warning.mask & slots[i].bit);
      lane.classList.toggle('closed', closed);
      lane.classList.toggle('here', here === i);
      const glyph = closed ? '×' : slots[i].glyph;
      if (lane.textContent !== glyph) lane.textContent = glyph;
    });
    $('lip').textContent = warning.distance > 0 ? warning.distance + ' m' : T().now;
    sign.classList.toggle('close', warning.distance < 48 && !!sign.querySelector('.closed.here'));
    if (S.time < msgUntil) {
      if (msgKey === 'm_hand') sign.hidden = S.time < T_HANDOFF + 1.7;
      else if (msgKey === 'm_after') $('sub').textContent = '';
    }
  }
}
function onResize() {
  const px = post.resize(); water.setSize(px.w, px.h);
  const f = px.h / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
  for (const key of activeKeys) effects[key].setPx(f);
  if(city) city.userData.glow.uPx.value = f;
}
addEventListener('resize', () => {
  if (!S || changing || graphics.errors.length) return;
  onResize();
  // Resizing clears the canvas even when the game clock is stopped.
  if(paused || wheel.open) post.draw(camMode,S.time);
});

// ---------------------------------------------------------------- loop
let last = performance.now(), acc = 0;
function frame(now) {
  if (graphics.errors.length) return;
  try { draw(now); }
  catch (error) { onRendererFailure(error); return; }
  requestAnimationFrame(frame);
}
function draw(now) {
  if (!S || changing || (graphics.ready && document.hidden) || paused || wheel.open) { last = now; return; }
  const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); last = now;
  if (started && !frozen) {
    acc += dt; let n = 0;
    while (acc >= DT && n < 24) { tick(true); acc -= DT; n++; }
    if (n >= 24) acc = 0;
  }
  renderer.info.reset();
  syncWorld(frozen ? 0 : dt);
  updateCamera(dt);
  updateSnow(started ? S.time : titleT);
  (plG ?? roads[route]).worldToLocal(camLocal.value.copy(camera.position));
  if(qbG) roads.qb.worldToLocal(qbLocal.value.copy(camera.position));
  if (started) {
    updateHUD();
    updateRadio();
    const c = S.car, I = quakeIntensity(S.time, S.limitAt);
    audio.update({ speed: c.vx, throttle: c.throttle ?? .3, rpm: c.rpm, inside: cockpit.visible,
      remote: !!keys.KeyV || camMode==='train' || !!c.fell, air: c.air,
      slip: c.slip ?? 0, quake: I, shift: c.shift, ended });
  }
  // The roadway occludes the river in normal driving. Reserve its planar pass for the aerial views.
  const aerial = !started || camMode === 'drone' || camMode==='train' || !!S.car.fall || !!keys.KeyV;
  water.uniforms.uReflOn.value = aerial ? 1 : 0;
  if (aerial) water.render(scene, camera);
  const view = !started ? menuView() : keys.KeyV ? 'other' : keys.KeyB ? 'back' : camMode;
  post.draw(view, started ? S.time : titleT);
  if (cockpit.visible) cockpit.userData.reflect(renderer, scene, carNode, S.time, sun.shadow);
  if (!qs.has('fixed') && !frozen && post.adapt(dt, now / 1000)) onResize();
}

// debug / QA surface
window.GAME = {
  graphics,
  get started() { return started; },
  get radio() { return { ...radio.display(lang), volume: radio.volume, position: radio.player.currentTime, open: wheel.open }; },
  get S() { return S; }, get peer(){return peer;}, get paused(){return paused;}, renderer, camera, scene,
  stats: () => ({ backend:graphics.active, tier, taa:post.pair?.weight ?? null, route, paused, indicators:S.indicators, glass:S.glass?.length||0, cam: camMode, phase: S.phase, time: +S.time.toFixed(2), s: +S.car.s.toFixed(1), kmh: Math.round(S.car.vx * 3.6), damage: S.car.damage, calls: renderer.info.render.drawCalls ?? renderer.info.render.calls, tris: renderer.info.render.triangles, px: post.pixel, scale: post.scale, motor: audio.motor.error || audio.motor.voices.length, effects: Object.keys(audio.effects || {}).length }),
  start: startGame, reset, setCam: changeView, freeze: (v = true) => { frozen = v; syncPlayback(); }, lang: (l) => { lang = l; applyLang(); },
  hideUI: (v = true) => { for (const id of ['hud', 'title', 'end']) $(id).style.visibility = v ? 'hidden' : ''; },
  skipTo: (t, mode = 'win') => {
    const b0 = bot; bot = createBot(mode);
    let ticks=0;
    while (S.time < t && !['won','lost'].includes(S.phase)) {
      tick(false);
      if (++ticks === 4) { for (const state of states) effects[state.route].update(ticks*DT,S.time,state); ticks=0; }
    }
    if (ticks) for (const state of states) effects[state.route].update(ticks*DT,S.time,state);
    bot = b0; chase.init = false;
  },
};

applyLang();
$('b-play').disabled = true;
load().then(async () => {
  if (graphics.errors.length) return;
  graphics.ready = true;
  requestAnimationFrame(frame);
  await revealMenu();
  if (graphics.errors.length) return;
  $('b-play').disabled = false;
  $('b-intro').disabled = false;
  window.GAME.ready = true;
  // The local station needs the first click, tap or Enter to unlock browser audio.
  if (introSeen && qs.get('autostart')) startGame();
}).catch(e => {
  if (gpu) return onRendererFailure(e);
  console.error(e); showLoadError(T().loadError); window.GAME.error = String(e);
});
