// Studio audio scheduler for Little Fridge (v2):
// - Plays 48kHz en-US-AnaNeural .m4a clips with automatic Web Speech fallback
// - Supports waiting for active order/word speech to finish cleanly (whenCurrentDone / waitForCurrent / leadDelayMs)
// - Keeps realistic tactile foley SFX gently ducked under spoken voice
class FridgeAudioEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.buffers = new Map();
    this.loading = new Map();
    this.missing = new Set();
    this.activeSources = [];
    this.seqToken = 0;
    this.speaking = false;
    this.currentKey = '';
    this.currentDonePromise = Promise.resolve();
    this._resolveCurrentDone = null;
    this.pendingTimers = new Set();
    this.preferredVoice = null;
    this._initVoices();
    if (typeof window !== 'undefined') {
      window.__fridgeAudioLog = [];
    }
  }

  _log(event, detail = {}) {
    if (typeof window === 'undefined' || !Array.isArray(window.__fridgeAudioLog)) return;
    window.__fridgeAudioLog.push({
      t: Math.round(performance.now()),
      event,
      ...detail,
    });
    if (window.__fridgeAudioLog.length > 80) {
      window.__fridgeAudioLog.shift();
    }
  }

  _initVoices() {
    if (!('speechSynthesis' in window)) return;
    const pick = () => {
      const voices = window.speechSynthesis.getVoices() || [];
      this.preferredVoice =
        voices.find(v => /en-US/i.test(v.lang) && /Samantha|Ava|Zoe|Ana|Jenny|Google US English/i.test(v.name)) ||
        voices.find(v => /en-US/i.test(v.lang)) ||
        voices.find(v => /^en/i.test(v.lang)) ||
        null;
    };
    pick();
    window.speechSynthesis.onvoiceschanged = pick;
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

  canAutoPlay() {
    return Boolean(this.ctx && this.ctx.state === 'running');
  }

  unlock() {
    const ctx = this.ensureContext();
    if (!ctx) return;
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

  isSpeaking() {
    return this.speaking;
  }

  isPlayingKey(key) {
    return this.speaking && this.currentKey === key;
  }

  isPlayingPrefix(prefix) {
    return this.speaking && this.currentKey.startsWith(prefix);
  }

  // Review Round 3 Item 2: Protect BOTH direct orders ('order:*') AND error-correction order replays ('wrong:*')!
  isOrderSpeechActive() {
    return this.speaking && (this.currentKey.startsWith('order:') || this.currentKey.startsWith('wrong:'));
  }

  whenCurrentDone() {
    return this.speaking ? this.currentDonePromise : Promise.resolve();
  }

  _finishCurrentGate() {
    if (this._resolveCurrentDone) {
      const r = this._resolveCurrentDone;
      this._resolveCurrentDone = null;
      r();
    }
  }

  stopSpeech() {
    if (this.speaking) {
      this._log('stop', { key: this.currentKey });
    }
    this.seqToken++;
    this.speaking = false;
    this.currentKey = '';
    for (const t of this.pendingTimers) clearTimeout(t);
    this.pendingTimers.clear();
    for (const src of this.activeSources) {
      try { src.stop(); } catch {}
    }
    this.activeSources = [];
    if ('speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch {}
    }
    this._finishCurrentGate();
  }

  async loadClip(url) {
    if (!url || this.missing.has(url)) return null;
    if (this.buffers.has(url)) return this.buffers.get(url);
    if (this.loading.has(url)) return this.loading.get(url);
    const p = (async () => {
      try {
        const ctx = this.ensureContext();
        if (!ctx) return null;
        const res = await fetch(url);
        if (!res.ok) {
          this.missing.add(url);
          return null;
        }
        const arr = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arr);
        this.buffers.set(url, decoded);
        return decoded;
      } catch {
        this.missing.add(url);
        return null;
      } finally {
        this.loading.delete(url);
      }
    })();
    this.loading.set(url, p);
    return p;
  }

  preload(...urls) {
    urls.forEach(u => { if (u) this.loadClip(u); });
  }

  _wait(ms, token) {
    return new Promise(resolve => {
      const id = setTimeout(() => {
        this.pendingTimers.delete(id);
        resolve(token === this.seqToken);
      }, ms);
      this.pendingTimers.add(id);
    });
  }

  _playBuffer(buf, token) {
    return new Promise(resolve => {
      const ctx = this.ensureContext();
      if (!ctx || !buf || token !== this.seqToken) return resolve();
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const gain = ctx.createGain();
      gain.gain.value = 1.0;
      src.connect(gain);
      gain.connect(ctx.destination);
      this.activeSources.push(src);
      src.onended = () => {
        const idx = this.activeSources.indexOf(src);
        if (idx >= 0) this.activeSources.splice(idx, 1);
        resolve();
      };
      src.start();
    });
  }

  _speakFallback(text, token) {
    return new Promise(resolve => {
      if (!this.enabled || !text || token !== this.seqToken || !('speechSynthesis' in window)) {
        return resolve();
      }
      try {
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'en-US';
        utter.rate = 0.88;
        utter.pitch = 1.06;
        if (this.preferredVoice) utter.voice = this.preferredVoice;
        let settled = false;
        const done = () => {
          if (settled) return;
          settled = true;
          resolve();
        };
        utter.onend = done;
        utter.onerror = done;
        const guard = setTimeout(() => {
          this.pendingTimers.delete(guard);
          done();
        }, 2800);
        this.pendingTimers.add(guard);
        window.speechSynthesis.speak(utter);
      } catch {
        resolve();
      }
    });
  }

  /**
   * Play a sequence of voice items cleanly.
   * @param {Array<{url?: string, text?: string, gapAfterMs?: number}>} items
   * @param {object} [opts]
   * @param {string} [opts.dedupeKey] - if same key is already speaking, avoid cutting it off
   * @param {boolean} [opts.waitForCurrent=false] - wait cleanly for active voice to finish instead of cutting it off
   * @param {number} [opts.leadDelayMs=0] - pause cleanly after current speech finishes before playing items
   */
  async playVoice(items, opts = {}) {
    if (!this.enabled || !items || !items.length) return false;
    this.unlock();

    if (opts.dedupeKey && this.speaking && this.currentKey === opts.dedupeKey) {
      await this.whenCurrentDone();
      return true;
    }

    const waitToken = this.seqToken;
    if (opts.waitForCurrent && this.speaking) {
      await this.whenCurrentDone();
      if (!this.enabled || this.seqToken !== waitToken) return false;
    }

    const leadMs = Number(opts.leadDelayMs) || 0;
    if (leadMs > 0) {
      const ok = await this._wait(leadMs, waitToken);
      if (!ok || !this.enabled) return false;
    }

    this.stopSpeech();
    const token = ++this.seqToken;
    this.speaking = true;
    this.currentKey = opts.dedupeKey || '';
    this.currentDonePromise = new Promise(resolve => {
      this._resolveCurrentDone = resolve;
    });

    let completedAll = false;
    try {
      for (let i = 0; i < items.length; i++) {
        if (token !== this.seqToken || !this.enabled) return false;
        const entry = typeof items[i] === 'string' ? { url: items[i] } : items[i];
        this._log('start', { key: this.currentKey, text: entry.text || '', url: entry.url || '' });
        let played = false;
        if (entry.url) {
          const buf = await this.loadClip(entry.url);
          if (token !== this.seqToken || !this.enabled) return false;
          if (buf) {
            await this._playBuffer(buf, token);
            played = true;
          }
        }
        if (!played && entry.text) {
          await this._speakFallback(entry.text, token);
        }
        if (token !== this.seqToken || !this.enabled) return false;
        this._log('end', { key: this.currentKey, text: entry.text || '', url: entry.url || '' });
        const gap = entry.gapAfterMs ?? (i < items.length - 1 ? 80 : 0);
        if (gap > 0 && token === this.seqToken) {
          const ok = await this._wait(gap, token);
          if (!ok) return false;
        }
      }
      completedAll = token === this.seqToken && this.enabled;
      return completedAll;
    } finally {
      if (token === this.seqToken) {
        this.speaking = false;
        this.currentKey = '';
        this._finishCurrentGate();
      }
    }
  }

  // ==========================================================
  // Realistic Foley SFX (ducked gently beneath spoken voice)
  // ==========================================================
  _sfxScale() {
    return this.speaking ? 0.62 : 1.0;
  }

  _tone(freqStart, freqEnd, duration, type = 'sine', vol = 0.16, delay = 0) {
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
    const v = vol * this._sfxScale();
    gain.gain.setValueAtTime(0.0008, t);
    gain.gain.linearRampToValueAtTime(v, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  _noiseBurst(duration, freqStart, freqEnd, q = 1.6, vol = 0.16, delay = 0) {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.pow(1 - i / len, 1.8);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(freqStart, t);
    if (freqEnd !== freqStart) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(80, freqEnd), t + duration);
    }
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol * this._sfxScale(), t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(t);
  }

  playCrunch(lighter = false) {
    const scale = lighter ? 0.72 : 1.0;
    this._noiseBurst(lighter ? 0.08 : 0.11, 2400, 1100, 1.3, 0.20 * scale, 0);
    this._noiseBurst(lighter ? 0.05 : 0.07, 3600, 1800, 2.0, 0.12 * scale, 0.022);
    this._tone(210, 95, 0.065, 'triangle', 0.14 * scale, 0);
  }

  playSoftBite(lighter = false) {
    const scale = lighter ? 0.72 : 1.0;
    this._noiseBurst(0.07, 900, 420, 1.4, 0.12 * scale, 0);
    this._tone(230, 145, 0.065, 'sine', 0.12 * scale, 0);
  }

  playSip(shorter = false) {
    const dur = shorter ? 0.14 : 0.21;
    this._noiseBurst(dur, 620, 1280, 3.2, 0.085, 0);
    this._tone(280, 460, dur * 0.85, 'sine', 0.12, 0.01);
  }

  playSwallow() {
    this._tone(310, 190, 0.11, 'sine', 0.09, 0);
  }

  playTableClink() {
    this._tone(1280, 1220, 0.13, 'sine', 0.11, 0);
    this._tone(2420, 2360, 0.07, 'triangle', 0.055, 0.005);
    this._tone(190, 110, 0.055, 'triangle', 0.11, 0);
  }

  playTap(idx = 0) {
    const scale = [523.25, 587.33, 659.25, 698.46, 783.99, 880.0];
    const f = scale[idx % scale.length];
    this._tone(f, f * 1.02, 0.085, 'triangle', 0.11);
  }

  playFridgePop() {
    this._tone(240, 520, 0.09, 'sine', 0.15, 0);
    this._tone(680, 920, 0.12, 'triangle', 0.09, 0.05);
  }

  playFridgeClose() {
    this._tone(210, 110, 0.11, 'triangle', 0.14, 0);
  }

  playSpringBack() {
    this._tone(320, 230, 0.09, 'sine', 0.1, 0);
  }

  playGentleChime() {
    [523.25, 659.25, 783.99].forEach((f, i) => {
      this._tone(f, f, 0.22, 'triangle', 0.12, i * 0.075);
    });
  }

  playFullCelebration() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this._tone(f, f, 0.26, 'triangle', 0.15, i * 0.085);
    });
  }
}

export const audioEngine = new FridgeAudioEngine();
