// Web Audio engine: synchronous gesture unlock, buffer caching, sequential voice, and tactile SFX.
class AudioEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.buffers = new Map();
    this.loading = new Map();
    this.activeSources = [];
    this.seqToken = 0;
  }

  ensureContext() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    // Play a 1-sample silent buffer synchronously inside user gesture to unlock iPad Safari
    try {
      const buf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
    } catch {}
  }

  setEnabled(on) {
    this.enabled = !!on;
    if (!this.enabled) this.stopSpeech();
  }

  stopSpeech() {
    this.seqToken++;
    for (const src of this.activeSources) {
      try { src.stop(); } catch {}
    }
    this.activeSources = [];
  }

  async loadClip(key) {
    if (this.buffers.has(key)) return this.buffers.get(key);
    if (this.loading.has(key)) return this.loading.get(key);
    const ext = key.endsWith('.wav') || key.endsWith('.m4a') ? '' : '.m4a';
    const url = `assets/audio/${key}${ext}`;
    const p = (async () => {
      try {
        const ctx = this.ensureContext();
        if (!ctx) return null;
        const res = await fetch(url);
        if (!res.ok) return null;
        const arr = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arr);
        this.buffers.set(key, decoded);
        return decoded;
      } catch {
        return null;
      } finally {
        this.loading.delete(key);
      }
    })();
    this.loading.set(key, p);
    return p;
  }

  preload(...keys) {
    keys.forEach(k => { if (k) this.loadClip(k); });
  }

  async playSequence(keys, gapSec = 0.1) {
    if (!this.enabled || !keys.length) return;
    this.unlock();
    this.stopSpeech();
    const token = ++this.seqToken;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const decoded = await Promise.all(keys.filter(Boolean).map(k => this.loadClip(k)));
    if (token !== this.seqToken || !this.enabled) return;

    let when = ctx.currentTime + 0.02;
    for (const buf of decoded) {
      if (!buf) continue;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const gain = ctx.createGain();
      gain.gain.value = 1.0;
      src.connect(gain);
      gain.connect(ctx.destination);
      src.start(when);
      this.activeSources.push(src);
      src.onended = () => {
        const idx = this.activeSources.indexOf(src);
        if (idx >= 0) this.activeSources.splice(idx, 1);
      };
      when += buf.duration + gapSec;
    }
  }

  // Synthesized tactile sound effects (no network/asset latency)
  _tone(freqStart, freqEnd, duration, type = 'sine', vol = 0.2, delay = 0) {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t + duration);
    }
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  playKeypad(digit = 0) {
    const scale = [523.25, 587.33, 659.25, 698.46, 783.99, 880.0, 987.77, 1046.5, 1174.66, 1318.5];
    const f = scale[Math.abs(digit) % scale.length];
    this._tone(f, f * 1.02, 0.12, 'triangle', 0.22);
  }

  playDingDong() {
    this._tone(659.25, 659.25, 0.28, 'sine', 0.24, 0);
    this._tone(523.25, 523.25, 0.42, 'sine', 0.24, 0.18);
  }

  playDoorWhoosh() {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const len = Math.floor(ctx.sampleRate * 0.28);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(360, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(980, ctx.currentTime + 0.25);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  }

  playPop(step = 1) {
    const base = 360 + ((step - 1) % 10) * 55;
    this._tone(base, base * 2.1, 0.09, 'sine', 0.28);
  }

  playSplash() {
    this._tone(420, 760, 0.14, 'sine', 0.2, 0);
    this._tone(560, 920, 0.12, 'sine', 0.14, 0.07);
  }

  playBell() {
    this._tone(1174.66, 1174.66, 0.45, 'sine', 0.22, 0);
    this._tone(1760.0, 1760.0, 0.35, 'triangle', 0.1, 0.01);
  }

  playHonk(idx = 0) {
    const base = idx % 3 === 1 ? 520 : idx % 3 === 2 ? 360 : 440;
    this._tone(base, base * 1.01, 0.11, 'sawtooth', 0.14, 0);
    this._tone(base * 1.25, base * 1.26, 0.14, 'triangle', 0.16, 0.13);
  }

  playDig(idx = 0) {
    const notes = [880, 1046.5, 1174.66, 1318.51, 1567.98];
    const f = notes[idx % notes.length];
    this._tone(300, 180, 0.07, 'triangle', 0.2, 0);
    this._tone(f, f * 1.05, 0.24, 'sine', 0.2, 0.05);
    this._tone(f * 1.5, f * 1.5, 0.18, 'triangle', 0.12, 0.1);
  }

  playSwim(idx = 0) {
    const base = 340 + (idx % 5) * 65;
    this._tone(base, base * 1.65, 0.11, 'sine', 0.22, 0);
    this._tone(base * 1.3, base * 2.0, 0.11, 'sine', 0.16, 0.09);
  }

  playWiggle() {
    this._tone(420, 620, 0.09, 'sine', 0.2, 0);
    this._tone(620, 380, 0.09, 'sine', 0.2, 0.09);
    this._tone(380, 680, 0.12, 'sine', 0.2, 0.18);
  }

  playSpin() {
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      this._tone(f, f * 1.04, 0.1, 'triangle', 0.18, i * 0.055);
    });
  }

  playHalfway() {
    [523.25, 659.25, 783.99].forEach((f, i) => {
      this._tone(f, f * 1.02, 0.2, 'triangle', 0.2, i * 0.07);
    });
  }

  playNote(idx = 0) {
    const notes = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
    const f = notes[idx % notes.length];
    this._tone(f, f * 1.03, 0.26, 'sine', 0.22);
  }

  playStar(idx = 0) {
    const notes = [783.99, 880, 1046.5, 1174.66, 1318.51];
    const f = notes[idx % notes.length];
    this._tone(f, f * 1.01, 0.3, 'triangle', 0.2, 0);
    this._tone(f * 1.5, f * 1.5, 0.2, 'sine', 0.1, 0.05);
  }

  playAnimalSfx(sfx) {
    if (sfx === 'ribbit') {
      this._tone(190, 320, 0.09, 'sawtooth', 0.12, 0);
      this._tone(220, 380, 0.1, 'sawtooth', 0.12, 0.12);
    } else if (sfx === 'quack') {
      this._tone(360, 260, 0.12, 'sawtooth', 0.12, 0);
      this._tone(340, 240, 0.14, 'sawtooth', 0.12, 0.16);
    } else if (sfx === 'hop') {
      this._tone(320, 680, 0.14, 'sine', 0.2, 0);
    } else if (sfx === 'drum') {
      this._tone(160, 75, 0.16, 'triangle', 0.32, 0);
    } else if (sfx === 'chomp') {
      this._tone(240, 140, 0.08, 'triangle', 0.22, 0);
      this._tone(260, 150, 0.08, 'triangle', 0.22, 0.12);
    } else if (sfx === 'bell') {
      this.playBell();
    } else if (sfx === 'splash') {
      this.playSplash();
    } else if (sfx === 'pop') {
      this.playPop(3);
    } else if (sfx === 'dig') {
      this.playDig(2);
    } else if (sfx === 'honk') {
      this.playHonk(0);
    } else if (sfx === 'star') {
      this.playStar(3);
    } else {
      this.playStar(2);
    }
  }

  playCelebration() {
    [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) => {
      this._tone(f, f, 0.28, 'triangle', 0.2, i * 0.08);
    });
  }
}

export const audioEngine = new AudioEngine();
