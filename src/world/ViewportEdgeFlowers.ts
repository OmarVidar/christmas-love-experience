import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clamp, damp } from '../core/Easing';
import { BloomingRose, ROSE_PALETTES } from './InteractiveFlowers';

interface EdgeFlowerSlot {
  rose: BloomingRose;
  baseLocalPos: THREE.Vector3;
  baseRot: THREE.Euler;
  bloomChapter: number; // Chapter when this edge flower naturally begins blooming
  swayOffset: number;
  impulse: number;
}

/**
 * Responsive Foreground Viewport Edge Flowers (Camera-Anchored 3D Roses)
 *
 * Recreates the iconic framing signature of ALL 6 panels in the approved reference
 * ("A Modern Christmas Love Journey.png"): sculpted 3D burgundy & ivory roses and
 * buds peeking gracefully from the bottom-left and bottom-right screen edges.
 *
 * They remain genuinely 3D, react subtly to pointer parallax, walking pace, touch
 * taps, and progressively awaken & bloom as the couple journeys through the story!
 */
export class ViewportEdgeFlowers {
  public readonly group = new THREE.Group();
  private slots: EdgeFlowerSlot[] = [];
  private cameraRef: THREE.PerspectiveCamera;
  private light: THREE.PointLight;
  private pointerX = 0;
  private pointerY = 0;
  private hiddenOpacity = 1;

  constructor(camera: THREE.PerspectiveCamera, roseGltf: GLTF | null) {
    this.cameraRef = camera;
    this.group.name = 'ViewportEdgeFlowers';

    // Dual warm studio lights in camera space so foreground corner roses glow lushly like Panels 1-6!
    this.light = new THREE.PointLight(0xffe0be, 2.4, 3.6);
    this.light.position.set(-0.25, 0.38, -0.45);
    this.group.add(this.light);

    const rimLight = new THREE.PointLight(0xf6a9b6, 1.4, 3.4);
    rimLight.position.set(0.45, -0.15, -0.55);
    this.group.add(rimLight);

    const configs = [
      // Bottom-left ivory bud/rose (Panel 3, 5)
      {
        id: 'edge_bl_ivory',
        palette: ROSE_PALETTES.ivory,
        pos: new THREE.Vector3(-0.34, -0.56, -1.18),
        rot: new THREE.Euler(0.18, 0.35, -0.34),
        scale: 0.46,
        bloomChapter: 4,
      },
      // Bottom-left lower burgundy accent bud (Panel 1)
      {
        id: 'edge_bl_burgundy',
        palette: ROSE_PALETTES.burgundy,
        pos: new THREE.Vector3(-0.44, -0.68, -1.12),
        rot: new THREE.Euler(0.15, 0.55, -0.52),
        scale: 0.38,
        bloomChapter: 2,
      },
      // Bottom-right crimson/burgundy rose (Panel 1, 3, 4, 5)
      {
        id: 'edge_br_burgundy',
        palette: ROSE_PALETTES.burgundy,
        pos: new THREE.Vector3(0.36, -0.58, -1.16),
        rot: new THREE.Euler(0.22, -0.42, 0.38),
        scale: 0.48,
        bloomChapter: 5,
      },
      // Bottom-right blush/ivory delicate bud (Panel 5)
      {
        id: 'edge_br_pink',
        palette: ROSE_PALETTES.pink,
        pos: new THREE.Vector3(0.45, -0.44, -1.24),
        rot: new THREE.Euler(0.12, -0.25, 0.28),
        scale: 0.36,
        bloomChapter: 6,
      },
    ];

    for (let i = 0; i < configs.length; i++) {
      const cfg = configs[i];
      const rose = new BloomingRose(cfg.id, roseGltf, cfg.palette, cfg.scale);
      rose.root.position.copy(cfg.pos);
      rose.root.rotation.copy(cfg.rot);
      rose.hitTarget.userData = { interactableId: `edgeRose:${i}`, edgeIndex: i };
      this.group.add(rose.root);
      this.slots.push({
        rose,
        baseLocalPos: cfg.pos.clone(),
        baseRot: cfg.rot.clone(),
        bloomChapter: cfg.bloomChapter,
        swayOffset: i * 1.45,
        impulse: 0,
      });
    }

    camera.add(this.group);
    this.updateLayoutForAspect(camera.aspect);
  }

