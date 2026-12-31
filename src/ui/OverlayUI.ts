import { PERSONALIZATION } from '../config/personalization';

export interface ActionPillSpec {
  id: string;
  label: string;
  variant?: 'cream' | 'ghost';
  onClick: () => void;
}

/**
 * Minimalist Warm Ivory UI Overlay Controller
 * Strictly honors the locked visual direction:
 *  - Thin subtle top progress dashes (chapters 1..11)
 *  - Airy warm-ivory narrative headlines & sublines
 *  - Discreet sound control
 *  - Tactile hold-progress ring for press-and-hold flower blooms
 *  - Illuminated warm cotton-paper Chapter 10 stationery letter
 *  - Compact cream pill actions only where genuinely meaningful
 */
export class OverlayUI {
  private progressBar: HTMLElement;
  private headlineEl: HTMLElement;
  private sublineEl: HTMLElement;
  private hintEl: HTMLElement;
  private actionsEl: HTMLElement;
  private whisperEl: HTMLElement;
  private holdRingEl: HTMLElement;
  private holdRingFill: SVGCircleElement;
  private audioBtn: HTMLButtonElement;

  // Chapter 10 Letter elements
  private letterOverlay: HTMLElement;
  private letterScroll: HTMLElement;
  private letterPetals: HTMLElement;
  private btnCloseLetter: HTMLButtonElement;
  private letterSheet: HTMLElement;

  private dashes: HTMLElement[] = [];
  private whisperTimer: number | null = null;
  private headlineTimer: number | null = null;
  private typewriterTimer: number | null = null;
  private autoAdvanceTimer: number | null = null;
  private typewriterSkipFn: (() => void) | null = null;
  private onCloseLetterCb?: () => void;

  constructor(onToggleAudio: () => boolean) {
    this.progressBar = document.getElementById('progress-bar')!;
    this.headlineEl = document.getElementById('story-headline')!;
    this.sublineEl = document.getElementById('story-subline')!;
    this.hintEl = document.getElementById('story-hint')!;
    this.actionsEl = document.getElementById('story-actions')!;
    this.whisperEl = document.getElementById('whisper-toast')!;
    this.holdRingEl = document.getElementById('hold-ring')!;
    this.holdRingFill = document.getElementById('hold-ring-fill') as unknown as SVGCircleElement;
    this.audioBtn = document.getElementById('btn-audio') as HTMLButtonElement;

    this.letterOverlay = document.getElementById('letter-overlay')!;
    this.letterScroll = document.getElementById('letter-scroll')!;
    this.letterPetals = document.getElementById('letter-petals')!;
    this.btnCloseLetter = document.getElementById('btn-close-letter') as HTMLButtonElement;
    this.letterSheet = this.letterOverlay.querySelector('.letter-sheet') as HTMLElement;

    document.title = PERSONALIZATION.pageTitle;
    this.buildProgressDashes(11);
    this.populatePersonalizedLetter();

    this.audioBtn.addEventListener('click', () => {
      const enabled = onToggleAudio();
      this.setAudioVisualState(enabled);
    });

    this.btnCloseLetter.addEventListener('click', () => {
      this.closeLetter();
      this.onCloseLetterCb?.();
    });

    // Tapping the paper while typing finishes the reveal cleanly if the reader wants to read ahead!
    this.letterSheet.addEventListener('click', (ev) => {
      if ((ev.target as HTMLElement)?.closest('button')) return;
      if (this.typewriterSkipFn) {
        this.typewriterSkipFn();
      }
    });
  }

  private buildProgressDashes(total: number): void {
    this.progressBar.innerHTML = '';
    this.dashes = [];
    for (let i = 0; i < total; i++) {
      const dash = document.createElement('span');
      dash.className = 'progress-dash';
      this.progressBar.appendChild(dash);
      this.dashes.push(dash);
    }
  }

  public setAudioVisualState(enabled: boolean): void {
    this.audioBtn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    this.audioBtn.setAttribute('aria-label', enabled ? 'Mute sound' : 'Enable sound');
  }

  public setProgress(chapterNumber: number): void {
    this.progressBar.setAttribute('aria-valuenow', String(chapterNumber));
    for (let i = 0; i < this.dashes.length; i++) {
      const idx = i + 1;
      this.dashes[i].classList.toggle('is-done', idx < chapterNumber);
      this.dashes[i].classList.toggle('is-active', idx === chapterNumber);
    }
  }

