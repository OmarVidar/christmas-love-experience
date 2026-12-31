import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { BONE_ALIASES, CHARACTER_SPECS, type CharacterId } from '../config/characterSpec';
import { AssetLoader } from '../core/AssetLoader';
import { clamp, damp, dampAngle } from '../core/Easing';

export type CharacterPose =
  | 'idle'
  | 'hidingGift'
  | 'extendHand'
  | 'holdingIdle'
  | 'walking'
  | 'gesturing'
  | 'delight'
  | 'offeringBouquet'
  | 'receivingBouquet'
  | 'carryingIdle'
  | 'sitting'
  | 'sittingHeadRest'
  | 'reachingMailbox'
  | 'hugging';

interface BoneEntry {
  bone: THREE.Object3D;
  restQuat: THREE.Quaternion;
  restPos: THREE.Vector3;
}

const _tmpQ = new THREE.Quaternion();
const _tmpE = new THREE.Euler();
const _tmpV1 = new THREE.Vector3();
const _tmpV2 = new THREE.Vector3();
const _tmpV3 = new THREE.Vector3();
const _worldDir = new THREE.Vector3();
const _localDir = new THREE.Vector3();
const _invParentQ = new THREE.Quaternion();
const _upY = new THREE.Vector3(0, 1, 0);

/**
 * Modular skeletal miniature 3D character controller.
 * Loads girlfriend.glb / boyfriend.glb (or any drop-in custom GLB matching
 * characterSpec.ts), maps bones automatically, and drives silky blended poses,
 * breathing, blinking, smiling, look-at, secondary scarf/hair physics, and
 * synchronized world-space hand-holding.
 */
export class CharacterRig {
  public readonly id: CharacterId;
  public readonly root = new THREE.Group();
  public readonly modelContainer = new THREE.Group();

  private bones = new Map<string, BoneEntry>();
  private eyelidL: THREE.Object3D | null = null;
  private eyelidR: THREE.Object3D | null = null;
  private eyelidMeshL: THREE.Object3D | null = null;
  private eyelidMeshR: THREE.Object3D | null = null;
  private smileCrescents: THREE.Object3D | null = null;
  private smileMesh: THREE.Object3D | null = null;

  // Modular sockets for props (gift box, offered bouquet, chest-cradled carried bouquet)
  public readonly rightHandSocket = new THREE.Group();
  public readonly leftHandSocket = new THREE.Group();
  public readonly frontHoldSocket = new THREE.Group();
  public readonly carryBouquetSocket = new THREE.Group();

  public pose: CharacterPose = 'idle';
  public carryingBouquet = false;
  public happySmile = 0; // 0..1 smoothly blends joyful '^ ^' closed eyes
  public targetHappySmile = 0;
  public headLookYaw = 0;
  public headLookPitch = 0;
  public targetHeadYaw = 0;
  public targetHeadPitch = 0;

  private walkPhase = 0;
  private walkSpeed = 0;
  private breathPhase = 0;
  private blinkTimer = 2.2;
  private blinkProgress = 0;
  private isBlinking = false;
  private delightTimer = 0;
  private prevWorldPos = new THREE.Vector3();
  private velocity = new THREE.Vector3();
  private scarfSway = 0;
  private hairSway = 0;

  // Smoothed pose blend weights
  private wWalk = 0;
  private wHideGift = 0;
  private wExtend = 0;
  private wHold = 0;
  private wGesture = 0;
  private wOffer = 0;
  private wCarry = 0;
  private wSit = 0;
  private wHeadRest = 0;
  private wHug = 0;
  private wReach = 0;

  constructor(id: CharacterId, gltf: GLTF | null) {
    this.id = id;
    this.root.name = `Character_${id}`;
    this.root.add(this.modelContainer);
    this.breathPhase = id === 'girlfriend' ? 0 : 1.7;
    this.blinkTimer = id === 'girlfriend' ? 2.4 : 3.6;

    if (gltf) {
      const cloned = AssetLoader.cloneSkinned(gltf.scene);
      this.modelContainer.add(cloned);
      this.bindFromGLTF(cloned);
    } else {
      this.buildFallbackMiniature();
    }

    // Attach prop sockets cleanly to hands or chest
    const handR = this.bones.get('Hand_R')?.bone;
    const handL = this.bones.get('Hand_L')?.bone;
    const chest = this.bones.get('Chest')?.bone;
    const spec = CHARACTER_SPECS[id];

    this.rightHandSocket.position.set(...spec.handGripOffset);
    this.leftHandSocket.position.set(...spec.handGripOffset);
    this.frontHoldSocket.position.set(0, 0.02, 0.24);
    // Dedicated identity-aligned chest socket so Turan cradles the bouquet cleanly & upright in his right arm!
    this.carryBouquetSocket.position.set(-0.155, -0.015, 0.165);

    if (handR) handR.add(this.rightHandSocket);
    else this.modelContainer.add(this.rightHandSocket);

    if (handL) handL.add(this.leftHandSocket);
    else this.modelContainer.add(this.leftHandSocket);

    if (chest) {
      chest.add(this.frontHoldSocket);
      chest.add(this.carryBouquetSocket);
    } else {
      this.modelContainer.add(this.frontHoldSocket);
      this.modelContainer.add(this.carryBouquetSocket);
    }
  }

