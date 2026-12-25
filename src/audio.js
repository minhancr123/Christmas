/**
 * A tiny home-made music box.
 * "Jingle Bells" (public domain) arranged as a slow, cosy music-box lullaby:
 * glassy bells for the melody, warm pads, soft bass and a dusting of sleigh bells.
 * Everything is synthesised with the Web Audio API — no audio files needed.
 */

const NOTE_INDEX = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };

function midi(name) {
  const m = /^([A-G]#?)(-?\d)$/.exec(name);
  return NOTE_INDEX[m[1]] + (parseInt(m[2], 10) + 1) * 12;
}
function freq(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

// melody: [note, beats]
const MELODY = [
  // Jingle bells, jingle bells, jingle all the way
  ['E4', 1], ['E4', 1], ['E4', 2],
  ['E4', 1], ['E4', 1], ['E4', 2],
  ['E4', 0.5], ['G4', 0.5], ['C4', 0.5], ['D4', 0.5], ['E4', 2],
  ['F4', 1], ['F4', 0.5], ['F4', 0.5], ['F4', 2],
  // Oh what fun it is to ride in a one-horse open sleigh, hey!
  ['F4', 1], ['F4', 0.5], ['F4', 0.5], ['E4', 1], ['E4', 1],
  ['E4', 0.5], ['D4', 0.5], ['D4', 0.5], ['E4', 0.5], ['D4', 0.5], ['G4', 1.5],
  // Jingle bells, jingle bells, jingle all the way
  ['E4', 1], ['E4', 1], ['E4', 2],
  ['E4', 1], ['E4', 1], ['E4', 2],
  ['E4', 0.5], ['G4', 0.5], ['C4', 0.5], ['D4', 0.5], ['E4', 2],
  ['F4', 1], ['F4', 0.5], ['F4', 0.5], ['F4', 2],
  // Oh what fun it is to ride in a one-horse open sleigh
  ['F4', 1], ['F4', 0.5], ['F4', 0.5], ['E4', 1], ['E4', 1],
  ['G4', 1], ['G4', 0.5], ['F4', 0.5], ['D4', 0.5], ['C4', 1.5],
];

// one chord per bar (12 bars), spread warmly underneath the melody
const BARS = [
  { chord: ['C3', 'G3', 'B3', 'E4'], bass: 'C2', arp: ['C5', 'E5', 'G5', 'E5', 'C5', 'G4', 'E5', 'G5'] },
  { chord: ['C3', 'G3', 'B3', 'E4'], bass: 'C2', arp: ['C5', 'E5', 'G5', 'E5', 'C5', 'G4', 'E5', 'G5'] },
  { chord: ['C3', 'G3', 'C4', 'E4'], bass: 'C2', arp: ['C5', 'E5', 'G5', 'C6', 'G5', 'E5', 'C5', 'E5'] },
  { chord: ['F3', 'C4', 'E4', 'A4'], bass: 'F2', arp: ['F5', 'A5', 'C6', 'A5', 'F5', 'C5', 'A5', 'C6'] },
  { chord: ['F3', 'C4', 'E4', 'A4'], bass: 'F2', arp: ['F5', 'A5', 'C6', 'A5', 'F5', 'C5', 'A5', 'C6'] },
  { chord: ['G3', 'D4', 'G4', 'B4'], bass: 'G2', arp: ['G5', 'B5', 'D6', 'B5', 'G5', 'D5', 'B5', 'D6'] },
  { chord: ['C3', 'G3', 'C4', 'E4'], bass: 'C2', arp: ['C5', 'E5', 'G5', 'E5', 'C5', 'G4', 'E5', 'G5'] },
  { chord: ['C3', 'G3', 'C4', 'E4'], bass: 'C2', arp: ['C5', 'E5', 'G5', 'E5', 'C5', 'G4', 'E5', 'G5'] },
  { chord: ['C3', 'G3', 'C4', 'E4'], bass: 'C2', arp: ['C5', 'E5', 'G5', 'C6', 'G5', 'E5', 'C5', 'E5'] },
  { chord: ['F3', 'C4', 'E4', 'A4'], bass: 'F2', arp: ['F5', 'A5', 'C6', 'A5', 'F5', 'C5', 'A5', 'C6'] },
  { chord: ['F3', 'C4', 'E4', 'A4'], bass: 'F2', arp: ['F5', 'A5', 'C6', 'A5', 'F5', 'C5', 'A5', 'C6'] },
  { chord: ['G3', 'D4', 'G4', 'B4'], bass: 'G2', arp: ['G5', 'B5', 'D6', 'B5', 'G5', 'D5', 'B5', 'D6'] },
];
const BPM = 92;

export class MusicBox {
  constructor() {
    this.ctx = null;
    this.started = false;
    this.muted = false;
    this.volume = 0.62;
    this.loopDuration = 0;
    this._timer = null;
    this._scheduledUntil = 0;
    this._onVisibility = null;
  }

  _makeImpulse(seconds = 2.6, decay = 2.4) {
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = this.ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
    }
    return buf;
  }

  _makeNoise() {
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * 0.09);
    const buf = this.ctx.createBuffer(1, len, rate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  async start() {
    if (this.started) {
      await this.ctx?.resume();
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    const ctx = this.ctx;
    await ctx.resume();

    // master chain
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 22;
    comp.ratio.value = 3;
    comp.attack.value = 0.01;
    comp.release.value = 0.3;
    this.master.connect(comp);
    comp.connect(ctx.destination);

    // shared reverb
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this._makeImpulse(2.8, 2.4);
    this.reverbGain = ctx.createGain();
    this.reverbGain.gain.value = 0.38;
    this.reverb.connect(this.reverbGain);
    this.reverbGain.connect(this.master);

    // instruments bus
    this.dry = ctx.createGain();
    this.dry.gain.value = 0.82;
    this.dry.connect(this.master);

    this.noiseBuffer = this._makeNoise();

    // warm low-pass for the pads
    this.padFilter = ctx.createBiquadFilter();
    this.padFilter.type = 'lowpass';
    this.padFilter.frequency.value = 900;
    this.padFilter.Q.value = 0.4;
    this.padBus = ctx.createGain();
    this.padBus.gain.value = 0.5;
    this.padBus.connect(this.padFilter);
    this.padFilter.connect(this.dry);
    this.padFilter.connect(this.reverb);

    this.started = true;
    this.master.gain.linearRampToValueAtTime(this.muted ? 0 : this.volume, ctx.currentTime + 2.8);

    const beat = 60 / BPM;
    this.loopDuration = 48 * beat + 0.8;
    this.nextLoopTime = ctx.currentTime + 0.25;

    this.scheduleLoop(this.nextLoopTime);
    this.nextLoopTime += this.loopDuration;
    this._timer = setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      if (this.nextLoopTime - this.ctx.currentTime < 2.2) {
        this.scheduleLoop(this.nextLoopTime);
        this.nextLoopTime += this.loopDuration;
      }
    }, 300);

    // politely pause when the tab is hidden
    this._onVisibility = () => {
      if (!this.ctx || !this.started) return;
      if (document.hidden) this.ctx.suspend();
      else if (!this.muted) this.ctx.resume();
    };
    document.addEventListener('visibilitychange', this._onVisibility);
  }

  _route(node, dryAmount = 1, wetAmount = 1) {
    if (dryAmount > 0) {
      const g = this.ctx.createGain();
      g.gain.value = dryAmount;
      node.connect(g);
      g.connect(this.dry);
    }
    if (wetAmount > 0) {
      const g = this.ctx.createGain();
      g.gain.value = wetAmount;
      node.connect(g);
      g.connect(this.reverb);
    }
  }

  _bell(note, when, velocity = 0.16, decay = 1.6, bright = 1) {
    const ctx = this.ctx;
    const f = freq(midi(note));
    const partials = [
      { ratio: 1, gain: 1, decay: decay },
      { ratio: 2.0, gain: 0.26 * bright, decay: decay * 0.55 },
      { ratio: 3.01, gain: 0.12 * bright, decay: decay * 0.34 },
      { ratio: 4.16, gain: 0.06 * bright, decay: decay * 0.22 },
    ];
    const out = ctx.createGain();
    out.gain.value = velocity;
    this._route(out, 0.85, 0.75);

    for (const p of partials) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f * p.ratio;
      // slight detune for a hand-tuned music box shimmer
      osc.detune.value = (Math.random() - 0.5) * 5;
      const g = ctx.createGain();
      const t = when;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(p.gain, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + p.decay);
      osc.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + p.decay + 0.08);
    }
  }

  _padChord(notes, when, duration) {
    const ctx = this.ctx;
    for (const note of notes) {
      const f = freq(midi(note));
      for (const detune of [-5, 5]) {
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = f;
        osc.detune.value = detune;
        const g = ctx.createGain();
        const peak = 0.046;
        g.gain.setValueAtTime(0.0001, when);
        g.gain.linearRampToValueAtTime(peak, when + 0.85);
        g.gain.setValueAtTime(peak, when + Math.max(0.9, duration - 0.7));
        g.gain.exponentialRampToValueAtTime(0.0001, when + duration + 1.1);
        osc.connect(g);
        g.connect(this.padBus);
        osc.start(when);
        osc.stop(when + duration + 1.2);
      }
    }
  }

  _bass(note, when, duration) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq(midi(note));
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(0.16, when + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, when + duration * 0.95);
    osc.connect(g);
    this._route(g, 0.7, 0.08);
    osc.start(when);
    osc.stop(when + duration + 0.1);
  }

  _sleigh(when, velocity = 0.025) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 5200 + Math.random() * 1400;
    bp.Q.value = 1.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(velocity, when + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 0.075);
    src.connect(bp);
    bp.connect(g);
    this._route(g, 0.5, 0.7);
    src.start(when);
    src.stop(when + 0.1);
  }

  scheduleLoop(startTime) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const beat = 60 / BPM;
    const T = (beats) => startTime + beats * beat;

    // melody
    let cursor = 0;
    for (const [note, beats] of MELODY) {
      // tiny humanised timing
      const jitter = (Math.random() - 0.5) * 0.012;
      const longNote = beats >= 2;
      this._bell(note, T(cursor) + jitter, longNote ? 0.145 : 0.135, longNote ? 2.4 : 1.65, 0.9);
      // a whisper of the melody an octave up on the long notes
      if (longNote) this._bell(note, T(cursor) + 0.025, 0.035, 2.0, 0.8);
      cursor += beats;
    }
    // cursor should be 48 beats

    // harmony: one bar = 4 beats, the last 0.8s of loop has a short pause + pickup sparkle
    BARS.forEach((bar, i) => {
      const t0 = T(i * 4);
      const dur = 4 * beat;
      this._padChord(bar.chord, t0, dur);
      this._bass(bar.bass, t0, dur);
      // arpeggio sparkles on eighth notes, gently panned by alternating detune
      bar.arp.forEach((n, j) => {
        const vel = j === 0 ? 0.036 : j % 2 === 0 ? 0.026 : 0.021;
        this._bell(n, T(i * 4 + j * 0.5) + (Math.random() - 0.5) * 0.015, vel, 1.15, 0.55);
      });
      // soft sleigh dust on the off-beats
      for (let b = 0; b < 4; b++) {
        this._sleigh(T(i * 4 + b + 0.5), 0.014 + (b === 1 || b === 3 ? 0.008 : 0));
      }
    });

    // a tiny bell pickup in the breath before the loop starts again
    this._bell('G4', T(48.45), 0.05, 1.2, 0.6);
    this._bell('C5', T(48.7), 0.06, 1.2, 0.6);
  }

  /** A tiny sparkle when she is tapped or a wish is made. */
  chime() {
    if (!this.ctx || !this.started || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime + 0.015;
    const notes = ['G5', 'C6', 'E6', 'G6'];
    notes.forEach((n, i) => {
      this._bell(n, t + i * 0.065, 0.075 - i * 0.012, 1.25, 0.8);
    });
  }

  setMuted(muted) {
    this.muted = muted;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setValueAtTime(this.master.gain.value, t);
    this.master.gain.linearRampToValueAtTime(muted ? 0.0001 : this.volume, t + 0.45);
    if (!muted && this.ctx.state === 'suspended' && !document.hidden) this.ctx.resume();
  }

  async toggle() {
    if (!this.started) {
      this.muted = false;
      await this.start();
      return false;
    }
    this.setMuted(!this.muted);
    return this.muted;
  }

  dispose() {
    clearInterval(this._timer);
    if (this._onVisibility) document.removeEventListener('visibilitychange', this._onVisibility);
    this.ctx?.close();
    this.ctx = null;
    this.started = false;
  }
}
