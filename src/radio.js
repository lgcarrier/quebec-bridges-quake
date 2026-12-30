// Each local programme spans the whole drive, including the optional intro.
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
  constructor(audio) {
    this.audio = audio;
    const id = localStorage.getItem('ponts.station');
    this.station = stations.find(s => s.id === id) || stations[0];
    const level = Number(localStorage.getItem('ponts.radioVolume') ?? .75);
    this.volume = level >= 0 && level <= 1 ? level : .75;
    this.player = document.createElement('audio');
    this.player.preload = 'auto';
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

  select(id) {
    const next = stations.find(s => s.id === id);
    if (!next || (next === this.station && this.status !== 'unavailable')) return;
    this.station = next;
    localStorage.setItem('ponts.station', id);
    this.load();
    // A brief tuning sound through the same volume and mute controls.
    if (this.fader && id !== 'off') {
      this.audio.noise(this.audio.ctx.currentTime, .16, 'bandpass', 2200, .09, this.fader);
    }
  }

  setVolume(level) {
    this.volume = level;
    localStorage.setItem('ponts.radioVolume', level);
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
    if (Math.abs(this.player.currentTime - time) > .04) this.player.currentTime = time;
    const request = this.player.play();
    this.request = request;
    request.catch(() => {
      if (this.request === request) this.status = 'unavailable';
    });
  }

  pause() {
    // Dropping the pending request prevents a late AbortError from a previous
    // station or run from reporting a lost signal on the new one.
    this.request = null;
    this.player.pause();
  }

  sync(time) {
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