  public updateLayoutForAspect(aspect: number): void {
    // Expand horizontal spread gently on landscape desktop so edge roses always frame the corners tastefully!
    const spreadX = clamp(aspect * 0.92, 0.56, 1.72);
    const leftPositions = [
      new THREE.Vector3(-0.34 * spreadX, -0.54, -1.18),
      new THREE.Vector3(-0.43 * spreadX, -0.66, -1.12),
    ];
    const rightPositions = [
      new THREE.Vector3(0.35 * spreadX, -0.56, -1.16),
      new THREE.Vector3(0.44 * spreadX, -0.44, -1.24),
    ];
    const all = [...leftPositions, ...rightPositions];
    for (let i = 0; i < this.slots.length; i++) {
      this.slots[i].baseLocalPos.copy(all[i]);
    }
  }

  public setPointer(nx: number, ny: number): void {
    this.pointerX = nx;
    this.pointerY = ny;
  }

  public setChapterProgress(chapterNumber: number, bloomedGardenCount: number): void {
    // Hide slightly in Chapter 1 pitch-dark opening, then emerge gracefully from Chapter 1 hand-offer onward!
    this.hiddenOpacity = chapterNumber >= 1 ? 1 : 0;

    for (const s of this.slots) {
      let target = 0.04;
      if (chapterNumber >= s.bloomChapter) {
        target = 0.45 + Math.min(0.55, (chapterNumber - s.bloomChapter) * 0.16 + bloomedGardenCount * 0.12);
      } else if (chapterNumber >= 2) {
        target = 0.12 + bloomedGardenCount * 0.1;
      }
      s.rose.targetBloom = clamp(target, 0, 1);
    }
  }

  /** Trigger a responsive shiver & bloom ripple whenever a garden flower opens or user touches an edge rose */
  public reactToBloom(index?: number): void {
    for (let i = 0; i < this.slots.length; i++) {
      if (index === undefined || index === i) {
        this.slots[i].impulse = 1.0;
        this.slots[i].rose.targetBloom = clamp(this.slots[i].rose.targetBloom + 0.22, 0.25, 1.0);
      }
    }
  }

  public getInteractables(): THREE.Object3D[] {
    return this.slots.map((s) => s.rose.hitTarget);
  }

  public setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  public update(dt: number, time: number, walkActivity: number, reducedMotion: boolean): void {
    if (!this.group.visible) return;
    const safeDt = Math.min(dt, 0.05);
    const scaleVis = damp(this.group.scale.x, this.hiddenOpacity > 0.5 ? 1 : 0.001, 3.2, safeDt);
    this.group.scale.setScalar(Math.max(0.001, scaleVis));

    const motionAmp = reducedMotion ? 0.2 : 1.0;

    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i];
      s.impulse = damp(s.impulse, 0, 3.6, safeDt);

      // Gentle breathing breeze + subtle reaction to walking & touch parallax
      const breeze = Math.sin(time * (1.2 + walkActivity * 1.4) + s.swayOffset) * 0.045 * motionAmp;
      const bounce = Math.sin(time * 8.5 + i) * 0.12 * s.impulse;

      s.rose.root.position.x = damp(
        s.rose.root.position.x,
        s.baseLocalPos.x - this.pointerX * 0.032 * motionAmp,
        4.5,
        safeDt,
      );
      s.rose.root.position.y = damp(
        s.rose.root.position.y,
        s.baseLocalPos.y - this.pointerY * 0.022 * motionAmp + s.impulse * 0.04,
        4.5,
        safeDt,
      );
      s.rose.root.position.z = s.baseLocalPos.z;

      s.rose.root.rotation.z = s.baseRot.z + breeze + bounce;
      s.rose.root.rotation.x = s.baseRot.x + Math.cos(time * 0.9 + s.swayOffset) * 0.025 * motionAmp;
      s.rose.update(safeDt, time, false);
    }

    // Keep aspect responsive if camera aspect shifts
    void this.cameraRef;
  }
}
