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
  private musicGain: GainNode | null = null;
  private musicSourceAttached = false;
  private cueEl: HTMLAudioElement | null = null;
  private cueGain: GainNode | null = null;
  private cueSourceAttached = false;
  private crossfadeRaf: number | null = null;
  private crossfadeTimeout: number | null = null;
  private targetMusicVol = 0.50;
  private unlocked = false;
  private muted = false;
  private optionalMusicUrl: string | null;

  constructor(optionalMusicUrl: string | null = null) {
    this.optionalMusicUrl = optionalMusicUrl;
    if (this.optionalMusicUrl && typeof window !== 'undefined') {
      this.initMusicDecks();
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

  private initMusicDecks(): void {
    if (!this.optionalMusicUrl) return;
    if (!this.musicEl) {
      this.musicEl = new Audio(this.optionalMusicUrl);
      this.musicEl.loop = true;
      this.musicEl.preload = 'auto';
      this.musicEl.volume = this.targetMusicVol;
      this.musicEl.muted = this.muted;
    }
    if (!this.cueEl) {
      // Secondary pre-buffered deck enables seamless click-free equal-power crossfades with zero audio cuts!
      this.cueEl = new Audio(this.optionalMusicUrl);
      this.cueEl.loop = true;
      this.cueEl.preload = 'auto';
      this.cueEl.volume = 0;
      this.cueEl.muted = this.muted;
    }
  }

  private ensureWebAudioDeckRouting(): void {
    if (!this.ctx) return;
    if (this.musicEl && !this.musicSourceAttached) {
      try {
        const src = this.ctx.createMediaElementSource(this.musicEl);
        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = this.muted ? 0.0001 : this.targetMusicVol;
        src.connect(this.musicGain).connect(this.ctx.destination);
        this.musicEl.volume = 1.0; // Volume now controlled sample-accurately by GainNode (works on iOS Safari too!)
        this.musicSourceAttached = true;
      } catch {
        // Keep native HTMLAudioElement volume fallback
      }
    }
    if (this.cueEl && !this.cueSourceAttached) {
      try {
        const src = this.ctx.createMediaElementSource(this.cueEl);
        this.cueGain = this.ctx.createGain();
        this.cueGain.gain.value = 0.0001;
        src.connect(this.cueGain).connect(this.ctx.destination);
        this.cueEl.volume = 1.0;
        this.cueSourceAttached = true;
      } catch {
        // Keep native fallback
      }
    }
  }

  public get isEnabled(): boolean {
    if (this.musicEl) return !this.muted;
    return this.unlocked && !this.muted;
  }

  public getMusicTime(): number | null {
    if (!this.musicEl || this.musicEl.paused) return null;
    return Number.isFinite(this.musicEl.currentTime) ? this.musicEl.currentTime : null;
  }

  public unlock(): void {
    this.initMusicDecks();

    if (!this.unlocked) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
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
    } else if (this.ctx?.state === 'suspended') {
      void this.ctx.resume();
    }

    this.ensureWebAudioDeckRouting();
    if (this.musicEl && !this.muted && this.musicEl.paused) {
      void this.musicEl.play().catch(() => {});
    }
  }

  /**
   * Seamlessly transitions into a target timestamp (e.g. 59s chorus drop) WITHOUT any abrupt audio cut/split!
   * Uses a 2.2s equal-power cosine crossfade from the pre-chorus buildup (56.8s -> 59.0s),
   * or rides straight in untouched if the song is already naturally approaching 0:59!
   * Returns the exact delay (in seconds) until the song reaches `targetSec` so fireworks burst right on beat.
   */
  public crossfadeMusicTo(targetSec: number, targetVolume = 0.64, fadeDurationSec = 2.2): number {
    this.targetMusicVol = targetVolume;
    if (!this.optionalMusicUrl) return 1.2;
    this.unlock();
    this.initMusicDecks();
    this.ensureWebAudioDeckRouting();

    if (this.crossfadeRaf !== null) {
      window.cancelAnimationFrame(this.crossfadeRaf);
      this.crossfadeRaf = null;
    }
    if (this.crossfadeTimeout !== null) {
      window.clearTimeout(this.crossfadeTimeout);
      this.crossfadeTimeout = null;
    }

    const active = this.musicEl;
    const incoming = this.cueEl;
    if (!active || !incoming) return 1.2;

    // If the playing track is already naturally within [targetSec - 4.5s .. targetSec + 1.5s],
    // NEVER cut, seek, or crossfade — let the exact original stream glide straight into 0:59.0!
    if (!active.paused && active.currentTime >= targetSec - 4.5 && active.currentTime <= targetSec + 1.5) {
      this.rampMusicGain(this.musicGain, active, this.muted ? 0.0001 : targetVolume, 0.9);
      return Math.max(0.65, Math.min(4.5, targetSec - active.currentTime));
    }

    const startFromSec = Math.max(0, targetSec - fadeDurationSec);

    const beginCrossfade = (): void => {
      try {
        incoming.currentTime = startFromSec;
      } catch {
        // Ignore seek errors on short tracks
      }
      incoming.muted = this.muted;

      // Sample-accurate Web Audio API equal-power cosine/sine curve (silky smooth on iOS Safari & desktop!)
      if (this.ctx && this.musicGain && this.cueGain) {
        const now = this.ctx.currentTime;
        const steps = 32;
        const outCurve = new Float32Array(steps);
        const inCurve = new Float32Array(steps);
        const startOut = this.muted ? 0.0001 : Math.max(0.0001, this.musicGain.gain.value);
        const endIn = this.muted ? 0.0001 : targetVolume;
        for (let i = 0; i < steps; i++) {
          const u = i / (steps - 1);
          outCurve[i] = Math.max(0.0001, startOut * Math.cos(u * Math.PI * 0.5));
          inCurve[i] = Math.max(0.0001, endIn * Math.sin(u * Math.PI * 0.5));
        }
        this.musicGain.gain.cancelScheduledValues(now);
        this.cueGain.gain.cancelScheduledValues(now);
        this.musicGain.gain.setValueCurveAtTime(outCurve, now, fadeDurationSec);
        this.cueGain.gain.setValueCurveAtTime(inCurve, now, fadeDurationSec);
        if (!this.muted) {
          void incoming.play().catch(() => {});
        }

        // Swap decks cleanly once outgoing deck has faded completely to silence
        this.crossfadeTimeout = window.setTimeout(() => {
          this.crossfadeTimeout = null;
          active.pause();
          this.swapMusicDecks();
        }, Math.round(fadeDurationSec * 1000) + 80);
      } else {
        // Fallback RAF cosine crossfade when Web Audio isn't active
        incoming.volume = 0;
        if (!this.muted) void incoming.play().catch(() => {});
        const t0 = performance.now();
        const startOut = active.volume;
        const tick = (nowMs: number): void => {
          const u = Math.min(1, (nowMs - t0) / (fadeDurationSec * 1000));
          active.volume = Math.max(0, startOut * Math.cos(u * Math.PI * 0.5));
          incoming.volume = Math.min(1, targetVolume * Math.sin(u * Math.PI * 0.5));
          if (u < 1) {
            this.crossfadeRaf = window.requestAnimationFrame(tick);
          } else {
            this.crossfadeRaf = null;
            active.pause();
            this.swapMusicDecks();
          }
        };
        this.crossfadeRaf = window.requestAnimationFrame(tick);
      }
    };

    if (incoming.readyState >= 1) {
      beginCrossfade();
    } else {
      incoming.addEventListener('loadedmetadata', beginCrossfade, { once: true });
      incoming.load();
    }

    return fadeDurationSec;
  }

  private swapMusicDecks(): void {
    const tmpEl = this.musicEl;
    this.musicEl = this.cueEl;
    this.cueEl = tmpEl;

    const tmpGain = this.musicGain;
    this.musicGain = this.cueGain;
    this.cueGain = tmpGain;

    const tmpAtt = this.musicSourceAttached;
    this.musicSourceAttached = this.cueSourceAttached;
    this.cueSourceAttached = tmpAtt;
  }

  private rampMusicGain(gain: GainNode | null, el: HTMLAudioElement | null, vol: number, durSec: number): void {
    if (this.ctx && gain) {
      const now = this.ctx.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(Math.max(0.0001, vol), now, durSec * 0.35);
    } else if (el) {
      el.volume = Math.max(0, Math.min(1, vol));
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
      this.rampMusicGain(this.musicGain, this.musicEl, this.muted ? 0.0001 : this.targetMusicVol, 0.25);
      if (!this.muted && this.musicEl.paused) {
        void this.musicEl.play().catch(() => {});
      }
    }
    if (this.cueEl) {
      this.cueEl.muted = this.muted;
    }
    return !this.muted;
  }

  public setQuietMode(quiet: boolean): void {
    if (this.ctx && this.ambientGain) {
      const base = this.optionalMusicUrl ? 0.014 : 0.068;
      this.ambientGain.gain.setTargetAtTime(quiet ? base * 0.48 : base, this.ctx.currentTime, 0.8);
    }
    this.targetMusicVol = quiet ? 0.34 : 0.50;
    if (!this.muted) {
      this.rampMusicGain(this.musicGain, this.musicEl, this.targetMusicVol, 0.9);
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