  private bindFromGLTF(scene: THREE.Object3D): void {
    const byName = new Map<string, THREE.Object3D>();
    scene.traverse((obj) => {
      byName.set(obj.name, obj);
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false; // Prevent skinned bounds culling edge cases
        // Keep porcelain face, skin, and dark eyes softly matte so studio reflections never turn eyes pale/white!
        const mat = mesh.material as THREE.MeshStandardMaterial | undefined;
        if (mat && mat.isMeshStandardMaterial) {
          if (mat.name.includes('FaceMat') || mat.name.includes('Skin') || mat.name.includes('Lash')) {
            mat.envMapIntensity = 0.28;
            mat.roughness = Math.max(mat.roughness, 0.68);
          }
        }
      }
      if (obj.name === 'Expr_Eyelid_L') this.eyelidL = obj;
      if (obj.name === 'Expr_Eyelid_R') this.eyelidR = obj;
      if (obj.name === 'Expr_SmileCrescents') this.smileCrescents = obj;
      if ((obj as THREE.Mesh).isMesh) {
        if (obj.name.includes('Eyelid_L')) this.eyelidMeshL = obj;
        if (obj.name.includes('Eyelid_R')) this.eyelidMeshR = obj;
        if (obj.name.includes('SmileCrescents')) this.smileMesh = obj;
      }
    });

    for (const [canonical, aliases] of Object.entries(BONE_ALIASES)) {
      for (const alias of aliases) {
        const found = byName.get(alias);
        if (found) {
          this.bones.set(canonical, {
            bone: found,
            restQuat: found.quaternion.clone(),
            restPos: found.position.clone(),
          });
          break;
        }
      }
    }

