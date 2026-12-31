import './radioWheel.css';

const labels = {
  fr: {
    radio: 'Radio FM', off: 'Éteindre', offNow: 'Éteinte', cancel: 'Annuler', esc: 'Échap',
    tune: 'Flèches ou molette', release: 'Relâche Q pour choisir', confirm: 'Clic ou Entrée',
    touch: 'Touche un poste', muted: 'Son coupé', loading: 'Chargement…', unavailable: 'Signal perdu', ended: 'Fin de l’émission',
  },
  en: {
    radio: 'FM radio', off: 'Turn off', offNow: 'Off', cancel: 'Cancel', esc: 'Esc',
    tune: 'Arrows or scroll', release: 'Release Q to select', confirm: 'Click or Enter',
    touch: 'Tap a station', muted: 'Muted', loading: 'Loading…', unavailable: 'No signal', ended: 'End of broadcast',
  },
};

// Each preset has its own call sign in the dial, even when the text is small.
const marks = {
  info: '<circle cx="16" cy="13" r="3"/><path d="M10 29l6-13 6 13M12 25h8M10 19a8.5 8.5 0 0 1 0-12m12 0a8.5 8.5 0 0 1 0 12M6 23A14 14 0 0 1 6 3m20 0a14 14 0 0 1 0 20"/>',
  rock: '<path d="M14 11L22 2h7l-8 11h6L12 30l3-12H6l4-7z" fill="currentColor"/><path d="M3 7h8M2 14h3M3 22h7M5 26h3"/>',
  synth: '<path d="M4 16a12 12 0 0 1 24 0M2 16h28M6 12h20M8 8h16M3 20h26M7 24h18M13 28h6"/>',
  country: '<path d="M8 18l2-10q1-4 5-1h2q4-3 5 1l2 10M9 14q7 2 14 0M2 16q2 7 8 3 6-3 12 0 6 4 8-3 0 11-14 9Q2 27 2 16Z"/>',
  off: '<path d="M16 3v12M10 6a12 12 0 1 0 12 0"/>',
  jazz: '<path d="M13 3a5 5 0 0 1 5 5v13a3 3 0 0 0 6 0v-1h-2l-2-6h10l-2 6v2a7 7 0 0 1-14 0V8a2 2 0 0 0-2-2L7 8 5 6l8-3ZM13 12h-2m2 4h-2m2 4h-2"/>',
  hiphop: '<rect x="2" y="9" width="28" height="18" rx="2"/><path d="M9 9V5h14v4M6 13h11m4 0h1m3 0h1"/><circle cx="9" cy="20" r="4"/><circle cx="23" cy="20" r="4"/>',
  talk: '<path d="M8 21l-5 3 1-7a8 8 0 0 1-1-4q0-8 10-8t10 8q0 8-10 8H8ZM16 24q3 2 8 1l5 3-1-6q4-5-1-10M9 13v-2m4 5v-6m4 4v-2"/>',
};
const svg = body => `<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor"
  stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`;

// 200-unit dial, with a constant gap between adjacent sectors.
function sector(count) {
  const a = Math.PI / count;
  const x = r => r * Math.sin(a) - .75, y = r => -r * Math.cos(a);
  return `<path d="M${-x(96)} ${y(96)} A96 96 0 0 1 ${x(96)} ${y(96)}
    L${x(46)} ${y(46)} A46 46 0 0 0 ${-x(46)} ${y(46)} Z"/>
    <path class="rw-marker" d="M-11 -98 Q0 -99.3 11 -98"/> `;
}

