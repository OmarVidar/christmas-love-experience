import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { SoundscapeEngine } from './audio/SoundscapeEngine';
import { CameraDirector } from './camera/CameraDirector';
import { CoupleController } from './characters/CharacterController';
import { PERSONALIZATION } from './config/personalization';
import { AssetLoader } from './core/AssetLoader';
import { clamp, dampAngle, easeOutCubic } from './core/Easing';
import { PerformanceManager } from './core/PerformanceManager';
import { InteractionManager, type InteractionHit } from './interaction/InteractionManager';
import { StoryStateMachine, type StoryState } from './story/StoryStateMachine';
import { OverlayUI } from './ui/OverlayUI';
import { EnvelopeCloseup } from './world/EnvelopeCloseup';
import { EnvironmentEffects } from './world/EnvironmentEffects';
import { FireworksShow } from './world/FireworksShow';
import { BouquetChoreography, type BloomingRose } from './world/InteractiveFlowers';
import { createTwilightStudioEnvironment } from './world/StudioEnvironment';
import { ViewportEdgeFlowers } from './world/ViewportEdgeFlowers';
import { WinterWorld } from './world/WinterWorld';
import { WorldLayout } from './world/WorldLayout';

/**
 * Master Experience Orchestrator — The Christmas Love Experience
 * Connects the persistent 3D miniature world, skeletal characters, cinematic camera,
 * mobile-first touch/hold/swipe interactions, procedural audio, and minimalist ivory UI
 * under one deterministic 11-chapter state machine.
 */
export class ExperienceApp {
  private hostEl: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private envTexture: THREE.Texture | null = null;
  private scene: THREE.Scene;
  private readonly _coupleMid = new THREE.Vector3();
  private perf: PerformanceManager;
  private assets = new AssetLoader();
  private layout = new WorldLayout();
  private story = new StoryStateMachine();
  private audio: SoundscapeEngine;
  private ui: OverlayUI;
  private cameraDirector: CameraDirector;
  private interactions: InteractionManager;

  // 3D subsystems
  private world!: WinterWorld;
  private effects!: EnvironmentEffects;
  private fireworks!: FireworksShow;
  private couple!: CoupleController;
  private bouquet!: BouquetChoreography;
  private edgeFlowers!: ViewportEdgeFlowers;
  private envelopeCloseup!: EnvelopeCloseup;

  // Chapter 1 props & dedicated world-space touch hit targets
  private giftBoxObj: THREE.Object3D | null = null;
  private handGlowSprite!: THREE.Sprite;
  private handHitTarget!: THREE.Mesh;
  private bouquetOfferHitTarget!: THREE.Mesh;
  private gfHitTarget!: THREE.Mesh;

  // Movement & continuous walking along WorldLayout.pathCurve
  private currentPathT = 0;
  private targetPathT = 0;
  private segmentMinT = 0;
  private segmentMaxT = 0;
  private walkHoldActive = false;
  private lastFootprintT = -1;
  private leftStepNext = true;

  // Pointer normalized tracking for parallax
  private pointerX = 0;
  private pointerY = 0;

  // Chapter timing & state flags
  private rafId: number | null = null;
  private clock = new THREE.Clock();
  private elapsedTime = 0;
  private disposed = false;
  private gardenAllBloomedAt: number | null = null;
  private pondLookBackTimer = 0;
  private pondMagicPulseAt = 0;
  private pondPuppyGreeted = false;
  private pondContinueShown = false;
  private mailboxAnimPhase: 'idle' | 'opening' | 'reaching' | 'done' = 'idle';
  private mailboxPhaseTimer = 0;
  private ch1HeadlineStage = 0;
  private ch11SecondaryShown = false;
  private fireworksDuration = 11.2;
  private segmentDeadlineSongT = 0;
  private nextGardenAutoBloomAt = 0;
  private bouquetWaitTapLight!: THREE.Sprite;

  // Saved asset references for secondary preload
  private roseGltf: GLTF | null = null;