    // Ensure eyelid & happy-smile overlays start cleanly hidden at rest
    if (this.eyelidMeshL) this.eyelidMeshL.visible = false;
    if (this.eyelidMeshR) this.eyelidMeshR.visible = false;
    if (this.smileMesh) this.smileMesh.visible = false;
    if (this.smileCrescents) this.smileCrescents.scale.set(0.001, 0.001, 0.001);
  }

  /**
   * Articulated lightweight placeholder stand-in used ONLY when girlfriend.glb / boyfriend.glb
   * has not yet been provided in public/models/. Exposes the exact same canonical bone map
   * so hand-holding, walking, hugging, sitting, and scarf motion work cleanly out of the box!
   */
  private buildFallbackMiniature(): void {
    const c = CHARACTER_SPECS[this.id].fallbackColors;
    const isGF = this.id === 'girlfriend';
    const scaleH = isGF ? 1.0 : 1.08;

    const coatMat = new THREE.MeshStandardMaterial({ color: c.coat, roughness: 0.82 });
    const scarfMat = new THREE.MeshStandardMaterial({ color: c.scarf, roughness: 0.86 });
    const skinMat = new THREE.MeshStandardMaterial({ color: c.skin, roughness: 0.58 });
    const hairMat = new THREE.MeshStandardMaterial({ color: c.hair, roughness: 0.65 });
    const bootMat = new THREE.MeshStandardMaterial({ color: c.boots, roughness: 0.62 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1a1218, roughness: 0.2 });

    const registerBone = (name: string, parent: THREE.Object3D, x: number, y: number, z: number): THREE.Group => {
      const g = new THREE.Group();
      g.name = name;
      g.position.set(x, y, z);
      parent.add(g);
      this.bones.set(name, { bone: g, restQuat: g.quaternion.clone(), restPos: g.position.clone() });
      return g;
    };

    const root = registerBone('Root', this.modelContainer, 0, 0, 0);
    const hips = registerBone('Hips', root, 0, 0.28 * scaleH, 0);
    const spine = registerBone('Spine', hips, 0, 0.09 * scaleH, 0);
    const chest = registerBone('Chest', spine, 0, 0.14 * scaleH, 0);
    const neck = registerBone('Neck', chest, 0, 0.06 * scaleH, 0);
    const head = registerBone('Head', neck, 0, 0.19 * scaleH, 0);

    // Coat silhouette (A-line for girlfriend, tailored cylinder for boyfriend)
    const coatGeo = isGF
      ? new THREE.CylinderGeometry(0.10, 0.165, 0.36 * scaleH, 18)
      : new THREE.CylinderGeometry(0.115, 0.13, 0.38 * scaleH, 18);
    const coat = new THREE.Mesh(coatGeo, coatMat);
    coat.position.y = 0.06 * scaleH;
    coat.castShadow = true;
    spine.add(coat);

    // Cozy wrapped scarf collar
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.036, 10, 20), scarfMat);
    collar.rotation.x = Math.PI * 0.5;
    collar.position.y = 0.04 * scaleH;
    chest.add(collar);

    // Trailing scarf chain for girlfriend
    if (isGF) {
      const s1 = registerBone('Scarf_1', chest, 0.07, 0.02, -0.05);
      const s2 = registerBone('Scarf_2', s1, 0.02, -0.04, -0.08);
      const s3 = registerBone('Scarf_3', s2, 0.02, -0.04, -0.08);
      const segGeo = new THREE.BoxGeometry(0.055, 0.018, 0.09);
      [s1, s2, s3].forEach((sb) => {
        const m = new THREE.Mesh(segGeo, scarfMat);
        m.position.set(0, -0.02, -0.04);
        sb.add(m);
      });
    }

    // Minimalist anime head & hair silhouette stand-in
    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.168, 22, 18), skinMat);
    headMesh.castShadow = true;
    head.add(headMesh);

    const hairDome = new THREE.Mesh(new THREE.SphereGeometry(0.178, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
    hairDome.position.set(0, 0.012, -0.012);
    head.add(hairDome);

    if (isGF) {
      const backHair = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.19, 0.34, 16, 1, false, Math.PI * 0.6, Math.PI * 0.8), hairMat);
      backHair.position.set(0, -0.14, -0.04);
      head.add(backHair);
    }

    // Expressive eyes + blink/happy placeholders
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), eyeMat);
      eye.scale.set(1, 1.15, 0.5);
      eye.position.set(side * 0.062, -0.015, 0.155);
      head.add(eye);
    }

    // Articulated arms & legs (canonical names match GLB rig!)
    for (const [side, sname] of [
      [-1, 'R'],
      [1, 'L'],
    ] as const) {
      const sh = registerBone(`Shoulder_${sname}`, chest, side * 0.085, 0.01 * scaleH, 0);
      const ua = registerBone(`UpperArm_${sname}`, sh, side * 0.032, -0.01, 0);
      const fa = registerBone(`Forearm_${sname}`, ua, side * 0.018, -0.115 * scaleH, 0);
      const hn = registerBone(`Hand_${sname}`, fa, side * 0.008, -0.105 * scaleH, 0);

      const uMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.032, 0.12 * scaleH, 10), coatMat);
      uMesh.position.y = -0.06 * scaleH;
      ua.add(uMesh);
      const fMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.035, 0.105 * scaleH, 10), coatMat);
      fMesh.position.y = -0.052 * scaleH;
      fa.add(fMesh);
      const hMesh = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), skinMat);
      hMesh.position.y = -0.015;
      hn.add(hMesh);

      const th = registerBone(`Thigh_${sname}`, hips, side * 0.056, -0.02, 0);
      const sn = registerBone(`Shin_${sname}`, th, 0, -0.13 * scaleH, 0);
      const ft = registerBone(`Foot_${sname}`, sn, 0, -0.11 * scaleH, 0);

      const lMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.028, 0.18 * scaleH, 10), bootMat);
      lMesh.position.y = -0.09 * scaleH;
      th.add(lMesh);
      const bMesh = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), bootMat);
      bMesh.scale.set(0.95, 0.72, 1.35);
      bMesh.position.set(0, 0.02, 0.016);
      ft.add(bMesh);
    }
  }

  public triggerDelight(duration = 1.6): void {
    this.delightTimer = duration;
    this.targetHappySmile = 1;
  }

  public setPose(pose: CharacterPose): void {
    this.pose = pose;
  }

  public setWalkSpeed(speed: number): void {
    this.walkSpeed = speed;
  }

  public getHandWorldPosition(side: 'L' | 'R', out = new THREE.Vector3()): THREE.Vector3 {
    const socket = side === 'L' ? this.leftHandSocket : this.rightHandSocket;
    this.root.updateMatrixWorld(true);
    return socket.getWorldPosition(out);
  }

  public getHeadWorldPosition(out = new THREE.Vector3()): THREE.Vector3 {
    const head = this.bones.get('Head')?.bone;
    this.root.updateMatrixWorld(true);
    if (head) return head.getWorldPosition(out);
    return out.copy(this.root.position).add(new THREE.Vector3(0, 0.8, 0));
  }

  private applyBoneRot(name: string, rx: number, ry: number, rz: number): void {
    const entry = this.bones.get(name);
    if (!entry) return;
    _tmpE.set(rx, ry, rz, 'XYZ');
    _tmpQ.setFromEuler(_tmpE);
    entry.bone.quaternion.copy(entry.restQuat).multiply(_tmpQ);
  }

  public update(dt: number, time: number, reducedMotion = false): void {
    const safeDt = Math.min(dt, 0.05);
    this.breathPhase += safeDt * (reducedMotion ? 1.0 : 1.9);

    // Track world velocity for natural secondary scarf/hair physics
    const curPos = this.root.position;
    if (safeDt > 0.0001) {
      this.velocity.subVectors(curPos, this.prevWorldPos).divideScalar(safeDt);
    }
    this.prevWorldPos.copy(curPos);
    const speedMag = Math.hypot(this.velocity.x, this.velocity.z);
    const effectiveWalk = Math.max(this.walkSpeed, clamp(speedMag / 1.15, 0, 1.3));

    if (this.pose === 'walking' && effectiveWalk > 0.04) {
      this.walkPhase += safeDt * (5.6 * clamp(effectiveWalk, 0.45, 1.4));
    } else {
      // Gently return stride to neutral stance
      const targetPhase = Math.round(this.walkPhase / Math.PI) * Math.PI;
      this.walkPhase = damp(this.walkPhase, targetPhase, 7.0, safeDt);
    }

    // Delight decay
    if (this.delightTimer > 0) {
      this.delightTimer -= safeDt;
      if (this.delightTimer <= 0 && this.pose !== 'offeringBouquet' && this.pose !== 'hugging') {
        this.targetHappySmile = 0;
      }
    }

    // Smoothly blend pose weights
    const rate = 6.5;
    this.wWalk = damp(this.wWalk, this.pose === 'walking' ? 1 : 0, rate, safeDt);
    this.wHideGift = damp(this.wHideGift, this.pose === 'hidingGift' ? 1 : 0, rate, safeDt);
    this.wExtend = damp(this.wExtend, this.pose === 'extendHand' ? 1 : 0, rate, safeDt);
    this.wHold = damp(
      this.wHold,
      this.pose === 'holdingIdle' || this.pose === 'walking' ? 1 : 0,
      rate,
      safeDt,
    );
    this.wGesture = damp(this.wGesture, this.pose === 'gesturing' ? 1 : 0, rate, safeDt);
    this.wOffer = damp(
      this.wOffer,
      this.pose === 'offeringBouquet' || this.pose === 'receivingBouquet' ? 1 : 0,
      rate,
      safeDt,
    );
    this.wCarry = damp(
      this.wCarry,
      this.pose === 'carryingIdle' || this.carryingBouquet ? 1 : 0,
      rate,
      safeDt,
    );
    this.wSit = damp(
      this.wSit,
      this.pose === 'sitting' || this.pose === 'sittingHeadRest' ? 1 : 0,
      5.5,
      safeDt,
    );
    this.wHeadRest = damp(this.wHeadRest, this.pose === 'sittingHeadRest' ? 1 : 0, 4.0, safeDt);
    this.wHug = damp(this.wHug, this.pose === 'hugging' ? 1 : 0, 4.5, safeDt);
    this.wReach = damp(this.wReach, this.pose === 'reachingMailbox' ? 1 : 0, rate, safeDt);

    this.happySmile = damp(this.happySmile, this.targetHappySmile, 7.0, safeDt);
    this.headLookYaw = damp(this.headLookYaw, this.targetHeadYaw, 5.2, safeDt);
    this.headLookPitch = damp(this.headLookPitch, this.targetHeadPitch, 5.2, safeDt);

    // Gentle idle breathing + walking vertical bounce
    const breath = Math.sin(this.breathPhase) * (reducedMotion ? 0.005 : 0.014);
    const stepSin = Math.sin(this.walkPhase);
    const stepBounce = Math.abs(Math.sin(this.walkPhase)) * 0.024 * this.wWalk * clamp(effectiveWalk, 0, 1);
    const delightBounce = this.delightTimer > 0 ? Math.abs(Math.sin(time * 8.5)) * 0.032 : 0;

    // Ground/sit root vertical offset (keep hips cleanly ABOVE wooden bench slats so coats never clip!)
    const hipsEntry = this.bones.get('Hips');
    if (hipsEntry) {
      hipsEntry.bone.position.copy(hipsEntry.restPos);
      hipsEntry.bone.position.y += stepBounce + delightBounce + this.wSit * 0.015;
      hipsEntry.bone.position.z += this.wSit * 0.03;
    }

    // Spine & chest breathing + sitting lean + affectionate sway
    const idleSway = Math.sin(time * 0.9 + this.breathPhase * 0.3) * (reducedMotion ? 0.008 : 0.026);
    this.applyBoneRot('Hips', this.wSit * -0.05, stepSin * 0.05 * this.wWalk, idleSway * 0.35);
    this.applyBoneRot(
      'Spine',
      breath * 1.4 + this.wWalk * 0.06 + this.wHug * 0.14 - this.wSit * 0.06,
      0,
      this.wHeadRest * (this.id === 'girlfriend' ? -0.15 : 0.04),
    );
    this.applyBoneRot(
      'Chest',
      breath * 1.2 + this.wOffer * 0.08 + this.wHug * 0.12,
      this.wHideGift * 0.14,
      this.wHeadRest * (this.id === 'girlfriend' ? -0.12 : 0.03),
    );

    // Head: expressive look-at + idle life + resting head gently on boyfriend's shoulder!
    const headRoll =
      this.wHeadRest * (this.id === 'girlfriend' ? -0.24 : 0.07) +
      Math.sin(time * 1.25 + (this.id === 'girlfriend' ? 0 : 2)) * (reducedMotion ? 0.01 : 0.032) +
      (this.delightTimer > 0 ? Math.sin(time * 7) * 0.07 : 0);
    const headPitch =
      this.headLookPitch +
      breath * 1.1 +
      this.wHeadRest * (this.id === 'girlfriend' ? 0.10 : 0.04) +
      this.wOffer * -0.05;
    this.applyBoneRot('Head', headPitch, this.headLookYaw, headRoll);

    // Legs: smooth synchronized walking stride or cozy seated pose (knees bend cleanly over bench front edge!)
    const legSwing = stepSin * 0.44 * this.wWalk * clamp(effectiveWalk, 0, 1.1);
    const kneeL = Math.max(0, -stepSin) * 0.36 * this.wWalk + this.wSit * 1.32;
    const kneeR = Math.max(0, stepSin) * 0.36 * this.wWalk + this.wSit * 1.32;
    this.applyBoneRot('Thigh_L', -legSwing - this.wSit * 1.36, 0, 0.03);
    this.applyBoneRot('Thigh_R', legSwing - this.wSit * 1.36, 0, -0.03);
    this.applyBoneRot('Shin_L', kneeL, 0, 0);
    this.applyBoneRot('Shin_R', kneeR, 0, 0);
    this.applyBoneRot('Foot_L', this.wSit * 0.12, 0, 0);
    this.applyBoneRot('Foot_R', this.wSit * 0.12, 0, 0);

    // Arms: exact glTF bone-axis verified rotations (rx < 0 = FORWARD, rx > 0 = BACK; UpperArm_L rz > 0 = INWARD, UpperArm_R rz < 0 = INWARD!)
    const isGF = this.id === 'girlfriend';
    const freeArmSwing = stepSin * 0.34 * this.wWalk * clamp(effectiveWalk, 0, 1.1);

    // Base relaxed arm pose softly curving forward at sides
    let uaLx = -0.04;
    let uaLz = 0.08;
    let faLx = -0.10;
    let uaRx = -0.04;
    let uaRz = -0.08;
    let faRx = -0.10;

    // 1. Girlfriend hiding gift behind back (Panel 1!)
    if (this.wHideGift > 0.001 && isGF) {
      uaLx += this.wHideGift * 0.54;
      uaLz += this.wHideGift * 0.28;
      faLx += this.wHideGift * -0.58;
      uaRx += this.wHideGift * 0.54;
      uaRz += this.wHideGift * -0.28;
      faRx += this.wHideGift * -0.58;
    }

    // 2. Girlfriend extending her hand gently forward toward viewer (Chapter 1 & Chapter 8!)
    if (this.wExtend > 0.001 && isGF) {
      uaRx += this.wExtend * -0.90;
      uaRz += this.wExtend * -0.12;
      faRx += this.wExtend * -0.28;
      uaLx += this.wExtend * 0.22;
      faLx += this.wExtend * -0.26;
    }

    // 3. Hand-holding stance (GF right hand + BF left hand gently forward & inward; exact clasp finalized by solveHandHolding!)
    if (this.wHold > 0.001) {
      if (isGF) {
        uaRx += this.wHold * -0.34;
        uaRz += this.wHold * -0.18;
        faRx += this.wHold * -0.20;
        // Free left arm swings softly when walking
        uaLx += freeArmSwing;
      } else {
        uaLx += this.wHold * -0.34;
        uaLz += this.wHold * 0.18;
        faLx += this.wHold * -0.20;
        // Free right arm swings (or cradles bouquet if carrying!)
        uaRx += -freeArmSwing * (1 - this.wCarry);
      }
    }

    // 4. Girlfriend gesturing gracefully forward toward ornament / rosebud / mailbox
    if (this.wGesture > 0.001 && isGF) {
      const wave = Math.sin(time * 2.8) * 0.06;
      uaRx += this.wGesture * -(0.80 + wave);
      uaRz += this.wGesture * 0.14;
      faRx += this.wGesture * -0.32;
    }

    // 5. Offering / receiving bouquet with both arms cupped warmly forward (exact Panel 5!)
    if (this.wOffer > 0.001) {
      uaLx += this.wOffer * -0.78;
      uaLz += this.wOffer * 0.26;
      faLx += this.wOffer * -0.46;
      uaRx += this.wOffer * -0.78;
      uaRz += this.wOffer * -0.26;
      faRx += this.wOffer * -0.46;
    }

    // 6. Boyfriend cradling bouquet snugly against his right chest/arm while walking, standing, or sitting!
    if (this.wCarry > 0.001 && !isGF) {
      const sitBlend = this.wSit;
      const targetUaRx = -0.64 * (1 - sitBlend) + -0.48 * sitBlend;
      const targetUaRz = -0.26 * (1 - sitBlend) + -0.22 * sitBlend;
      const targetFaRx = -0.74 * (1 - sitBlend) + -0.58 * sitBlend;
      uaRx = targetUaRx * this.wCarry + uaRx * (1 - this.wCarry);
      uaRz = targetUaRz * this.wCarry + uaRz * (1 - this.wCarry);
      faRx = targetFaRx * this.wCarry + faRx * (1 - this.wCarry);
    }

    // 7. Cozy seated hands resting softly inward on their laps (zero airplane arms!)
    if (this.wSit > 0.001) {
      uaLx += this.wSit * -0.42;
      uaLz += this.wSit * 0.18;
      faLx += this.wSit * -0.52;
      if (isGF || this.wCarry < 0.5) {
        uaRx += this.wSit * -0.42;
        uaRz += this.wSit * -0.18;
        faRx += this.wSit * -0.52;
      }
    }

    // 8. Reaching warmly forward into the mailbox
    if (this.wReach > 0.001 && isGF) {
      uaRx += this.wReach * -1.02;
      faRx += this.wReach * -0.18;
    }

    // 9. Warm tender embrace (Chapter 11 Finale!)
    if (this.wHug > 0.001) {
      uaLx += this.wHug * -0.88;
      uaLz += this.wHug * 0.42;
      faLx += this.wHug * -0.62;
      uaRx += this.wHug * -0.88;
      uaRz += this.wHug * -0.42;
      faRx += this.wHug * -0.62;
    }

    // Joyful little bounce / clap gesture on flower bloom delight
    if (this.delightTimer > 0 && isGF && this.wHold < 0.5 && this.wSit < 0.5) {
      const clap = Math.sin(time * 9.0) * 0.12;
      uaLx += -0.44;
      uaRx += -0.44;
      faLx += -0.52 + clap;
      faRx += -0.52 - clap;
    }

    this.applyBoneRot('UpperArm_L', uaLx, 0, uaLz);
    this.applyBoneRot('Forearm_L', faLx, 0, 0);
    this.applyBoneRot('UpperArm_R', uaRx, 0, uaRz);
    this.applyBoneRot('Forearm_R', faRx, 0, 0);

    // Secondary physics: flowing burgundy scarf & wavy dark hair react smoothly to walking & breeze!
    if (isGF) {
      const windTarget = (reducedMotion ? 0.08 : 0.22) + clamp(effectiveWalk, 0, 1.3) * 0.68;
      this.scarfSway = damp(this.scarfSway, windTarget, 4.2, safeDt);
      this.hairSway = damp(this.hairSway, clamp(effectiveWalk, 0, 1.2) * 0.24, 5.0, safeDt);

      const flutter1 = Math.sin(time * (3.2 + effectiveWalk * 3.5)) * (0.08 + this.scarfSway * 0.16);
      const flutter2 = Math.sin(time * (3.2 + effectiveWalk * 3.5) - 1.1) * (0.10 + this.scarfSway * 0.22);
      const flutter3 = Math.sin(time * (3.2 + effectiveWalk * 3.5) - 2.2) * (0.12 + this.scarfSway * 0.26);

      // Lift & stream scarf backward gently when walking (iconic Panel 2 movement!)
      this.applyBoneRot('Scarf_1', -this.scarfSway * 0.42 + flutter1 * 0.5, flutter1, this.scarfSway * 0.25);
      this.applyBoneRot('Scarf_2', -this.scarfSway * 0.28 + flutter2 * 0.6, flutter2, flutter1 * 0.4);
      this.applyBoneRot('Scarf_3', -this.scarfSway * 0.18 + flutter3 * 0.8, flutter3, flutter2 * 0.5);

      const hWave = Math.sin(time * 2.4 + this.walkPhase * 0.5) * (0.03 + this.hairSway * 0.12);
      this.applyBoneRot('HairBack_L', this.hairSway * 0.22, hWave, 0.04 + hWave);
      this.applyBoneRot('HairBack_C', this.hairSway * 0.28 + Math.abs(hWave) * 0.3, 0, hWave * 0.6);
      this.applyBoneRot('HairBack_R', this.hairSway * 0.22, -hWave, -0.04 - hWave);
    }

    // Natural randomized blinking & joyful '^ ^' closed-eye smile
    this.updateEyes(safeDt);
  }

  private updateEyes(dt: number): void {
    this.blinkTimer -= dt;
    if (!this.isBlinking && this.blinkTimer <= 0) {
      this.isBlinking = true;
      this.blinkProgress = 0;
    }
    let blinkAmt = 0;
    if (this.isBlinking) {
      this.blinkProgress += dt * 7.5;
      if (this.blinkProgress >= Math.PI) {
        this.isBlinking = false;
        this.blinkTimer = 2.6 + Math.random() * 3.4;
        blinkAmt = 0;
      } else {
        blinkAmt = Math.sin(this.blinkProgress);
      }
    }

    // Cleanly blend thin matched-skin eyelids during quick blinks or joyful '^ ^' closed-eye smiles!
    const cover = Math.max(blinkAmt, this.happySmile);
    const lidScaleY = Math.max(0.001, cover * 1.02);
    const showLids = cover > 0.18;
    if (this.eyelidL) this.eyelidL.scale.set(1, lidScaleY, 1);
    if (this.eyelidR) this.eyelidR.scale.set(1, lidScaleY, 1);
    if (this.eyelidMeshL) this.eyelidMeshL.visible = showLids;
    if (this.eyelidMeshR) this.eyelidMeshR.visible = showLids;

    const s = clamp(this.happySmile, 0, 1);
    const showSmile = s > 0.18;
    if (this.smileCrescents) this.smileCrescents.scale.set(s || 0.001, s || 0.001, s || 0.001);
    if (this.smileMesh) this.smileMesh.visible = showSmile;
  }

  /**
   * Aims an upper-arm bone in world space so the character's hand converges smoothly
   * onto a shared target point (used by CoupleController for crisp hand-holding!).
   */
  public aimArmToward(side: 'L' | 'R', targetWorld: THREE.Vector3, weight: number): void {
    if (weight <= 0.001) return;
    const uaEntry = this.bones.get(side === 'L' ? 'UpperArm_L' : 'UpperArm_R');
    const handEntry = this.bones.get(side === 'L' ? 'Hand_L' : 'Hand_R');
    if (!uaEntry || !handEntry) return;

    this.root.updateMatrixWorld(true);
    uaEntry.bone.getWorldPosition(_tmpV1);
    handEntry.bone.getWorldPosition(_tmpV2);

    _worldDir.subVectors(targetWorld, _tmpV1);
    const currentVec = _tmpV3.subVectors(_tmpV2, _tmpV1);
    if (_worldDir.lengthSq() < 1e-6 || currentVec.lengthSq() < 1e-6) return;

    _worldDir.normalize();
    currentVec.normalize();

    // Rotate upper arm from current hand direction toward target clasp point in parent space
    const parent = uaEntry.bone.parent;
    if (!parent) return;
    parent.getWorldQuaternion(_invParentQ).invert();

    const curLocal = currentVec.clone().applyQuaternion(_invParentQ).normalize();
    const tgtLocal = _localDir.copy(_worldDir).applyQuaternion(_invParentQ).normalize();

    const deltaQ = new THREE.Quaternion().setFromUnitVectors(curLocal, tgtLocal);
    const targetQ = deltaQ.multiply(uaEntry.bone.quaternion);
    uaEntry.bone.quaternion.slerp(targetQ, clamp(weight, 0, 1));
    uaEntry.bone.updateMatrixWorld(true);
  }
}

