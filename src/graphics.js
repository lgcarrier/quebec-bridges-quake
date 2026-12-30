import { rendererChoice } from './render/backend.js';
import { preference, remember } from './preferences.js';

const storageKey = 'ponts.renderer';
const selector = document.getElementById('graphicsBackend');
const current = document.getElementById('graphics-active');
const requested = rendererChoice(new URLSearchParams(location.search).get('renderer'), preference(storageKey));
// Consume the recovery flag once. An ordinary refresh should retry the user's
// preferred device, even if the previous attempt failed during shader warmup.
const fallback = history.state?.gpuRecovery ?? null;
if (fallback) {
  const state = { ...history.state };
  delete state.gpuRecovery;
  history.replaceState(state, '');
}

export const graphics = window.graphicsStatus = {
  requested, active:null, fallback, ready:false, errors:[],
};

function launchURL() {
  const url = new URL(location.href);
  const bridge = document.querySelector('input[name=route]:checked').value;
  url.searchParams.set('bridge', bridge);
  url.searchParams.set('lang', document.documentElement.lang.startsWith('en') ? 'en' : 'fr');
  return url;
}

selector.value = requested;
selector.onchange = () => {
  const url = launchURL();
  url.searchParams.set('renderer', selector.value);
  remember(storageKey, selector.value);
  location.assign(url);
};

export function showRenderer(strings) {
  const name = graphics.active === 'webgpu' ? 'WebGPU' : 'WebGL 2';
  current.textContent = graphics.fallback ? strings.gpuFallback : strings.rendererActive(name);
  current.dataset.fallback = String(Boolean(graphics.fallback));
}

export function graphicsFailure(error, inRun = false) {
  const message = error.message || String(error);
  if (graphics.errors.length >= 8) return;
  graphics.errors.push(message);
  if (graphics.errors.length > 1) return;
  console.error('Renderer', message);
  if (graphics.active === 'webgpu' && !inRun) {
    // No gameplay has started. Rebuild from scratch with GLSL and a clean canvas.
    history.replaceState({ ...history.state, gpuRecovery:message.slice(0,512) }, '', launchURL());
    location.reload();
    return;
  }
  // Never discard a run without showing the player what happened.
  const dialog = document.getElementById('graphics-failure');
  graphics.ready = false;
  const game = window.GAME ??= {};
  game.ready = false;
  game.error = message;
  dialog.oncancel = event => event.preventDefault();
  document.getElementById('b-recover').onclick = () => {
    const url = launchURL();
    url.searchParams.set('renderer','webgl');
    location.assign(url);
  };
  dialog.showModal();
}
