import { T_HANDOFF } from './sim/constants.js';
import { trafficReports } from './regionalCaptions.js';

// Each block contains one take plus silence. The studio keeps running
// underneath it, so both ends of a window must fall between sentences.
const block = 6;
const opening = { take: 0, start: 4.55, end: 9.95 };
const handoff = { take: 1, start: T_HANDOFF, end: 27.48 };
const slots = (take, ...pairs) => pairs.map(([start, end]) => ({ take, start, end }));
const local = {
  second: slots(2, [32.95, 38.85], [38.9, 44.9], [44.95, 50.12], [57.2, 62.65]),
  crossing: slots(3, [62.7, 68.65], [68.7, 74.65], [83.23, 89.15]),
};
const vigie = {
  second: slots(2, [47.55, 52.85], [62.65, 67.65]),
  crossing: slots(3, [67.65, 73.65], [83.25, 89.25]),
};
const jasette = {
  second: slots(2, [38.4, 43.4], [57.05, 62.65]),
  crossing: slots(3, [62.7, 68.25], [83.45, 89.45]),
};
const channel = slots(3, [101.5, 107.5], [107.8, 113.8], [119.75, 125.35], [149.25, 155.25]);
const island = slots(4, [168.25, 174.15], [180.75, 186.65], [211.85, 217.8]);

// Use the first available window after the panel actually loses support.
// Persistent timestamps make this independent of polling, pauses, the
// starting grid and whether a different station was playing at the time.
function after(windows, opened, time) {
  if (opened < 0) return;
  const next = windows.find(slot => slot.start >= opened + .4);
  if (next && time >= next.start && time < next.end) return next;
}

export function bulletinAt({ route, time, gaps }, programme) {
  // Fred's phone-in story spans the opening and the handoff.
  if (programme !== 'talk') {
    if (time >= opening.start && time < opening.end) return opening;
    if (time >= handoff.start && time < handoff.end) return handoff;
  }
  if (time < 32.95) return;
  const windows = programme === 'info' ? vigie : programme === 'talk' ? jasette : local;
  if (time < windows.crossing[0].start) return after(windows.second, gaps[1].open, time);

  if (route === 'cf') {
    return after(channel, gaps[4].open, time) ?? after(island, gaps[7].open, time);
  }

  // The reports on the two outer edges require both openings. The
  // Victoria freight train stops at 48 s independently of road traffic.
  let opened = gaps[3].open;
  if (route === 'vi') opened = 48;
  if (route === 'jc' || route === 'pl' || route === 'ch') {
    const other = gaps[route === 'ch' ? 2 : 4].open;
    if (opened < 0 || other < 0) return;
    opened = Math.max(opened, other);
  }
  return after(windows.crossing, opened, time);
}

export class TrafficReports {
  constructor(audio) {
    this.audio = audio;
  }

  tune(route) {
    if (route === this.route) return;
    this.stop();
    this.route = route;
    this.controller?.abort();
    const controller = this.controller = new AbortController();
    this.buffer = null;
    this.failed = false;
    this.bytes = fetch('assets/radio/traffic-' + route + '.mp3', { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error('Traffic report unavailable');
        return response.arrayBuffer();
      }).catch(() => null);
    this.decoding = false;
    if (this.audio.ctx) this.decode();
  }

  // Web Audio only exists after the first gesture. Ignore late responses
  // from previous bridges, including if the player has since returned.
  async decode() {
    if (this.decoding) return;
    this.decoding = true;
    const request = this.bytes;
    try {
      const data = await request;
      if (request !== this.bytes) return;
      if (!data) throw new Error('Traffic report unavailable');
      const buffer = await this.audio.ctx.decodeAudioData(data);
      if (request === this.bytes) this.buffer = buffer;
    } catch {
      if (request === this.bytes) this.failed = true;
    }
  }

  stop() {
    if (this.source) {
      this.source.stop();
      this.source.disconnect();
      this.source = null;
    }
    if (this.studio) {
      this.studio.setTargetAtTime(1, this.audio.ctx.currentTime, .008);
      this.studio = null;
    }
    this.slot = null;
  }

  sync(slot, time, studio, output) {
    const ctx = this.audio.ctx;
    if (!slot || this.failed) {
      if (this.slot) this.stop();
      return;
    }
    const elapsed = time - slot.start;
    if (this.slot === slot && this.source && Math.abs(ctx.currentTime - this.started - elapsed) < .18) return;
    if (this.slot !== slot || this.source) {
      this.stop();
      this.slot = slot;
      this.studio = studio.gain;
      this.studio.setTargetAtTime(0, ctx.currentTime, .007);
    }
    if (!this.buffer) return;
    this.source = ctx.createBufferSource();
    this.source.buffer = this.buffer;
    this.source.connect(output);
    this.started = ctx.currentTime - elapsed;
    this.source.start(0, slot.take * block + elapsed, slot.end - time);
  }

  caption(slot, lang) {
    return trafficReports[this.route][slot.take][lang === 'fr' ? 0 : 1];
  }
}
