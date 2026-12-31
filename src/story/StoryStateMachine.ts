/**
 * Deterministic Story State Machine — The Christmas Love Experience
 * Guarantees linear emotional continuity, prevents duplicate triggers or skipped
 * cinematic beats, persists non-sensitive progress locally, and supports clean replay.
 */

export type StoryState =
  | 'CH1_WAKE_DARK'         // Single snowflake drifts down, clearing wakes, lanterns ignite
  | 'CH1_HAND_OFFER'        // Girlfriend smiles, hides gift, extends hand toward viewer
  | 'CH1_HAND_CONNECT'      // Light travels across snow, boyfriend revealed, hands link
  | 'CH2_WALK_TO_TREE'      // Interactive walking together along snowy path toward Christmas tree
  | 'CH3_TREE_ORNAMENT'     // Girlfriend gestures to glowing ornament; tap lifts & illuminates tree
  | 'CH3_TREE_REVEAL'       // Tree ignites sequentially with golden motes & message
  | 'CH3_WALK_TO_ARCH'      // Continue walking together toward the dormant rose archway
  | 'CH4_ARCH_BUD'          // Dormant arch entrance; touch rosebud to wake climbing vines
  | 'CH4_ARCH_BLOOM_ENTER'  // Arch blooms & camera glides through into hidden rose garden
  | 'CH5_GARDEN_BLOOM'      // 4 interactive 3D flowers (tap, press-hold, tap, swipe/tap)
  | 'CH6_BOUQUET_TRANSFORM' // Signature 3D floral helix assembly + parchment wrap + burgundy bow
  | 'CH6_BOUQUET_OFFER'     // Girlfriend beams & offers bouquet; tap to accept into boyfriend's arm
  | 'CH7_WALK_TO_POND'      // Walk together (boyfriend carrying bouquet) to frozen pond & bench
  | 'CH7_POND_MOMENT'       // Sit together, head on shoulder, quiet optional discoveries & hidden heart
  | 'CH8_STAND_AND_WALK'    // "One last thing…" — walk as flowers bloom alongside footsteps to mailbox
  | 'CH9_MAILBOX_OPEN'      // Touch burgundy mailbox -> door opens -> warm light -> envelope retrieved
  | 'CH9_ENVELOPE_SEAL'     // Intimate 3D close-up of wax-sealed envelope -> tap/swipe to break seal
  | 'CH10_LETTER_READ'      // Warm illuminated stationery letter with letter-by-letter reveal
  | 'CH11_FIREWORKS'        // 3D sky fireworks show culminating in "Merry Christmas, Turan"
  | 'CH11_FINALE';          // Grand pullback panorama, embrace, petals, starlight sky, living world

export interface ChapterMeta {
  chapterNumber: number; // 1..11 (for top progress bar)
  resumable: boolean;
  pathTargetT?: number;
}

export const STATE_META: Record<StoryState, ChapterMeta> = {
  CH1_WAKE_DARK: { chapterNumber: 1, resumable: false },
  CH1_HAND_OFFER: { chapterNumber: 1, resumable: true },
  CH1_HAND_CONNECT: { chapterNumber: 1, resumable: false },
  CH2_WALK_TO_TREE: { chapterNumber: 2, resumable: true },
  CH3_TREE_ORNAMENT: { chapterNumber: 3, resumable: true },
  CH3_TREE_REVEAL: { chapterNumber: 3, resumable: false },
  CH3_WALK_TO_ARCH: { chapterNumber: 3, resumable: true },
  CH4_ARCH_BUD: { chapterNumber: 4, resumable: true },
  CH4_ARCH_BLOOM_ENTER: { chapterNumber: 4, resumable: false },
  CH5_GARDEN_BLOOM: { chapterNumber: 5, resumable: true },
  CH6_BOUQUET_TRANSFORM: { chapterNumber: 6, resumable: false },
  CH6_BOUQUET_OFFER: { chapterNumber: 6, resumable: true },
  CH7_WALK_TO_POND: { chapterNumber: 7, resumable: true },
  CH7_POND_MOMENT: { chapterNumber: 7, resumable: true },
  CH8_STAND_AND_WALK: { chapterNumber: 8, resumable: true },
  CH9_MAILBOX_OPEN: { chapterNumber: 9, resumable: true },
  CH9_ENVELOPE_SEAL: { chapterNumber: 9, resumable: true },
  CH10_LETTER_READ: { chapterNumber: 10, resumable: true },
  CH11_FIREWORKS: { chapterNumber: 11, resumable: false },
  CH11_FINALE: { chapterNumber: 11, resumable: true },
};

const STORAGE_KEY = 'christmas_love_journey_progress_v1';

