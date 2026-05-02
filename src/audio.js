/**
 * Synthèse audio procédurale : clic, choc de quilles, roulement, strike fanfare.
 * Utilise WebAudio API (pas besoin de fichiers externes).
 */
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.rollSrc = null;
    this.rollGain = null;
    this.enabled = true;
  }

  _ensureCtx() {
    if (this.ctx) return;
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.7;
    this.masterGain.connect(this.ctx.destination);
  }

  /**
   * Démarrer le contexte (suite à une interaction)
   */
  unlock() {
    this._ensureCtx();
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  /**
   * Bruit de roulement de la boule sur la piste, intensité 0..1
   */
  rollNoise(intensity) {
    if (!this.enabled) return;
    this._ensureCtx();
    if (!this.rollSrc) {
      const bufferSize = 2 * this.ctx.sampleRate;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * 0.4;
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 220;
      filter.Q.value = 1;

      const gain = this.ctx.createGain();
      gain.gain.value = 0;

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      noise.start();

      this.rollSrc = noise;
      this.rollGain = gain;
      this.rollFilter = filter;
    }
    const target = Math.min(intensity, 1) * 0.35;
    this.rollGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.05);
    this.rollFilter.frequency.setTargetAtTime(180 + intensity * 400, this.ctx.currentTime, 0.05);
  }

  stopRoll() {
    if (this.rollGain) {
      this.rollGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    }
  }

  /**
   * Choc d'une quille (impact sec)
   */
  pinHit(strength = 1) {
    if (!this.enabled) return;
    this._ensureCtx();
    const now = this.ctx.currentTime;

    // Composante haute (claquement)
    const osc1 = this.ctx.createOscillator();
    osc1.type = 'square';
    osc1.frequency.setValueAtTime(450 + Math.random() * 150, now);
    osc1.frequency.exponentialRampToValueAtTime(80, now + 0.1);

    const g1 = this.ctx.createGain();
    g1.gain.setValueAtTime(0.0001, now);
    g1.gain.exponentialRampToValueAtTime(0.4 * strength, now + 0.005);
    g1.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

    osc1.connect(g1);
    g1.connect(this.masterGain);
    osc1.start(now);
    osc1.stop(now + 0.2);

    // Composante bois (résonance)
    const osc2 = this.ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(180, now);
    osc2.frequency.exponentialRampToValueAtTime(60, now + 0.2);

    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.0001, now);
    g2.gain.exponentialRampToValueAtTime(0.25 * strength, now + 0.01);
    g2.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);

    osc2.connect(g2);
    g2.connect(this.masterGain);
    osc2.start(now);
    osc2.stop(now + 0.32);

    // Bruit blanc court (clatter)
    const bufferSize = this.ctx.sampleRate * 0.15;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufferSize, 3);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const nf = this.ctx.createBiquadFilter();
    nf.type = 'bandpass';
    nf.frequency.value = 1500;
    nf.Q.value = 2;
    const ng = this.ctx.createGain();
    ng.gain.value = 0.3 * strength;
    noise.connect(nf);
    nf.connect(ng);
    ng.connect(this.masterGain);
    noise.start(now);
  }

  /**
   * Lâcher de la boule (impact sourd)
   */
  ballDrop() {
    if (!this.enabled) return;
    this._ensureCtx();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(60, now);
    osc.frequency.exponentialRampToValueAtTime(30, now + 0.3);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.6, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.45);
  }

  /**
   * Fanfare de strike : accord majeur ascendant
   */
  strikeFanfare() {
    if (!this.enabled) return;
    this._ensureCtx();
    const now = this.ctx.currentTime;
    const notes = [261.63, 329.63, 392.00, 523.25];   // C E G C
    notes.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const g = this.ctx.createGain();
      const start = now + i * 0.06;
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(0.3, start + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.5);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.55);
    });
  }

  /**
   * Son du dalot (gutter ball - sourd et triste)
   */
  gutterSound() {
    if (!this.enabled) return;
    this._ensureCtx();
    const now = this.ctx.currentTime;
    const notes = [392, 369.99, 349.23];     // descendant
    notes.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      const g = this.ctx.createGain();
      const start = now + i * 0.12;
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(0.15, start + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.4);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.45);
    });
  }

  /**
   * Bip d'interface
   */
  beep(freq = 600, duration = 0.08) {
    if (!this.enabled) return;
    this._ensureCtx();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(0.18, now + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }
}
