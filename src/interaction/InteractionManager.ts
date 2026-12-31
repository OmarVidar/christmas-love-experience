import * as THREE from 'three';

export interface InteractionHit {
  id: string;
  object: THREE.Object3D;
  point: THREE.Vector3;
}

export interface InteractionCallbacks {
  onFirstGesture: () => void;
  onPointerMoveNormalized: (nx: number, ny: number) => void;
  onTapTarget: (hit: InteractionHit, clientX: number, clientY: number) => void;
  onSwipeTarget: (hit: InteractionHit) => void;
  onHoldStart: (hit: InteractionHit, clientX: number, clientY: number) => boolean;
  onHoldProgress: (hit: InteractionHit, progress: number, clientX: number, clientY: number) => void;
  onHoldComplete: (hit: InteractionHit) => void;
  onHoldCancel: (hit: InteractionHit) => void;
  onWalkHoldChange: (holding: boolean, worldPoint: THREE.Vector3 | null) => void;
}

/**
 * Unified Mobile-First Touch & Desktop Pointer Raycast Controller
 * Distinguishes accurately between:
 *  - Immediate taps on 3D characters, roses, ornament, lantern, pond, mailbox, wax seal
 *  - Press-and-hold interactions (ivory rose gentle bloom, or hold-to-walk along snowy path!)
 *  - Gentle swipes (winter frost blossom bloom & wax seal breaking!)
 * Prevents accidental pinch-zoom/drag conflicts and handles pointer cancellation cleanly.
 */
export class InteractionManager {
  private domElement: HTMLElement;
  private camera: THREE.PerspectiveCamera;
  private callbacks: InteractionCallbacks;
  private raycaster = new THREE.Raycaster();
  private ndc = new THREE.Vector2();

  private activeTargets: THREE.Object3D[] = [];
  private pointerDown = false;
  private activePointerId: number | null = null;
  private downX = 0;
  private downY = 0;
  private curX = 0;
  private curY = 0;
  private downTime = 0;
  private downHit: InteractionHit | null = null;
  private isHoldingSpecial = false;
  private holdCompleted = false;
  private swipeTriggered = false;
  private readonly holdDurationSec = 0.50;

  public walkModeActive = false;
  private walkingHeld = false;

  constructor(
    domElement: HTMLElement,
    camera: THREE.PerspectiveCamera,
    callbacks: InteractionCallbacks,
  ) {
    this.domElement = domElement;
    this.camera = camera;
    this.callbacks = callbacks;
    this.bindEvents();
  }

  public setTargets(targets: THREE.Object3D[]): void {
    this.activeTargets = targets;
  }

  private bindEvents(): void {
    this.domElement.addEventListener('pointerdown', this.onPointerDown, { passive: true });
    window.addEventListener('pointermove', this.onPointerMove, { passive: true });
    window.addEventListener('pointerup', this.onPointerUp, { passive: true });
    window.addEventListener('pointercancel', this.onPointerUp, { passive: true });
  }

  public dispose(): void {
    this.domElement.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
  }

  private raycastAt(clientX: number, clientY: number): InteractionHit | null {
    const rect = this.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.ndc, this.camera);
    const intersects = this.raycaster.intersectObjects(this.activeTargets, false);
    for (const hit of intersects) {
      const id = hit.object.userData?.interactableId as string | undefined;
      if (id) {
        return { id, object: hit.object, point: hit.point.clone() };
      }
    }
    return null;
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (this.activePointerId !== null) return;
    this.callbacks.onFirstGesture();

    this.activePointerId = e.pointerId;
    this.pointerDown = true;
    this.downX = e.clientX;
    this.downY = e.clientY;
    this.curX = e.clientX;
    this.curY = e.clientY;
    this.downTime = performance.now();
    this.isHoldingSpecial = false;
    this.holdCompleted = false;
    this.swipeTriggered = false;

    const hit = this.raycastAt(e.clientX, e.clientY);
    this.downHit = hit;

    if (hit && this.callbacks.onHoldStart(hit, e.clientX, e.clientY)) {
      this.isHoldingSpecial = true;
    } else if (this.walkModeActive && (!hit || hit.id === 'world:path')) {
      this.walkingHeld = true;
      this.callbacks.onWalkHoldChange(true, hit ? hit.point : null);
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    const rect = this.domElement.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      this.callbacks.onPointerMoveNormalized(nx, ny);
    }

    if (!this.pointerDown || e.pointerId !== this.activePointerId) return;
    this.curX = e.clientX;
    this.curY = e.clientY;

    const dist = Math.hypot(this.curX - this.downX, this.curY - this.downY);

    // Gentle swipe recognition for frost blossom & wax seal (low 20px threshold eliminates tap/swipe dead zone on mobile!)
    if (!this.swipeTriggered && dist > 20) {
      const targetHit = this.downHit ?? this.raycastAt(e.clientX, e.clientY);
      if (targetHit && (targetHit.id === 'envelope:seal' || targetHit.id === 'rose:blossom')) {
        this.swipeTriggered = true;
        this.callbacks.onSwipeTarget(targetHit);
      }
    }

    if (this.walkingHeld) {
      const pathHit = this.raycastAt(e.clientX, e.clientY);
      this.callbacks.onWalkHoldChange(true, pathHit ? pathHit.point : null);
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.pointerDown || (this.activePointerId !== null && e.pointerId !== this.activePointerId)) return;

    const dist = Math.hypot(e.clientX - this.downX, e.clientY - this.downY);
    const elapsed = (performance.now() - this.downTime) / 1000;

    if (this.isHoldingSpecial && this.downHit && !this.holdCompleted) {
      // Forgiving mobile hold: releasing past 50% of the short hold still completes gracefully!
      if (elapsed >= this.holdDurationSec * 0.52) {
        this.holdCompleted = true;
        this.callbacks.onHoldComplete(this.downHit);
      } else {
        this.callbacks.onHoldCancel(this.downHit);
      }
    }

    if (this.walkingHeld) {
      this.walkingHeld = false;
      this.callbacks.onWalkHoldChange(false, null);
    }

    // Clean tap gesture (forgiving mobile thumb drift & comfortable tap duration)
    if (!this.swipeTriggered && !this.holdCompleted && dist < 42 && elapsed < 0.90) {
      const tapHit = this.downHit ?? this.raycastAt(e.clientX, e.clientY);
      if (tapHit) {
        this.callbacks.onTapTarget(tapHit, e.clientX, e.clientY);
      }
    }

    this.pointerDown = false;
    this.activePointerId = null;
    this.downHit = null;
    this.isHoldingSpecial = false;
  };

  public update(): void {
    if (!this.pointerDown || !this.isHoldingSpecial || this.holdCompleted || !this.downHit) return;
    const elapsed = (performance.now() - this.downTime) / 1000;
    const progress = Math.min(1, elapsed / this.holdDurationSec);
    this.callbacks.onHoldProgress(this.downHit, progress, this.curX, this.curY);
    if (progress >= 1) {
      this.holdCompleted = true;
      this.callbacks.onHoldComplete(this.downHit);
    }
  }
}