/**
 * Coordinates both miniature characters together:
 * synchronized walking, live hand-holding alignment with zero floating/clipping,
 * looking toward each other, sitting together, and hugging!
 */
export class CoupleController {
  public readonly girlfriend: CharacterRig;
  public readonly boyfriend: CharacterRig;
  public readonly claspWorldPos = new THREE.Vector3();

  public handsConnected = false;
  public handHoldWeight = 0;
  public boyfriendVisible = false;
  public boyfriendAlpha = 0;

  // Continuous smooth destination targets so chapter transitions glide 100% cleanly without freezing halfway!
  private hasMoveTarget = false;
  private targetGfPos = new THREE.Vector3();
  private targetBfPos = new THREE.Vector3();
  private targetGfYaw = 0;
  private targetBfYaw = 0;
  private moveSpeed = 5.5;

  private glanceTimer = 4.5;
  private glanceActive = 0;

  constructor(girlfriendGltf: GLTF | null, boyfriendGltf: GLTF | null) {
    this.girlfriend = new CharacterRig('girlfriend', girlfriendGltf);
    this.boyfriend = new CharacterRig('boyfriend', boyfriendGltf);
    this.boyfriend.root.visible = false;
  }

  public attachBoyfriendModel(boyfriendGltf: GLTF | null): void {
    if (!boyfriendGltf) return;
    // Only hot-swap if boyfriend was still on fallback before secondary assets arrived
    if (this.boyfriend.modelContainer.children.length <= 3) {
      const prevPos = this.boyfriend.root.position.clone();
      const prevRot = this.boyfriend.root.rotation.clone();
      const prevVis = this.boyfriend.root.visible;
      const replacement = new CharacterRig('boyfriend', boyfriendGltf);
      // Copy upgraded children & rig cleanly into existing container via parent swap
      const parent = this.boyfriend.root.parent;
      if (parent) {
        parent.remove(this.boyfriend.root);
        replacement.root.position.copy(prevPos);
        replacement.root.rotation.copy(prevRot);
        replacement.root.visible = prevVis;
        parent.add(replacement.root);
        (this as { boyfriend: CharacterRig }).boyfriend = replacement;
      }
    }
  }

