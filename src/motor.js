// Short, correlated loop joins baked into the files. All voices run at once.
// Change pitch with shaft speed and timbre with load, separately from road noise.
const clips = ['idle', 'cruise', 'load'];
const clamp = v => Math.max(0, Math.min(1, v));
function blend(x) {
  const k = clamp(x);
  return k * k * (3 - 2 * k);
}

export class Motor {
  constructor() {
    this.voices = [];
    this.samples = Promise.all(clips.map(async name => {
      const response = await fetch('assets/motor/' + name + '.wav');
      if (!response.ok) throw new Error(name + ' sample returned ' + response.status);
      return response.arrayBuffer();
    })).catch(err => this.failed(err));
  }
  failed(err) {
    this.error = String(err);
    console.warn('Motor audio unavailable', err);
  }
  async start(ctx, out) {
    const samples = await this.samples;
    if (!samples) return;
    try {
      const buffers = await Promise.all(samples.map(raw => ctx.decodeAudioData(raw)));
      this.filter = ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.Q.value = -.6;
      this.filter.connect(out);
      for (const buffer of buffers) {
        const source = ctx.createBufferSource(), gain = ctx.createGain();
        source.buffer = buffer; source.loop = true; gain.gain.value = 0;
        source.connect(gain).connect(this.filter);
        source.start();
        this.voices.push({ rate: source.playbackRate, volume: gain.gain });
      }
    } catch (err) { this.failed(err); }
  }
  update(st, time) {
    if (!this.voices.length) return;
    const rpm = st.rpm;
    const pedal = st.throttle * (1 - .68 * Math.sin(Math.PI * st.shift / .29));
    const idle = 1 - blend((rpm - 820) / 900);
    const pull = blend((rpm - 1500) / 3000);
    const level = (st.remote ? .045 : st.inside ? .73 : .99) * (st.ended ? .32 : 1);
    const gain = [
      Math.sqrt(idle) * .31,
      Math.sqrt((1 - idle) * (1 - .72 * pull)) * (.26 + .16 * pedal),
      Math.sqrt(pull) * (.115 + .37 * pedal) + .07 * pedal * (1 - idle),
    ];
    // The cruise take carries a clear six-cylinder harmonic pair at 65/130 Hz.
    const rates = [.85 + (rpm - 800) / 1680, rpm / 1700, rpm / 3400];
    for (let i = 0; i < 3; i++) {
      const voice = this.voices[i];
      voice.rate.setTargetAtTime(Math.max(.55, Math.min(i === 1 ? 2.7 : 1.85, rates[i])), time, .049);
      voice.volume.setTargetAtTime(level * gain[i], time, .071);
    }
    this.filter.frequency.setTargetAtTime((st.inside ? 780 : 2300) + pedal * (st.inside ? 670 : 1400), time, .13);
  }
}
