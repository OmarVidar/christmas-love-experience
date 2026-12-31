import * as THREE from 'three';
import { clamp, damp } from '../core/Easing';

export interface CameraShot {
  position: THREE.Vector3;
  lookAt: THREE.Vector3;
  fov: number;
  /** Optional mobile portrait zoom-out multiplier so miniature compositions frame cleanly on tall screens */
  portraitDistanceScale?: number;
}

/**
 * Cinematic Camera Director
 * Handles damped-spring interpolation between handcrafted compositions,
 * intelligent portrait mobile vs. landscape desktop framing, and gentle
 * tactile pointer/touch parallax so the miniature diorama always feels alive.
 */
export class CameraDirector {
  public readonly camera: THREE.PerspectiveCamera;
  private currentPos = new THREE.Vector3(0, 1.4, 24.5);
  private currentLook = new THREE.Vector3(0, 0.55, 20.5);
  private targetPos = new THREE.Vector3(0, 1.4, 24.5);
  private targetLook = new THREE.Vector3(0, 0.55, 20.5);
  private currentFov = 40;
  private targetFov = 40;
  private smoothing = 3.2;

  private parallaxX = 0;
  private parallaxY = 0;
  private targetParallaxX = 0;
  private targetParallaxY = 0;
  private parallaxStrength = 0.14;

  private isPortrait = true;
  private portraitScale = 1.18;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(42, aspect, 0.08, 120);
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
    this.handleResize(aspect);
  }

  public handleResize(aspect: number): void {
    this.camera.aspect = aspect;
    this.isPortrait = aspect < 0.92;
    this.camera.updateProjectionMatrix();
  }

  public setPointerNormalized(nx: number, ny: number): void {
    this.targetParallaxX = clamp(nx, -1, 1);
    this.targetParallaxY = clamp(ny, -1, 1);
  }

  public setParallaxStrength(strength: number): void {
    this.parallaxStrength = strength;
  }

  public setShot(shot: CameraShot, smoothing = 3.0, instant = false): void {
    this.targetPos.copy(shot.position);
    this.targetLook.copy(shot.lookAt);
    this.targetFov = shot.fov;
    this.portraitScale = shot.portraitDistanceScale ?? 1.18;
    this.smoothing = smoothing;

    if (instant) {
      this.currentPos.copy(this.computeAdjustedTargetPos());
      this.currentLook.copy(this.targetLook);
      this.currentFov = this.computeAdjustedFov();
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
      this.camera.position.copy(this.currentPos);
      this.camera.lookAt(this.currentLook);
    }
  }

  private computeAdjustedTargetPos(): THREE.Vector3 {
    if (!this.isPortrait) {
      return this.targetPos.clone();
    }
    // Pull back slightly along the look vector on narrow portrait mobile screens so
    // subjects never clip horizontally and generous top/bottom negative space matches the reference!
    const offset = this.targetPos.clone().sub(this.targetLook).multiplyScalar(this.portraitScale);
    return this.targetLook.clone().add(offset);
  }

  private computeAdjustedFov(): number {
    return this.isPortrait ? Math.min(54, this.targetFov + 4.5) : this.targetFov;
  }

  public update(dt: number, time: number, reducedMotion: boolean): void {
    const safeDt = Math.min(dt, 0.06);
    const adjPos = this.computeAdjustedTargetPos();
    const adjFov = this.computeAdjustedFov();

    const rate = reducedMotion ? this.smoothing * 2.2 : this.smoothing;
    this.currentPos.x = damp(this.currentPos.x, adjPos.x, rate, safeDt);
    this.currentPos.y = damp(this.currentPos.y, adjPos.y, rate, safeDt);
    this.currentPos.z = damp(this.currentPos.z, adjPos.z, rate, safeDt);

    this.currentLook.x = damp(this.currentLook.x, this.targetLook.x, rate * 1.15, safeDt);
    this.currentLook.y = damp(this.currentLook.y, this.targetLook.y, rate * 1.15, safeDt);
    this.currentLook.z = damp(this.currentLook.z, this.targetLook.z, rate * 1.15, safeDt);

    this.currentFov = damp(this.currentFov, adjFov, rate, safeDt);
    if (Math.abs(this.camera.fov - this.currentFov) > 0.01) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    // Subtle breathing handheld micro-drift + responsive pointer parallax
    this.parallaxX = damp(this.parallaxX, this.targetParallaxX, 3.2, safeDt);
    this.parallaxY = damp(this.parallaxY, this.targetParallaxY, 3.2, safeDt);

    const driftX = reducedMotion ? 0 : Math.sin(time * 0.42) * 0.035;
    const driftY = reducedMotion ? 0 : Math.cos(time * 0.36) * 0.022;

    // Compute camera right vector so parallax works regardless of yaw angle
    const forward = this.currentLook.clone().sub(this.currentPos).normalize();
    const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();

    this.camera.position
      .copy(this.currentPos)
      .addScaledVector(right, this.parallaxX * this.parallaxStrength + driftX);
    this.camera.position.y += -this.parallaxY * (this.parallaxStrength * 0.55) + driftY;

    this.camera.lookAt(this.currentLook);
  }
}