export function createRadioWheel({ getStations, getState, canOpen, onSelect, onOpenChange }) {
  let stations = getStations();
  const trigger = document.createElement('button');
  trigger.className = 'pill';
  trigger.id = 'b-radio';
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.setAttribute('aria-controls', 'radio-wheel');
  trigger.setAttribute('aria-keyshortcuts', 'Q');
  trigger.innerHTML = svg('<rect x="3" y="10" width="26" height="17" rx="3"/><path d="M5 10l20-7M8 16h7M8 21h4"/><circle cx="22" cy="19" r="4"/>') +
    '<span></span><kbd class="keyboard">Q</kbd>';
  document.getElementById('hud-right').prepend(trigger);

  const dialog = document.createElement('dialog');
  dialog.id = 'radio-wheel';
  dialog.setAttribute('aria-labelledby', 'rw-title');
  dialog.setAttribute('aria-describedby', 'rw-help');
  const count = stations.length;
  dialog.innerHTML = `
    <h2 id="rw-title"></h2>
    <div class="rw-dial">
      <svg class="rw-ring" viewBox="-100 -100 200 200" aria-hidden="true">
        ${stations.map((_, i) => `<g transform="rotate(${i * 360 / count})">${sector(count)}</g>`).join('')}
      </svg>
      <div class="rw-display" aria-live="polite" aria-atomic="true">
        <span class="rw-genre"></span>
        <strong class="rw-station"></strong>
        <span class="rw-program"></span>
      </div>
    </div>
    <div id="rw-help">
      <span class="rw-nav"></span><span class="rw-choose"></span>
      <button class="rw-cancel"><kbd class="keyboard"></kbd><span></span></button>
    </div>`;
  document.body.append(dialog);
  const el = selector => dialog.querySelector(selector);
  const dial = el('.rw-dial'), arcs = dialog.querySelectorAll('.rw-ring g');
  const buttons = stations.map(({ id }, i) => {
    const a = i * 2 * Math.PI / count;
    const button = document.createElement('button');
    button.dataset.station = id;
    button.style.left = (50 + 35.5 * Math.sin(a)) + '%';
    button.style.top = (50 - 35.5 * Math.cos(a)) + '%';
    button.innerHTML = svg(marks[id]) + '<b></b><small></small>';
    dial.append(button);
    return button;
  });

  let index = 0, held = false, lastState = '', lastScroll = -Infinity;
  function draw() {
    const { id, lang, muted, status } = getState(), t = labels[lang];
    const station = stations[index], off = station.id === 'off';
    const message = muted ? t.muted : !off && station.id === id && t[status];
    el('.rw-genre').textContent = off ? t.radio : station.genre[lang];
    el('.rw-station').textContent = off ? id === 'off' ? t.offNow : t.off : station.name;
    el('.rw-program').textContent = message || station.title[lang];
    el('.rw-choose').textContent = held ? t.release : t.confirm;
    buttons.forEach((button, i) => {
      button.tabIndex = i === index ? 0 : -1;
      button.classList.toggle('is-highlighted', i === index);
      button.setAttribute('aria-pressed', String(stations[i].id === id));
      arcs[i].classList.toggle('is-highlighted', i === index);
      arcs[i].classList.toggle('is-tuned', stations[i].id === id);
    });
  }

  function update() {
    const { id, lang, muted, status } = getState();
    const touch = document.body.classList.contains('touch');
    const key = [id, lang, muted, status, touch].join('/');
    if (key === lastState && stations === getStations()) return;
    stations = getStations();
    lastState = key;
    const t = labels[lang], current = stations.find(s => s.id === id);
    const name = id === 'off' ? t.offNow : current.name;
    const hint = muted ? t.muted : id !== 'off' && t[status];
    trigger.title = [t.radio, name, hint, 'Q'].filter(Boolean).join(' · ');
    trigger.setAttribute('aria-label', trigger.title);
    trigger.classList.toggle('rw-inactive', muted || status === 'off' || status === 'unavailable' || status==='ended');
    trigger.querySelector('span').textContent = status === 'unavailable' ? t.unavailable : name;
    el('#rw-title').textContent = t.radio;
    el('.rw-nav').textContent = touch ? t.touch : t.tune;
    el('.rw-cancel kbd').textContent = t.esc;
    el('.rw-cancel span').textContent = t.cancel;
    stations.forEach(({ id, name, genre, fm }, i) => {
      const label = id === 'off' ? t.off : name;
      const frequency = fm && ((lang === 'fr' ? fm.replace('.', ',') : fm) + ' FM');
      buttons[i].querySelector('b').textContent = label;
      buttons[i].querySelector('small').textContent = frequency;
      buttons[i].setAttribute('aria-label', [label, frequency, genre[lang]].filter(Boolean).join(' · '));
    });
    if (dialog.open) draw();
  }

  function highlight(i) {
    if (i === index) return;
    index = i;
    draw();
    buttons[index].focus({ preventScroll: true });
  }
  function rotate(step) { highlight((index + step + count) % count); }
  function open(fromKey) {
    if (dialog.open || !canOpen()) return;
    held = fromKey;
    index = stations.findIndex(s => s.id === getState().id);
    lastScroll = -Infinity;
    update();
    draw();
    dialog.showModal();
    buttons[index].focus({ preventScroll: true });
    onOpenChange(true);
  }
  function close(commit = false) {
    if (!dialog.open) return;
    held = false;
    dialog.close();
    trigger.blur();
    if (commit) onSelect(stations[index].id);
    onOpenChange(false);
    update();
  }
  trigger.onclick = () => open(false);
  dialog.oncancel = e => { e.preventDefault(); close(); };
  addEventListener('blur', () => close());
  document.addEventListener('visibilitychange', () => { if (document.hidden) close(); });

  // Aim beyond the ring while Q is held. In tap mode, the backdrop cancels.
  function aim(e, beyondRing) {
    const button = e.target.closest('[data-station]');
    if (button) return buttons.indexOf(button);
    const { left, top, width } = dial.getBoundingClientRect();
    const x = (e.clientX - left) / width - .5, y = (e.clientY - top) / width - .5;
    const radius = Math.hypot(x, y);
    if (beyondRing ? radius < .07 : radius < .22 || radius > .5) return -1;
    return (Math.round(Math.atan2(x, -y) * count / (2 * Math.PI)) + count) % count;
  }
  dialog.onpointermove = e => {
    const i = aim(e, held);
    if (i >= 0) highlight(i);
  };
  dialog.onclick = e => {
    const i = aim(e, false);
    if (i >= 0) highlight(i);
    close(i >= 0);
  };
  dialog.onwheel = e => {
    e.preventDefault();
    const step = Math.sign(e.deltaY || e.deltaX);
    if (!step || e.timeStamp - lastScroll < 90) return;
    lastScroll = e.timeStamp;
    rotate(step);
  };

  // Capture before the game's shortcuts. Key releases still reach driving
  // controls so a pedal released during selection cannot stay latched.
  addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (!dialog.open) {
      if (e.target === trigger && e.code === 'Space') {
        e.stopPropagation();
        return;
      }
      if (e.code !== 'KeyQ' || e.repeat || !canOpen()) return;
      open(true);
    }
    e.stopPropagation();
    if (e.key === 'Tab') return;
    e.preventDefault();
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') rotate(1);
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') rotate(-1);
    if (!e.repeat && (e.key === 'Enter' || e.code === 'Space')) close(!e.target.closest('.rw-cancel'));
  }, true);
  addEventListener('keyup', e => { if (held && e.code === 'KeyQ') close(true); });
  update();
  return { update, close: () => close(), get open() { return dialog.open; } };
}