  public setBoyfriendVisible(visible: boolean): void {
    this.boyfriendVisible = visible;
    if (visible) this.boyfriend.root.visible = true;
  }

  public setTransform(
    gfPos: THREE.Vector3,
    bfPos: THREE.Vector3,
    gfYaw: number,
    bfYaw: number,
    instant = false,
    dt = 0.016,
  ): void {
    this.hasMoveTarget = false;
    if (instant) {
      this.girlfriend.root.position.copy(gfPos);
      this.boyfriend.root.position.copy(bfPos);
      this.girlfriend.root.rotation.y = gfYaw;
      this.boyfriend.root.rotation.y = bfYaw;
    } else {
      this.girlfriend.root.position.lerp(gfPos, 1 - Math.exp(-8 * dt));
      this.boyfriend.root.position.lerp(bfPos, 1 - Math.exp(-8 * dt));
      this.girlfriend.root.rotation.y = dampAngle(this.girlfriend.root.rotation.y, gfYaw, 7.5, dt);
      this.boyfriend.root.rotation.y = dampAngle(this.boyfriend.root.rotation.y, bfYaw, 7.5, dt);
    }
  }

  /** Smoothly glides both characters every frame until they reach their exact chapter formation. */
  public setTargetFormation(
    gfPos: THREE.Vector3,
    bfPos: THREE.Vector3,
    gfYaw: number,
    bfYaw: number,
    speed = 5.2,
  ): void {
    this.targetGfPos.copy(gfPos);
    this.targetBfPos.copy(bfPos);
    this.targetGfYaw = gfYaw;
    this.targetBfYaw = bfYaw;
    this.moveSpeed = speed;
    this.hasMoveTarget = true;
  }

