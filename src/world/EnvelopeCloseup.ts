import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { AssetLoader } from '../core/AssetLoader';
import { clamp, damp, easeInOutCubic, easeOutBack, easeOutCubic } from '../core/Easing';

/**
 * Chapter 9 — Intimate 3D Wax-Sealed Envelope Close-Up (Exact Panel 6 Composition!)
 *
 * Smoothly floats the sculpted cream cotton envelope in front of the camera with
 * warm candlelight illumination, embossed glossy crimson wax heart seal, and
 * tactile interactive breaking: tap OR swipe gently across the wax seal ->
 * wax breaks apart -> triangular top flap unfolds smoothly in 3D -> cream
 * stationery card glides upward -> seamless transition into Chapter 10 letter!
 */
export class EnvelopeCloseup {
  public readonly group = new THREE.Group();
  public readonly sealHitTarget: THREE.Mesh;

  private envelopePivot = new THREE.Group();
  private topFlapPivot: THREE.Object3D | null = null;
  private waxLeft: THREE.Object3D | null = null;
  private waxRight: THREE.Object3D | null = null;
  private letterCard: THREE.Object3D | null = null;
  private sealGlow: THREE.Sprite;
  private warmLight: THREE.PointLight;

  private active = false;
  private breaking = false;
  private opened = false;
  private openProgress = 0; // 0 -> 1 over ~1.85s
  private enterAlpha = 0;
  private onOpenedCallback?: () => void;

  // Gentle calligraphy texture printed right onto the emerging 3D letter card (exact Panel 6: "Always, you. ♥")
  private cardFaceMesh: THREE.Mesh;

  constructor(camera: THREE.PerspectiveCamera, propsGltf: GLTF | null) {
    this.group.name = 'EnvelopeCloseup';
    this.group.visible = false;
    this.group.position.set(0, -0.02, -1.28);

    this.warmLight = new THREE.PointLight(0xffd7ab, 2.2, 3.2);
    this.warmLight.position.set(0.35, 0.45, 0.72);
    this.group.add(this.warmLight);

    const rimLight = new THREE.PointLight(0xf3a4b0, 0.9, 3.0);
    rimLight.position.set(-0.55, -0.25, 0.55);
    this.group.add(rimLight);

    this.group.add(this.envelopePivot);

    const extracted = AssetLoader.extractProp(propsGltf, 'Prop_Envelope');
    if (extracted) {
      // Prop_Envelope in Blender had front on -Y -> Three.js +Z! So it already faces the camera (+Z)!
      this.envelopePivot.add(extracted);
      this.topFlapPivot = extracted.getObjectByName('Env_TopFlapPivot') ?? null;
      this.waxLeft = extracted.getObjectByName('Env_WaxLeft') ?? null;
      this.waxRight = extracted.getObjectByName('Env_WaxRight') ?? null;
      this.letterCard = extracted.getObjectByName('Env_LetterCard') ?? null;
    } else {
      // Lightweight articulated placeholder envelope until public/models/props_world.glb is provided
      const paperMat = new THREE.MeshStandardMaterial({ color: 0xf1e5d6, roughness: 0.72, side: THREE.DoubleSide });
      const waxMat = new THREE.MeshStandardMaterial({ color: 0x7b1729, roughness: 0.26 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.44, 0.024), paperMat);
      this.envelopePivot.add(body);

      const flapPiv = new THREE.Group();
      flapPiv.position.set(0, 0.22, 0.015);
      const flapShape = new THREE.Shape();
      flapShape.moveTo(-0.34, 0);
      flapShape.lineTo(0.34, 0);
      flapShape.lineTo(0, -0.25);
      flapShape.closePath();
      const flap = new THREE.Mesh(new THREE.ShapeGeometry(flapShape), paperMat);
      flapPiv.add(flap);
      this.envelopePivot.add(flapPiv);
      this.topFlapPivot = flapPiv;

      const card = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.36, 0.008), paperMat);
      card.position.set(0, -0.01, 0);
      this.envelopePivot.add(card);
      this.letterCard = card;

