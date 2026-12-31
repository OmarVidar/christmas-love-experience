/**
 * Original Web Audio API Winter Soundscape & Subtle Haptic Feedback Engine
 *
 * - Strictly silent until valid user interaction (respects iOS/Safari/Chrome autoplay policies)
 * - 100% original procedural synthesis (no copyrighted audio or external CDN failures!)
 * - Optional user-supplied soundtrack support via personalization.optionalMusicUrl
 * - Discreet toggleable mute control; app works identically without audio/haptics
 */
export class SoundscapeEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private musicEl: HTMLAudioElement | null = null;
  private unlocked = false;
  private muted = false;
  private optionalMusicUrl: string | null;

  constructor(optionalMusicUrl: string | null = null) {
    this.optionalMusicUrl = optionalMusicUrl;
    if (this.optionalMusicUrl && typeof window !== 'undefined') {
      this.initMusicElement();
      // Attempt immediate playback for browsers that allow it, and auto-arm on the very first touch/click/key!
      void this.musicEl?.play().catch(() => {});
      const autoStart = (): void => {
        this.unlock();
        if (this.musicEl && !this.muted && this.musicEl.paused) {
          void this.musicEl.play().catch(() => {});
        }
      };
      window.addEventListener('pointerdown', autoStart, { passive: true, capture: true });
      window.addEventListener('touchstart', autoStart, { passive: true, capture: true });
      window.addEventListener('click', autoStart, { passive: true, capture: true });
      window.addEventListener('keydown', autoStart, { passive: true, capture: true });
    }
  }

  private initMusicElement(): void {
    if (this.musicEl || !this.optionalMusicUrl) return;
    this.musicEl = new Audio(this.optionalMusicUrl);
    this.musicEl.loop = true;
    this.musicEl.preload = 'auto';
    this.musicEl.volume = 0.50;
    this.musicEl.muted = this.muted;
  }

  public get isEnabled(): boolean {
    if (this.musicEl) return !this.muted;
    return this.unlocked && !this.muted;
  }

  public unlock(): void {
    this.initMusicElement();
    if (this.musicEl && !this.muted && this.musicEl.paused) {
      void this.musicEl.play().catch(() => {});
    }

    if (this.unlocked) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
      this.masterGain.gain.exponentialRampToValueAtTime(0.65, this.ctx.currentTime + 1.2);
      this.masterGain.connect(this.ctx.destination);
      this.unlocked = true;

      this.startWinterAmbience();
    } catch {
      // Gracefully operate silently
    }
  }

  /** Jump cleanly to a dramatic timestamp in the soundtrack (e.g. 59s chorus drop for the fireworks!) */
  public seekMusicTo(seconds: number, targetVolume = 0.64): void {
    if (!this.optionalMusicUrl) return;
    this.initMusicElement();
    const el = this.musicEl;
    if (!el) return;

    const applySeekAndPlay = (): void => {
      try {
        el.currentTime = seconds;
      } catch {
        // Ignore if duration is shorter
      }
      el.volume = targetVolume;
      if (!this.muted) {
        void el.play().catch(() => {});
      }
    };

    if (el.readyState >= 1) {
      applySeekAndPlay();
    } else {
      el.addEventListener('loadedmetadata', applySeekAndPlay, { once: true });
      el.load();
      if (!this.muted) {
        void el.play().catch(() => {});
      }
    }
  }

  public toggleMute(): boolean {
    if (!this.unlocked) {
      this.unlock();
      this.muted = false;
      return true;
    }
    this.muted = !this.muted;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(this.muted ? 0.0001 : 0.65, now, 0.15);
    }
    if (this.musicEl) {
      this.musicEl.muted = this.muted;
      if (!this.muted && this.musicEl.paused) {
        void this.musicEl.play().catch(() => {});
      }
    }
    return !this.muted;
  }

  public setQuietMode(quiet: boolean): void {
    if (this.ctx && this.ambientGain) {
      const base = this.optionalMusicUrl ? 0.014 : 0.068;
      this.ambientGain.gain.setTargetAtTime(quiet ? base * 0.48 : base, this.ctx.currentTime, 0.8);
    }
    if (this.musicEl) {
      this.musicEl.volume = quiet ? 0.30 : 0.44;
    }
  }

  public haptic(pattern: number | number[] = 12): void {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch {
      // Unsupported device
    }
  }

  /** Delicate filtered winter night wind + distant warm harmonic pad */
  private startWinterAmbience(): void {
    if (!this.ctx || !this.masterGain) return;
    this.ambientGain = this.ctx.createGain();
    // If a custom song is provided, keep background wind ultra-subtle and skip synthetic drone chord so the song shines cleanly!
    this.ambientGain.gain.value = this.optionalMusicUrl ? 0.018 : 0.065;
    this.ambientGain.connect(this.masterGain);

    // Filtered soft pink-ish wind noise
    const bufLen = this.ctx.sampleRate * 4;
    const buf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bufLen; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.03 * white) / 1.03;
      data[i] = last * 1.4;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 420;
    filter.Q.value = 1.4;

    const windGain = this.ctx.createGain();
    windGain.gain.value = 0.36;
    noise.connect(filter).connect(windGain).connect(this.ambientGain);
    noise.start();

    if (!this.optionalMusicUrl) {
      // Ultra-soft warm Fmaj7 drone chord (warm celesta/pad feel) when no custom song is configured
      const freqs = [174.61, 220.0, 261.63, 329.63];
      for (const f of freqs) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = f;
        g.gain.value = 0.09;
        osc.connect(g).connect(this.ambientGain);
        osc.start();
      }
    }
  }

  private playTone(freq: number, dur: number, gainPeak: number, delay = 0, type: OscillatorType = 'sine'): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gainPeak, now + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.04);
  }

  public playSnowStep(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * 0.075);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.sin((i / len) * Math.PI);
      ch[i] = (Math.random() * 2 - 1) * env * 0.32;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = 950 + Math.random() * 400;
    filt.Q.value = 1.6;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    src.connect(filt).connect(g).connect(this.masterGain);
    src.start(now);
  }

  public playHandConnect(): void {
    this.haptic([12, 35, 18]);
    // Warm Fmaj9 harp swell
    [349.23, 440.0, 523.25, 659.25, 783.99].forEach((f, i) => {
      this.playTone(f, 2.2, 0.095, i * 0.09, 'triangle');
    });
  }

  public playLanternChime(): void {
    this.haptic(8);
    this.playTone(880, 1.3, 0.06, 0, 'sine');
    this.playTone(1318.5, 1.5, 0.045, 0.07, 'sine');
  }

  public playTreeMagic(): void {
    this.haptic([10, 40, 14, 40, 18]);
    const notes = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1318.5];
    notes.forEach((f, i) => {
      this.playTone(f, 1.9, 0.075, i * 0.14, 'triangle');
    });
  }

  public playFlowerBloom(index = 0): void {
    this.haptic(14);
    const roots = [440.0, 493.88, 523.25, 659.25];
    const base = roots[index % roots.length];
    this.playTone(base, 1.8, 0.085, 0, 'sine');
    this.playTone(base * 1.25, 2.0, 0.07, 0.1, 'triangle');
    this.playTone(base * 1.5, 2.2, 0.065, 0.22, 'sine');
  }

  public playBouquetMagic(): void {
    this.haptic([15, 50, 20]);
    const notes = [349.23, 440.0, 523.25, 659.25, 783.99, 880.0, 1046.5, 1318.5];
    notes.forEach((f, i) => {
      this.playTone(f, 2.6, 0.07, i * 0.19, 'sine');
    });
  }

  public playPondRipple(): void {
    this.haptic(8);
    this.playTone(1046.5, 1.6, 0.055, 0, 'sine');
    this.playTone(1567.98, 1.8, 0.035, 0.08, 'sine');
  }

  public playSecretChime(): void {
    this.haptic([10, 25, 15]);
    [659.25, 880.0, 1046.5, 1318.5].forEach((f, i) => {
      this.playTone(f, 1.6, 0.07, i * 0.07, 'triangle');
    });
  }

  public playMailboxAndPaper(): void {
    this.haptic(15);
    // Soft crisp paper unfold rustle + warm bell
    if (this.ctx && this.masterGain && !this.muted) {
      const len = Math.floor(this.ctx.sampleRate * 0.28);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI) * 0.26;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'highpass';
      filt.frequency.value = 1800;
      const g = this.ctx.createGain();
      g.gain.value = 0.14;
      src.connect(filt).connect(g).connect(this.masterGain);
      src.start();
    }
    this.playTone(587.33, 1.6, 0.06, 0.06, 'sine');
    this.playTone(880.0, 1.9, 0.055, 0.16, 'sine');
  }

  public playFireworkLaunch(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.55);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.032, now + 0.14);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.66);
  }

  public playFireworkBurst(isGrand = false): void {
    this.haptic(isGrand ? [18, 45, 26] : 14);
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Cozy warm distant sky pop (soft filtered noise bloom)
    const dur = isGrand ? 0.85 : 0.55;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.pow(1 - i / len, 2.2);
      d[i] = (Math.random() * 2 - 1) * env * (isGrand ? 0.55 : 0.36);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(isGrand ? 680 : 520, now);
    filt.frequency.exponentialRampToValueAtTime(140, now + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(isGrand ? 0.24 : 0.15, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filt).connect(g).connect(this.masterGain);
    src.start(now);

    // Shimmering sparkle chimes matching the starburst!
    const notes = isGrand
      ? [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98]
      : [783.99, 1046.5, 1318.5];
    notes.forEach((f, idx) => {
      this.playTone(f, isGrand ? 2.4 : 1.3, isGrand ? 0.065 : 0.04, 0.05 + idx * 0.08, 'sine');
    });
  }

  public playFinaleChord(): void {
    this.haptic([14, 40, 24]);
    [261.63, 329.63, 392.0, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.playTone(f, 4.2, 0.065, i * 0.16, 'sine');
    });
  }
}
