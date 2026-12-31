import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clamp, damp, easeInOutCubic, easeOutBack, easeOutCubic } from '../core/Easing';
import type { EnvironmentEffects } from './EnvironmentEffects';

export interface RosePalette {
  petalColor: number;
  emissiveColor: number;
  glowLightColor: number;
}

export const ROSE_PALETTES = {
  burgundy: { petalColor: 0x7a172e, emissiveColor: 0x521020, glowLightColor: 0xff8a7a },
  ivory: { petalColor: 0xf4e8d6, emissiveColor: 0x6f5a47, glowLightColor: 0xffe4b8 },
  pink: { petalColor: 0xd07c8e, emissiveColor: 0x6d2f3f, glowLightColor: 0xffb3c1 },
  blossom: { petalColor: 0xf2dae2, emissiveColor: 0x7c5364, glowLightColor: 0xffe6cc },
} as const;

interface PetalHandle {
  mesh: THREE.Object3D;
  ring: number; // 0 (inner core) .. 3 (outer guard)
  closedAngle: number;
  openAngle: number;
}

/**
 * Articulated 3D sculpted rose wrapping public/models/rose_bloom.glb.
 * Smoothly animates stem lift, snow-dusted leaf unfolding, sepal reflex,
 * 4 staggered spiral rings of doubly-curved 3D petals (18 total),
 * warm center light emergence, and clean detachment for Chapter 6's bouquet!
 */
export class BloomingRose {
  public readonly id: string;
  public readonly root = new THREE.Group();
  public readonly stemGroup = new THREE.Group();
  public blossomHead: THREE.Object3D;

  private petals: PetalHandle[] = [];
  private sepals: THREE.Object3D[] = [];
  private leaves: THREE.Object3D[] = [];
  private petalMaterial: THREE.MeshStandardMaterial | null = null;
  private coreGlowSprite: THREE.Sprite;
  private inviteRingMesh: THREE.Mesh;
  private inviteRingMat: THREE.MeshBasicMaterial;
  private basePos = new THREE.Vector3();
  private baseScale = 1;

  public bloom = 0; // 0 = tight snow-kissed bud, 1 = lush full rose
  public targetBloom = 0;
  public bloomed = false;
  public detached = false;
  public interactionType: 'tap' | 'hold' | 'tap_spring' | 'swipe' = 'tap';
  public palette: RosePalette;
  public hitTarget: THREE.Mesh;

  private stemRise = 0;
  private glowPulse = 0;
  private swayPhase = Math.random() * Math.PI * 2;
  private springVel = 0;

