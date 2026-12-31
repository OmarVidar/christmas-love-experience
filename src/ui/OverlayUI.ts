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

  private dashes: HTMLElement[] = [];
  private whisperTimer: number | null = null;
  private headlineTimer: number | null = null;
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

  public openLetter(onClose: () => void): void {
    this.onCloseLetterCb = onClose;
    this.letterScroll.scrollTop = 0;
    this.letterOverlay.setAttribute('aria-hidden', 'false');
    this.letterOverlay.classList.add('is-open');
    window.setTimeout(() => this.letterScroll.focus(), 400);
  }

  public closeLetter(): void {
    this.letterOverlay.classList.remove('is-open');
    this.letterOverlay.setAttribute('aria-hidden', 'true');
  }
}
