import { Motor } from './motor.js';
// The engine uses three sampled layers. Bridge transients are placed in the stereo field.
export class Audio {
  constructor() { this.motor = new Motor(); this.ctx = null; this.muted = false; this.ready = false; }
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
    this.motor.start(c, this.sfx);
    this.effects = {};
    for (const name of ['horn', 'steel', 'concrete']) {
      fetch('assets/bridge/' + name + '.wav')
        .then(response => response.arrayBuffer())
        .then(data => c.decodeAudioData(data))
        .then(buffer => { this.effects[name] = buffer; })
        .catch(error => console.warn(name + ' unavailable', error));
    }
    // tyres on wet road + skid
    this.road = this.loop(this.white, 'bandpass', 700, 0.6); this.skid = this.loop(this.white, 'bandpass', 1320, 2);
    this.wind = this.loop(this.white, 'lowpass', 500, 0.7);
    // quake rumble + low creak bed
    this.rumble = this.loop(this.brown, 'lowpass', 90, 0.8); this.rumble2 = this.loop(this.brown, 'bandpass', 210, 3);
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
    this.motor.update(st, t);
    this.inside = st.inside;
    const speed = Math.abs(st.speed);
    const roadGain = Math.min(.16, speed * .0054) * (st.remote ? .04 : st.air ? .08 : st.inside ? .48 : .87);
    this.road.g.gain.setTargetAtTime(roadGain, t, k);
    this.road.f.frequency.setTargetAtTime((st.inside ? 280 : 480) + speed * 15, t, k);
    this.skid.g.gain.setTargetAtTime(Math.min(.15, Math.max(0, st.slip - .18) * .12), t, .06);
    this.wind.g.gain.setTargetAtTime((0.016 + speed * 0.004) * (st.remote ? .32 : st.inside ? .46 : 1), t, 0.2);
    this.rumble.g.gain.setTargetAtTime(Math.min(.55, st.quake * .48), t, 0.1);
    this.rumble2.g.gain.setTargetAtTime(Math.min(.22, st.quake * .19), t, 0.1);
    this.rumble2.f.frequency.setTargetAtTime(160 + 80 * Math.sin(t * 0.7), t, 0.3);
    // Schedule creaking in audio time, independent of rendering rate.
    if (st.quake > .36 && t >= (this.nextCreak || 0)) {
      this.groan(.16 + Math.random() * .18);
      this.nextCreak = t + 1.3 + Math.random() * 2.3;
    }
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
    // Steel under load, excited by friction through narrow body resonances.
    const out = this.pan(pan);
    const base = 85 + Math.random() * 65;
    for (const harmonic of [1, 2.41, 4.7]) {
      const scrape = c.createBufferSource(), bp = c.createBiquadFilter(), env = c.createGain();
      scrape.buffer = this.brown; scrape.loop = true;
      bp.type = 'bandpass'; bp.Q.value = 14;
      bp.frequency.setValueAtTime(base * harmonic, t);
      bp.frequency.linearRampToValueAtTime(base * harmonic * 1.32, t + d * .35);
      bp.frequency.linearRampToValueAtTime(base * harmonic * .71, t + d);
      env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(gain * 1.85, t + .22);
      env.gain.exponentialRampToValueAtTime(.0001, t + d);
      scrape.connect(bp).connect(env).connect(out);
      scrape.start(t, Math.random()); scrape.stop(t + d);
    }
  }
  playAt(name, distance, pan, gain) {
    const buffer = this.effects?.[name];
    if (!buffer) return;
    const c = this.ctx, source = c.createBufferSource();
    const volume = c.createGain(), filter = c.createBiquadFilter();
    source.buffer = buffer;
    source.playbackRate.value = .87 + Math.random() * .21;
    volume.gain.value = gain / (1 + distance / 80) * (this.inside ? .8 : 1);
    filter.type = 'lowpass';
    filter.frequency.value = (this.inside ? 2800 : 6800) / (1 + distance / 180);
    source.connect(filter).connect(volume).connect(this.pan(pan));
    source.start(c.currentTime + Math.min(.55, distance / 340));
  }
  snap(dist = 40, pan = 0) {
    this.playAt('steel', dist, pan, 1.65);
    this.thud(.23 / (1 + dist / 70), .78, 88);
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
    if (!this.ready) return;
    // Adjacent columns can shear only a few simulation steps apart.
    const t = this.ctx.currentTime;
    if (t < this.lastBreak + .24) return;
    this.lastBreak = t;
    this.playAt('concrete', dist, pan, 1.68);
    this.groan(.34, pan);
    this.noise(t + 3.1, 1.6, 'bandpass', 900, .26 / (1 + dist / 70), this.pan(pan), .6);
  }
  horn(dist = 20, pan = 0) {
    if (!this.ready || this.ctx.currentTime < this.lastHorn + .28) return;
    this.lastHorn = this.ctx.currentTime;
    this.playAt('horn', dist, pan, .72);
  }
  railHorn(distance,pan) {
    if (!this.ready) return;
    const t=this.ctx.currentTime, out=this.pan(pan);
    const level=.062/(1+distance/115);
    for (const hz of [226,279,348,442]) {
      const osc=this.ctx.createOscillator(), gain=this.ctx.createGain();
      osc.type='triangle';
      osc.frequency.value=hz;
      osc.frequency.linearRampToValueAtTime(.975*hz,t+1.35);
      gain.gain.setValueAtTime(0,t);
      gain.gain.linearRampToValueAtTime(level,t+.13);
      gain.gain.setValueAtTime(level*.94,t+1.06);
      gain.gain.exponentialRampToValueAtTime(.0001,t+1.55);
      osc.connect(gain).connect(out); osc.start(t); osc.stop(t+1.6);
    }
  }
  splash(distance,pan) {
    if (!this.ready) return;
    const output=this.pan(pan), t=this.ctx.currentTime, k=1/(1+distance/60);
    // Displacement below the surface, breaking crest, then fine spray.
    // A slower attack lets successive cars feed the same wash of water.
    const c=this.ctx, scale=.85+Math.random()*.32;
    const wash=(delay,attack,duration,lo,hi,level)=>{
      const src=c.createBufferSource(), f=c.createBiquadFilter(), env=c.createGain();
      src.buffer=this.white; src.loop=true; src.playbackRate.value=scale;
      const start=t+delay, end=start+duration*scale;
      f.type='lowpass'; f.Q.value=-3;
      f.frequency.setValueAtTime(lo,start);
      f.frequency.exponentialRampToValueAtTime(hi,start+attack);
      f.frequency.exponentialRampToValueAtTime(lo,end);
      env.gain.setValueAtTime(0,start);
      env.gain.linearRampToValueAtTime(level*k,start+attack);
      env.gain.exponentialRampToValueAtTime(.001,end);
      src.connect(f).connect(env).connect(output);
      src.start(start,Math.random()); src.stop(end);
    };
    wash(0,.055,.99,95,320,1.3);
    wash(.08,.23,2.4,350,1950,.49);
    wash(.28,.41,2.7,1350,5800,.14);
  }
  glass(strength,position) {
    if (!this.ready) return;
    const out=this.pan(position*1.5-.75), t=this.ctx.currentTime;
    this.thud(.42*strength,0,174);
    this.noise(t,.114,'highpass',1250,.55*strength,out);
    for (let i=0;i<16;i++) {
      const k=Math.random();
      this.noise(t+.03+.28*k*k,.08+.11*k,'bandpass',2450+Math.random()*5800,(.31-.19*k)*strength,out,8);
    }
  }
  quakeHit() { if (!this.ready) return; this.thud(.74, 0, 40); this.groan(0.8, -0.6); this.groan(0.8, 0.6); }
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
    for (let i = 0; i < 3; i++) { const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = i % 2 ? 880 : 660; const g = c.createGain(); const w = t + i * 0.18;
      g.gain.setValueAtTime(0.0001, w); g.gain.exponentialRampToValueAtTime(0.12, w + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, w + 0.15); o.connect(g).connect(this.master); o.start(w); o.stop(w + 0.16); } }
}