      const waxL = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.068, 0.018, 14, 1, false, Math.PI, Math.PI), waxMat);
      waxL.rotation.x = Math.PI * 0.5;
      waxL.position.set(0, -0.018, 0.024);
      const waxR = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.068, 0.018, 14, 1, false, 0, Math.PI), waxMat);
      waxR.rotation.x = Math.PI * 0.5;
      waxR.position.set(0, -0.018, 0.024);
      this.envelopePivot.add(waxL, waxR);
      this.waxLeft = waxL;
      this.waxRight = waxR;
    }

    // Calligraphy face overlay on the rising 3D letter card (exact Panel 6 "Always, you. ♥" preview!)
    this.cardFaceMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.54, 0.34),
      new THREE.MeshBasicMaterial({
        map: this.createCardPreviewTexture(),
        transparent: true,
        depthWrite: false,
      }),
    );
    this.cardFaceMesh.position.set(0, 0.02, 0.007);
    if (this.letterCard) {
      this.letterCard.add(this.cardFaceMesh);
    } else {
      this.envelopePivot.add(this.cardFaceMesh);
    }

    // Subtle pulsing warm aura around the red wax heart seal
    this.sealGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.createSealHaloTexture(),
        color: 0xffb3a2,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.sealGlow.position.set(0, -0.02, 0.055);
    this.sealGlow.scale.set(0.30, 0.30, 1);
    this.envelopePivot.add(this.sealGlow);

    // Generous touch/swipe hit sphere over the wax seal
    this.sealHitTarget = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 10, 8),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    this.sealHitTarget.position.set(0, -0.02, 0.05);
    this.sealHitTarget.userData = { interactableId: 'envelope:seal' };
    this.envelopePivot.add(this.sealHitTarget);

    camera.add(this.group);
  }

  private createCardPreviewTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 320;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, 512, 320);
    ctx.fillStyle = '#332229';
    ctx.font = 'italic 54px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Always, you.', 256, 128);
    ctx.fillStyle = '#7c2033';
    ctx.font = '38px Georgia, serif';
    ctx.fillText('♡', 256, 198);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createSealHaloTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = 96;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(48, 48, 6, 48, 48, 46);
    g.addColorStop(0, 'rgba(255,210,175,0.85)');
    g.addColorStop(0.5, 'rgba(235,125,140,0.35)');
    g.addColorStop(1, 'rgba(235,125,140,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 96, 96);
    return new THREE.CanvasTexture(c);
  }

  public show(onOpened: () => void): void {
    this.active = true;
    this.breaking = false;
    this.opened = false;
    this.openProgress = 0;
    this.enterAlpha = 0;
    this.onOpenedCallback = onOpened;
    this.group.visible = true;
    this.resetEnvelopeParts();
  }

  public hide(): void {
    this.active = false;
    this.group.visible = false;
  }

  private resetEnvelopeParts(): void {
    if (this.topFlapPivot) this.topFlapPivot.rotation.set(0, 0, 0);
    if (this.waxLeft) {
      this.waxLeft.position.set(0, -0.018, 0.024);
      this.waxLeft.rotation.set(0, 0, 0);
      this.waxLeft.scale.setScalar(1);
      this.waxLeft.visible = true;
    }
    if (this.waxRight) {
      this.waxRight.position.set(0, -0.018, 0.024);
      this.waxRight.rotation.set(0, 0, 0);
      this.waxRight.scale.setScalar(1);
      this.waxRight.visible = true;
    }
    if (this.letterCard) {
      this.letterCard.position.set(0, -0.01, 0);
    }
    this.sealGlow.visible = true;
  }

  public triggerBreakSeal(): boolean {
    if (!this.active || this.breaking || this.opened) return false;
    this.breaking = true;
    this.openProgress = 0;
    return true;
  }

  public update(dt: number, time: number, pointerX: number, pointerY: number): void {
    if (!this.active) return;
    const safeDt = Math.min(dt, 0.05);

    this.enterAlpha = damp(this.enterAlpha, 1, 3.6, safeDt);
    const enterEased = easeOutBack(clamp(this.enterAlpha, 0, 1), 0.7);
    this.envelopePivot.scale.setScalar(0.72 + 0.28 * enterEased);
    this.envelopePivot.position.y = (1 - easeOutCubic(this.enterAlpha)) * -0.25 + Math.sin(time * 1.6) * 0.012;
    this.envelopePivot.rotation.y = damp(this.envelopePivot.rotation.y, pointerX * 0.14 + Math.sin(time * 0.9) * 0.04, 4.0, safeDt);
    this.envelopePivot.rotation.x = damp(this.envelopePivot.rotation.x, -pointerY * 0.08 - 0.05, 4.0, safeDt);

    if (!this.breaking) {
      // Gentle inviting shimmer on the red wax heart seal
      const pulse = 0.5 + 0.5 * Math.sin(time * 3.0);
      (this.sealGlow.material as THREE.SpriteMaterial).opacity = 0.26 + pulse * 0.36;
      const sc = 0.28 + pulse * 0.08;
      this.sealGlow.scale.set(sc, sc, 1);
      return;
    }

    // Tactile breaking sequence: 0..0.32 wax cracks apart -> 0.25..0.68 flap unfolds -> 0.55..1.0 letter emerges!
    this.openProgress = clamp(this.openProgress + safeDt / 1.75, 0, 1);
    const p = this.openProgress;

    const waxT = easeOutCubic(clamp(p / 0.36, 0, 1));
    if (this.waxLeft) {
      this.waxLeft.position.set(-waxT * 0.075, -0.018 - waxT * 0.09, 0.024 + waxT * 0.04);
      this.waxLeft.rotation.z = waxT * 0.55;
      this.waxLeft.scale.setScalar(Math.max(0.001, 1 - waxT * 0.85));
      this.waxLeft.visible = waxT < 0.96;
    }
    if (this.waxRight) {
      this.waxRight.position.set(waxT * 0.075, -0.018 - waxT * 0.09, 0.024 + waxT * 0.04);
      this.waxRight.rotation.z = -waxT * 0.55;
      this.waxRight.scale.setScalar(Math.max(0.001, 1 - waxT * 0.85));
      this.waxRight.visible = waxT < 0.96;
    }
    this.sealGlow.visible = waxT < 0.35;

    // Unfold top triangular flap gracefully upward (+170° around X)
    const flapT = easeInOutCubic(clamp((p - 0.20) / 0.45, 0, 1));
    if (this.topFlapPivot) {
      this.topFlapPivot.rotation.x = -flapT * Math.PI * 0.96;
    }

    // Slide cream letter card smoothly upward out of pocket!
    const cardT = easeOutCubic(clamp((p - 0.48) / 0.50, 0, 1));
    if (this.letterCard) {
      this.letterCard.position.y = -0.01 + cardT * 0.32;
      this.letterCard.position.z = cardT * 0.02;
    }

    if (this.openProgress >= 1 && !this.opened) {
      this.opened = true;
      this.onOpenedCallback?.();
    }
  }
}