  constructor(hostEl: HTMLElement) {
    this.hostEl = hostEl;

    this.perf = new PerformanceManager((settings) => {
      this.renderer.setPixelRatio(settings.maxPixelRatio);
      this.renderer.shadowMap.enabled = settings.shadowsEnabled;
    });

    this.audio = new SoundscapeEngine(PERSONALIZATION.optionalMusicUrl);
    this.ui = new OverlayUI(() => this.audio.toggleMute());
    // Reflect always-on music playback state right from launch
    this.ui.setAudioVisualState(this.audio.isEnabled);

    // Configure ultra-smooth single-pass WebGLRenderer (native MSAA + ACES Filmic, 60-120 FPS & zero Safari bloom speckles!)
    this.renderer = new THREE.WebGLRenderer({
      antialias: this.perf.settings.tier !== 'low',
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(this.perf.settings.maxPixelRatio);
    this.renderer.setSize(hostEl.clientWidth || window.innerWidth, hostEl.clientHeight || window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;
    this.renderer.shadowMap.enabled = this.perf.settings.shadowsEnabled;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    hostEl.appendChild(this.renderer.domElement);

    // Deep midnight-purple / charcoal atmospheric scene + baked twilight studio PMREM IBL!
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x18111f);
    this.scene.fog = new THREE.FogExp2(0x1b1223, 0.032);
    this.envTexture = createTwilightStudioEnvironment(this.renderer);
    this.scene.environment = this.envTexture;
    this.scene.environmentIntensity = 0.82;

    const aspect = (hostEl.clientWidth || window.innerWidth) / Math.max(1, hostEl.clientHeight || window.innerHeight);
    this.cameraDirector = new CameraDirector(aspect);
    this.scene.add(this.cameraDirector.camera);

    this.interactions = new InteractionManager(this.renderer.domElement, this.cameraDirector.camera, {
      onFirstGesture: () => {
        this.audio.unlock();
        this.ui.setAudioVisualState(this.audio.isEnabled);
      },
      onPointerMoveNormalized: (nx, ny) => {
        this.pointerX = nx;
        this.pointerY = ny;
        this.cameraDirector.setPointerNormalized(nx, ny);
        this.edgeFlowers?.setPointer(nx, ny);
      },
      onTapTarget: (hit) => this.handleTap(hit),
      onSwipeTarget: (hit) => this.handleSwipe(hit),
      onHoldStart: (hit, x, y) => this.handleHoldStart(hit, x, y),
      onHoldProgress: (hit, progress, x, y) => this.handleHoldProgress(hit, progress, x, y),
      onHoldComplete: (hit) => this.handleHoldComplete(hit),
      onHoldCancel: (hit) => this.handleHoldCancel(hit),
      onWalkHoldChange: (holding, worldPt) => this.handleWalkHold(holding, worldPt),
    });

    window.addEventListener('resize', this.onResize);
    window.addEventListener('orientationchange', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
  }

  public async init(): Promise<void> {
    // Progressive loading: immediately show dark winter canvas with single snowflake while critical GLBs resolve
    const critical = await this.assets.loadCritical();
    this.roseGltf = critical.roseBloom;

    // Assemble world & characters immediately (secondary GLBs load seamlessly in background!)
    this.effects = new EnvironmentEffects(
      this.perf.settings.snowCount,
      this.perf.settings.petalPoolSize,
    );
    this.scene.add(this.effects.group);

    this.fireworks = new FireworksShow();
    this.scene.add(this.fireworks.group);

    this.world = new WinterWorld(
      this.layout,
      critical.propsWorld,
      critical.roseBloom,
      this.perf.settings.shadowsEnabled,
    );
    this.scene.add(this.world.group);

    this.couple = new CoupleController(critical.girlfriend, null);
    this.scene.add(this.couple.girlfriend.root);
    this.scene.add(this.couple.boyfriend.root);

    // Chapter 1 gift box hidden behind girlfriend's back (Panel 1!)
    this.buildChapter1Props(critical.giftBox);

    // Camera-anchored foreground 3D edge roses + Chapter 9 close-up envelope
    this.edgeFlowers = new ViewportEdgeFlowers(this.cameraDirector.camera, critical.roseBloom);
    this.envelopeCloseup = new EnvelopeCloseup(this.cameraDirector.camera, critical.propsWorld);

    // Placeholder bouquet initialized immediately; upgraded seamlessly once bouquet_wrap.glb finishes
    this.bouquet = new BouquetChoreography(null, critical.roseBloom);
    this.scene.add(this.bouquet.bouquetGroup);

    // Subtle pulsing touch aura for bouquet offer
    this.bouquetWaitTapLight = this.createSoftPulseSprite(0xffe1b4, 0.45);
    this.bouquetWaitTapLight.visible = false;
    this.bouquet.bouquetGroup.add(this.bouquetWaitTapLight);

    // Bind state machine listener
    this.story.onChange((next, prev) => this.onStateEnter(next, prev));

    // Check for resumable prior journey
    const saved = this.story.loadSavedProgress();
    if (saved && saved.state !== 'CH1_HAND_OFFER' && saved.state !== 'CH1_WAKE_DARK') {
      this.startFromBeginning();
      // Offer non-intrusive resume option briefly during opening without breaking immersion
      this.ui.setActions([
        {
          id: 'resume',
          label: `Resume Chapter ${this.story.chapterNumber + 1}`,
          variant: 'ghost',
          onClick: () => this.resumeSaved(saved),
        },
      ]);
      // Show accurate saved chapter number
      const savedBtn = document.getElementById('action-resume');
      if (savedBtn) {
        savedBtn.textContent = 'Continue where we left off';
      }
    } else {
      this.startFromBeginning();
    }

    // Start render loop immediately!
    this.clock.start();
    this.animate();

    // Load secondary GLBs (boyfriend.glb + bouquet_wrap.glb) asynchronously in background
    void this.assets.loadSecondary().then((sec) => {
      if (this.disposed) return;
      if (sec.boyfriend) {
        this.couple.attachBoyfriendModel(sec.boyfriend);
        if (this.story.hasBouquet) {
          this.couple.boyfriend.carryingBouquet = true;
          this.bouquet.attachToBoyfriend(
            this.couple.boyfriend.carryBouquetSocket,
            this.story.state === 'CH7_POND_MOMENT',
          );
        }
      }
      if (sec.bouquetWrap && !this.bouquet.isRunning && !this.bouquet.isComplete) {
        this.scene.remove(this.bouquet.bouquetGroup);
        this.bouquet = new BouquetChoreography(sec.bouquetWrap, this.roseGltf);
        this.bouquet.bouquetGroup.add(this.bouquetWaitTapLight);
        this.scene.add(this.bouquet.bouquetGroup);
      }
    });
  }

  private buildChapter1Props(giftBoxGltf: GLTF | null): void {
    // Wrapped gift box tucked behind girlfriend's back in Chapter 1
    if (giftBoxGltf) {
      this.giftBoxObj = giftBoxGltf.scene.clone(true);
    } else {
      const grp = new THREE.Group();
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.125, 0.115, 0.105),
        new THREE.MeshStandardMaterial({ color: 0xe8dccb, roughness: 0.7 }),
      );
      const rib1 = new THREE.Mesh(
        new THREE.BoxGeometry(0.13, 0.12, 0.022),
        new THREE.MeshStandardMaterial({ color: 0x6f1a2f, roughness: 0.36 }),
      );
      const rib2 = new THREE.Mesh(
        new THREE.BoxGeometry(0.022, 0.12, 0.11),
        new THREE.MeshStandardMaterial({ color: 0x6f1a2f, roughness: 0.36 }),
      );
      grp.add(box, rib1, rib2);
      this.giftBoxObj = grp;
    }
    this.giftBoxObj.position.set(0, 0.34, -0.17);
    this.couple.girlfriend.root.add(this.giftBoxObj);

    // Subtle glowing cue on girlfriend's extended right hand (Chapter 1 & Chapter 8)
    this.handGlowSprite = this.createSoftPulseSprite(0xffd7a3, 0.32);
    this.handGlowSprite.visible = false;
    this.scene.add(this.handGlowSprite);

    this.handHitTarget = new THREE.Mesh(
      new THREE.SphereGeometry(0.34, 10, 8),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    this.handHitTarget.userData = { interactableId: 'gf:hand' };
    this.scene.add(this.handHitTarget);

    // Dedicated generous world-space hit sphere synced over the offered bouquet in Chapter 6
    this.bouquetOfferHitTarget = new THREE.Mesh(
      new THREE.SphereGeometry(0.62, 12, 10),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    this.bouquetOfferHitTarget.userData = { interactableId: 'bouquet:accept' };
    this.scene.add(this.bouquetOfferHitTarget);

    // Touch zone on girlfriend's character (for Chapter 7 pond affectionate glance!)
    this.gfHitTarget = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.24, 0.56, 6, 10),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    this.gfHitTarget.position.set(0, 0.54, 0);
    this.gfHitTarget.userData = { interactableId: 'gf:character' };
    this.couple.girlfriend.root.add(this.gfHitTarget);
  }

  private createSoftPulseSprite(colorHex: number, size: number): THREE.Sprite {
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = 96;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(48, 48, 2, 48, 48, 46);
    g.addColorStop(0, 'rgba(255,244,225,0.95)');
    g.addColorStop(0.35, 'rgba(255,205,155,0.48)');
    g.addColorStop(1, 'rgba(255,180,145,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 96, 96);
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: new THREE.CanvasTexture(c),
        color: colorHex,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    sp.scale.set(size, size, 1);
    return sp;
  }

  private startFromBeginning(): void {
    this.currentPathT = this.layout.T_START;
    this.targetPathT = this.layout.T_START;
    this.lastFootprintT = -1;
    this.world.resetWorldForReplay();
    this.fireworks.reset();
    this.bouquet.reset(this.scene);
    this.envelopeCloseup.hide();
    this.ui.closeLetter();

    // Place girlfriend alone in clearing facing slightly back-right (Panel 1 reveal!)
    const startPt = this.layout.getPointAt(this.layout.T_START);
    this.couple.setBoyfriendVisible(false);
    this.couple.handsConnected = false;
    this.couple.clearTargetFormation();
    this.couple.boyfriend.carryingBouquet = false;
    this.couple.girlfriend.root.position.set(startPt.x, 0, startPt.z);
    this.couple.girlfriend.root.rotation.y = Math.PI * 0.16;
    this.couple.girlfriend.setPose('hidingGift');
    this.couple.girlfriend.targetHappySmile = 0;

    if (this.giftBoxObj) this.giftBoxObj.visible = true;
    this.effects.resetHeroSnowflake();
    this.effects.targetSnowOpacity = 0.0;
    this.effects.snowSpeedScale = 1.0;

    // Immediate opening camera framed hero-sized on snow clearing (exact Panel 1 studio framing!)
    this.cameraDirector.setShot(
      {
        position: new THREE.Vector3(0.46, 0.86, 22.35),
        lookAt: new THREE.Vector3(0.0, 0.48, 20.5),
        fov: 37,
        portraitDistanceScale: 1.08,
      },
      2.0,
      true,
    );

    this.story.transition('CH1_WAKE_DARK', true);
  }

  private resumeSaved(saved: ReturnType<StoryStateMachine['loadSavedProgress']>): void {
    if (!saved) return;
    this.story.treeLit = saved.treeLit;
    this.story.archBloomed = saved.archBloomed;
    this.story.hasBouquet = saved.hasBouquet;
    this.story.mailboxOpened = saved.mailboxOpened;
    this.story.bloomedFlowers = new Set(saved.bloomedFlowers);
    this.story.secretsFound = new Set(saved.secretsFound);

    // Restore persistent world visuals cleanly
    this.world.worldBrightness = 1;
    this.world.targetBrightness = 1;
    this.effects.hideHeroSnowflake();
    this.effects.targetSnowOpacity = 0.65;
    if (this.giftBoxObj) this.giftBoxObj.visible = false;
    this.world.setLanternLit('lan_start_1', true);
    this.world.setLanternLit('lan_start_2', true);

    if (saved.treeLit) this.world.snapTreeLit(true);
    if (saved.archBloomed) this.world.snapArchBloomed(true);

    // Compute starting path position matching the resumed state
    const tMap: Partial<Record<StoryState, number>> = {
      CH2_WALK_TO_TREE: 0.04,
      CH3_TREE_ORNAMENT: this.layout.T_TREE,
      CH3_WALK_TO_ARCH: this.layout.T_TREE + 0.01,
      CH4_ARCH_BUD: this.layout.T_ARCH_BEFORE,
      CH5_GARDEN_BLOOM: this.layout.T_GARDEN,
      CH6_BOUQUET_OFFER: this.layout.T_GARDEN,
      CH7_WALK_TO_POND: this.layout.T_GARDEN + 0.02,
      CH7_POND_MOMENT: this.layout.T_POND,
      CH8_STAND_AND_WALK: this.layout.T_POND + 0.01,
      CH9_MAILBOX_OPEN: this.layout.T_MAILBOX,
      CH9_ENVELOPE_SEAL: this.layout.T_MAILBOX,
      CH10_LETTER_READ: this.layout.T_MAILBOX,
      CH11_FINALE: this.layout.T_MAILBOX,
    };

    const resumeT = tMap[saved.state] ?? 0;
    this.currentPathT = resumeT;
    this.targetPathT = resumeT;
    this.world.updateProgressAlongPath(resumeT, this.effects);

    // Stamp trail of footprints behind them so snow history matches resumed point!
    for (let ft = 0.01; ft < resumeT; ft += 0.018) {
      const c = this.layout.getCouplePositionsAt(ft);
      this.world.stampFootprint(c.girlfriendPos, c.yaw);
      this.world.stampFootprint(c.boyfriendPos, c.yaw);
    }

    const cp = this.layout.getCouplePositionsAt(resumeT);
    this.couple.setBoyfriendVisible(true);
    this.couple.setTransform(cp.girlfriendPos, cp.boyfriendPos, cp.yaw, cp.yaw, true);

    if (saved.hasBouquet) {
      this.couple.boyfriend.carryingBouquet = true;
      this.bouquet.snapAssembled(this.world.gardenRoses);
      this.bouquet.attachToBoyfriend(
        this.couple.boyfriend.carryBouquetSocket,
        saved.state === 'CH7_POND_MOMENT',
      );
    } else if (saved.state === 'CH6_BOUQUET_OFFER') {
      this.bouquet.snapAssembled(this.world.gardenRoses);
    }

    if (saved.mailboxOpened) {
      this.world.snapMailboxOpen(true);
    }

    this.story.transition(saved.state, true);
  }

  // =========================================================================
  // DETERMINISTIC 11-CHAPTER STATE ENTRY ORCHESTRATION
  // =========================================================================
  private onStateEnter(next: StoryState, _prev: StoryState): void {
    const ch = this.story.chapterNumber;
    const copy = PERSONALIZATION.chapters;

    this.ui.setProgress(ch);
    this.ui.setActions([]);
    this.ui.updateHoldRing(false);
    this.handGlowSprite.visible = false;
    this.bouquetWaitTapLight.visible = false;
    this.world.guideVisible = false;
    this.interactions.walkModeActive = false;
    this.walkHoldActive = false;
    this.audio.setQuietMode(false);
    this.effects.snowSpeedScale = 1.0;

    // Gradually warm the miniature winter world as the couple's story unfolds!
    this.world.targetWarmth = clamp((ch - 1) / 10, 0, 1);
    this.edgeFlowers.setChapterProgress(ch, this.story.bloomedFlowers.size);
    this.edgeFlowers.setVisible(next !== 'CH9_ENVELOPE_SEAL' && next !== 'CH10_LETTER_READ');

    switch (next) {
      case 'CH1_WAKE_DARK': {
        this.ch1HeadlineStage = 0;
        this.world.targetBrightness = 0.04;
        this.ui.setCopy('', '', '');
        this.interactions.setTargets([]);
        break;
      }

      case 'CH1_HAND_OFFER': {
        this.world.targetBrightness = 1.0;
        this.effects.targetSnowOpacity = 0.62;
        this.couple.girlfriend.setPose('extendHand');
        this.couple.girlfriend.targetHeadYaw = 0;
        this.couple.girlfriend.targetHeadPitch = -0.04;
        if (this.giftBoxObj) this.giftBoxObj.visible = false;

        this.ui.setCopy(copy.ch1Greeting, copy.ch1Subline, 'Touch her hand');
        this.handGlowSprite.visible = true;

        this.cameraDirector.setShot(
          {
            position: new THREE.Vector3(0.38, 0.90, 22.45),
            lookAt: new THREE.Vector3(0.0, 0.54, 20.5),
            fov: 36,
            portraitDistanceScale: 1.08,
          },
          2.4,
        );

        this.interactions.setTargets([
          this.handHitTarget,
          this.gfHitTarget,
          ...this.edgeFlowers.getInteractables(),
        ]);
        break;
      }

      case 'CH1_HAND_CONNECT': {
        this.audio.playHandConnect();
        const cp = this.layout.getCouplePositionsAt(this.layout.T_START);
        this.couple.setBoyfriendVisible(true);
        this.couple.boyfriend.root.position.copy(cp.boyfriendPos);
        this.couple.boyfriend.root.rotation.y = cp.yaw;
        this.couple.handsConnected = true;
        this.couple.girlfriend.setPose('holdingIdle');
        this.couple.boyfriend.setPose('holdingIdle');
        this.couple.girlfriend.triggerDelight(1.5);
        this.couple.girlfriend.targetHeadYaw = -0.35;
        this.couple.boyfriend.targetHeadYaw = 0.32;

        this.effects.triggerSnowLightWave(cp.center);
        this.effects.emitGoldenMotes(cp.center.clone().add(new THREE.Vector3(0, 0.4, 0)), 18, 0.7, 0.6);

        this.ui.setCopy('', '', '');
        this.interactions.setTargets([]);
        break;
      }

      case 'CH2_WALK_TO_TREE': {
        this.segmentMinT = this.layout.T_START;
        this.segmentMaxT = this.layout.T_TREE;
        this.segmentDeadlineSongT = 7.6;
        this.couple.handsConnected = true;
        this.world.guideVisible = true;
        this.interactions.walkModeActive = true;
        this.ui.setCopy(copy.ch2Headline, copy.ch2Subline, 'Tap or watch us walk together');
        this.interactions.setTargets([
          this.world.pathHitMesh,
          ...this.edgeFlowers.getInteractables(),
        ]);
        break;
      }

      case 'CH3_TREE_ORNAMENT': {
        this.couple.handsConnected = true;
        this.couple.girlfriend.setPose('gesturing');
        this.couple.boyfriend.setPose('holdingIdle');
        this.couple.girlfriend.targetHeadYaw = -0.45; // Look warmly toward glowing ornament & tree!
        this.couple.boyfriend.targetHeadYaw = -0.35;

        this.ui.setCopy('', '', 'Touch the glowing ornament');
        this.cameraDirector.setShot(
          {
            position: new THREE.Vector3(0.45, 1.55, 16.55),
            lookAt: new THREE.Vector3(3.15, 0.92, 13.45),
            fov: 42,
            portraitDistanceScale: 1.2,
          },
          2.6,
        );
        this.interactions.setTargets([
          this.world.ornamentHitTarget,
          this.world.pathHitMesh,
          ...this.edgeFlowers.getInteractables(),
        ]);
        break;
      }

      case 'CH3_TREE_REVEAL': {
        this.audio.playTreeMagic();
        this.world.triggerTreeOrnament(this.effects);
        this.couple.girlfriend.triggerDelight(2.4);
        this.couple.girlfriend.setPose('holdingIdle');
        this.couple.boyfriend.setPose('holdingIdle');
        this.ui.setCopy(copy.ch3TreeMessage, '', '');
        this.interactions.setTargets([]);
        break;
      }

      case 'CH3_WALK_TO_ARCH': {
        this.segmentMinT = this.layout.T_TREE;
        this.segmentMaxT = this.layout.T_ARCH_BEFORE;
        this.segmentDeadlineSongT = 16.0;
        this.couple.handsConnected = true;
        this.world.guideVisible = true;
        this.interactions.walkModeActive = true;
        this.ui.setCopy(copy.ch3TreeMessage, '', 'Following the glowing trail…');
        this.interactions.setTargets([
          this.world.pathHitMesh,
          ...this.edgeFlowers.getInteractables(),
        ]);
        break;
      }

      case 'CH4_ARCH_BUD': {
        this.couple.handsConnected = true;
        this.couple.girlfriend.setPose('gesturing');
        this.couple.boyfriend.setPose('holdingIdle');
        this.ui.setCopy(copy.ch4ArchHeadline, copy.ch4ArchSubline, 'Touch the dormant rosebud');

        this.cameraDirector.setShot(
          {
            position: new THREE.Vector3(1.45, 1.48, 11.15),
            lookAt: new THREE.Vector3(0.72, 1.10, 6.25),
            fov: 42,
            portraitDistanceScale: 1.26,
          },
          2.5,
        );
        this.interactions.setTargets([
          this.world.archBudRose.hitTarget,
          ...this.edgeFlowers.getInteractables(),
        ]);
        break;
      }

      case 'CH4_ARCH_BLOOM_ENTER': {
        this.audio.playFlowerBloom(0);
        this.audio.playTreeMagic();
        this.world.triggerArchBloom(this.effects);
        this.edgeFlowers.reactToBloom();
        this.couple.girlfriend.triggerDelight(2.0);
        this.ui.setCopy('', '', '');
        this.interactions.setTargets([]);
        break;
      }

      case 'CH5_GARDEN_BLOOM': {
        this.gardenAllBloomedAt = null;
        this.nextGardenAutoBloomAt = this.elapsedTime + 1.35;
        this.couple.handsConnected = false;
        const gc = this.layout.gardenCenter;
        // Place couple gracefully beyond the wide floral aisle, facing forward toward the 4 flanking glowing buds & viewer
        // with zero path overlap against any rose and clean 0.84m spacing!
        this.couple.setTargetFormation(
          new THREE.Vector3(gc.x - 0.42, 0, gc.z - 2.05),
          new THREE.Vector3(gc.x + 0.42, 0, gc.z - 2.05),
          0.16,
          -0.16,
          4.2,
        );
        this.couple.girlfriend.setPose('idle');
        this.couple.boyfriend.setPose('idle');
        this.couple.girlfriend.targetHeadPitch = 0.08;
        this.couple.boyfriend.targetHeadPitch = 0.08;

        // Restore already-bloomed buds if resuming
        for (const gr of this.world.gardenRoses) {
          if (this.story.bloomedFlowers.has(gr.id)) {
            gr.bloomed = true;
            gr.targetBloom = 1;
            gr.applyBloomPose(1);
          }
        }

        const bloomedCount = this.world.gardenRoses.filter((r) => r.bloomed).length;
        if (bloomedCount >= this.world.gardenRoses.length) {
          this.gardenAllBloomedAt = this.elapsedTime;
        }
        const initialHint =
          bloomedCount >= this.world.gardenRoses.length
            ? ''
            : bloomedCount === 0
              ? 'Touch each glowing rosebud (0 of 4)'
              : `${bloomedCount} of 4 roses bloomed · Touch the remaining buds`;
        this.ui.setCopy(copy.ch5GardenHeadline, copy.ch5GardenSubline, initialHint);
        this.cameraDirector.setShot(
          {
            position: new THREE.Vector3(-1.55, 2.75, 4.95),
            lookAt: new THREE.Vector3(-1.55, 0.50, -0.35),
            fov: 43,
            portraitDistanceScale: 1.26,
          },
          2.2,
        );

        this.interactions.setTargets([
          ...this.world.gardenRoses.map((r) => r.hitTarget),
          ...this.edgeFlowers.getInteractables(),
        ]);
        break;
      }

      case 'CH6_BOUQUET_TRANSFORM': {
        this.audio.playBouquetMagic();
        this.ui.setCopy('', '', '');
        this.interactions.setTargets([]);

        // Gently glide the couple into their facing-each-other Panel 5 formation while the bouquet assembles above them!
        const gc = this.layout.gardenCenter;
        const gfPos = new THREE.Vector3(gc.x - 0.38, 0, gc.z + 0.14);
        const bfPos = new THREE.Vector3(gc.x + 0.38, 0, gc.z + 0.14);
        this.couple.setTargetFormation(gfPos, bfPos, Math.PI * 0.5, -Math.PI * 0.5, 2.2);
        this.couple.girlfriend.setPose('offeringBouquet');
        this.couple.girlfriend.targetHappySmile = 1;
        this.couple.boyfriend.setPose('idle');

        // Descend directly into girlfriend's cupped hands in her offering formation!
        const descendTarget = new THREE.Vector3(gc.x - 0.10, 0.48, gc.z + 0.14);
        const origin = gc.clone().add(new THREE.Vector3(0, 0.45, -0.35));

        this.bouquet.start(this.scene, this.world.gardenRoses, origin, descendTarget);
        this.edgeFlowers.reactToBloom();
        break;
      }

      case 'CH6_BOUQUET_OFFER': {
        // Exact Panel 5 iconic romantic pose: girlfriend on left (-X) faces boyfriend on right (+X) with clean 0.76m spacing!
        const gc = this.layout.gardenCenter;
        const gfPos = new THREE.Vector3(gc.x - 0.38, 0, gc.z + 0.14);
        const bfPos = new THREE.Vector3(gc.x + 0.38, 0, gc.z + 0.14);
        this.couple.setTargetFormation(gfPos, bfPos, Math.PI * 0.5, -Math.PI * 0.5, 4.8);
        this.couple.girlfriend.setPose('offeringBouquet');
        this.couple.girlfriend.targetHappySmile = 1;
        this.couple.boyfriend.setPose('idle');
        this.couple.boyfriend.targetHeadPitch = 0.08;

        this.bouquet.attachToGirlfriend(this.couple.girlfriend.frontHoldSocket);
        this.bouquetWaitTapLight.visible = true;
        this.bouquetOfferHitTarget.position.set(gc.x - 0.06, 0.56, gc.z + 0.14);
        this.bouquetOfferHitTarget.updateMatrixWorld(true);

        this.ui.setCopy(copy.ch6OfferSubline, '', 'Tap the bouquet to accept it');
        this.ui.setActions([
          {
            id: 'accept-bouquet',
            label: 'Accept bouquet',
            variant: 'cream',
            onClick: () => {
              if (this.story.state === 'CH6_BOUQUET_OFFER') {
                this.story.transition('CH7_WALK_TO_POND');
              }
            },
          },
        ]);
        this.cameraDirector.setShot(
          {
            position: new THREE.Vector3(gc.x, 1.05, gc.z + 2.55),
            lookAt: new THREE.Vector3(gc.x, 0.60, gc.z + 0.12),
            fov: 38,
            portraitDistanceScale: 1.18,
          },
          2.6,
        );
        this.interactions.setTargets([
          this.bouquetOfferHitTarget,
          this.bouquet.hitTarget,
          this.gfHitTarget,
          ...this.edgeFlowers.getInteractables(),
        ]);
        break;
      }

      case 'CH7_WALK_TO_POND': {
        this.story.hasBouquet = true;
        this.couple.boyfriend.carryingBouquet = true;
        this.audio.playHandConnect();
        this.bouquet.attachToBoyfriend(this.couple.boyfriend.carryBouquetSocket, false);
        this.couple.boyfriend.setPose('carryingIdle');
        this.couple.girlfriend.targetHappySmile = 0;
        this.couple.handsConnected = true;

        this.segmentMinT = this.layout.T_GARDEN;
        this.segmentMaxT = this.layout.T_POND;
        this.segmentDeadlineSongT = 38.4;
        this.world.guideVisible = true;
        this.interactions.walkModeActive = true;

        this.ui.setCopy(copy.ch6BouquetMessage, '', 'Walking together toward the quiet pond…');
        this.interactions.setTargets([
          this.world.pathHitMesh,
          ...this.edgeFlowers.getInteractables(),
        ]);
        break;
      }

      case 'CH7_POND_MOMENT': {
        this.audio.setQuietMode(true);
        this.effects.snowSpeedScale = 0.52; // Gentler, quieter falling snow!
        this.pondContinueShown = false;
        this.pondLookBackTimer = 1.35; // Start with an affectionate glance toward Turan before resting her head on his shoulder!
        this.pondMagicPulseAt = 0.45;
        this.pondPuppyGreeted = false;
        this.couple.handsConnected = false;

        // Seat Billur & Turan cleanly ON TOP of the wooden slats (zero coat/slat clipping!) with bouquet cradled in Turan's lap!
        const bPos = this.layout.benchPos;
        const bYaw = this.layout.benchYaw;
        const leftAxis = new THREE.Vector3(Math.cos(bYaw), 0, -Math.sin(bYaw));
        const forwardAxis = new THREE.Vector3(Math.sin(bYaw), 0, Math.cos(bYaw));
        const gfSeat = bPos.clone().addScaledVector(leftAxis, -0.21).addScaledVector(forwardAxis, 0.13);
        const bfSeat = bPos.clone().addScaledVector(leftAxis, 0.21).addScaledVector(forwardAxis, 0.13);
        gfSeat.y = 0.19;
        bfSeat.y = 0.18;

        this.couple.setTargetFormation(gfSeat, bfSeat, bYaw, bYaw, 4.8);
        this.couple.girlfriend.setPose('sitting');
        this.couple.girlfriend.targetHeadYaw = 0.46; // Tender loving glance at Turan first!
        this.couple.girlfriend.targetHappySmile = 0;
        this.couple.boyfriend.setPose('sitting');
        this.couple.boyfriend.targetHeadYaw = -0.32;
        if (this.story.hasBouquet) {
          this.couple.boyfriend.carryingBouquet = true;
          this.bouquet.attachToBoyfriend(this.couple.boyfriend.carryBouquetSocket, true);
        }

        // Immediate magical arrival aura: gentle golden sparkles & soft rose petals drifting over the pond!
        this.effects.emitGoldenMotes(bPos.clone().add(new THREE.Vector3(0.4, 0.85, 0)), 14, 1.8, 0.45);
        this.effects.emitPetals(bPos.clone().add(new THREE.Vector3(0.6, 1.35, 0.2)), 8, 0x8a1c34, 1.8, 0.3);
        this.world.triggerPondRipple();
        const pondLanternIdx = this.world.lanterns.findIndex((l) => l.id === 'lan_pond');
        if (pondLanternIdx >= 0) this.world.boostLanternWarmth(pondLanternIdx);

        this.ui.setCopy(copy.ch7PondHeadline, copy.ch7PondSubline, 'Touch the pond, puppy, lantern, or Billur');

        this.cameraDirector.setShot(
          {
            position: new THREE.Vector3(2.35, 1.98, -4.45),
            lookAt: new THREE.Vector3(1.42, 0.56, -9.45),
            fov: 43,
            portraitDistanceScale: 1.30,
          },
          2.0,
        );

        const pondLantern = this.world.lanterns.find((l) => l.id === 'lan_pond');
        this.interactions.setTargets([
          ...this.world.wildlife.interactiveTargets,
          this.world.pondHitTarget,
          this.world.benchHitSecret,
          this.gfHitTarget,
          ...this.world.pondBenchFlowers.map((f) => f.hitTarget),
          ...(pondLantern ? [pondLantern.hitTarget] : []),
          ...this.edgeFlowers.getInteractables(),
        ]);
        break;
      }

      case 'CH8_STAND_AND_WALK': {
        this.segmentMinT = this.layout.T_POND;
        this.segmentMaxT = this.layout.T_MAILBOX;
        this.segmentDeadlineSongT = 46.6;
        this.couple.girlfriend.targetHappySmile = 0;
        this.couple.handsConnected = true;
        this.world.guideVisible = true;
        this.interactions.walkModeActive = true;

        if (this.story.hasBouquet) {
          this.couple.boyfriend.carryingBouquet = true;
          this.bouquet.attachToBoyfriend(this.couple.boyfriend.carryBouquetSocket, false);
        }

        // Place them back on the snowy trail ready to walk hand-in-hand (bouquet cradled cleanly in Turan's right arm!)
        const cp = this.layout.getCouplePositionsAt(this.currentPathT);
        this.couple.setTransform(cp.girlfriendPos, cp.boyfriendPos, cp.yaw, cp.yaw, false, 0.16);
        this.ui.setCopy(copy.ch8WalkMessage, '', 'Follow the glowing trail to the mailbox');
        this.interactions.setTargets([
          this.world.pathHitMesh,
          ...this.edgeFlowers.getInteractables(),
        ]);
        break;
      }

      case 'CH9_MAILBOX_OPEN': {
        this.mailboxAnimPhase = 'idle';
        this.mailboxPhaseTimer = 0;
        this.couple.handsConnected = false;

        const mbPos = this.layout.mailboxPos;
        const gfStand = new THREE.Vector3(mbPos.x + 0.62, 0, mbPos.z + 0.52);
        const bfStand = new THREE.Vector3(mbPos.x + 1.24, 0, mbPos.z + 0.72);
        const yawToMb = Math.atan2(mbPos.x - gfStand.x, mbPos.z - gfStand.z);

        this.couple.setTargetFormation(gfStand, bfStand, yawToMb, yawToMb + 0.2, 4.8);
        this.couple.girlfriend.setPose('gesturing');
        this.couple.boyfriend.setPose('carryingIdle');

        this.ui.setCopy(copy.ch9MailboxHeadline, '', 'Touch the burgundy mailbox');
        this.cameraDirector.setShot(
          {
            position: new THREE.Vector3(0.45, 1.42, -16.25),
            lookAt: new THREE.Vector3(-1.18, 0.78, -19.0),
            fov: 40,
            portraitDistanceScale: 1.2,
          },
          2.4,
        );
        this.interactions.setTargets([
          this.world.mailboxHitTarget,
          ...this.edgeFlowers.getInteractables(),
        ]);
        break;
      }

      case 'CH9_ENVELOPE_SEAL': {
        this.world.snapMailboxOpen(true);
        this.world.setMailboxEnvelopeTaken(true);
        this.envelopeCloseup.show(() => {
          this.story.transition('CH10_LETTER_READ');
        });
        this.ui.setCopy('', '', copy.ch9EnvelopeHint);
        this.interactions.setTargets([this.envelopeCloseup.sealHitTarget]);
        break;
      }

      case 'CH10_LETTER_READ': {
        this.envelopeCloseup.hide();
        this.ui.setCopy('', '', '');
        this.interactions.setTargets([]);
        // Automatically flow into the 0:59 sky fireworks once the letter finishes typing on first read;
        // if re-reading from the finale, let the reader take as long as they like!
        const fromFinale = _prev === 'CH11_FINALE';
        this.ui.openLetter(
          () => {
            this.story.transition(fromFinale ? 'CH11_FINALE' : 'CH11_FIREWORKS');
          },
          {
            autoAdvance: !fromFinale,
            getMusicTime: () => this.audio.getMusicTime(),
          },
        );
        break;
      }

      case 'CH11_FIREWORKS': {
        // Seamless equal-power crossfade into 0:59 (zero audio cut/split!), syncing the first big sky explosion right onto the beat!
        const dropDelay = this.audio.crossfadeMusicTo(59, 0.64, 2.2);
        this.fireworksDuration = dropDelay + 8.6;
        this.world.targetWarmth = 0.92;
        this.world.snapTreeLit(true);
        this.world.snapArchBloomed(true);
        for (const lan of this.world.lanterns) lan.lit = true;

        // Billur & Turan stand close together holding hands looking UP at the winter night sky!
        const viewCenter = new THREE.Vector3(-0.78, 0, -18.55);
        this.couple.handsConnected = true;
        this.couple.setTargetFormation(
          new THREE.Vector3(viewCenter.x - 0.27, 0, viewCenter.z),
          new THREE.Vector3(viewCenter.x + 0.27, 0, viewCenter.z),
          Math.PI,
          Math.PI,
          4.2,
        );
        this.couple.girlfriend.setPose('holdingIdle');
        this.couple.boyfriend.setPose(this.story.hasBouquet ? 'carryingIdle' : 'holdingIdle');
        this.couple.girlfriend.targetHeadPitch = -0.34;
        this.couple.boyfriend.targetHeadPitch = -0.34;
        this.couple.girlfriend.targetHeadYaw = 0;
        this.couple.boyfriend.targetHeadYaw = 0;

        this.fireworks.startShow(dropDelay);
        this.ui.setCopy('', '', 'Look up at the winter sky…');

        // Low heroic angle looking up past the couple into the starry twilight sky where the fireworks spell "Merry Christmas, Turan"!
        this.cameraDirector.setShot(
          {
            position: new THREE.Vector3(-0.75, 1.55, -13.1),
            lookAt: new THREE.Vector3(-0.75, 4.45, -24.6),
            fov: 46,
            portraitDistanceScale: 1.04,
          },
          1.4,
        );
        this.interactions.setTargets([...this.edgeFlowers.getInteractables()]);
        break;
      }

      case 'CH11_FINALE': {
        this.ch11SecondaryShown = false;
        this.audio.playFinaleChord();
        this.world.targetWarmth = 1.0;
        this.world.constellationActive = true;
        this.world.snapTreeLit(true);
        this.world.snapArchBloomed(true);
        for (const lan of this.world.lanterns) lan.lit = true;

        // Couple embraces tenderly right in the illuminated final clearing beneath the glowing "Merry Christmas, Turan" sky!
        const embraceCenter = new THREE.Vector3(-0.78, 0, -18.55);
        this.couple.handsConnected = false;
        this.couple.setTargetFormation(
          new THREE.Vector3(embraceCenter.x - 0.21, 0, embraceCenter.z),
          new THREE.Vector3(embraceCenter.x + 0.21, 0, embraceCenter.z),
          Math.PI * 0.5,
          -Math.PI * 0.5,
          4.2,
        );
        this.couple.girlfriend.setPose('hugging');
        this.couple.boyfriend.setPose('hugging');
        this.couple.boyfriend.carryingBouquet = false;
        if (this.story.hasBouquet) {
          this.bouquet.placeInSnow(
            this.scene,
            new THREE.Vector3(embraceCenter.x + 0.54, 0.08, embraceCenter.z + 0.34),
            0.65,
          );
        }
        this.couple.girlfriend.targetHeadYaw = 0.22;
        this.couple.boyfriend.targetHeadYaw = 0.22;
        this.couple.girlfriend.targetHeadPitch = 0;
        this.couple.boyfriend.targetHeadPitch = 0;
        this.couple.girlfriend.targetHappySmile = 1;
        this.couple.boyfriend.targetHappySmile = 1;

        // Lush rose petal celebration drifting through the illuminated winter sky!
        this.effects.emitPetals(embraceCenter.clone().add(new THREE.Vector3(0, 1.4, 0)), 22, 0x7c1c31, 3.2, 0.75);
        this.effects.emitPetals(embraceCenter.clone().add(new THREE.Vector3(0, 1.5, 0)), 14, 0xf3e4d2, 3.2, 0.65);
        this.effects.emitGoldenMotes(embraceCenter.clone().add(new THREE.Vector3(0, 1.0, 0)), 24, 2.8, 0.85);
        this.edgeFlowers.reactToBloom();

        this.ui.setCopy(copy.ch11FinalePrimary, '', '');

        // Grand sweeping elevated panorama revealing the connected winter world + glowing "Merry Christmas, Turan" fireworks sky!
        this.cameraDirector.setShot(
          {
            position: new THREE.Vector3(1.2, 3.6, -9.2),
            lookAt: new THREE.Vector3(-0.7, 2.65, -21.5),
            fov: 46,
            portraitDistanceScale: 1.12,
          },
          0.75, // Slow, awe-inspiring cinematic pullback!
        );

        this.ui.setActions([
          {
            id: 'replay-fireworks',
            label: 'Replay fireworks',
            variant: 'ghost',
            onClick: () => this.story.transition('CH11_FIREWORKS'),
          },
          {
            id: 'reread-letter',
            label: 'Read letter again',
            variant: 'ghost',
            onClick: () => this.story.transition('CH10_LETTER_READ'),
          },
          {
            id: 'replay',
            label: 'Replay our story',
            variant: 'cream',
            onClick: () => {
              this.story.resetForReplay();
              this.startFromBeginning();
            },
          },
        ]);

        this.interactions.setTargets([
          this.world.constellationHitTarget,
          ...this.edgeFlowers.getInteractables(),
        ]);
        break;
      }
    }
  }

  // =========================================================================
  // INTERACTION HANDLERS (TAP / HOLD / SWIPE / WALK)
  // =========================================================================
  private handleTap(hit: InteractionHit): void {
    if (this.story.locked) return;

    // 1. Foreground edge flowers always respond delicately to a touch!
    if (hit.id.startsWith('edgeRose:')) {
      const idx = hit.object.userData.edgeIndex as number;
      this.edgeFlowers.reactToBloom(idx);
      this.audio.playLanternChime();
      return;
    }

    // 1b. Petting friendly winter puppies in the valley!
    if (hit.id.startsWith('wildlife:')) {
      const wId = hit.object.userData.wildlifeId as string;
      const burstPos = this.world.wildlife.triggerDogJoy(wId);
      if (burstPos) {
        this.effects.emitGoldenMotes(burstPos, 10, 0.35, 0.55);
        this.audio.playLanternChime();
        this.ui.showWhisper('The little puppy wags its tail happily at you.', 2600);
      }
      return;
    }

    const st = this.story.state;

    if (st === 'CH1_HAND_OFFER' && (hit.id === 'gf:hand' || hit.id === 'gf:character')) {
      this.story.transition('CH1_HAND_CONNECT');
      return;
    }

    // Intuitive tap-to-walk along the snowy path (each tap glides generously forward so walking feels joyful!)
    if (
      (st === 'CH2_WALK_TO_TREE' || st === 'CH3_WALK_TO_ARCH' || st === 'CH7_WALK_TO_POND' || st === 'CH8_STAND_AND_WALK') &&
      hit.id === 'world:path'
    ) {
      const span = this.segmentMaxT - this.segmentMinT;
      // Advance a generous 48% of the current walking segment per tap (2 relaxed taps or 1 smooth hold completes!)
      this.targetPathT = clamp(Math.max(this.targetPathT, this.currentPathT) + Math.max(0.065, span * 0.48), this.segmentMinT, this.segmentMaxT);
      return;
    }

    if (st === 'CH3_TREE_ORNAMENT') {
      if (hit.id === 'tree:ornament') {
        this.story.transition('CH3_TREE_REVEAL');
        return;
      }
      if (hit.id === 'world:path') {
        // Tree discovery is genuinely optional — walking onward is always permitted!
        this.story.transition('CH3_WALK_TO_ARCH');
        return;
      }
    }

    if (st === 'CH4_ARCH_BUD' && hit.id === 'arch:bud') {
      this.story.transition('CH4_ARCH_BLOOM_ENTER');
      return;
    }

    // Chapter 5 Interactive Roses — every single bud blooms cleanly on the very first touch!
    if (st === 'CH5_GARDEN_BLOOM' && hit.id.startsWith('rose:')) {
      const rose = hit.object.userData.rose as BloomingRose | undefined;
      if (!rose || rose.bloomed) return;
      this.bloomGardenRose(rose);
      return;
    }

    // Chapter 6 Accepting the Bouquet (tap the bouquet directly OR tap girlfriend offering it!)
    if (st === 'CH6_BOUQUET_OFFER' && (hit.id === 'bouquet:accept' || hit.id === 'gf:character')) {
      this.story.transition('CH7_WALK_TO_POND');
      return;
    }

    // Chapter 7 Frozen Pond Quiet Discoveries
    if (st === 'CH7_POND_MOMENT') {
      if (hit.id === 'pond:ice') {
        this.world.triggerPondRipple(hit.point);
        this.audio.playPondRipple();
        this.effects.emitGoldenMotes(hit.point, 5, 0.3, 0.35);
      } else if (hit.id.startsWith('lantern:')) {
        const idx = hit.object.userData.lanternIndex as number;
        this.world.boostLanternWarmth(idx);
        this.audio.playLanternChime();
        this.ui.showWhisper('The lantern glows a little warmer.', 2400);
      } else if (hit.id === 'gf:character') {
        this.pondLookBackTimer = 2.6;
        this.couple.girlfriend.setPose('sitting');
        this.couple.girlfriend.targetHeadYaw = 0.58;
        this.couple.girlfriend.triggerDelight(2.0);
        this.audio.playLanternChime();
        this.ui.showWhisper(PERSONALIZATION.secrets.benchLookWhisper, 3600);
      } else if (hit.id.startsWith('pond:flower:')) {
        const idx = hit.object.userData.pondRoseIndex as number;
        const br = this.world.pondBenchFlowers[idx];
        if (br) {
          const wp = new THREE.Vector3();
          br.blossomHead.getWorldPosition(wp);
          this.effects.emitPetals(wp, 7, br.palette.petalColor, 0.3, 0.55);
          this.audio.playFlowerBloom(idx);
        }
      } else if (hit.id === 'pond:secretHeart') {
        this.world.revealBenchSecretHeart();
        this.story.secretsFound.add('underBench');
        this.story.saveProgress();
        this.audio.playSecretChime();
        this.effects.emitGoldenMotes(hit.point, 14, 0.4, 0.6);
        this.ui.showWhisper(PERSONALIZATION.secrets.underBenchSecret, 4800);
      }
      return;
    }

    // Chapter 9 Mailbox Open
    if (st === 'CH9_MAILBOX_OPEN' && hit.id === 'mailbox:open' && this.mailboxAnimPhase === 'idle') {
      this.mailboxAnimPhase = 'opening';
      this.mailboxPhaseTimer = 0;
      this.audio.playMailboxAndPaper();
      this.world.triggerMailboxOpen(this.effects);
      this.ui.setHint('');
      return;
    }

    // Chapter 9 Envelope Wax Seal Break (tap OR swipe!)
    if (st === 'CH9_ENVELOPE_SEAL' && hit.id === 'envelope:seal') {
      if (this.envelopeCloseup.triggerBreakSeal()) {
        this.audio.playMailboxAndPaper();
        this.ui.setHint('');
      }
      return;
    }

    // Chapter 11 Final Hidden Secret — Tapping the Starlight Heart Constellation!
    if (st === 'CH11_FINALE' && hit.id === 'finale:starHeart') {
      this.story.secretsFound.add('finaleStarHeart');
      this.story.saveProgress();
      this.audio.playSecretChime();
      this.effects.emitGoldenMotes(hit.point, 20, 2.2, 0.8);
      this.ui.showWhisper(PERSONALIZATION.secrets.finaleStarSecret, 5600);
    }
  }

  private handleSwipe(hit: InteractionHit): void {
    if (this.story.state === 'CH5_GARDEN_BLOOM' && hit.id === 'rose:blossom') {
      const rose = hit.object.userData.rose as BloomingRose | undefined;
      if (rose && !rose.bloomed) this.bloomGardenRose(rose);
    } else if (this.story.state === 'CH9_ENVELOPE_SEAL' && hit.id === 'envelope:seal') {
      if (this.envelopeCloseup.triggerBreakSeal()) {
        this.audio.playMailboxAndPaper();
        this.ui.setHint('');
      }
    }
  }

  private handleHoldStart(_hit: InteractionHit, _clientX: number, _clientY: number): boolean {
    // All 4 Chapter 5 roses now bloom effortlessly on a single tap or swipe (zero double-tap friction!)
    return false;
  }

  private handleHoldProgress(hit: InteractionHit, progress: number, clientX: number, clientY: number): void {
    const rose = hit.object.userData.rose as BloomingRose | undefined;
    if (rose) rose.setHoldPreview(progress);
    this.ui.updateHoldRing(true, clientX, clientY, progress);
  }

  private handleHoldComplete(hit: InteractionHit): void {
    this.ui.updateHoldRing(false);
    const rose = hit.object.userData.rose as BloomingRose | undefined;
    if (rose && !rose.bloomed) {
      this.bloomGardenRose(rose);
    }
  }

  private handleHoldCancel(hit: InteractionHit): void {
    this.ui.updateHoldRing(false);
    const rose = hit.object.userData.rose as BloomingRose | undefined;
    if (rose && !rose.bloomed) {
      rose.setHoldPreview(0);
    }
  }

  private handleWalkHold(holding: boolean, _worldPt: THREE.Vector3 | null): void {
    this.walkHoldActive = holding;
  }

  private bloomGardenRose(rose: BloomingRose): void {
    if (!rose.triggerBloom(this.effects)) return;
    this.story.bloomedFlowers.add(rose.id);
    this.story.saveProgress();

    // Subtle mobile haptic touch confirmation when supported
    try {
      navigator.vibrate?.(14);
    } catch {
      // Ignore on unsupported browsers
    }

    const idx = this.world.gardenRoses.indexOf(rose);
    this.audio.playFlowerBloom(idx >= 0 ? idx : 0);
    this.edgeFlowers.reactToBloom();
    this.edgeFlowers.setChapterProgress(5, this.story.bloomedFlowers.size);
    this.couple.girlfriend.triggerDelight(1.65);

    const whisperInfo = PERSONALIZATION.flowerWhispers.find((w) => w.id === rose.id);
    if (whisperInfo) {
      this.ui.showWhisper(whisperInfo.whisper, 3400);
    }

    const total = this.world.gardenRoses.length;
    const bloomed = this.world.gardenRoses.filter((r) => r.bloomed).length;
    const remaining = total - bloomed;
    if (remaining === 0) {
      this.ui.setHint('');
      this.gardenAllBloomedAt = this.elapsedTime;
    } else if (remaining === 1) {
      const last = this.world.gardenRoses.find((r) => !r.bloomed)!;
      this.ui.setHint(
        last.interactionType === 'hold'
          ? '3 of 4 bloomed · Hold the ivory rose gently'
          : '3 of 4 bloomed · One last glowing bud left',
      );
    } else {
      this.ui.setHint(`${bloomed} of ${total} bloomed · Touch the glowing buds`);
    }
  }

  // =========================================================================
  // PER-FRAME STORY & ANIMATION LOOP
  // =========================================================================
  private updateStoryFrame(dt: number): void {
    this.story.tick(dt);
    const st = this.story.state;
    const t = this.story.stateTime;

    let walkingSpeed = 0;

    // Helper: live song clock when audio is playing (keeps entire story organically synced to 0:59 fireworks!)
    const songT = this.audio.getMusicTime();

    switch (st) {
      case 'CH1_WAKE_DARK': {
        // 0.0s..2.5s single snowflake lands -> clearing gradually illuminates -> lanterns wake sequentially!
        if (t > 0.70) {
          this.world.targetBrightness = 0.52;
          this.world.setLanternLit('lan_start_1', true);
        }
        if (t > 1.35) {
          this.world.targetBrightness = 0.92;
          this.world.setLanternLit('lan_start_2', true);
          this.effects.targetSnowOpacity = 0.50;
        }
        if (t > 1.65 && this.ch1HeadlineStage === 0) {
          this.ch1HeadlineStage = 1;
          this.ui.setCopy(PERSONALIZATION.chapters.ch1Greeting, '', '');
          this.couple.girlfriend.targetHeadYaw = 0.12;
        }
        if (t > 1.75) {
          this.couple.girlfriend.root.rotation.y = dampAngle(
            this.couple.girlfriend.root.rotation.y,
            0.08,
            2.8,
            dt,
          );
        }
        if (t > 2.55) {
          this.story.transition('CH1_HAND_OFFER');
        }
        break;
      }

      case 'CH1_HAND_OFFER': {
        // Sync subtle glowing halo and invisible touch target directly onto girlfriend's extended right hand!
        const handPos = this.couple.girlfriend.getHandWorldPosition('R');
        this.handGlowSprite.position.copy(handPos);
        this.handHitTarget.position.copy(handPos);
        const pulse = 0.5 + 0.5 * Math.sin(this.elapsedTime * 3.4);
        (this.handGlowSprite.material as THREE.SpriteMaterial).opacity = 0.35 + pulse * 0.48;
        const sc = 0.28 + pulse * 0.14;
        this.handGlowSprite.scale.set(sc, sc, 1);

        // Website-led fallback: if the viewer simply watches instead of tapping, gently connect hands!
        if (t > 3.6 || (songT !== null && songT >= 3.2)) {
          this.story.transition('CH1_HAND_CONNECT');
        }
        break;
      }

      case 'CH1_HAND_CONNECT': {
        const cp = this.layout.getCouplePositionsAt(this.layout.T_START);
        this.couple.setTransform(cp.girlfriendPos, cp.boyfriendPos, cp.yaw, cp.yaw, false, dt);

        // Smooth cinematic swing behind the couple into third-person playable perspective!
        const behind = cp.center.clone().addScaledVector(cp.forward, -3.25).add(new THREE.Vector3(0.2, 1.55, 0));
        this.cameraDirector.setShot(
          {
            position: behind,
            lookAt: cp.center.clone().addScaledVector(cp.forward, 1.6).add(new THREE.Vector3(0, 0.55, 0)),
            fov: 42,
            portraitDistanceScale: 1.15,
          },
          2.0,
        );

        if (t > 1.85) {
          this.story.transition('CH2_WALK_TO_TREE');
        }
        break;
      }

      case 'CH2_WALK_TO_TREE':
      case 'CH3_WALK_TO_ARCH':
      case 'CH7_WALK_TO_POND':
      case 'CH8_STAND_AND_WALK': {
        walkingSpeed = this.updatePathWalking(dt, songT);
        if (this.currentPathT >= this.segmentMaxT - 0.002) {
          if (st === 'CH2_WALK_TO_TREE') this.story.transition('CH3_TREE_ORNAMENT');
          else if (st === 'CH3_WALK_TO_ARCH') this.story.transition('CH4_ARCH_BUD');
          else if (st === 'CH7_WALK_TO_POND') this.story.transition('CH7_POND_MOMENT');
          else if (st === 'CH8_STAND_AND_WALK') this.story.transition('CH9_MAILBOX_OPEN');
        }
        break;
      }

      case 'CH3_TREE_ORNAMENT': {
        // Website-led: if user doesn't tap the glowing ornament in time, gently wake it on beat!
        if (t > 1.65 || (songT !== null && songT >= 9.2)) {
          this.story.transition('CH3_TREE_REVEAL');
        }
        break;
      }

      case 'CH3_TREE_REVEAL': {
        if (t > 2.35 || (songT !== null && songT >= 11.4)) {
          this.story.transition('CH3_WALK_TO_ARCH');
        }
        break;
      }

      case 'CH4_ARCH_BUD': {
        // Website-led: if user is late tapping the sleeping rosebud, gently bloom the arch on schedule!
        if (t > 1.65 || (songT !== null && songT >= 17.6)) {
          this.story.transition('CH4_ARCH_BLOOM_ENTER');
        }
        break;
      }

      case 'CH4_ARCH_BLOOM_ENTER': {
        // After arch blooms (~0.85s), glide smoothly right through the blooming archway into the secret rose garden!
        if (t > 0.85) {
          const walkProgress = easeOutCubic(clamp((t - 0.85) / 2.65, 0, 1));
          this.currentPathT = this.layout.T_ARCH_BEFORE + (this.layout.T_GARDEN - this.layout.T_ARCH_BEFORE) * walkProgress;
          this.targetPathT = this.currentPathT;
          this.world.updateProgressAlongPath(this.currentPathT, this.effects);
          const cp = this.layout.getCouplePositionsAt(this.currentPathT);
          this.couple.setTransform(cp.girlfriendPos, cp.boyfriendPos, cp.yaw, cp.yaw, false, dt);
          this.couple.girlfriend.setPose('walking');
          this.couple.boyfriend.setPose('walking');
          this.couple.girlfriend.setWalkSpeed(0.90);
          this.couple.boyfriend.setWalkSpeed(0.90);
          this.maybeStampFootprints(cp.girlfriendPos, cp.boyfriendPos, cp.yaw);
          walkingSpeed = 0.90;

          // Cinematic camera sweeps right under the glowing blooming flower arch behind the couple!
          const camBehind = cp.center.clone().addScaledVector(cp.forward, -2.95).add(new THREE.Vector3(0.1, 1.38, 0));
          this.cameraDirector.setShot(
            {
              position: camBehind,
              lookAt: cp.center.clone().addScaledVector(cp.forward, 2.0).add(new THREE.Vector3(0, 0.72, 0)),
              fov: 44,
              portraitDistanceScale: 1.15,
            },
            2.6,
          );
        }
        if (t > 3.65 || (songT !== null && songT >= 21.2)) {
          this.story.transition('CH5_GARDEN_BLOOM');
        }
        break;
      }

      case 'CH5_GARDEN_BLOOM': {
        // Website-led grace: user can tap all 4 buds anytime, and any untouched bud gently blooms on rhythm
        // so the couple stays perfectly synced to the 0:59 fireworks finale!
        const nextUnbloomed = this.world.gardenRoses.find((r) => !r.bloomed);
        if (nextUnbloomed) {
          const remainingCount = this.world.gardenRoses.filter((r) => !r.bloomed).length;
          const autoDeadline = songT !== null ? 26.8 - (remainingCount - 1) * 1.25 : Infinity;
          if (this.elapsedTime >= this.nextGardenAutoBloomAt || (songT !== null && songT >= autoDeadline)) {
            this.bloomGardenRose(nextUnbloomed);
            this.nextGardenAutoBloomAt = this.elapsedTime + 1.35;
          }
        }
        // Brief appreciative pause after final flower blooms, then launch signature bouquet sequence!
        if (this.gardenAllBloomedAt !== null && this.elapsedTime - this.gardenAllBloomedAt > 0.95) {
          this.gardenAllBloomedAt = null;
          this.story.transition('CH6_BOUQUET_TRANSFORM');
        }
        break;
      }

      case 'CH6_BOUQUET_TRANSFORM': {
        this.bouquet.update(dt, this.elapsedTime, this.effects, () => {
          this.story.transition('CH6_BOUQUET_OFFER');
        });
        // CRITICAL: Never overwrite CH6_BOUQUET_OFFER's camera on the completion frame!
        if (this.story.state !== 'CH6_BOUQUET_TRANSFORM') break;
        // Smooth camera follows the ascending, swirling floral transformation!
        const focus = this.bouquet.assemblyFocusWorld.clone();
        const orbitAngle = Math.sin(t * 0.45) * 0.35;
        this.cameraDirector.setShot(
          {
            position: new THREE.Vector3(
              focus.x + Math.sin(orbitAngle) * 2.15,
              focus.y + 0.35,
              focus.z + Math.cos(orbitAngle) * 2.15,
            ),
            lookAt: focus.clone().add(new THREE.Vector3(0, 0.14, 0)),
            fov: 38,
            portraitDistanceScale: 1.16,
          },
          3.0,
        );
        break;
      }

      case 'CH6_BOUQUET_OFFER': {
        this.bouquet.update(dt, this.elapsedTime, this.effects);
        // Keep dedicated world-space tap sphere synced directly over the offered bouquet!
        this.bouquet.bouquetGroup.updateMatrixWorld(true);
        this.bouquet.bouquetGroup.getWorldPosition(this.bouquetOfferHitTarget.position);
        this.bouquetOfferHitTarget.position.y += 0.12;
        this.bouquetOfferHitTarget.updateMatrixWorld(true);
        const pulse = 0.5 + 0.5 * Math.sin(this.elapsedTime * 3.2);
        (this.bouquetWaitTapLight.material as THREE.SpriteMaterial).opacity = 0.25 + pulse * 0.45;

        // Website-led grace: Turan gently accepts the bouquet automatically if user is savoring the shot!
        if (t > 2.6 || (songT !== null && songT >= 34.2)) {
          this.story.transition('CH7_WALK_TO_POND');
        }
        break;
      }

      case 'CH7_POND_MOMENT': {
        // 1. Living affectionate animation beat: glance at Turan -> lovingly rest head on his shoulder!
        if (this.pondLookBackTimer > 0) {
          this.pondLookBackTimer -= dt;
          if (this.pondLookBackTimer <= 0) {
            this.couple.girlfriend.setPose('sittingHeadRest');
            this.couple.girlfriend.targetHeadYaw = 0;
            this.couple.boyfriend.targetHeadYaw = -0.12;
          }
        }

        // 2. Seated golden puppy beside the bench greets them with a joyful little hop & sparkles!
        if (!this.pondPuppyGreeted && t > 0.9) {
          this.pondPuppyGreeted = true;
          const pPos = this.world.wildlife.triggerDogJoy('dog_pond');
          if (pPos) this.effects.emitGoldenMotes(pPos, 8, 0.4, 0.45);
        }

        // 3. Living winter oasis: expanding starlight ice ripples & drifting rose petals across the pond!
        if (t >= this.pondMagicPulseAt) {
          this.pondMagicPulseAt = t + 1.15;
          this.world.triggerPondRipple();
          this.effects.emitGoldenMotes(
            this.layout.pondCenter.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.4, 0.15, (Math.random() - 0.5) * 1.0)),
            6,
            0.8,
            0.55,
          );
          this.effects.emitPetals(
            this.layout.benchPos.clone().add(new THREE.Vector3(0.4, 1.35, 0.1)),
            3,
            Math.random() > 0.4 ? 0x8a1c34 : 0xf4e8d6,
            1.6,
            0.25,
          );
        }

        // 4. Slow dreamy Pixar dolly arc sweeping gently around the couple & shimmering frozen pond!
        const arc = Math.sin(t * 0.52);
        const dollyIn = clamp(t / 4.2, 0, 1);
        this.cameraDirector.setShot(
          {
            position: new THREE.Vector3(
              2.35 + arc * 0.85,
              1.98 - dollyIn * 0.34,
              -4.45 - dollyIn * 0.65,
            ),
            lookAt: new THREE.Vector3(1.28 + arc * 0.18, 0.58, -9.35),
            fov: 42 - dollyIn * 2.5,
            portraitDistanceScale: 1.26,
          },
          1.8,
        );

        // Offer onward pill early while still keeping the website-led timeline synced to 0:59!
        if (t > 1.8 && !this.pondContinueShown) {
          this.pondContinueShown = true;
          this.ui.setActions([
            {
              id: 'leave-pond',
              label: 'One last place…',
              variant: 'cream',
              onClick: () => this.story.transition('CH8_STAND_AND_WALK'),
            },
          ]);
        }
        if (t > 4.8 || (songT !== null && songT >= 43.2)) {
          this.story.transition('CH8_STAND_AND_WALK');
        }
        break;
      }

      case 'CH9_MAILBOX_OPEN': {
        // Website-led grace: automatically open the mailbox if user hasn't tapped within 1.0s!
        if (this.mailboxAnimPhase === 'idle' && (t > 1.0 || (songT !== null && songT >= 47.4))) {
          this.mailboxAnimPhase = 'opening';
          this.mailboxPhaseTimer = 0;
          this.audio.playMailboxAndPaper();
          this.world.triggerMailboxOpen(this.effects);
          this.ui.setHint('');
        }
        if (this.mailboxAnimPhase === 'opening') {
          this.mailboxPhaseTimer += dt;
          if (this.mailboxPhaseTimer > 0.50) {
            this.mailboxAnimPhase = 'reaching';
            this.mailboxPhaseTimer = 0;
            this.couple.girlfriend.setPose('reachingMailbox');
          }
        } else if (this.mailboxAnimPhase === 'reaching') {
          this.mailboxPhaseTimer += dt;
          if (this.mailboxPhaseTimer > 0.42) {
            this.world.setMailboxEnvelopeTaken(true);
            this.couple.girlfriend.setPose('offeringBouquet');
            this.couple.girlfriend.triggerDelight(1.2);
          }
          if (this.mailboxPhaseTimer > 0.88) {
            this.mailboxAnimPhase = 'done';
            this.story.transition('CH9_ENVELOPE_SEAL');
          }
        }
        break;
      }

      case 'CH9_ENVELOPE_SEAL': {
        this.envelopeCloseup.update(dt, this.elapsedTime, this.pointerX, this.pointerY);
        // Website-led grace: gently break the wax heart seal automatically if user pauses!
        if (t > 1.25 || (songT !== null && songT >= 49.3)) {
          if (this.envelopeCloseup.triggerBreakSeal()) {
            this.audio.playMailboxAndPaper();
            this.ui.setHint('');
          }
        }
        break;
      }

      case 'CH11_FIREWORKS': {
        if (t > this.fireworksDuration - 4.4) {
          this.ui.setHint('');
        }
        if (t > this.fireworksDuration) {
          this.story.transition('CH11_FINALE');
        }
        break;
      }

      case 'CH11_FINALE': {
        if (t > 2.6 && !this.ch11SecondaryShown) {
          this.ch11SecondaryShown = true;
          this.ui.setCopy(
            PERSONALIZATION.chapters.ch11FinalePrimary,
            PERSONALIZATION.chapters.ch11FinaleSecondary,
            'Touch the starlight heart in the sky',
          );
        }
        // Gentle celebratory petal drift every couple seconds so the world remains magically alive forever!
        if (Math.random() < dt * 1.4) {
          this.effects.emitPetals(
            new THREE.Vector3(-0.8 + (Math.random() - 0.5) * 4, 2.5, -18.5 + (Math.random() - 0.5) * 4),
            1,
            Math.random() > 0.35 ? 0x7c1c31 : 0xf4e7d6,
            1.4,
            0.25,
          );
        }
        break;
      }
    }

    // Update all persistent subsystems smoothly (zero per-frame vector allocations!)
    this._coupleMid.copy(this.couple.girlfriend.root.position);
    if (this.couple.boyfriend.root.visible) {
      this._coupleMid.add(this.couple.boyfriend.root.position).multiplyScalar(0.5);
    }

    this.couple.update(dt, this.elapsedTime, this.perf.settings.reducedMotion);
    this.world.update(
      dt,
      this.elapsedTime,
      this._coupleMid,
      this.currentPathT,
      this.segmentMaxT,
      st,
      this.effects,
    );
    this.effects.update(dt, this.elapsedTime, this.perf.settings.reducedMotion);
    this.fireworks.update(dt, this.elapsedTime, st === 'CH11_FINALE', {
      onLaunch: () => this.audio.playFireworkLaunch(),
      onBurst: (isGrand) => this.audio.playFireworkBurst(isGrand),
    });
    this.edgeFlowers.update(dt, this.elapsedTime, walkingSpeed, this.perf.settings.reducedMotion);
    this.cameraDirector.update(dt, this.elapsedTime, this.perf.settings.reducedMotion);
    this.interactions.update();
  }

  private updatePathWalking(dt: number, songT: number | null): number {
    // Website-led continuous romantic walk! Computes ideal pace to reach the next landmark right on
    // the song schedule (and lets user taps/holds gently boost speed anytime!).
    const remainingDist = Math.max(0, this.segmentMaxT - this.currentPathT);
    let baseRate = 0.056;
    if (songT !== null && this.segmentDeadlineSongT > 0) {
      const timeLeft = Math.max(1.2, this.segmentDeadlineSongT - songT);
      baseRate = clamp(remainingDist / timeLeft, 0.044, 0.115);
    }

    // Automatically advance smoothly along the snowy trail (user taps/holds gently speed it up!)
    const effectiveRate = this.walkHoldActive ? baseRate * 1.35 : baseRate;
    this.targetPathT = clamp(Math.max(this.targetPathT, this.currentPathT + effectiveRate * dt * 1.6), this.segmentMinT, this.segmentMaxT);

    const diff = this.targetPathT - this.currentPathT;
    let speedNorm = 0;

    if (diff > 0.0003) {
      const step = Math.min(diff, effectiveRate * dt);
      this.currentPathT = clamp(this.currentPathT + step, this.segmentMinT, this.segmentMaxT);
      speedNorm = clamp(step / (Math.max(0.04, baseRate) * Math.max(0.001, dt)), 0.55, 1.15);
      this.world.updateProgressAlongPath(this.currentPathT, this.effects);
    }

    const cp = this.layout.getCouplePositionsAt(this.currentPathT);
    this.couple.setTransform(cp.girlfriendPos, cp.boyfriendPos, cp.yaw, cp.yaw, false, dt);

    const isMoving = speedNorm > 0.05;
    this.couple.girlfriend.setPose(isMoving ? 'walking' : 'holdingIdle');
    this.couple.boyfriend.setPose(isMoving ? 'walking' : this.story.hasBouquet ? 'carryingIdle' : 'holdingIdle');
    this.couple.girlfriend.setWalkSpeed(speedNorm);
    this.couple.boyfriend.setWalkSpeed(speedNorm);

    if (isMoving) {
      this.maybeStampFootprints(cp.girlfriendPos, cp.boyfriendPos, cp.yaw);
    }

    // Dynamic third-person follow camera revealing lanterns & winding path ahead (Panel 2!)
    const camPos = cp.center
      .clone()
      .addScaledVector(cp.forward, -3.55)
      .add(new THREE.Vector3(0.28, 1.62, 0));
    const lookTarget = cp.center
      .clone()
      .addScaledVector(cp.forward, 2.35)
      .add(new THREE.Vector3(0, 0.56, 0));

    this.cameraDirector.setShot(
      {
        position: camPos,
        lookAt: lookTarget,
        fov: 43,
        portraitDistanceScale: 1.15,
      },
      2.6,
    );

    return speedNorm;
  }

  private maybeStampFootprints(gfPos: THREE.Vector3, bfPos: THREE.Vector3, yaw: number): void {
    if (this.currentPathT - this.lastFootprintT < 0.0095) return;
    this.lastFootprintT = this.currentPathT;

    const lateral = this.leftStepNext ? 0.055 : -0.055;
    const rightX = Math.cos(yaw) * lateral;
    const rightZ = -Math.sin(yaw) * lateral;
    this.leftStepNext = !this.leftStepNext;

    this.world.stampFootprint(new THREE.Vector3(gfPos.x + rightX, 0, gfPos.z + rightZ), yaw);
    this.world.stampFootprint(new THREE.Vector3(bfPos.x - rightX, 0, bfPos.z - rightZ), yaw);
    this.audio.playSnowStep();
  }

  private animate = (): void => {
    if (this.disposed) return;
    this.rafId = window.requestAnimationFrame(this.animate);

    if (this.perf.hidden) {
      this.clock.getDelta(); // Drain delta cleanly while backgrounded
      return;
    }

    const dt = Math.min(this.clock.getDelta(), 0.08);
    this.elapsedTime += dt;
    this.perf.sampleFrame(dt);

    this.updateStoryFrame(dt);
    this.renderer.render(this.scene, this.cameraDirector.camera);
  };

  private onResize = (): void => {
    const w = this.hostEl.clientWidth || window.innerWidth;
    const h = Math.max(1, this.hostEl.clientHeight || window.innerHeight);
    this.renderer.setSize(w, h);
    this.cameraDirector.handleResize(w / h);
    this.edgeFlowers?.updateLayoutForAspect(w / h);
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'm' || e.key === 'M') {
      const enabled = this.audio.toggleMute();
      this.ui.setAudioVisualState(enabled);
      return;
    }
    if (e.key !== ' ' && e.key !== 'Enter') return;
    // Allow native button activation if a button is focused
    if (document.activeElement?.tagName === 'BUTTON') return;
    e.preventDefault();
    this.audio.unlock();
    this.ui.setAudioVisualState(this.audio.isEnabled);

    const st = this.story.state;
    if (st === 'CH1_HAND_OFFER') {
      this.story.transition('CH1_HAND_CONNECT');
    } else if (st === 'CH2_WALK_TO_TREE' || st === 'CH3_WALK_TO_ARCH' || st === 'CH7_WALK_TO_POND' || st === 'CH8_STAND_AND_WALK') {
      const span = this.segmentMaxT - this.segmentMinT;
      this.targetPathT = clamp(Math.max(this.targetPathT, this.currentPathT) + Math.max(0.065, span * 0.48), this.segmentMinT, this.segmentMaxT);
    } else if (st === 'CH3_TREE_ORNAMENT') {
      this.story.transition('CH3_TREE_REVEAL');
    } else if (st === 'CH4_ARCH_BUD') {
      this.story.transition('CH4_ARCH_BLOOM_ENTER');
    } else if (st === 'CH5_GARDEN_BLOOM') {
      const nextUnbloomed = this.world.gardenRoses.find((r) => !r.bloomed);
      if (nextUnbloomed) this.bloomGardenRose(nextUnbloomed);
    } else if (st === 'CH6_BOUQUET_OFFER') {
      this.story.transition('CH7_WALK_TO_POND');
    } else if (st === 'CH7_POND_MOMENT') {
      this.story.transition('CH8_STAND_AND_WALK');
    } else if (st === 'CH9_MAILBOX_OPEN' && this.mailboxAnimPhase === 'idle') {
      this.mailboxAnimPhase = 'opening';
      this.mailboxPhaseTimer = 0;
      this.audio.playMailboxAndPaper();
      this.world.triggerMailboxOpen(this.effects);
    } else if (st === 'CH9_ENVELOPE_SEAL') {
      if (this.envelopeCloseup.triggerBreakSeal()) {
        this.audio.playMailboxAndPaper();
      }
    }
  };

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) window.cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('orientationchange', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    this.interactions.dispose();
    this.envTexture?.dispose();
    this.renderer.dispose();
  }
}
