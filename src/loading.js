import { REGIONS } from './sim/regions.js';

const screen = document.getElementById('loading');
const track = document.getElementById('load-track');
const value = document.getElementById('load-value');

// Still frames from the same rendered scenes as the live menu. Only
// request the selected bridge, including direct links and renderer reloads.
export function loadingArt(route) {
  return REGIONS[route] ? 'assets/crossings/'+route+'.jpg' : 'assets/crepuscule.webp';
}
screen.querySelector('img').src=loadingArt(new URLSearchParams(location.search).get('bridge'));

// Weight the actual loading stages, including scene construction and shader
// compilation. Never run a timer up to 100 while a request is still pending.
export function progress(percent) {
  const amount = Math.round(percent);
  track.setAttribute('aria-valuenow', amount);
  track.firstElementChild.style.transform = 'scaleX(' + amount / 100 + ')';
  value.textContent = amount + (document.documentElement.lang === 'en' ? '%' : ' %');
}

// Give the browser a chance to paint between CPU-heavy build steps.
export function stage(percent) {
  progress(percent);
  return new Promise(resolve => setTimeout(resolve, 0));
}

export async function revealMenu() {
  progress(100);
  const title = document.getElementById('title');
  title.classList.remove('hidden');
  screen.classList.add('leaving');
  // Reduced motion has no transition. Child animations run independently.
  const fade = screen.getAnimations().find(a => a.transitionProperty === 'opacity');
  await fade?.finished.catch(() => {}); // The motion preference may change mid-fade.
  screen.remove();
  title.inert = false;
}

export function showLoadError(message) {
  screen.classList.add('failed');
  document.getElementById('load-label').textContent = message;
  const reload = document.getElementById('b-reload');
  reload.hidden = false;
  reload.onclick = () => location.reload();
}
