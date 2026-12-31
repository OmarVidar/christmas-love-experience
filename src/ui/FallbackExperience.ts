import { PERSONALIZATION } from '../config/personalization';

interface FallbackChapter {
  title: string;
  body: string;
  cta: string;
  symbol: string;
}

/**
 * Intentionally crafted interactive storybook fallback for devices or browsers
 * where WebGL is unavailable — preserving the exact deep-plum/ivory visual
 * identity, emotional pacing, and complete personalized letter!
 */
export class FallbackExperience {
  private root: HTMLElement;
  private step = 0;
  private chapters: FallbackChapter[];

  constructor(root: HTMLElement) {
    this.root = root;
    const c = PERSONALIZATION.chapters;
    this.chapters = [
      {
        title: c.ch1Greeting,
        body: `${c.ch1Subline} A lantern glows softly in the snow as she reaches for your hand.`,
        cta: 'Take her hand',
        symbol: '❄',
      },
      {
        title: c.ch3TreeMessage,
        body: 'Hand in hand along the winding winter path, a small Christmas tree illuminates with warm golden light.',
        cta: 'Enter the rose garden',
        symbol: '✦',
      },
      {
        title: c.ch6BouquetMessage,
        body: 'Velvet burgundy and ivory roses open in the quiet snow, gathering into a bouquet wrapped with a burgundy ribbon.',
        cta: 'Accept the bouquet',
        symbol: '❀',
      },
      {
        title: c.ch7PondHeadline,
        body: `${c.ch7PondSubline} Beside the frozen pond, she rests her head gently on your shoulder before whispering: "${c.ch8WalkMessage}"`,
        cta: 'Open the mailbox',
        symbol: '♡',
      },
      {
        title: PERSONALIZATION.letter.greeting,
        body: PERSONALIZATION.letter.paragraphs.join('\n\n'),
        cta: 'Look up at the winter sky',
        symbol: '✉',
      },
      {
        title: c.ch11FinalePrimary,
        body: `${c.ch11FinaleSecondary}\n\n— ${PERSONALIZATION.letter.closing} ${PERSONALIZATION.letter.signature}`,
        cta: 'Replay our story',
        symbol: '♥',
      },
    ];
  }

  public mount(): void {
    this.root.hidden = false;
    this.render();
  }

  private render(): void {
    const ch = this.chapters[this.step];
    const dashes = this.chapters
      .map((_, i) => `<span class="progress-dash ${i < this.step ? 'is-done' : i === this.step ? 'is-active' : ''}"></span>`)
      .join('');

    const bodyHtml = ch.body
      .split('\n\n')
      .map((p) => `<p>${this.escapeHtml(p)}</p>`)
      .join('');

    this.root.innerHTML = `
      <div class="progress-bar" style="margin-top:8px">${dashes}</div>
      <div class="fallback-card">
        <div style="font-size:2rem;margin-bottom:14px;color:#e6bfa0">${ch.symbol}</div>
        <h1>${this.escapeHtml(ch.title)}</h1>
        ${bodyHtml}
        <button id="fallback-next" class="cream-pill" type="button">${this.escapeHtml(ch.cta)}</button>
      </div>
      <p style="font-size:0.78rem;color:rgba(244,235,225,0.45);margin:0">
        3D mode unavailable on this browser · Showing illustrated winter edition
      </p>
    `;

    const btn = this.root.querySelector('#fallback-next');
    btn?.addEventListener('click', () => {
      this.step = (this.step + 1) % this.chapters.length;
      this.render();
    });
  }

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}