export interface SavedProgress {
  state: StoryState;
  treeLit: boolean;
  archBloomed: boolean;
  bloomedFlowers: string[];
  hasBouquet: boolean;
  mailboxOpened: boolean;
  secretsFound: string[];
}

export type StateChangeListener = (next: StoryState, prev: StoryState) => void;

export class StoryStateMachine {
  private _state: StoryState = 'CH1_WAKE_DARK';
  private _stateTime = 0;
  private _locked = false;
  private listeners = new Set<StateChangeListener>();

  // Persistent environmental flags so the miniature world remembers every discovery
  public treeLit = false;
  public archBloomed = false;
  public bloomedFlowers = new Set<string>();
  public hasBouquet = false;
  public mailboxOpened = false;
  public secretsFound = new Set<string>();

  public get state(): StoryState {
    return this._state;
  }

  public get stateTime(): number {
    return this._stateTime;
  }

  public get chapterNumber(): number {
    return STATE_META[this._state].chapterNumber;
  }

  public get locked(): boolean {
    return this._locked;
  }

  public setLocked(locked: boolean): void {
    this._locked = locked;
  }

  public onChange(fn: StateChangeListener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  public tick(dt: number): void {
    this._stateTime += dt;
  }

  public transition(next: StoryState, force = false): boolean {
    if (next === this._state && !force) return false;
    const prev = this._state;
    this._state = next;
    this._stateTime = 0;
    this._locked = false;

    this.syncFlagsForState(next);
    this.saveProgress();

    for (const fn of this.listeners) {
      fn(next, prev);
    }
    return true;
  }

  private syncFlagsForState(state: StoryState): void {
    const ch = STATE_META[state].chapterNumber;
    if (ch >= 4 || state === 'CH3_WALK_TO_ARCH') this.treeLit = true;
    if (ch >= 5) this.archBloomed = true;
    if (ch >= 6 && state !== 'CH6_BOUQUET_TRANSFORM') {
      this.bloomedFlowers.add('burgundy');
      this.bloomedFlowers.add('ivory');
      this.bloomedFlowers.add('pink');
      this.bloomedFlowers.add('blossom');
    }
    if (ch >= 7) this.hasBouquet = true;
    if (ch >= 10 || state === 'CH9_ENVELOPE_SEAL') this.mailboxOpened = true;
  }

  public saveProgress(): void {
    try {
      const resumableState = this.resolveResumableState(this._state);
      const data: SavedProgress = {
        state: resumableState,
        treeLit: this.treeLit,
        archBloomed: this.archBloomed,
        bloomedFlowers: Array.from(this.bloomedFlowers),
        hasBouquet: this.hasBouquet,
        mailboxOpened: this.mailboxOpened,
        secretsFound: Array.from(this.secretsFound),
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore storage failures in private browsing
    }
  }

  public loadSavedProgress(): SavedProgress | null {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<SavedProgress>;
      if (!parsed.state || !(parsed.state in STATE_META)) return null;
      return {
        state: parsed.state,
        treeLit: Boolean(parsed.treeLit),
        archBloomed: Boolean(parsed.archBloomed),
        bloomedFlowers: Array.isArray(parsed.bloomedFlowers) ? parsed.bloomedFlowers : [],
        hasBouquet: Boolean(parsed.hasBouquet),
        mailboxOpened: Boolean(parsed.mailboxOpened),
        secretsFound: Array.isArray(parsed.secretsFound) ? parsed.secretsFound : [],
      };
    } catch {
      return null;
    }
  }

  public clearSavedProgress(): void {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
  }

  public resetForReplay(): void {
    this.treeLit = false;
    this.archBloomed = false;
    this.bloomedFlowers.clear();
    this.hasBouquet = false;
    this.mailboxOpened = false;
    this.secretsFound.clear();
    this.clearSavedProgress();
    this.transition('CH1_WAKE_DARK', true);
  }

  private resolveResumableState(state: StoryState): StoryState {
    if (STATE_META[state].resumable) return state;
    switch (state) {
      case 'CH1_WAKE_DARK':
        return 'CH1_HAND_OFFER';
      case 'CH1_HAND_CONNECT':
        return 'CH2_WALK_TO_TREE';
      case 'CH3_TREE_REVEAL':
        return 'CH3_WALK_TO_ARCH';
      case 'CH4_ARCH_BLOOM_ENTER':
        return 'CH5_GARDEN_BLOOM';
      case 'CH6_BOUQUET_TRANSFORM':
        return 'CH6_BOUQUET_OFFER';
      case 'CH11_FIREWORKS':
        return 'CH11_FINALE';
      default:
        return state;
    }
  }
}
