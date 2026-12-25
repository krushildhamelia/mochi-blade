// Cozy procedural Web Audio synthesizer (zero external audio files needed)

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.coinCombo = 0;
    this.lastCoinTime = 0;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _ready() {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return false;
    return true;
  }

  _tone({ type = 'sine', freq = 440, freqEnd = null, dur = 0.12, gain = 0.12, delay = 0 }) {
    if (!this._ready()) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (freqEnd !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + dur);
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  _noise(dur = 0.1, gain = 0.08, cutoff = 1800) {
    if (!this._ready()) return;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, this.ctx.currentTime);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, this.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.ctx.destination);
    src.start();
  }

  jump() {
    this._tone({ type: 'triangle', freq: 270, freqEnd: 560, dur: 0.14, gain: 0.14 });
  }

  doubleJump() {
    this._tone({ type: 'sine', freq: 440, freqEnd: 880, dur: 0.14, gain: 0.13 });
    this._tone({ type: 'triangle', freq: 620, freqEnd: 1120, dur: 0.1, gain: 0.07, delay: 0.03 });
  }

  dash() {
    this._noise(0.16, 0.12, 2200);
    this._tone({ type: 'triangle', freq: 340, freqEnd: 160, dur: 0.15, gain: 0.09 });
  }

  slash(giant = false) {
    this._noise(giant ? 0.16 : 0.11, giant ? 0.14 : 0.09, giant ? 3200 : 2500);
    this._tone({
      type: 'sawtooth',
      freq: giant ? 520 : 680,
      freqEnd: giant ? 140 : 220,
      dur: giant ? 0.16 : 0.1,
      gain: giant ? 0.09 : 0.06,
    });
  }

  hitEnemy() {
    this._tone({ type: 'square', freq: 220, freqEnd: 95, dur: 0.09, gain: 0.09 });
    this._tone({ type: 'triangle', freq: 520, freqEnd: 780, dur: 0.08, gain: 0.08, delay: 0.02 });
  }

  stomp() {
    this._tone({ type: 'sine', freq: 320, freqEnd: 680, dur: 0.12, gain: 0.14 });
    this._tone({ type: 'square', freq: 180, freqEnd: 90, dur: 0.07, gain: 0.07 });
  }

  crateBreak() {
    this._noise(0.14, 0.13, 1200);
    this._tone({ type: 'triangle', freq: 190, freqEnd: 75, dur: 0.11, gain: 0.12 });
  }

  bounce() {
    this._tone({ type: 'sine', freq: 200, freqEnd: 760, dur: 0.24, gain: 0.16 });
    this._tone({ type: 'triangle', freq: 360, freqEnd: 880, dur: 0.18, gain: 0.08, delay: 0.05 });
  }

  coin() {
    const now = performance.now();
    if (now - this.lastCoinTime < 900) {
      this.coinCombo = Math.min(8, this.coinCombo + 1);
    } else {
      this.coinCombo = 0;
    }
    this.lastCoinTime = now;
    const base = 660 * Math.pow(1.06, this.coinCombo);
    this._tone({ type: 'sine', freq: base, freqEnd: base * 1.25, dur: 0.09, gain: 0.09 });
    this._tone({ type: 'sine', freq: base * 1.5, dur: 0.11, gain: 0.07, delay: 0.05 });
  }

  powerup() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((f, i) => {
      this._tone({ type: 'triangle', freq: f, dur: 0.14, gain: 0.1, delay: i * 0.055 });
    });
  }

  switchClick() {
    this._tone({ type: 'triangle', freq: 420, freqEnd: 620, dur: 0.12, gain: 0.12 });
    this._tone({ type: 'sine', freq: 840, dur: 0.16, gain: 0.09, delay: 0.08 });
  }

  hurt() {
    this._tone({ type: 'sawtooth', freq: 210, freqEnd: 85, dur: 0.2, gain: 0.12 });
    this._noise(0.1, 0.09, 900);
  }

  shieldBreak() {
    this._tone({ type: 'sine', freq: 880, freqEnd: 320, dur: 0.22, gain: 0.12 });
    this._noise(0.12, 0.08, 3000);
  }

  levelUp() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((f, i) => {
      this._tone({ type: 'triangle', freq: f, dur: 0.22, gain: 0.11, delay: i * 0.075 });
    });
  }

  stageClear() {
    const notes = [392, 523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      this._tone({ type: 'sine', freq: f, dur: 0.28, gain: 0.12, delay: i * 0.09 });
    });
  }
}

export const sound = new SoundEngine();
