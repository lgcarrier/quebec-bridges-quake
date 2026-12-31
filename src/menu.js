import { addCrossings } from './crossingMenu.js';
import { preference, remember } from './preferences.js';

// UI state only. The simulation, input reset and audio clock belong to main.
export function createMenu({ route, select, pause, resume, retry, home, sound, lang, changeIndicators }) {
  addCrossings();
  const el = id => document.getElementById(id);
  const dialog = el('pause');
  const deck = el('opt-deck');
  const key = 'ponts.indicators';
  deck.checked = preference(key) === 'on';

  function setRoute(value) {
    document.documentElement.dataset.route = value;
    el('route-' + value).checked = true;
    el('pause-pl').hidden = value !== 'pl';
    el('pause-qb').hidden = value !== 'qb';
  }
  setRoute(route);
  for (const button of document.querySelectorAll('#area button')) {
    button.onclick=()=>{
      if (button.getAttribute('aria-pressed')==='true') return;
      el('route-'+button.dataset.bridge).click();
    };
  }
  for (const input of document.querySelectorAll('input[name=route]')) {
    input.onchange = () => {
      if (!input.checked) return;
      setRoute(input.value);
      select(input.value);
    };
  }
  deck.onchange = () => {
    remember(key, deck.checked ? 'on' : 'off');
    changeIndicators(deck.checked);
  };
  el('b-pause').onclick = pause;
  el('b-resume').onclick = resume;
  el('b-pause-retry').onclick = retry;
  el('b-pause-lang').onclick = lang;
  el('opt-sound').onchange = sound;
  el('b-home').onclick = el('b-change').onclick = home;

  // Native modal focus containment also handles mobile back / dismiss.
  dialog.oncancel = e => { e.preventDefault(); resume(); };
  return {
    get indicators() { return deck.checked; },
    setRoute,
    setMuted(muted) {
      el('opt-sound').checked = !muted;
      el('b-mute').setAttribute('aria-pressed', String(!muted));
    },
    setPaused(visible) {
      if (visible === dialog.open) return;
      if (visible) {
        dialog.showModal();
        dialog.scrollTop = 0;
      } else {
        dialog.close();
        // Avoid a second activation via Space when using the handbrake.
        if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
      }
    }
  };
}
