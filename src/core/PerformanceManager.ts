export type QualityTier = 'high' | 'medium' | 'low';

export interface PerformanceSettings {
  tier: QualityTier;
  maxPixelRatio: number;
  shadowsEnabled: boolean;
  shadowMapSize: number;
  snowCount: number;
  petalPoolSize: number;
  reducedMotion: boolean;
}

export class PerformanceManager {
  public settings: PerformanceSettings;
  private fpsSamples: number[] = [];
  private isHidden = false;
  private onTierChange?: (settings: PerformanceSettings) => void;
  private reducedMotionQuery?: MediaQueryList;

  constructor(onTierChange?: (settings: PerformanceSettings) => void) {
    this.onTierChange = onTierChange;
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const tier = this.detectInitialTier();
    this.settings = this.buildSettings(tier, Boolean(reducedMotion));

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        this.isHidden = document.hidden;
      });
    }

    if (typeof window !== 'undefined' && window.matchMedia) {
      this.reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.reducedMotionQuery.addEventListener?.('change', (ev) => {
        this.settings = this.buildSettings(this.settings.tier, ev.matches);
        this.onTierChange?.(this.settings);
      });
    }
  }

  public static isWebGLAvailable(): boolean {
    try {
      const canvas = document.createElement('canvas');
      const gl =
        canvas.getContext('webgl2', { powerPreference: 'high-performance' }) ||
        canvas.getContext('webgl') ||
        canvas.getContext('experimental-webgl');
      return Boolean(gl);
    } catch {
      return false;
    }
  }

  private detectInitialTier(): QualityTier {
    if (typeof navigator === 'undefined') return 'medium';
    const cores = navigator.hardwareConcurrency || 4;
    const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory || 4;
    const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

    if (cores <= 2 || mem <= 2) return 'low';
    if (isMobile) return cores >= 6 ? 'high' : 'medium';
    return 'high';
  }

  private buildSettings(tier: QualityTier, reducedMotion: boolean): PerformanceSettings {
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    if (tier === 'low') {
      return {
        tier,
        maxPixelRatio: Math.min(dpr, 1.25),
        shadowsEnabled: false,
        shadowMapSize: 512,
        snowCount: reducedMotion ? 45 : 95,
        petalPoolSize: 28,
        reducedMotion,
      };
    }
    if (tier === 'medium') {
      return {
        tier,
        maxPixelRatio: Math.min(dpr, 1.75),
        shadowsEnabled: true,
        shadowMapSize: 1024,
        snowCount: reducedMotion ? 70 : 165,
        petalPoolSize: 48,
        reducedMotion,
      };
    }
    return {
      tier,
      maxPixelRatio: Math.min(dpr, 2.0),
      shadowsEnabled: true,
      shadowMapSize: 1024,
      snowCount: reducedMotion ? 90 : 220,
      petalPoolSize: 72,
      reducedMotion,
    };
  }

  public get hidden(): boolean {
    return this.isHidden;
  }

  /** Adaptively steps down quality if sustained FPS dips below 28fps on mobile */
  public sampleFrame(dt: number): void {
    if (this.isHidden || dt <= 0 || dt > 0.25) return;
    this.fpsSamples.push(1 / dt);
    if (this.fpsSamples.length < 90) return;

    const avg = this.fpsSamples.reduce((a, b) => a + b, 0) / this.fpsSamples.length;
    this.fpsSamples.length = 0;

    if (avg < 26 && this.settings.tier !== 'low') {
      const nextTier: QualityTier = this.settings.tier === 'high' ? 'medium' : 'low';
      this.settings = this.buildSettings(nextTier, this.settings.reducedMotion);
      this.onTierChange?.(this.settings);
    }
  }
}
