/**
 * Procedural Web Audio API sound synthesizer for The Magic Plant Journey.
 * Works completely offline with zero external audio files.
 * Strictly honors the mute toggle: nothing plays and active loops stop immediately when muted.
 */
export class SoundManager {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.ambienceGain = null;
    this.waterGain = null;
    this.enabled = true;
    this.unlocked = false;
    this.ambienceStarted = false;
    this.waterSource = null;
    this.birdTimer = null;
    this.activeNodes = new Set();
    this.lastGrowthChimeAt = 0;

    // Load saved mute preference
    try {
      const saved = localStorage.getItem('mpj_sound_enabled');
      if (saved !== null) this.enabled = saved === 'true';
    } catch {
      // Ignore storage errors
    }
  }

  ensureContext() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.enabled ? 0.65 : 0;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock() {
    if (this.unlocked) return;
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.unlocked = true;
    this.startAmbience();
  }

  isEnabled() {
    return this.enabled;
  }

  setEnabled(value) {
    this.enabled = Boolean(value);
    try {
      localStorage.setItem('mpj_sound_enabled', String(this.enabled));
    } catch {
      // Ignore
    }

    if (!this.enabled) {
      this.stopWaterLoop();
      this.stopAmbience();
      if (this.masterGain && this.ctx) {
        try {
          this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
        } catch {
          this.masterGain.gain.value = 0;
        }
      }
      // Hard-stop any ringing one-shot oscillators
      for (const node of this.activeNodes) {
        try {
          node.stop?.();
          node.disconnect?.();
        } catch {
          // Already stopped
        }
      }
      this.activeNodes.clear();
      if (this.ctx && this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      }
    } else {
      const ctx = this.ensureContext();
      if (ctx && this.masterGain) {
        this.masterGain.gain.setTargetAtTime(0.65, ctx.currentTime, 0.04);
      }
      this.unlocked = true;
      this.startAmbience();
    }
  }

  toggle() {
    this.setEnabled(!this.enabled);
    if (this.enabled) {
      this.playClick();
    }
    return this.enabled;
  }

  _track(node) {
    this.activeNodes.add(node);
    const cleanup = () => this.activeNodes.delete(node);
    if ('onended' in node) {
      node.onended = cleanup;
    }
    return node;
  }

  _createNoiseBuffer(seconds = 2.0, pink = true) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    if (pink) {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
        b6 = white * 0.115926;
      }
    } else {
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * 0.45;
      }
    }
    return buf;
  }

  startAmbience() {
    if (!this.enabled || this.ambienceStarted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.ambienceStarted = true;

    // Gentle garden breeze
    try {
      const noise = ctx.createBufferSource();
      noise.buffer = this._createNoiseBuffer(3.0, true);
      noise.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      filter.Q.value = 0.7;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.14;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 160;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);

      this.ambienceGain = ctx.createGain();
      this.ambienceGain.gain.value = 0.08;

      noise.connect(filter);
      filter.connect(this.ambienceGain);
      this.ambienceGain.connect(this.masterGain);

      noise.start();
      lfo.start();
      this.ambienceNoise = noise;
      this.ambienceLfo = lfo;
    } catch {
      // Non-critical
    }

    // Periodic cheerful bird chirps
    const scheduleBird = () => {
      if (!this.enabled || !this.ambienceStarted) return;
      const delay = 3600 + Math.random() * 5200;
      this.birdTimer = window.setTimeout(() => {
        if (this.enabled && this.ambienceStarted && !document.hidden) {
          this.playBirdChirp();
        }
        scheduleBird();
      }, delay);
    };
    this.birdTimer = window.setTimeout(() => {
      if (this.enabled && this.ambienceStarted) this.playBirdChirp();
      scheduleBird();
    }, 1800);
  }

  stopAmbience() {
    this.ambienceStarted = false;
    if (this.birdTimer) {
      clearTimeout(this.birdTimer);
      this.birdTimer = null;
    }
    try { this.ambienceNoise?.stop(); } catch { /* ignore */ }
    try { this.ambienceLfo?.stop(); } catch { /* ignore */ }
    this.ambienceNoise = null;
    this.ambienceLfo = null;
  }

  playBirdChirp() {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const syllables = 2 + Math.floor(Math.random() * 2);
    const baseFreq = 2100 + Math.random() * 900;

    for (let i = 0; i < syllables; i++) {
      const t = now + i * (0.12 + Math.random() * 0.05);
      const dur = 0.085 + Math.random() * 0.03;

      const osc = this._track(ctx.createOscillator());
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, t);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * (1.28 + Math.random() * 0.25), t + dur * 0.45);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.92, t + dur);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.065, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    }
  }

  _playTone({ freq, endFreq, type = 'sine', duration = 0.16, gain = 0.2, delay = 0, attack = 0.012 }) {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime + delay;

    const osc = this._track(ctx.createOscillator());
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, t + duration);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);

    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + duration + 0.03);
  }

  playClick() {
    this._playTone({ freq: 560, endFreq: 760, type: 'triangle', duration: 0.075, gain: 0.16 });
  }

  playSoftPop() {
    this._playTone({ freq: 380, endFreq: 680, type: 'sine', duration: 0.11, gain: 0.18 });
  }

  playCardPickup() {
    this._playTone({ freq: 440, endFreq: 590, type: 'sine', duration: 0.08, gain: 0.14 });
  }

  playDig() {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Crunchy soft soil rustle
    const noise = this._track(ctx.createBufferSource());
    noise.buffer = this._createNoiseBuffer(0.35, true);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(240, now + 0.3);
    filter.Q.value = 1.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.38, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + 0.35);

    this._playTone({ freq: 180, endFreq: 95, type: 'triangle', duration: 0.14, gain: 0.22 });
  }

  playSeedDrop() {
    this._playTone({ freq: 520, endFreq: 310, type: 'sine', duration: 0.12, gain: 0.2 });
    this._playTone({ freq: 660, endFreq: 880, type: 'triangle', duration: 0.18, gain: 0.12, delay: 0.08 });
  }

  startWaterLoop() {
    if (!this.enabled || this.waterSource) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = this._createNoiseBuffer(1.5, false);
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1150, now);
    filter.Q.value = 0.85;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.12);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    noise.start(now);

    this.waterSource = noise;
    this.waterGain = gain;
    this.waterDropInterval = window.setInterval(() => {
      if (!this.enabled || !this.waterSource) return;
      const f = 520 + Math.random() * 540;
      this._playTone({ freq: f, endFreq: f * 1.45, type: 'sine', duration: 0.055, gain: 0.07 });
    }, 110);
  }

  stopWaterLoop() {
    if (this.waterDropInterval) {
      clearInterval(this.waterDropInterval);
      this.waterDropInterval = null;
    }
    if (this.waterSource) {
      const src = this.waterSource;
      const gain = this.waterGain;
      this.waterSource = null;
      this.waterGain = null;
      try {
        if (gain && this.ctx) {
          gain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.06);
          window.setTimeout(() => {
            try { src.stop(); src.disconnect(); } catch { /* ignore */ }
          }, 180);
        } else {
          src.stop();
        }
      } catch {
        // Ignore
      }
    }
  }

  playSunActivate() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this._playTone({ freq: n, type: 'sine', duration: 0.55, gain: 0.14, delay: i * 0.07, attack: 0.03 });
    });
    this._playTone({ freq: 1318.5, type: 'triangle', duration: 0.65, gain: 0.09, delay: 0.28, attack: 0.05 });
  }

  playAirSwirl() {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const noise = this._track(ctx.createBufferSource());
    noise.buffer = this._createNoiseBuffer(0.9, true);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(360, now);
    filter.frequency.exponentialRampToValueAtTime(1250, now + 0.45);
    filter.frequency.exponentialRampToValueAtTime(480, now + 0.85);
    filter.Q.value = 1.8;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 0.22);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.86);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + 0.88);
    this._playTone({ freq: 784, endFreq: 1046.5, type: 'sine', duration: 0.35, gain: 0.09, delay: 0.1 });
  }

  playGrowthSparkle(progress = 0.5) {
    if (!this.enabled) return;
    const nowMs = performance.now();
    if (nowMs - this.lastGrowthChimeAt < 260) return;
    this.lastGrowthChimeAt = nowMs;

    const scale = [392.0, 440.0, 493.88, 523.25, 587.33, 659.25, 783.99, 880.0, 987.77, 1046.5];
    const idx = Math.min(scale.length - 1, Math.floor(progress * scale.length));
    const freq = scale[idx];
    this._playTone({ freq, type: 'sine', duration: 0.28, gain: 0.11 });
    this._playTone({ freq: freq * 1.5, type: 'triangle', duration: 0.22, gain: 0.055, delay: 0.04 });
  }

  playBloom() {
    const chord = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98];
    chord.forEach((f, i) => {
      this._playTone({ freq: f, type: 'sine', duration: 0.9, gain: 0.13, delay: i * 0.08, attack: 0.04 });
      this._playTone({ freq: f * 2, type: 'triangle', duration: 0.45, gain: 0.04, delay: i * 0.08 + 0.05, attack: 0.02 });
    });
    this.playBirdChirp();
  }

  playCorrect() {
    this._playTone({ freq: 523.25, type: 'triangle', duration: 0.14, gain: 0.2 });
    this._playTone({ freq: 659.25, type: 'triangle', duration: 0.14, gain: 0.2, delay: 0.08 });
    this._playTone({ freq: 783.99, type: 'sine', duration: 0.28, gain: 0.22, delay: 0.16 });
  }

  playWrong() {
    this._playTone({ freq: 290, endFreq: 220, type: 'triangle', duration: 0.18, gain: 0.16 });
    this._playTone({ freq: 230, endFreq: 185, type: 'sine', duration: 0.22, gain: 0.14, delay: 0.12 });
  }

  playLevelComplete() {
    const melody = [
      { f: 523.25, d: 0.12, t: 0.0 },
      { f: 659.25, d: 0.12, t: 0.11 },
      { f: 783.99, d: 0.14, t: 0.22 },
      { f: 1046.5, d: 0.42, t: 0.35 },
      { f: 783.99, d: 0.14, t: 0.56 },
      { f: 1046.5, d: 0.65, t: 0.69 },
    ];
    melody.forEach((n) => {
      this._playTone({ freq: n.f, type: 'triangle', duration: n.d, gain: 0.2, delay: n.t });
      this._playTone({ freq: n.f * 0.5, type: 'sine', duration: n.d * 1.1, gain: 0.1, delay: n.t });
    });
  }
}