  public setCopy(headline: string, subline = '', hint = ''): void {
    if (this.headlineTimer !== null) {
      window.clearTimeout(this.headlineTimer);
      this.headlineTimer = null;
    }

    const sameHeadline = this.headlineEl.textContent === headline;
    const sameSubline = this.sublineEl.textContent === subline;

    if (!sameHeadline || !sameSubline) {
      this.headlineEl.classList.remove('is-visible');
      this.sublineEl.classList.remove('is-visible');
      this.headlineTimer = window.setTimeout(() => {
        this.headlineEl.textContent = headline;
        this.sublineEl.textContent = subline;
        if (headline) this.headlineEl.classList.add('is-visible');
        if (subline) this.sublineEl.classList.add('is-visible');
      }, 240);
    } else {
      if (headline) this.headlineEl.classList.add('is-visible');
      if (subline) this.sublineEl.classList.add('is-visible');
    }

    this.setHint(hint);
  }

  public setHint(hint: string): void {
    if (!hint) {
      this.hintEl.classList.remove('is-visible');
      return;
    }
    this.hintEl.textContent = hint;
    this.hintEl.classList.add('is-visible');
  }

  public setActions(actions: ActionPillSpec[]): void {
    this.actionsEl.innerHTML = '';
    for (const act of actions) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = `action-${act.id}`;
      btn.className = act.variant === 'ghost' ? 'ghost-pill' : 'cream-pill';
      btn.textContent = act.label;
      btn.addEventListener('click', act.onClick);
      this.actionsEl.appendChild(btn);
    }
  }

  public showWhisper(text: string, durationMs = 4200): void {
    if (this.whisperTimer !== null) {
      window.clearTimeout(this.whisperTimer);
      this.whisperTimer = null;
    }
    this.whisperEl.textContent = text;
    this.whisperEl.classList.add('is-visible');
    this.whisperTimer = window.setTimeout(() => {
      this.whisperEl.classList.remove('is-visible');
      this.whisperTimer = null;
    }, durationMs);
  }

  public updateHoldRing(visible: boolean, clientX = 0, clientY = 0, progress = 0): void {
    if (!visible) {
      this.holdRingEl.classList.remove('is-active');
      return;
    }
    this.holdRingEl.style.left = `${clientX}px`;
    this.holdRingEl.style.top = `${clientY}px`;
    this.holdRingEl.classList.add('is-active');
    const circumference = 163.36;
    this.holdRingFill.style.strokeDashoffset = String(circumference * (1 - Math.max(0, Math.min(1, progress))));
  }

  private populatePersonalizedLetter(): void {
    const cfg = PERSONALIZATION;
    const dateEl = document.getElementById('letter-date')!;
    const greetingEl = document.getElementById('letter-greeting')!;
    const bodyEl = document.getElementById('letter-body')!;
    const memEl = document.getElementById('letter-memories')!;
    const photosEl = document.getElementById('letter-photos')!;
    const closingEl = document.getElementById('letter-closing')!;
    const sigEl = document.getElementById('letter-signature')!;

    dateEl.textContent = `${cfg.christmasDateLabel} · ${cfg.relationshipSince}`;
    greetingEl.textContent = cfg.letter.greeting;

    bodyEl.innerHTML = '';
    for (const para of cfg.letter.paragraphs) {
      const p = document.createElement('p');
      p.textContent = para;
      bodyEl.appendChild(p);
    }

    memEl.innerHTML = '';
    if (cfg.letter.memories.length > 0) {
      memEl.hidden = false;
      for (const m of cfg.letter.memories) {
        const card = document.createElement('div');
        card.className = 'memory-card';
        const d = document.createElement('div');
        d.className = 'memory-date';
        d.textContent = m.date;
        const t = document.createElement('div');
        t.className = 'memory-title';
        t.textContent = m.title;
        const n = document.createElement('p');
        n.className = 'memory-note';
        n.textContent = m.note;
        card.append(d, t, n);
        memEl.appendChild(card);
      }
    } else {
      memEl.hidden = true;
    }

    photosEl.innerHTML = '';
    if (cfg.letter.photos.length > 0) {
      photosEl.hidden = false;
      for (const ph of cfg.letter.photos) {
        const fig = document.createElement('figure');
        fig.className = 'letter-photo-figure';
        const img = document.createElement('img');
        img.src = ph.src;
        img.alt = ph.alt;
        img.loading = 'lazy';
        const cap = document.createElement('figcaption');
        cap.textContent = ph.caption;
        fig.append(img, cap);
        photosEl.appendChild(fig);
      }
    } else {
      photosEl.hidden = true;
    }

    closingEl.textContent = cfg.letter.closing;
    sigEl.textContent = cfg.letter.signature;

    // Create subtle drifting CSS rose petals behind the candlelit stationery
    this.letterPetals.innerHTML = '';
    for (let i = 0; i < 12; i++) {
      const p = document.createElement('span');
      p.className = 'letter-petal';
      p.style.left = `${(i * 9 + 4) % 96}%`;
      p.style.animationDelay = `${-i * 1.4}s`;
      p.style.setProperty('--dur', `${10 + (i % 4) * 3}s`);
      p.style.setProperty('--drift', `${(i % 2 === 0 ? 1 : -1) * (30 + (i % 3) * 18)}px`);
      this.letterPetals.appendChild(p);
    }
  }

  public openLetter(
    onClose: () => void,
    options?: { autoAdvance?: boolean; getMusicTime?: () => number | null },
  ): void {
    this.onCloseLetterCb = onClose;
    this.stopLetterTypewriter();
    this.letterScroll.scrollTop = 0;
    this.btnCloseLetter.textContent = options?.autoAdvance ? 'Watch the sky now' : 'Return to the snow';
    this.letterOverlay.setAttribute('aria-hidden', 'false');
    this.letterOverlay.classList.add('is-open');
    this.startLetterTypewriter(Boolean(options?.autoAdvance), options?.getMusicTime);
    window.setTimeout(() => this.letterScroll.focus(), 400);
  }

  public closeLetter(): void {
    this.stopLetterTypewriter();
    this.letterOverlay.classList.remove('is-open');
    this.letterOverlay.setAttribute('aria-hidden', 'true');
  }

  private stopLetterTypewriter(): void {
    if (this.typewriterTimer !== null) {
      window.clearTimeout(this.typewriterTimer);
      this.typewriterTimer = null;
    }
    if (this.autoAdvanceTimer !== null) {
      window.clearTimeout(this.autoAdvanceTimer);
      this.autoAdvanceTimer = null;
    }
    this.typewriterSkipFn = null;
  }

  /**
   * Smoothly writes the greeting, heartfelt note, Discord P.S., closing, and signature
   * letter-by-letter inside zero-jump ghost-sized containers so the stationery stays
   * dead-center on screen without shifting! Once done, automatically launches the fireworks
   * synced smoothly into 0:59 of the song!
   */
  private startLetterTypewriter(autoAdvance: boolean, getMusicTime?: () => number | null): void {
    const cfg = PERSONALIZATION.letter;
    const greetingEl = document.getElementById('letter-greeting')!;
    const bodyEl = document.getElementById('letter-body')!;
    const closingEl = document.getElementById('letter-closing')!;
    const sigEl = document.getElementById('letter-signature')!;

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const paraEls = Array.from(bodyEl.querySelectorAll('p'));

    // Dynamically calibrate typing pace to the live song clock so the full letter finishes writing
    // with a comfortable reading pause right before 0:58.2 (landing fireworks organically on 0:59.0)!
    const songNow = autoAdvance ? (getMusicTime?.() ?? null) : null;
    const totalChars =
      cfg.greeting.length +
      cfg.paragraphs.reduce((acc, p) => acc + p.length, 0) +
      cfg.closing.length +
      cfg.signature.length;

    let charMs = 22;
    let pauseScale = 1.0;
    if (autoAdvance && songNow !== null && songNow < 56.5) {
      // Target typing finish ~2.6s before the 58.2s firework handoff so he gets a cozy beat to savor it!
      const availForTypingSec = Math.max(5.5, Math.min(15.5, 58.2 - songNow - 2.6));
      const fixedPausesSec = 1.15;
      const budgetMs = Math.max(4200, (availForTypingSec - fixedPausesSec) * 1000);
      charMs = Math.max(10, Math.min(28, budgetMs / Math.max(1, totalChars)));
      pauseScale = charMs < 16 ? 0.6 : 1.0;
    }

    const rawSegments: Array<{ el: HTMLElement; text: string; speedMs: number; pauseAfterMs: number }> = [
      { el: greetingEl, text: cfg.greeting, speedMs: Math.round(charMs * 1.35), pauseAfterMs: Math.round(280 * pauseScale) },
      ...paraEls.map((el, idx) => ({
        el,
        text: cfg.paragraphs[idx] ?? '',
        speedMs: Math.round(idx === 0 ? charMs * 1.05 : charMs * 0.92),
        pauseAfterMs: Math.round((idx === 0 ? 380 : 260) * pauseScale),
      })),
      { el: closingEl, text: cfg.closing, speedMs: Math.round(charMs * 1.3), pauseAfterMs: Math.round(180 * pauseScale) },
      { el: sigEl, text: cfg.signature, speedMs: Math.round(charMs * 2.1), pauseAfterMs: 0 },
    ];

    // Wrap each element with an invisible full-text ghost + absolute live span so card height stays 100% centered & locked!
    const segments = rawSegments.map((s) => {
      s.el.innerHTML = '';
      const wrap = document.createElement('span');
      wrap.className = 'tw-wrap';
      const ghost = document.createElement('span');
      ghost.className = 'tw-ghost';
      ghost.setAttribute('aria-hidden', 'true');
      ghost.textContent = s.text;
      const live = document.createElement('span');
      live.className = 'tw-live';
      wrap.append(ghost, live);
      s.el.appendChild(wrap);
      return { ...s, live };
    });

    const scheduleAutoFireworks = (): void => {
      if (!autoAdvance || this.autoAdvanceTimer !== null) return;
      // Lock the handoff precisely to 58.2s so the 0.8s rocket launch detonates right at exact 0:59.0
      // with ZERO audio cut or split!
      let delayMs = 2400;
      const curSongTime = getMusicTime?.() ?? null;
      if (curSongTime !== null && curSongTime < 58.15) {
        // Wait cleanly for exact 58.2s (even if user tapped fast and reached the letter early!)
        delayMs = Math.max(900, Math.round((58.2 - curSongTime) * 1000));
      } else if (curSongTime !== null && curSongTime >= 58.15) {
        delayMs = 1400;
      }
      this.btnCloseLetter.textContent = 'Look up at the sky…';
      this.autoAdvanceTimer = window.setTimeout(() => {
        this.autoAdvanceTimer = null;
        this.closeLetter();
        this.onCloseLetterCb?.();
      }, delayMs);
    };

    const revealAllInstantly = (): void => {
      if (this.typewriterTimer !== null) {
        window.clearTimeout(this.typewriterTimer);
        this.typewriterTimer = null;
      }
      this.typewriterSkipFn = null;
      for (const seg of segments) {
        seg.live.textContent = seg.text;
        seg.live.classList.remove('is-typing');
      }
      scheduleAutoFireworks();
    };

    if (reducedMotion) {
      revealAllInstantly();
      return;
    }

    this.typewriterSkipFn = revealAllInstantly;

    let segIdx = 0;
    let charIdx = 0;

    const step = (): void => {
      if (segIdx >= segments.length) {
        this.typewriterTimer = null;
        this.typewriterSkipFn = null;
        scheduleAutoFireworks();
        return;
      }

      const seg = segments[segIdx];
      seg.live.classList.add('is-typing');
      if (charIdx === 0) {
        seg.el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
      charIdx++;
      seg.live.textContent = seg.text.slice(0, charIdx);

      if (charIdx >= seg.text.length) {
        seg.live.classList.remove('is-typing');
        segIdx++;
        charIdx = 0;
        this.typewriterTimer = window.setTimeout(step, seg.pauseAfterMs);
        return;
      }

      const ch = seg.text[charIdx - 1];
      const extraPause = ch === '.' || ch === '!' || ch === '?' ? 150 : ch === ',' || ch === ':' ? 80 : 0;
      this.typewriterTimer = window.setTimeout(step, seg.speedMs + extraPause);
    };

    this.typewriterTimer = window.setTimeout(step, 480);
  }
}