  public clearTargetFormation(): void {
    this.hasMoveTarget = false;
  }

  public update(dt: number, time: number, reducedMotion: boolean): void {
    const safeDt = Math.min(dt, 0.05);

    if (this.hasMoveTarget) {
      const alpha = 1 - Math.exp(-this.moveSpeed * safeDt);
      this.girlfriend.root.position.lerp(this.targetGfPos, alpha);
      this.boyfriend.root.position.lerp(this.targetBfPos, alpha);
      this.girlfriend.root.rotation.y = dampAngle(this.girlfriend.root.rotation.y, this.targetGfYaw, this.moveSpeed * 1.25, safeDt);
      this.boyfriend.root.rotation.y = dampAngle(this.boyfriend.root.rotation.y, this.targetBfYaw, this.moveSpeed * 1.25, safeDt);
    }

    // Smooth materialize scale-in for boyfriend in Chapter 1
    const targetBfScale = this.boyfriendVisible ? 1 : 0.001;
    this.boyfriendAlpha = damp(this.boyfriendAlpha, this.boyfriendVisible ? 1 : 0, 4.5, safeDt);
    if (this.boyfriendAlpha < 0.01 && !this.boyfriendVisible) {
      this.boyfriend.root.visible = false;
    } else {
      this.boyfriend.root.visible = true;
      const s = 0.85 + 0.15 * this.boyfriendAlpha;
      this.boyfriend.root.scale.setScalar(this.boyfriendVisible ? s : targetBfScale);
    }

    // Occasional affectionate glances toward each other while walking hand-in-hand!
    if (this.handsConnected && this.girlfriend.pose === 'walking') {
      this.glanceTimer -= safeDt;
      if (this.glanceTimer <= 0) {
        this.glanceActive = 2.1;
        this.glanceTimer = 5.0 + Math.random() * 3.5;
      }
      if (this.glanceActive > 0) {
        this.glanceActive -= safeDt;
        this.girlfriend.targetHeadYaw = -0.46; // Turn warmly right toward boyfriend
        this.boyfriend.targetHeadYaw = 0.32;   // Boyfriend glances back tenderly
      } else {
        this.girlfriend.targetHeadYaw = 0;
        this.boyfriend.targetHeadYaw = 0;
      }
    }

    this.girlfriend.update(safeDt, time, reducedMotion);
    this.boyfriend.update(safeDt, time, reducedMotion);

    // Live world-space hand-holding synchronization!
    this.handHoldWeight = damp(this.handHoldWeight, this.handsConnected ? 1 : 0, 6.5, safeDt);
    if (this.handHoldWeight > 0.02 && this.boyfriend.root.visible) {
      const gfHand = this.girlfriend.getHandWorldPosition('R', _tmpV1.clone());
      const bfHand = this.boyfriend.getHandWorldPosition('L', _tmpV2.clone());

      // Exact clasp point: midpoint of their palms with gentle natural swing while walking
      this.claspWorldPos.addVectors(gfHand, bfHand).multiplyScalar(0.5);
      // Keep clasp height natural around waist height (~0.33m)
      this.claspWorldPos.y = Math.max(0.28, Math.min(0.42, this.claspWorldPos.y));

      // Solve both inner arms symmetrically onto the exact clasp point so hands genuinely touch!
      this.girlfriend.aimArmToward('R', this.claspWorldPos, this.handHoldWeight * 0.92);
      this.boyfriend.aimArmToward('L', this.claspWorldPos, this.handHoldWeight * 0.92);
    }
  }
}

export { _upY };
