import { preference, remember } from './preferences.js';

// Each local programme spans the whole drive, including the intro.
// The simulation clock is also the playhead of every untuned station.
const station = (id, name, fm, genre, title, en = genre) =>
  ({ id, name, fm, genre: { fr: genre, en }, title: { fr: title, en: title } });

export const stations = [
  station('info', 'Vigie', '91.3', 'Info trafic', 'Le retour à la maison', 'Traffic · FR'),
  station('rock', 'Roc', '93.7', 'Hard rock', 'Acier trempé'),
  station('synth', 'Néon', '95.5', 'Synthwave', 'Reflets sur le fleuve'),
  station('country', 'Rang', '98.1', 'Country', 'La route des Érables'),
  station('off', 'Off', '', '', ''),
  station('jazz', 'Minuit', '100.3', 'Jazz', 'Sous les remparts'),
  station('hiphop', 'Bloc', '103.9', 'Hip-hop', 'Basse-Ville'),
  station('talk', 'La Jasette', '106.5', 'Radio parlée', 'En direct avec Fred', 'Talk · FR'),
];

export class Radio {
  constructor(audio, firstDrive = false) {
    this.audio = audio;
    const id = preference('ponts.station');
    this.preset = stations.find(s => s.id === id) || stations[0];
    this.station = firstDrive ? stations[0] : this.preset;
    const level = Number(preference('ponts.radioVolume') ?? .75);
    this.volume = level >= 0 && level <= 1 ? level : .75;
    this.player = document.createElement('audio');
    this.player.preload = 'auto';
    this.player.onloadedmetadata = () => {
      // Some static hosts return the full MP3 for every Range request.
      // Chrome then reports [0, 0] and every seek restarts the show.
      const { seekable, currentSrc } = this.player;
      if (!this.objectURL && !this.download && currentSrc && this.station.id !== 'off' &&
          (!seekable.length || seekable.end(0) === 0)) {
        this.bufferStation(currentSrc);
      }
    };
    this.player.onplaying = () => {
      if (!this.player.paused) this.status = 'playing';
    };
    this.player.onwaiting = () => {
      if (!this.player.paused) this.status = 'loading';
    };
    this.player.onerror = () => {
      if (this.player.error && this.station.id !== 'off') this.status = 'unavailable';
    };
    this.load();
  }

  load() {
    this.pause();
    this.download?.abort();
    this.download = null;
    if (this.objectURL) URL.revokeObjectURL(this.objectURL);
    this.objectURL = null;
    const { id } = this.station;
    if (id === 'off') {
      this.status = 'off';
      this.player.removeAttribute('src');
      this.player.load();
    } else {
      this.status = 'loading';
      this.player.src = 'assets/radio/' + id + '.mp3';
    }
  }

  // On a slow connection, let the first greeting buffer before enabling Play.
  // A browser that defers media until a gesture must still reach the menu.
  waitForSignal() {
    const p = this.player;
    if (!this.download && (p.readyState >= p.HAVE_FUTURE_DATA || p.networkState !== p.NETWORK_LOADING)) return;
    return new Promise(resolve => {
      const done = () => {
        clearTimeout(timeout);
        p.removeEventListener('canplay', done);
        p.removeEventListener('error', done);
        resolve();
      };
      const timeout = setTimeout(done, 2500);
      p.addEventListener('canplay', done);
      p.addEventListener('error', done);
    });
  }

  async bufferStation(src) {
    const controller = this.download = new AbortController();
    this.request = null;
    this.player.pause();
    this.status = 'loading';
    try {
      const response = await fetch(src, { signal: controller.signal });
      if (!response.ok) throw new Error('Station unavailable');
      const file = await response.blob();
      if (controller.signal.aborted) return;
      this.objectURL = URL.createObjectURL(file);
      this.player.src = this.objectURL;
      this.download = null;
      // The game may have advanced or paused while the file was loading.
      if (this.playTime != null) this.play(this.playTime);
    } catch {
      if (controller.signal.aborted) return;
      this.download = null;
      this.status = 'unavailable';
    }
  }

  // Keep Vigie playing across the first handoff. Restore an older preset
  // when the next run starts, unless the driver has already retuned.
  restorePreset() {
    if (this.station === this.preset) return;
    this.station = this.preset;
    this.load();
  }

  select(id) {
    const next = stations.find(s => s.id === id);
    if (!next) return;
    this.preset = next;
    remember('ponts.station', id);
    if (next === this.station && this.status !== 'unavailable') return;
    this.station = next;
    this.load();
    // A brief tuning sound through the same volume and mute controls.
    if (this.fader && id !== 'off') {
      this.audio.noise(this.audio.ctx.currentTime, .16, 'bandpass', 2200, .09, this.fader);
    }
  }

  setVolume(level) {
    this.volume = level;
    remember('ponts.radioVolume', level);
    if (this.fader) this.fader.gain.setTargetAtTime(level, this.audio.ctx.currentTime, .025);
  }

  // A single streaming decoder feeds the game's existing master and limiter.
  // Call play directly in the user gesture, including on a cold start.
  play(time) {
    if (this.status === 'off') return;
    const { ctx, master } = this.audio;
    if (!ctx) { this.status = 'unavailable'; return; }
    if (!this.fader) {
      this.fader = ctx.createGain();
      this.fader.gain.value = this.volume;
      ctx.createMediaElementSource(this.player).connect(this.fader).connect(master);
    }
    if (this.status === 'unavailable') this.load();
    this.playTime = time;
    if (this.download) return;
    if (Math.abs(this.player.currentTime - time) > .04) this.player.currentTime = time;
    const request = this.player.play();
    this.request = request;
    request.catch(() => {
      if (this.request === request) this.status = 'unavailable';
    });
  }

  pause() {
    this.playTime = null;
    // Dropping the pending request prevents a late AbortError from a previous
    // station or run from reporting a lost signal on the new one.
    this.request = null;
    this.player.pause();
  }

  sync(time) {
    if (this.playTime == null) return;
    this.playTime = time;
    const p = this.player;
    // Media keeps its own wall clock. Repair stalls and skips without
    // interrupting a seek already in flight or seeking on every frame.
    if (!p.paused && !p.seeking && p.readyState >= 2 && Math.abs(p.currentTime - time) > .25) {
      p.currentTime = time;
    }
  }

  display(lang) {
    const { id, name, fm, genre, title } = this.station;
    return { id, name, fm, genre: genre[lang], title: title[lang], lang,
      muted: this.audio.muted || !this.volume, status: this.status };
  }
}
