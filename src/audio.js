// Procedural Web Audio: engine, tyres, wind, quake rumble and metal groans, snaps, crashes, horns, a tension pulse.
export class Audio {
  constructor() { this.ctx = null; this.muted = false; this.ready = false; }
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC();
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.8;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    this.master.connect(comp).connect(c.destination);
    this.sfx = c.createGain(); this.sfx.connect(this.master);
    // shared noise buffers
    const len = c.sampleRate * 2; this.white = c.createBuffer(1, len, c.sampleRate); this.brown = c.createBuffer(1, len, c.sampleRate);
    const w = this.white.getChannelData(0), b = this.brown.getChannelData(0); let last = 0;
    for (let i = 0; i < len; i++) { w[i] = Math.random() * 2 - 1; last = (last + 0.02 * w[i]) / 1.02; b[i] = last * 3.5; }
    // small convolution reverb (open river valley)
    this.verb = c.createConvolver(); const ir = c.createBuffer(2, c.sampleRate * 2.2, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3.2); }
    this.verb.buffer = ir; this.verbIn = c.createGain(); this.verbIn.gain.value = 0.35; this.verbIn.connect(this.verb).connect(this.master);
    // engine: two detuned saws + sub through a lowpass, plus intake noise
    this.eng = c.createGain(); this.eng.gain.value = 0;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600; lp.Q.value = 2; this.engLP = lp;
    this.o1 = c.createOscillator(); this.o1.type = 'sawtooth'; this.o2 = c.createOscillator(); this.o2.type = 'sawtooth'; this.o2.detune.value = 9;
    this.o3 = c.createOscillator(); this.o3.type = 'sine';
    const g3 = c.createGain(); g3.gain.value = 0.7;
    this.o1.connect(lp); this.o2.connect(lp); this.o3.connect(g3).connect(lp); lp.connect(this.eng).connect(this.sfx);
    [this.o1, this.o2, this.o3].forEach((o) => o.start());
    // tyres on wet road + skid
    this.road = this.loop(this.white, 'bandpass', 700, 0.6); this.skid = this.loop(this.white, 'bandpass', 1700, 6);
    this.wind = this.loop(this.white, 'lowpass', 500, 0.7);
    // quake rumble + low creak bed
    this.rumble = this.loop(this.brown, 'lowpass', 90, 0.8); this.rumble2 = this.loop(this.brown, 'bandpass', 210, 3);
    // tension pulse (after the handoff)
    this.music = c.createGain(); this.music.gain.value = 0; this.music.connect(this.master); this.nextBeat = 0; this.beat = 0;
    this.ready = true;
  }
  loop(buf, type, f, q) {
    const c = this.ctx; const s = c.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = c.createGain(); g.gain.value = 0;
    s.connect(fl).connect(g).connect(this.sfx); s.start(); return { g, f: fl };
  }
  setMuted(m) { this.muted = m; if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.05); }
  // continuous layers, called each frame
  update(st) {
    if (!this.ready) return; const c = this.ctx, t = c.currentTime, k = 0.06;
    const rpm = 900 + Math.abs(st.speed) * 95 * (1 + 0.15 * Math.sin(st.speed * 0.4)) + st.throttle * 900;
    const f = rpm / 60 * 2;
    this.o1.frequency.setTargetAtTime(f, t, k); this.o2.frequency.setTargetAtTime(f * 1.005, t, k); this.o3.frequency.setTargetAtTime(f / 2, t, k);
    this.engLP.frequency.setTargetAtTime(380 + st.throttle * 1400 + Math.abs(st.speed) * 18, t, k);
    this.eng.gain.setTargetAtTime((0.05 + st.throttle * 0.08) * (st.inside ? 1 : 0.6), t, k);
    this.road.g.gain.setTargetAtTime(Math.min(0.22, Math.abs(st.speed) * 0.008) * (st.air ? 0.1 : 1), t, k);
    this.road.f.frequency.setTargetAtTime(400 + Math.abs(st.speed) * 25, t, k);
    this.skid.g.gain.setTargetAtTime(Math.min(0.25, st.slip * 0.18), t, 0.03);
    this.wind.g.gain.setTargetAtTime(0.05 + Math.abs(st.speed) * 0.004 + (st.inside ? 0 : 0.05), t, 0.2);
    this.rumble.g.gain.setTargetAtTime(Math.min(1.4, st.quake * 1.1), t, 0.1);
    this.rumble2.g.gain.setTargetAtTime(Math.min(0.5, st.quake * 0.35), t, 0.1);
    this.rumble2.f.frequency.setTargetAtTime(160 + 80 * Math.sin(t * 0.7), t, 0.3);
    // random metal groans while shaking
    if (st.quake > 0.25 && Math.random() < st.quake * 0.02) this.groan(0.25 + Math.random() * 0.4);
    // tension pulse: 116 bpm bass + hats while the player has control
    const want = st.control ? 0.16 : 0; this.music.gain.setTargetAtTime(want, t, 0.8);
    if (st.control) {
      if (this.nextBeat < t) this.nextBeat = t + 0.05;
      while (this.nextBeat < t + 0.2) { this.pulse(this.nextBeat, this.beat++); this.nextBeat += 60 / 116 / 2; }
    }
  }
  pulse(when, i) {
    const c = this.ctx; const notes = [41.2, 41.2, 49, 41.2, 55, 41.2, 49, 36.7];
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = notes[(i >> 1) % 8] * (i % 2 ? 2 : 1);
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(900, when); f.frequency.exponentialRampToValueAtTime(120, when + 0.2);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, when); g.gain.exponentialRampToValueAtTime(0.5, when + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, when + 0.24);
    o.connect(f).connect(g).connect(this.music); o.start(when); o.stop(when + 0.3);
    if (i % 2) this.noise(when, 0.04, 'highpass', 7000, 0.12, this.music);
  }
  noise(when, dur, type, freq, gain, dest, q = 0.7) {
    const c = this.ctx; const s = c.createBufferSource(); s.buffer = this.white; s.playbackRate.value = 1;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.setValueAtTime(gain, when); g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    s.connect(f).connect(g).connect(dest || this.sfx); s.start(when, Math.random()); s.stop(when + dur + 0.05); return g;
  }
  pan(x) { const c = this.ctx; const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, x)); p.connect(this.sfx); p.connect(this.verbIn); return p; }
  groan(gain = 0.4, pan = (Math.random() - 0.5) * 1.4) {
    const c = this.ctx, t = c.currentTime; const d = 1.2 + Math.random() * 1.8;
    const o = c.createOscillator(); o.type = 'sawtooth'; const f0 = 70 + Math.random() * 90;
    o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * (0.6 + Math.random() * 0.8), t + d);
    const lfo = c.createOscillator(); lfo.frequency.value = 6 + Math.random() * 10; const lg = c.createGain(); lg.gain.value = f0 * 0.08; lfo.connect(lg).connect(o.frequency);
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 300 + Math.random() * 500; bp.Q.value = 6;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(bp).connect(g).connect(this.pan(pan)); o.start(t); lfo.start(t); o.stop(t + d + 0.1); lfo.stop(t + d + 0.1);
  }
  snap(dist = 40, pan = 0) {
    if (!this.ready) return; const c = this.ctx, t = c.currentTime; const a = Math.min(1, 50 / (dist + 10));
    const out = this.pan(pan);
    this.noise(t, 0.08, 'highpass', 2500, 1.2 * a, out);
    for (const [f0, f1, d] of [[1400, 260, 0.9], [900, 180, 1.3], [2300, 500, 0.5]]) {
      const o = c.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d);
      const g = c.createGain(); g.gain.setValueAtTime(0.35 * a, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(out); o.start(t); o.stop(t + d);
    }
    this.thud(0.4 * a, 0.25);
  }
  thud(gain = 0.8, delay = 0, f = 70) {
    if (!this.ready) return; const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(); o.frequency.setValueAtTime(f * 1.8, t); o.frequency.exponentialRampToValueAtTime(f * 0.5, t + 0.4);
    const g = c.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    o.connect(g).connect(this.sfx); o.start(t); o.stop(t + 0.55);
    this.noise(t, 0.25, 'lowpass', 900, gain * 0.6);
  }
  crash(intensity = 1) {
    if (!this.ready) return; const c = this.ctx, t = c.currentTime;
    this.thud(0.9 * intensity, 0, 55);
    this.noise(t, 0.45, 'bandpass', 1800, 0.7 * intensity, null, 0.8);
    for (let i = 0; i < 9; i++) this.noise(t + 0.02 + Math.random() * 0.35, 0.05, 'bandpass', 5000 + Math.random() * 4000, 0.25 * intensity, null, 8); // glass tinkle
  }
  breakDeck(dist = 60, pan = 0) {
    if (!this.ready) return; const c = this.ctx, t = c.currentTime; const a = Math.min(1, 70 / (dist + 10)); const out = this.pan(pan);
    this.noise(t, 1.4, 'lowpass', 500, 1.1 * a, out); this.noise(t, 0.6, 'bandpass', 2200, 0.5 * a, out, 1.2);
    for (let i = 0; i < 6; i++) this.noise(t + 0.1 + Math.random() * 1.2, 0.12, 'bandpass', 800 + Math.random() * 1500, 0.4 * a, out, 2);
    // splash far below, a few seconds later
    this.noise(t + 3.1, 1.6, 'bandpass', 900, 0.3 * a, out, 0.6);
    this.groan(0.6 * a, pan);
  }
  horn(dist = 20, pan = 0) {
    if (!this.ready) return; const c = this.ctx, t = c.currentTime; const a = Math.min(0.5, 12 / (dist + 4)); const d = 0.35 + Math.random() * 0.8; const out = this.pan(pan);
    for (const f of [392 + Math.random() * 40, 494 + Math.random() * 40]) {
      const o = c.createOscillator(); o.type = 'square'; o.frequency.value = f; const lp = c.createBiquadFilter(); lp.frequency.value = 2200;
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(a * 0.25, t + 0.02); g.gain.setValueAtTime(a * 0.25, t + d); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.05);
      o.connect(lp).connect(g).connect(out); o.start(t); o.stop(t + d + 0.1);
    }
  }
  quakeHit() { if (!this.ready) return; this.thud(1.2, 0, 40); this.groan(0.8, -0.6); this.groan(0.8, 0.6); }
  chime(up = true) {
    if (!this.ready) return; const c = this.ctx, t = c.currentTime;
    (up ? [523, 659, 784, 1047] : [440, 349, 294, 220]).forEach((f, i) => {
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f; const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t + i * 0.12); g.gain.exponentialRampToValueAtTime(0.25, t + i * 0.12 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.12 + 0.8);
      o.connect(g).connect(this.master); o.start(t + i * 0.12); o.stop(t + i * 0.12 + 0.9);
    });
  }
  // the autopilot's voice prompt is a pair of tones (the text is on screen)
  alert() { if (!this.ready) return; const c = this.ctx, t = c.currentTime;
    for (let i = 0; i < 3; i++) { const o = c.createOscillator(); o.type = 'square'; o.frequency.value = i % 2 ? 880 : 660; const g = c.createGain(); const w = t + i * 0.18;
      g.gain.setValueAtTime(0.0001, w); g.gain.exponentialRampToValueAtTime(0.12, w + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, w + 0.15); o.connect(g).connect(this.master); o.start(w); o.stop(w + 0.16); } }
}