  constructor(
    id: string,
    roseGltf: GLTF | null,
    palette: RosePalette,
    scale = 1.0,
    interactionType: 'tap' | 'hold' | 'tap_spring' | 'swipe' = 'tap',
  ) {
    this.id = id;
    this.palette = palette;
    this.baseScale = scale;
    this.interactionType = interactionType;
    this.root.name = `Rose_${id}`;
    this.root.scale.setScalar(scale);
    this.root.add(this.stemGroup);

    if (roseGltf) {
      const cloned = roseGltf.scene.clone(true);
      this.stemGroup.add(cloned);

      // Clone petal material per rose so each flower has its own color & inner glow
      let sharedPetalMat: THREE.MeshStandardMaterial | null = null;
      cloned.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.castShadow = true;
          m.receiveShadow = true;
          if (obj.name.startsWith('Petal_')) {
            if (!sharedPetalMat) {
              const orig = m.material as THREE.MeshStandardMaterial;
              sharedPetalMat = orig.clone();
              sharedPetalMat.color.setHex(palette.petalColor);
              sharedPetalMat.emissive.setHex(palette.emissiveColor);
              sharedPetalMat.emissiveIntensity = 0.08;
              sharedPetalMat.roughness = 0.64;
            }
            m.material = sharedPetalMat;
            const ringMatch = obj.name.match(/_R(\d)/);
            const ring = ringMatch ? parseInt(ringMatch[1], 10) : 2;
            // Tightly closed teardrop bud angles -> lush open multi-layered rose angles!
            const closedAngles = [-0.46, -0.38, -0.30, -0.22];
            const openAngles = [0.22, 0.56, 0.88, 1.18];
            this.petals.push({
              mesh: obj,
              ring,
              closedAngle: closedAngles[ring] ?? -0.28,
              openAngle: openAngles[ring] ?? 0.9,
            });
          } else if (obj.name.startsWith('Sepal_')) {
            this.sepals.push(obj);
          } else if (obj.name === 'Leaf_0' || obj.name === 'Leaf_1') {
            this.leaves.push(obj);
          }
        }
      });
      this.petalMaterial = sharedPetalMat;
      this.blossomHead = cloned.getObjectByName('BlossomHead') ?? cloned;
    } else {
      // Lightweight articulated placeholder rose stand-in until public/models/rose_bloom.glb is provided
      const stemMat = new THREE.MeshStandardMaterial({ color: 0x263824, roughness: 0.75 });
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.012, 0.42, 8), stemMat);
      stem.position.y = 0.21;
      this.stemGroup.add(stem);

      const leafGeo = new THREE.ConeGeometry(0.032, 0.11, 5);
      leafGeo.rotateX(Math.PI * 0.45);
      for (let i = 0; i < 2; i++) {
        const lf = new THREE.Mesh(leafGeo, stemMat);
        lf.position.set(i === 0 ? -0.02 : 0.02, 0.20 - i * 0.05, 0);
        lf.rotation.y = i === 0 ? 0.7 : -2.1;
        this.stemGroup.add(lf);
        this.leaves.push(lf);
      }

      const head = new THREE.Group();
      head.name = 'BlossomHead';
      head.position.y = 0.42;
      const petalMat = new THREE.MeshStandardMaterial({
        color: palette.petalColor,
        emissive: palette.emissiveColor,
        emissiveIntensity: 0.1,
        roughness: 0.62,
        side: THREE.DoubleSide,
      });
      this.petalMaterial = petalMat;

      // 3 concentric rings of articulated placeholder petals
      const petalGeo = new THREE.SphereGeometry(0.058, 8, 8, 0, Math.PI, 0, Math.PI * 0.78);
      petalGeo.translate(0, 0.045, 0);
      for (let ring = 0; ring < 3; ring++) {
        const count = ring === 0 ? 4 : 5;
        for (let k = 0; k < count; k++) {
          const ang = (k / count) * Math.PI * 2 + ring * 0.6;
          const piv = new THREE.Group();
          piv.position.set(Math.cos(ang) * (0.012 + ring * 0.01), 0.02, Math.sin(ang) * (0.012 + ring * 0.01));
          piv.rotation.y = -ang + Math.PI * 0.5;
          const pMesh = new THREE.Mesh(petalGeo, petalMat);
          pMesh.scale.setScalar(0.75 + ring * 0.24);
          piv.add(pMesh);
          head.add(piv);
          this.petals.push({
            mesh: pMesh,
            ring: ring + 1,
            closedAngle: -0.35 + ring * 0.06,
            openAngle: 0.35 + ring * 0.35,
          });
        }
      }
      this.stemGroup.add(head);
      this.blossomHead = head;
    }

    // Refined warm inner petal glow (compact & clean so sculpted petals shine without muddy glare halos!)
    this.coreGlowSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: BloomingRose.getGlowTexture(),
        color: palette.glowLightColor,
        transparent: true,
        opacity: 0.08,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.coreGlowSprite.position.set(0, 0.095, 0);
    this.coreGlowSprite.scale.set(0.20, 0.20, 1);
    this.blossomHead.add(this.coreGlowSprite);

    // Subtle luminous snow halo ring at the base of interactive buds (only illuminates during Chapter 5!)
    this.inviteRingMat = new THREE.MeshBasicMaterial({
      map: BloomingRose.getRingTexture(),
      color: palette.glowLightColor,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ringGeo = new THREE.PlaneGeometry(0.58, 0.58);
    ringGeo.rotateX(-Math.PI * 0.5);
    this.inviteRingMesh = new THREE.Mesh(ringGeo, this.inviteRingMat);
    this.inviteRingMesh.position.set(0, 0.032, 0);
    this.inviteRingMesh.visible = false;
    this.root.add(this.inviteRingMesh);

    // Generous invisible touch hit sphere covering blossom & upper stem for effortless mobile tapping
    this.hitTarget = new THREE.Mesh(
      new THREE.SphereGeometry(0.34, 12, 10),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    this.hitTarget.position.set(0, 0.38, 0);
    this.hitTarget.userData = { interactableId: `rose:${id}`, rose: this };
    this.root.add(this.hitTarget);

    this.applyBloomPose(0);
  }

  private static glowTex: THREE.CanvasTexture | null = null;
  private static ringTex: THREE.CanvasTexture | null = null;
  private static getGlowTexture(): THREE.CanvasTexture {
    if (this.glowTex) return this.glowTex;
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = 96;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(48, 48, 2, 48, 48, 46);
    g.addColorStop(0, 'rgba(255,244,225,1)');
    g.addColorStop(0.35, 'rgba(255,210,175,0.52)');
    g.addColorStop(1, 'rgba(255,180,150,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 96, 96);
    this.glowTex = new THREE.CanvasTexture(c);
    return this.glowTex;
  }

  private static getRingTexture(): THREE.CanvasTexture {
    if (this.ringTex) return this.ringTex;
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(64, 64, 24, 64, 64, 62);
    g.addColorStop(0, 'rgba(255,235,205,0.16)');
    g.addColorStop(0.55, 'rgba(255,222,188,0.10)');
    g.addColorStop(0.78, 'rgba(255,238,214,0.85)');
    g.addColorStop(0.90, 'rgba(255,210,180,0.28)');
    g.addColorStop(1, 'rgba(255,190,165,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    this.ringTex = new THREE.CanvasTexture(c);
    return this.ringTex;
  }

  public setBasePosition(pos: THREE.Vector3): void {
    this.basePos.copy(pos);
    this.root.position.copy(pos);
  }

  public triggerBloom(effects?: EnvironmentEffects): boolean {
    if (this.bloomed) return false;
    this.bloomed = true;
    this.targetBloom = 1;
    this.springVel = this.interactionType === 'tap_spring' ? 2.4 : 1.1;
    if (effects) {
      const worldCenter = new THREE.Vector3();
      this.blossomHead.getWorldPosition(worldCenter);
      effects.emitPetals(worldCenter, 9, this.palette.petalColor, 0.25, 0.55);
      effects.emitGoldenMotes(worldCenter, 10, 0.25, 0.65);
    }
    return true;
  }

  public setHoldPreview(progress: number): void {
    if (this.bloomed) return;
    this.targetBloom = clamp(progress * 0.78, 0, 0.78);
  }

  /** Responsive half-bloom preview shimmer when user taps a press-and-hold bud */
  public nudgePreview(effects?: EnvironmentEffects): void {
    if (this.bloomed) return;
    this.targetBloom = Math.max(this.targetBloom, 0.36);
    this.springVel = 1.9;
    if (effects) {
      const worldCenter = new THREE.Vector3();
      this.blossomHead.getWorldPosition(worldCenter);
      effects.emitGoldenMotes(worldCenter, 5, 0.2, 0.45);
    }
  }

  public resetToBud(): void {
    this.bloomed = false;
    this.detached = false;
    this.bloom = 0;
    this.targetBloom = 0;
    this.stemRise = 0;
    this.springVel = 0;
    this.root.position.copy(this.basePos);
    this.root.scale.setScalar(this.baseScale);
    this.stemGroup.visible = true;
    this.blossomHead.visible = true;
    // Re-attach blossomHead if it was detached for bouquet choreography
    if (this.blossomHead.parent !== this.stemGroup) {
      this.stemGroup.add(this.blossomHead);
      this.blossomHead.position.set(0, 0.42, 0);
      this.blossomHead.rotation.set(0, 0, 0);
      this.blossomHead.scale.setScalar(1);
    }
    this.applyBloomPose(0);
  }

  public applyBloomPose(b: number): void {
    const clamped = clamp(b, 0, 1.15);
    // Stagger outer guard petals opening first, then mid rings, then inner velvet heart!
    for (const p of this.petals) {
      const ringDelay = (3 - p.ring) * 0.14;
      const ringT = clamp((clamped - ringDelay) / (1 - ringDelay * 0.75), 0, 1.12);
      const eased = ringT <= 1 ? easeOutCubic(ringT) : 1 + (ringT - 1) * 0.5;
      p.mesh.rotation.x = p.closedAngle + (p.openAngle - p.closedAngle) * eased;
    }

    // Sepals curl gracefully downward as rose opens
    const sepT = easeOutCubic(clamp(clamped * 1.15, 0, 1));
    for (const s of this.sepals) {
      s.rotation.x = -0.18 + sepT * 1.15;
    }

    // Leaves unfold slightly outward and lift with the stem
    const leafT = easeOutCubic(clamp(clamped * 1.25, 0, 1));
    for (let i = 0; i < this.leaves.length; i++) {
      this.leaves[i].rotation.x = 0.78 - leafT * 0.36;
      const ls = 0.84 + leafT * 0.18;
      this.leaves[i].scale.setScalar(ls);
    }

    // Subtle warm inner center glow emerges softly as petals part
    if (this.petalMaterial) {
      this.petalMaterial.emissiveIntensity = 0.08 + clamp(clamped, 0, 1) * 0.28;
    }
    const glowMat = this.coreGlowSprite.material as THREE.SpriteMaterial;
    glowMat.opacity = 0.06 + clamp(clamped, 0, 1) * 0.24;
    const gs = 0.16 + clamp(clamped, 0, 1) * 0.16;
    this.coreGlowSprite.scale.set(gs, gs, 1);
  }

  public update(dt: number, time: number, invitePulse = false): void {
    const safeDt = Math.min(dt, 0.05);

    if (!this.detached) {
      // Spring-damped bloom curve for juicy tactile unfurling
      const stiffness = this.interactionType === 'tap_spring' ? 18 : 11;
      const damping = this.interactionType === 'tap_spring' ? 4.8 : 5.8;
      const force = (this.targetBloom - this.bloom) * stiffness;
      this.springVel = (this.springVel + force * safeDt) * Math.exp(-damping * safeDt);
      this.bloom = clamp(this.bloom + this.springVel * safeDt, 0, 1.12);
      this.applyBloomPose(this.bloom);

      // Gentle stem elevation as flower awakens
      this.stemRise = damp(this.stemRise, this.bloomed ? 0.11 : this.targetBloom * 0.06, 4.0, safeDt);
      this.stemGroup.position.y = this.stemRise;

      // Subtle inviting breeze sway & breathing glow on unbloomed buds
      const sway = Math.sin(time * 1.45 + this.swayPhase) * 0.032;
      this.stemGroup.rotation.z = sway;
      this.stemGroup.rotation.x = Math.cos(time * 1.1 + this.swayPhase) * 0.022;

      if (invitePulse && !this.bloomed) {
        this.glowPulse = 0.5 + 0.5 * Math.sin(time * 3.1 + this.swayPhase);
        const gm = this.coreGlowSprite.material as THREE.SpriteMaterial;
        gm.opacity = 0.18 + this.glowPulse * 0.24;
        const sc = 0.22 + this.glowPulse * 0.10;
        this.coreGlowSprite.scale.set(sc, sc, 1);

        this.inviteRingMesh.visible = true;
        this.inviteRingMat.opacity = 0.30 + this.glowPulse * 0.36;
        const rs = 0.90 + this.glowPulse * 0.18;
        this.inviteRingMesh.scale.set(rs, rs, 1);
      } else {
        this.inviteRingMat.opacity = damp(this.inviteRingMat.opacity, 0, 5.0, safeDt);
        this.inviteRingMesh.visible = this.inviteRingMat.opacity > 0.015;
      }
    } else {
      this.inviteRingMesh.visible = false;
    }
  }
}

/**
 * Chapter 6 Signature Animation Sequence — The Bouquet Transformation!
 *
 * Continuous, multi-beat 3D choreography (zero abrupt object swapping!):
 *  Phase 0 (0.00 -> 0.32): Bloomed roses gently detach from stems & rise in a luminous spiral helix
 *  Phase 1 (0.32 -> 0.58): Flowers converge & nestle into a tight sculpted floral dome alongside companion ivory/burgundy roses & baby's breath
 *  Phase 2 (0.58 -> 0.80): 4 sculpted cream parchment wrap panels materialize & fold smoothly inward around the bouquet
 *  Phase 3 (0.80 -> 0.94): Satin burgundy ribbon wraps the waist & ties its sculpted bow + flowing tails
 *  Phase 4 (0.94 -> 1.00): Completed bouquet gently descends right into the girlfriend's cupped hands!
 */
export class BouquetChoreography {
  public readonly bouquetGroup = new THREE.Group();
  public readonly hitTarget: THREE.Mesh;

  private wrapPanels: Array<{ pivot: THREE.Object3D; restRot: THREE.Euler }> = [];
  private ribbonGroup: THREE.Object3D | null = null;
  private babysBreath: THREE.Object3D | null = null;
  private collarLeaves: THREE.Object3D[] = [];
  private companionRoses: THREE.Object3D[] = [];

  private active = false;
  private completed = false;
  private progress = 0; // 0..1 across ~4.0 seconds (musically paced for the 0:59 fireworks finale!)
  private readonly duration = 4.0;

  private sourceRoses: BloomingRose[] = [];
  private startWorldPositions: THREE.Vector3[] = [];
  private startWorldQuats: THREE.Quaternion[] = [];
  private targetLocalSlots: Array<{ pos: THREE.Vector3; euler: THREE.Euler; scale: number }> = [];

  private assemblyOrigin = new THREE.Vector3();
  private descendTargetWorld = new THREE.Vector3();
  private readonly _focusWorld = new THREE.Vector3();
  private carriedBy: 'none' | 'girlfriend' | 'boyfriend' = 'none';
  private lastMoteEmit = 0;

  constructor(bouquetWrapGltf: GLTF | null, roseGltf: GLTF | null) {
    this.bouquetGroup.name = 'SignatureBouquet';
    this.bouquetGroup.visible = false;

    if (bouquetWrapGltf) {
      const wrap = bouquetWrapGltf.scene.clone(true);
      this.bouquetGroup.add(wrap);
      wrap.traverse((obj) => {
        if (obj.name.startsWith('WrapPivot_')) {
          this.wrapPanels.push({ pivot: obj, restRot: obj.rotation.clone() });
        } else if (obj.name === 'RibbonGroup') {
          this.ribbonGroup = obj;
        } else if (obj.name === 'BabysBreath') {
          this.babysBreath = obj;
        } else if (obj.name.startsWith('BqLeaf_')) {
          this.collarLeaves.push(obj);
        }
      });
    } else {
      // Lightweight placeholder wrapping cone + burgundy ribbon until public/models/bouquet_wrap.glb is provided
      const paperMat = new THREE.MeshStandardMaterial({ color: 0xeee2d3, roughness: 0.74, side: THREE.DoubleSide });
      const ribMat = new THREE.MeshStandardMaterial({ color: 0x6f1a2f, roughness: 0.35 });
      for (let i = 0; i < 4; i++) {
        const piv = new THREE.Group();
        piv.rotation.y = (i / 4) * Math.PI * 2;
        const panel = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.40, 6, 1, true, -0.75, 1.5), paperMat);
        panel.rotation.x = Math.PI;
        panel.position.y = 0.08;
        piv.add(panel);
        this.bouquetGroup.add(piv);
        this.wrapPanels.push({ pivot: piv, restRot: piv.rotation.clone() });
      }
      const rib = new THREE.Group();
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.014, 8, 18), ribMat);
      band.rotation.x = Math.PI * 0.5;
      const bowL = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), ribMat);
      bowL.scale.set(1.4, 0.85, 0.6);
      bowL.position.set(-0.042, 0, 0.065);
      const bowR = bowL.clone();
      bowR.position.x = 0.042;
      rib.add(band, bowL, bowR);
      this.bouquetGroup.add(rib);
      this.ribbonGroup = rib;
    }

    // 3 companion lush roses nestled smoothly to create the iconic Panel 4 full 7-rose bouquet!
    const companionConfigs = [
      { palette: ROSE_PALETTES.burgundy, pos: new THREE.Vector3(0.0, 0.21, 0.01), euler: new THREE.Euler(0.12, 0.4, 0), scale: 0.72 },
      { palette: ROSE_PALETTES.ivory, pos: new THREE.Vector3(-0.075, 0.185, 0.045), euler: new THREE.Euler(0.32, -0.5, 0.28), scale: 0.68 },
      { palette: ROSE_PALETTES.burgundy, pos: new THREE.Vector3(0.075, 0.185, 0.045), euler: new THREE.Euler(0.30, 0.6, -0.26), scale: 0.68 },
    ];
    for (let i = 0; i < companionConfigs.length; i++) {
      const cfg = companionConfigs[i];
      const miniRose = new BloomingRose(`companion_${i}`, roseGltf, cfg.palette, cfg.scale);
      miniRose.applyBloomPose(1.0);
      miniRose.blossomHead.position.copy(cfg.pos);
      miniRose.blossomHead.rotation.copy(cfg.euler);
      miniRose.blossomHead.scale.setScalar(cfg.scale);
      this.bouquetGroup.add(miniRose.blossomHead);
      this.companionRoses.push(miniRose.blossomHead);
    }

    // Exact floral dome slots for the 4 detached garden hero blossoms
    this.targetLocalSlots = [
      { pos: new THREE.Vector3(-0.068, 0.20, -0.045), euler: new THREE.Euler(-0.34, 0.3, 0.25), scale: 0.72 },
      { pos: new THREE.Vector3(0.072, 0.195, -0.040), euler: new THREE.Euler(-0.32, -0.4, -0.26), scale: 0.72 },
      { pos: new THREE.Vector3(-0.020, 0.165, 0.088), euler: new THREE.Euler(0.54, 0.1, 0.10), scale: 0.66 },
      { pos: new THREE.Vector3(0.032, 0.172, -0.085), euler: new THREE.Euler(-0.48, -0.2, -0.14), scale: 0.66 },
    ];

    // Generous touch hit target for effortless bouquet acceptance in Chapter 6!
    this.hitTarget = new THREE.Mesh(
      new THREE.SphereGeometry(0.56, 12, 10),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    this.hitTarget.position.set(0, 0.16, 0);
    this.hitTarget.userData = { interactableId: 'bouquet:accept' };
    this.bouquetGroup.add(this.hitTarget);
  }

  public get isRunning(): boolean {
    return this.active;
  }

  public get isComplete(): boolean {
    return this.completed;
  }

  public get assemblyFocusWorld(): THREE.Vector3 {
    this.bouquetGroup.updateMatrixWorld(true);
    return this.bouquetGroup.getWorldPosition(this._focusWorld);
  }

  public start(
    scene: THREE.Scene,
    roses: BloomingRose[],
    assemblyOrigin: THREE.Vector3,
    descendTarget: THREE.Vector3,
  ): void {
    this.sourceRoses = roses;
    this.assemblyOrigin.copy(assemblyOrigin);
    this.descendTargetWorld.copy(descendTarget);
    this.startWorldPositions = [];
    this.startWorldQuats = [];

    if (this.bouquetGroup.parent !== scene) {
      scene.add(this.bouquetGroup);
    }
    this.bouquetGroup.visible = true;
    this.bouquetGroup.position.copy(assemblyOrigin);
    this.bouquetGroup.rotation.set(0.18, 0, 0);
    this.bouquetGroup.scale.setScalar(1.15);

    // Detach each hero blossom cleanly into world space without a single frame pop!
    for (const r of roses) {
      r.detached = true;
      const wp = new THREE.Vector3();
      const wq = new THREE.Quaternion();
      const ws = new THREE.Vector3();
      r.blossomHead.getWorldPosition(wp);
      r.blossomHead.getWorldQuaternion(wq);
      r.blossomHead.getWorldScale(ws);

      this.startWorldPositions.push(wp.clone());
      this.startWorldQuats.push(wq.clone());

      // Reparent directly under bouquetGroup preserving exact world transform
      this.bouquetGroup.attach(r.blossomHead);
    }

    // Start wrap panels, ribbon, baby's breath, companion roses hidden/scaled down until their cue
    for (const wp of this.wrapPanels) wp.pivot.scale.setScalar(0.001);
    if (this.ribbonGroup) this.ribbonGroup.scale.setScalar(0.001);
    if (this.babysBreath) this.babysBreath.scale.setScalar(0.001);
    for (const lf of this.collarLeaves) lf.scale.setScalar(0.001);
    for (const cr of this.companionRoses) cr.scale.setScalar(0.001);

    this.active = true;
    this.completed = false;
    this.carriedBy = 'none';
    this.progress = 0;
  }

  /** Instantly assemble bouquet (used when resuming progress directly at Chapter 7+) */
  public snapAssembled(roses: BloomingRose[]): void {
    this.sourceRoses = roses;
    for (let i = 0; i < roses.length; i++) {
      const r = roses[i];
      r.bloomed = true;
      r.detached = true;
      r.applyBloomPose(1);
      const slot = this.targetLocalSlots[i % this.targetLocalSlots.length];
      this.bouquetGroup.add(r.blossomHead);
      r.blossomHead.position.copy(slot.pos);
      r.blossomHead.rotation.copy(slot.euler);
      r.blossomHead.scale.setScalar(slot.scale);
    }
    for (const wp of this.wrapPanels) {
      wp.pivot.rotation.copy(wp.restRot);
      wp.pivot.scale.setScalar(1);
    }
    if (this.ribbonGroup) this.ribbonGroup.scale.setScalar(1);
    if (this.babysBreath) this.babysBreath.scale.setScalar(1);
    for (const lf of this.collarLeaves) lf.scale.setScalar(1);
    for (const cr of this.companionRoses) cr.scale.setScalar(0.7);
    this.bouquetGroup.visible = true;
    this.active = false;
    this.completed = true;
  }

  public attachToGirlfriend(socket: THREE.Object3D): void {
    this.carriedBy = 'girlfriend';
    socket.add(this.bouquetGroup);
    // Position cleanly in front of girlfriend's cupped hands with satin bow facing boyfriend & camera (Panel 5!)
    this.bouquetGroup.position.set(0, -0.02, 0.05);
    this.bouquetGroup.rotation.set(0.28, -0.58, 0);
    this.bouquetGroup.scale.setScalar(0.80);
    this.bouquetGroup.visible = true;
  }

  public attachToBoyfriend(socket: THREE.Object3D, sitting = false): void {
    this.carriedBy = 'boyfriend';
    socket.add(this.bouquetGroup);
    if (sitting) {
      // Rest upright & clearly visible cradled gently on Turan's right lap while sitting on the bench!
      this.bouquetGroup.position.set(-0.02, -0.06, 0.08);
      this.bouquetGroup.rotation.set(0.22, -0.25, 0.16);
      this.bouquetGroup.scale.setScalar(0.72);
    } else {
      // Cradled upright & naturally against Turan's right chest/arm with burgundy bow facing forward!
      this.bouquetGroup.position.set(0.0, 0.0, 0.0);
      this.bouquetGroup.rotation.set(0.18, -0.35, 0.22);
      this.bouquetGroup.scale.setScalar(0.74);
    }
    this.bouquetGroup.visible = true;
  }

  public placeInSnow(scene: THREE.Scene, worldPos: THREE.Vector3, yaw = 0): void {
    this.carriedBy = 'none';
    if (this.bouquetGroup.parent !== scene) {
      scene.add(this.bouquetGroup);
    }
    this.bouquetGroup.position.copy(worldPos);
    this.bouquetGroup.rotation.set(0.92, yaw, 0.18);
    this.bouquetGroup.scale.setScalar(0.78);
    this.bouquetGroup.visible = true;
  }

  public reset(scene: THREE.Scene): void {
    this.active = false;
    this.completed = false;
    this.carriedBy = 'none';
    this.progress = 0;
    if (this.bouquetGroup.parent !== scene) {
      scene.add(this.bouquetGroup);
    }
    this.bouquetGroup.visible = false;
  }

  public update(dt: number, time: number, effects: EnvironmentEffects, onComplete?: () => void): void {
    if (!this.active) {
      // Gentle breathing bob while being offered
      if (this.carriedBy === 'girlfriend') {
        this.bouquetGroup.position.y = -0.02 + Math.sin(time * 2.4) * 0.01;
      }
      return;
    }

    const safeDt = Math.min(dt, 0.05);
    this.progress = clamp(this.progress + safeDt / this.duration, 0, 1);
    const p = this.progress;

    // Emit periodic shimmering golden sparkles & petals during the magical assembly!
    if (time - this.lastMoteEmit > 0.22 && p < 0.92) {
      this.lastMoteEmit = time;
      effects.emitGoldenMotes(this.bouquetGroup.position, 4, 0.42, 0.45);
      if (p > 0.2 && p < 0.78 && Math.random() < 0.45) {
        effects.emitPetals(this.bouquetGroup.position, 2, 0x7c1c31, 0.35, 0.3);
      }
    }

    // Center of bouquet rises gracefully to eye-level showcase height, rotates proudly, then descends to girlfriend!
    const riseT = easeInOutCubic(clamp(p / 0.38, 0, 1));
    const descendT = easeInOutCubic(clamp((p - 0.80) / 0.20, 0, 1));
    const peakPos = this.assemblyOrigin.clone().add(new THREE.Vector3(0, 1.32, 0));

    if (p < 0.80) {
      this.bouquetGroup.position.lerpVectors(this.assemblyOrigin, peakPos, riseT);
      this.bouquetGroup.rotation.y = easeInOutCubic(clamp((p - 0.1) / 0.7, 0, 1)) * Math.PI * 1.35;
      this.bouquetGroup.rotation.x = 0.24 * Math.sin(p * Math.PI);
      this.bouquetGroup.scale.setScalar(1.0 + 0.22 * Math.sin(clamp(p / 0.8, 0, 1) * Math.PI));
    } else {
      this.bouquetGroup.position.lerpVectors(peakPos, this.descendTargetWorld, descendT);
      this.bouquetGroup.scale.setScalar(1.0 - 0.22 * descendT);
      this.bouquetGroup.rotation.y = damp(this.bouquetGroup.rotation.y, Math.PI, 4.0, safeDt);
      this.bouquetGroup.rotation.x = damp(this.bouquetGroup.rotation.x, 0.22, 4.0, safeDt);
    }

    // 1. Hero flowers detach, swirl along curved helix arcs, and converge into bouquet slots (0.00 -> 0.56)
    const gatherT = easeInOutCubic(clamp(p / 0.56, 0, 1));
    const invBouquet = this.bouquetGroup.matrixWorld.clone().invert();
    for (let i = 0; i < this.sourceRoses.length; i++) {
      const rose = this.sourceRoses[i];
      const slot = this.targetLocalSlots[i % this.targetLocalSlots.length];
      const startLocal = this.startWorldPositions[i].clone().applyMatrix4(invBouquet);
      // Graceful helical swirl offset fading out as blossoms meet!
      const swirl = Math.sin(gatherT * Math.PI) * 0.42;
      const swirlAngle = gatherT * Math.PI * 1.6 + i * (Math.PI * 0.5);
      rose.blossomHead.position.lerpVectors(startLocal, slot.pos, gatherT);
      rose.blossomHead.position.x += Math.cos(swirlAngle) * swirl;
      rose.blossomHead.position.z += Math.sin(swirlAngle) * swirl;
      rose.blossomHead.position.y += Math.sin(gatherT * Math.PI) * 0.28;

      const targetQ = new THREE.Quaternion().setFromEuler(slot.euler);
      const startLocalQ = this.bouquetGroup.quaternion.clone().invert().multiply(this.startWorldQuats[i]);
      rose.blossomHead.quaternion.slerpQuaternions(startLocalQ, targetQ, gatherT);
      const sc = 1.0 + (slot.scale - 1.0) * gatherT;
      rose.blossomHead.scale.setScalar(sc);
    }

    // 2. Companion roses, baby's breath & collar leaves bloom softly into the dome (0.34 -> 0.62)
    const compT = easeOutBack(clamp((p - 0.34) / 0.26, 0, 1), 1.1);
    for (const cr of this.companionRoses) {
      cr.scale.setScalar(Math.max(0.001, compT * 0.7));
    }
    const bbT = easeOutBack(clamp((p - 0.42) / 0.22, 0, 1), 1.15);
    if (this.babysBreath) this.babysBreath.scale.setScalar(Math.max(0.001, bbT));
    const leafT = easeOutCubic(clamp((p - 0.38) / 0.22, 0, 1));
    for (const lf of this.collarLeaves) {
      lf.scale.setScalar(Math.max(0.001, leafT));
    }

    // 3. Cream kraft wrapping paper panels materialize and fold smoothly inward around the stems (0.52 -> 0.78)
    for (let i = 0; i < this.wrapPanels.length; i++) {
      const wp = this.wrapPanels[i];
      const pt = clamp((p - (0.52 + i * 0.045)) / 0.22, 0, 1);
      const e = easeOutCubic(pt);
      wp.pivot.scale.setScalar(Math.max(0.001, e));
      // Fold smoothly inward from open flared angle into crisp wrapped bouquet cone!
      wp.pivot.rotation.set(
        wp.restRot.x - (1 - e) * 0.65,
        wp.restRot.y,
        wp.restRot.z,
      );
    }

    // 4. Satin burgundy ribbon coils around waist and unfurls its sculpted bow (0.72 -> 0.90)
    if (this.ribbonGroup) {
      const rt = clamp((p - 0.72) / 0.18, 0, 1);
      const e = easeOutBack(rt, 1.25);
      this.ribbonGroup.scale.setScalar(Math.max(0.001, e));
      this.ribbonGroup.rotation.y = (1 - easeOutCubic(rt)) * Math.PI * 1.2;
    }

    if (this.progress >= 1) {
      this.active = false;
      this.completed = true;
      onComplete?.();
    }
  }
}
