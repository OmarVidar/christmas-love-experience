import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { AssetLoader } from '../core/AssetLoader';
import { clamp, damp, easeInOutCubic, easeOutBack, easeOutCubic } from '../core/Easing';
import type { EnvironmentEffects } from './EnvironmentEffects';
import { BloomingRose, ROSE_PALETTES, type RosePalette } from './InteractiveFlowers';
import { createMidnightPlumBackdrop } from './StudioEnvironment';
import type { WorldLayout } from './WorldLayout';

interface LanternInstance {
  id: string;
  root: THREE.Object3D;
  glassMat: THREE.MeshStandardMaterial | null;
  haloSprite: THREE.Sprite;
  snowPool: THREE.Mesh;
  snowPoolMat: THREE.MeshBasicMaterial;
  hitTarget: THREE.Mesh;
  lightPos: THREE.Vector3;
  triggerT: number;
  lit: boolean;
  intensity: number;
  warmBoost: number; // Extra rose-gold warmth when tapped at pond!
  flickerPhase: number;
}

interface PondRipple {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  active: boolean;
}

/**
 * Persistent Handcrafted Miniature Winter World
 * Every chapter's destination lives simultaneously in one spatially continuous
 * snowy landscape so camera glides feel seamless and Chapter 11 reveals the
 * complete journey with every lantern, bloom, tree light, and footprint intact!
 */
export class WinterWorld {
  public readonly group = new THREE.Group();
  private readonly layout: WorldLayout;

  // Lighting rig (mobile-optimized: directional moonlight + hemisphere + 4 dynamic pooled warm point lights)
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly moonLight: THREE.DirectionalLight;
  public readonly coupleWarmLight: THREE.PointLight;
  public readonly coupleRimLight: THREE.PointLight;
  public readonly featureLightA: THREE.PointLight;
  public readonly featureLightB: THREE.PointLight;
  public readonly skyBackdrop: THREE.Mesh;

  // Persistent stamped footprints in snow
  private footprintMesh: THREE.InstancedMesh;
  private footprintCount = 0;
  private readonly maxFootprints = 260;
  private dummyObj = new THREE.Object3D();

  // Animated path guide footprints ahead of couple
  private guideMarkers: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; offsetT: number }> = [];
  public guideVisible = false;

  // Lanterns along the journey
  public readonly lanterns: LanternInstance[] = [];

  // Chapter 3 Christmas Tree & Interactive Ornament
  public readonly treeGroup = new THREE.Group();
  public readonly ornamentGroup = new THREE.Group();
  public readonly ornamentHitTarget: THREE.Mesh;
  private treeBulbs: Array<{ mat: THREE.MeshStandardMaterial; heightT: number }> = [];
  private treeStarMat!: THREE.MeshStandardMaterial;
  private treeStarGlow!: THREE.Sprite;
  private treeLightProgress = 0;
  private treeLit = false;
  private ornamentFlying = false;
  private ornamentFlyT = 0;
  private ornamentStart = new THREE.Vector3();
  private ornamentEnd = new THREE.Vector3();

  // Chapter 4 Secret Rose Garden Archway
  public readonly archGroup = new THREE.Group();
  public readonly archBudRose: BloomingRose;
  private archRoses: Array<{ rose: BloomingRose; delay: number }> = [];
  private archVineMeshes: THREE.Mesh[] = [];
  private archVeilMat!: THREE.MeshBasicMaterial;
  private archVeilMesh!: THREE.Mesh;
  private archBloomProgress = 0;
  private archBlooming = false;

  // Chapter 5 Interactive Hero Garden Roses
  public readonly gardenRoses: BloomingRose[] = [];

  // Chapter 7 Frozen Pond & Cozy Bench
  public readonly pondHitTarget: THREE.Mesh;
  public readonly benchHitSecret: THREE.Mesh;
  public readonly pondBenchFlowers: BloomingRose[] = [];
  private pondRipples: PondRipple[] = [];
  private benchSecretHeartMat: THREE.MeshStandardMaterial | null = null;
  private benchSecretFound = false;

  // Chapter 8 Footstep-Blooming Roses along final walk
  private pathBlossoms: Array<{ rose: BloomingRose; triggerT: number }> = [];

  // Chapter 8-9 Romantic Burgundy Mailbox
  public readonly mailboxGroup = new THREE.Group();
  public readonly mailboxHitTarget: THREE.Mesh;
  private mailboxDoorPivot: THREE.Object3D | null = null;
  private mailboxInnerGlow!: THREE.Sprite;
  private mailboxMiniEnvelope!: THREE.Mesh;
  private mailboxHeartMat: THREE.MeshStandardMaterial | null = null;
  private mailboxOpenProgress = 0;
  private mailboxOpening = false;
  private mailboxEnvelopeTaken = false;

  // Chapter 11 Starlight Constellation Heart
  public readonly constellationHitTarget: THREE.Mesh;
  private constellationPoints!: THREE.Points;
  private constellationPositions!: Float32Array;
  private constellationScatter!: Float32Array;
  private constellationHeart!: Float32Array;
  private constellationProgress = 0;
  public constellationActive = false;

  // Interactive path walking plane
  public readonly pathHitMesh: THREE.Mesh;

  // World atmosphere warmth (0 = cool midnight opening -> 1 = warm golden-rose finale!)
  public targetWarmth = 0;
  private currentWarmth = 0;
  public worldBrightness = 0.04; // Starts almost dark in Chapter 1, wakes smoothly!
  public targetBrightness = 0.04;

  // Shared soft glow texture
  private glowTex: THREE.CanvasTexture;
  private ringTex: THREE.CanvasTexture;

  constructor(
    layout: WorldLayout,
    propsGltf: GLTF | null,
    roseGltf: GLTF | null,
    shadowsEnabled: boolean,
  ) {
    this.layout = layout;
    this.glowTex = this.createRadialGlowTexture();
    this.ringTex = this.createIceRippleTexture();

    // 0. Velvety radial midnight-plum atmospheric backdrop dome
    this.skyBackdrop = createMidnightPlumBackdrop();
    this.group.add(this.skyBackdrop);

    // 1. Soft Cinematic Studio Lighting matching deep midnight-plum & warm amber lanterns
    this.hemiLight = new THREE.HemisphereLight(0xa38bc4, 0x2c1d34, 0.92);
    this.group.add(this.hemiLight);

    this.moonLight = new THREE.DirectionalLight(0xffe7d2, 1.15);
    this.moonLight.position.set(-7, 15, 14);
    this.moonLight.castShadow = shadowsEnabled;
    if (shadowsEnabled) {
      this.moonLight.shadow.mapSize.set(1024, 1024);
      this.moonLight.shadow.camera.near = 2;
      this.moonLight.shadow.camera.far = 55;
      this.moonLight.shadow.camera.left = -16;
      this.moonLight.shadow.camera.right = 16;
      this.moonLight.shadow.camera.top = 24;
      this.moonLight.shadow.camera.bottom = -24;
      this.moonLight.shadow.bias = -0.0005;
    }
    this.group.add(this.moonLight);

    // Warm golden key + rose-peach studio rim light gliding gently with the couple!
    this.coupleWarmLight = new THREE.PointLight(0xffd7ab, 0.0, 10.5, 1.45);
    this.coupleWarmLight.position.set(-0.8, 1.75, 22.0);
    this.group.add(this.coupleWarmLight);

    this.coupleRimLight = new THREE.PointLight(0xffaa8c, 0.0, 8.5, 1.4);
    this.coupleRimLight.position.set(1.1, 1.9, 18.8);
    this.group.add(this.coupleRimLight);

    this.featureLightA = new THREE.PointLight(0xffbd75, 0.0, 11.0, 1.5);
    this.featureLightA.position.set(1.5, 1.6, 19.8);
    this.group.add(this.featureLightA);

    this.featureLightB = new THREE.PointLight(0xffa796, 0.0, 11.0, 1.5);
    this.featureLightB.position.set(-1.5, 1.6, 19.0);
    this.group.add(this.featureLightB);

    // 2. Sculpted Winter Terrain & Elevated Winding Snowy Path
    this.buildTerrainAndPath();

    // 3. Invisible path tap surface for intuitive walking movement
    this.pathHitMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(36, 56),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    this.pathHitMesh.rotation.x = -Math.PI * 0.5;
    this.pathHitMesh.position.set(0, 0.02, 0);
    this.pathHitMesh.userData = { interactableId: 'world:path' };
    this.group.add(this.pathHitMesh);

    // 4. Persistent snow footprints instanced mesh
    const fpGeo = new THREE.CircleGeometry(0.058, 12);
    fpGeo.rotateX(-Math.PI * 0.5);
    fpGeo.scale(0.85, 1, 1.38);
    const fpMat = new THREE.MeshStandardMaterial({
      color: 0x7d7290,
      roughness: 0.96,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    this.footprintMesh = new THREE.InstancedMesh(fpGeo, fpMat, this.maxFootprints);
    this.footprintMesh.count = 0;
    this.footprintMesh.frustumCulled = false;
    this.group.add(this.footprintMesh);

    // 5. Animated glowing guide footprints on path
    const guideGeo = new THREE.CircleGeometry(0.068, 12);
    guideGeo.rotateX(-Math.PI * 0.5);
    guideGeo.scale(0.85, 1, 1.45);
    for (let i = 0; i < 6; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffdfb8,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const m = new THREE.Mesh(guideGeo, mat);
      m.visible = false;
      this.group.add(m);
      this.guideMarkers.push({ mesh: m, mat, offsetT: 0.018 + i * 0.019 });
    }

    // 6. Miniature Lanterns along the journey
    this.buildLanterns(propsGltf);

    // 7. Snow-dusted miniature background evergreens framing the horizon softly
    this.buildEvergreens();

    // 8. Chapter 3 Miniature Christmas Tree + Floating Glowing Ornament
    this.ornamentHitTarget = this.buildChristmasTree();

    // 9. Chapter 4 Wrought-Iron Secret Rose Archway + Dormant Bud + Climbing Vines
    this.archBudRose = this.buildRoseArchway(propsGltf, roseGltf);

    // 10. Chapter 5 Secret Rose Garden (4 Hero Articulated Roses)
    this.buildSecretGarden(roseGltf);

    // 11. Chapter 7 Frozen Miniature Pond + Cozy Wooden Bench + Hidden Heart
    const pondAndBench = this.buildPondAndBench(propsGltf, roseGltf);
    this.pondHitTarget = pondAndBench.pondHit;
    this.benchHitSecret = pondAndBench.secretHit;

    // 12. Chapter 8 Footstep-Blooming Path Roses
    this.buildFinalPathBlossoms(roseGltf);

    // 13. Chapter 8-9 Romantic Burgundy Mailbox
    this.mailboxHitTarget = this.buildMailbox(propsGltf);

    // 14. Chapter 11 High-Altitude Starlight Heart Constellation
    this.constellationHitTarget = this.buildStarlightConstellation();
  }

  private createRadialGlowTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, 'rgba(255,232,188,0.95)');
    g.addColorStop(0.35, 'rgba(255,198,132,0.44)');
    g.addColorStop(0.7, 'rgba(230,145,115,0.12)');
    g.addColorStop(1, 'rgba(200,115,105,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }

  private createIceRippleTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(64, 64, 30, 64, 64, 62);
    g.addColorStop(0, 'rgba(255,244,232,0)');
    g.addColorStop(0.72, 'rgba(255,234,210,0.72)');
    g.addColorStop(0.88, 'rgba(244,212,235,0.85)');
    g.addColorStop(1, 'rgba(244,212,235,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }

  private createSnowSparkleTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#ddd6e8';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 650; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const r = 0.6 + Math.random() * 1.4;
      ctx.fillStyle = Math.random() > 0.35 ? 'rgba(255,250,248,0.45)' : 'rgba(186,174,204,0.28)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(14, 18);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private buildTerrainAndPath(): void {
    const snowTex = this.createSnowSparkleTexture();

    // Soft sculpted snow ground plane receding gently into deep midnight-plum fog
    const groundGeo = new THREE.PlaneGeometry(76, 92, 64, 72);
    groundGeo.rotateX(-Math.PI * 0.5);
    const pos = groundGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      // Sample closest rough distance to path to keep path & clearings smoothly flat while gently rolling outer drifts!
      const wave =
        Math.sin(x * 0.22 + z * 0.14) * 0.22 +
        Math.cos(x * 0.14 - z * 0.20) * 0.18;
      // Keep central corridor and pond flat
      const distCenter = Math.max(0, Math.abs(x) - 5.2);
      const driftHeight = clamp(distCenter / 8.0, 0, 1) * (0.45 + Math.abs(wave) * 1.6);
      pos.setY(i, driftHeight - 0.04);
    }
    groundGeo.computeVertexNormals();

    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x22172b, // Blends seamlessly into midnight-plum atmosphere so luminous snow pads & path glow like Panel 1 & 2!
      map: snowTex,
      roughness: 0.94,
      metalness: 0.0,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.receiveShadow = true;
    this.group.add(ground);

    // Sculpted luminous winding snow ribbon path (exact Panel 2 iconic silhouette!)
    const pathSamples = 110;
    const pathVerts: number[] = [];
    const pathUvs: number[] = [];
    const pathIndices: number[] = [];
    const halfWidth = 1.05;
    const crossSegs = 8;

    for (let i = 0; i <= pathSamples; i++) {
      const t = i / pathSamples;
      const pt = this.layout.getPointAt(t);
      const tan = this.layout.getTangentAt(t);
      const right = new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 1, 0)).normalize();
      // Gently widen into plush circular snow clearings at Start, Garden, Pond, and Finale!
      let widen = 1.0;
      if (t < 0.08) widen = 1.0 + (1 - t / 0.08) * 1.15;
      if (Math.abs(t - this.layout.T_GARDEN) < 0.09) {
        widen = Math.max(widen, 1.0 + Math.cos(((t - this.layout.T_GARDEN) / 0.09) * Math.PI * 0.5) * 1.85);
      }
      if (Math.abs(t - this.layout.T_POND) < 0.08) {
        widen = Math.max(widen, 1.0 + Math.cos(((t - this.layout.T_POND) / 0.08) * Math.PI * 0.5) * 1.25);
      }
      if (t > 0.91) widen = Math.max(widen, 1.0 + ((t - 0.91) / 0.09) * 1.45);

      for (let j = 0; j <= crossSegs; j++) {
        const u = (j / crossSegs) * 2 - 1; // -1..+1 across path
        const edgeRound = Math.cos(u * Math.PI * 0.5);
        const y = edgeRound * 0.068 - 0.032; // Plush rounded pillow snow edge!
        const w = halfWidth * widen;
        pathVerts.push(pt.x + right.x * u * w, y, pt.z + right.z * u * w);
        pathUvs.push(j / crossSegs, t * 22);
      }
    }

    const rowLen = crossSegs + 1;
    for (let i = 0; i < pathSamples; i++) {
      for (let j = 0; j < crossSegs; j++) {
        const a = i * rowLen + j;
        const b = a + 1;
        const c = (i + 1) * rowLen + j;
        const d = c + 1;
        pathIndices.push(a, c, b, b, c, d);
      }
    }

    const pathGeo = new THREE.BufferGeometry();
    pathGeo.setAttribute('position', new THREE.Float32BufferAttribute(pathVerts, 3));
    pathGeo.setAttribute('uv', new THREE.Float32BufferAttribute(pathUvs, 2));
    pathGeo.setIndex(pathIndices);
    pathGeo.computeVertexNormals();

    const pathMat = new THREE.MeshStandardMaterial({
      color: 0xe6dff0, // Soft moonlight lavender-ivory snow catching warm amber lantern pools!
      map: snowTex,
      roughness: 0.84,
      metalness: 0.04,
    });
    const pathMesh = new THREE.Mesh(pathGeo, pathMat);
    pathMesh.receiveShadow = true;
    this.group.add(pathMesh);

    // Extra soft glowing snow cushion right beneath the girlfriend in Chapter 1 (exact Panel 1 snow pad!)
    const startPad = new THREE.Mesh(
      new THREE.CylinderGeometry(1.18, 1.62, 0.09, 32),
      pathMat,
    );
    startPad.position.set(0, -0.005, 20.5);
    startPad.receiveShadow = true;
    this.group.add(startPad);

    const startSnowGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 3.4),
      new THREE.MeshBasicMaterial({
        map: this.glowTex,
        color: 0xf4dcf0,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    startSnowGlow.rotation.x = -Math.PI * 0.5;
    startSnowGlow.position.set(0, 0.044, 20.5);
    this.group.add(startSnowGlow);

    // Soft circular snow bed in the Secret Rose Garden & Final Clearing
    const gardenPad = new THREE.Mesh(new THREE.CylinderGeometry(3.15, 3.65, 0.08, 32), pathMat);
    gardenPad.position.set(this.layout.gardenCenter.x, -0.01, this.layout.gardenCenter.z);
    gardenPad.receiveShadow = true;
    this.group.add(gardenPad);

    const finalePad = new THREE.Mesh(new THREE.CylinderGeometry(2.85, 3.35, 0.08, 32), pathMat);
    finalePad.position.set(-0.85, -0.01, -18.75);
    finalePad.receiveShadow = true;
    this.group.add(finalePad);
  }

  private buildLanterns(propsGltf: GLTF | null): void {
    const poolGeo = new THREE.PlaneGeometry(3.2, 3.2);
    poolGeo.rotateX(-Math.PI * 0.5);

    for (let i = 0; i < this.layout.lanterns.length; i++) {
      const cfg = this.layout.lanterns[i];
      const extracted = AssetLoader.extractProp(propsGltf, 'Prop_LanternPost');
      const root = extracted ?? this.buildFallbackLantern();
      root.position.copy(cfg.pos);
      root.rotation.y = cfg.yaw;
      root.scale.setScalar(0.92);
      this.group.add(root);

      let glassMat: THREE.MeshStandardMaterial | null = null;
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh && obj.name.includes('LanternGlass')) {
          const m = obj as THREE.Mesh;
          glassMat = (m.material as THREE.MeshStandardMaterial).clone();
          glassMat.emissive.setHex(0xffb454);
          glassMat.emissiveIntensity = 0;
          glassMat.color.setHex(0x6b5b66);
          m.material = glassMat;
        }
      });

      // Local glowing glass center in Prop_LanternPost is (-0.34, 1.18, 0) in Three Y-up
      const haloSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.glowTex,
          color: 0xffc67c,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      haloSprite.position.set(-0.34, 1.18, 0);
      haloSprite.scale.set(1.1, 1.1, 1);
      root.add(haloSprite);

      // Golden warm light pool projected directly onto snow beneath lantern (zero extra shadow/GPU cost!)
      const snowPoolMat = new THREE.MeshBasicMaterial({
        map: this.glowTex,
        color: 0xffbd74,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const snowPool = new THREE.Mesh(poolGeo, snowPoolMat);
      snowPool.position.set(-0.34, 0.045, 0);
      root.add(snowPool);

      const hitTarget = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 8, 8),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      hitTarget.position.set(-0.34, 1.18, 0);
      hitTarget.userData = { interactableId: `lantern:${cfg.id}`, lanternIndex: i };
      root.add(hitTarget);

      // Precompute world light position
      root.updateMatrixWorld(true);
      const lightPos = new THREE.Vector3(-0.34, 1.18, 0).applyMatrix4(root.matrixWorld);

      this.lanterns.push({
        id: cfg.id,
        root,
        glassMat,
        haloSprite,
        snowPool,
        snowPoolMat,
        hitTarget,
        lightPos,
        triggerT: cfg.triggerT,
        lit: false,
        intensity: 0,
        warmBoost: 0,
        flickerPhase: i * 1.37,
      });
    }
  }

  private buildFallbackLantern(): THREE.Group {
    const g = new THREE.Group();
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.05, 1.5, 8),
      new THREE.MeshStandardMaterial({ color: 0x3b2a22, roughness: 0.8 }),
    );
    post.position.y = 0.75;
    const arm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.028, 0.42, 8),
      new THREE.MeshStandardMaterial({ color: 0x3b2a22, roughness: 0.8 }),
    );
    arm.rotation.z = Math.PI * 0.5;
    arm.position.set(-0.18, 1.44, 0);
    const glass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.07, 0.2, 6),
      new THREE.MeshStandardMaterial({ color: 0xffd088, emissive: 0xffb454, emissiveIntensity: 0 }),
    );
    glass.name = 'LanternGlass';
    glass.position.set(-0.34, 1.18, 0);
    g.add(post, arm, glass);
    return g;
  }

  private buildFallbackBench(): THREE.Group {
    const g = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0x3b2820, roughness: 0.82 });
    const iron = new THREE.MeshStandardMaterial({ color: 0x201d24, roughness: 0.5, metalness: 0.6 });
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.04, 0.42), wood);
    seat.position.set(0, 0.34, 0);
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.36, 0.04), wood);
    back.position.set(0, 0.58, -0.22);
    back.rotation.x = -0.18;
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 0.38), iron);
    legL.position.set(-0.58, 0.17, 0);
    const legR = legL.clone();
    legR.position.x = 0.58;
    const heart = new THREE.Mesh(
      new THREE.SphereGeometry(0.045, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0x9c2038, emissive: 0xd43554, emissiveIntensity: 1.0 }),
    );
    heart.name = 'Prop_BenchSecretHeart';
    heart.position.set(0, 0.25, 0.14);
    g.add(seat, back, legL, legR, heart);
    return g;
  }

  private buildFallbackMailbox(): THREE.Group {
    const g = new THREE.Group();
    const iron = new THREE.MeshStandardMaterial({ color: 0x221f26, roughness: 0.5, metalness: 0.6 });
    const burg = new THREE.MeshStandardMaterial({ color: 0x6b182c, roughness: 0.38, metalness: 0.15 });
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.045, 0.88, 10), iron);
    post.position.y = 0.44;
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.42), burg);
    body.position.set(0, 1.0, 0);
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.42, 14), burg);
    roof.rotation.x = Math.PI * 0.5;
    roof.position.set(0, 1.12, 0);
    const doorPivot = new THREE.Group();
    doorPivot.name = 'Prop_MailboxDoorPivot';
    doorPivot.position.set(0, 0.88, 0.22);
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.02), burg);
    door.position.set(0, 0.13, 0);
    const heart = new THREE.Mesh(
      new THREE.SphereGeometry(0.036, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xb82442, emissive: 0xe6405e, emissiveIntensity: 1.2 }),
    );
    heart.name = 'MailboxHeart';
    heart.position.set(0, 0.15, 0.02);
    doorPivot.add(door, heart);
    g.add(post, body, roof, doorPivot);
    return g;
  }

  private buildEvergreens(): void {
    const pineMat = new THREE.MeshStandardMaterial({ color: 0x222d2a, roughness: 0.88 });
    const snowCapMat = new THREE.MeshStandardMaterial({ color: 0xc9c2d8, roughness: 0.85 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x2a1f1c, roughness: 0.9 });

    // Thoughtfully placed minimalist silhouettes framing the journey (never blocking camera views!)
    const placements: Array<[number, number, number]> = [
      [-4.6, 21.5, 1.15],
      [4.9, 20.8, 1.05],
      [-5.4, 16.5, 1.35],
      [6.2, 16.2, 1.25],
      [-4.8, 11.4, 1.15],
      [6.6, 10.5, 1.30],
      [-5.6, 5.4, 1.40],
      [5.5, 5.6, 1.25],
      [-6.8, -0.5, 1.45],
      [4.4, -2.8, 1.20],
      [-5.2, -6.4, 1.30],
      [7.4, -8.5, 1.40],
      [-5.4, -12.8, 1.35],
      [5.2, -13.5, 1.20],
      [-5.8, -19.8, 1.45],
      [4.4, -21.2, 1.35],
      [-1.4, -23.8, 1.55],
      [1.8, -23.4, 1.25],
    ];

    for (const [x, z, sc] of placements) {
      const tree = new THREE.Group();
      tree.position.set(x, -0.02, z);
      tree.scale.setScalar(sc);

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.55, 8), trunkMat);
      trunk.position.y = 0.25;
      tree.add(trunk);

      const tiers = [
        { y: 0.95, r: 0.85, h: 1.15 },
        { y: 1.65, r: 0.66, h: 1.00 },
        { y: 2.25, r: 0.44, h: 0.82 },
      ];
      for (const tier of tiers) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(tier.r, tier.h, 9), pineMat);
        cone.position.y = tier.y;
        cone.castShadow = true;
        tree.add(cone);

        const cap = new THREE.Mesh(new THREE.ConeGeometry(tier.r * 0.62, tier.h * 0.36, 9), snowCapMat);
        cap.position.y = tier.y + tier.h * 0.32;
        tree.add(cap);
      }
      this.group.add(tree);
    }
  }

  private buildChristmasTree(): THREE.Mesh {
    this.treeGroup.position.copy(this.layout.treePos);
    this.group.add(this.treeGroup);

    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3a251c, roughness: 0.85 });
    const pineMat = new THREE.MeshStandardMaterial({ color: 0x263b2d, roughness: 0.82 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xe8e2f0, roughness: 0.8 });

    const snowBase = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.18, 0.12, 20), snowMat);
    snowBase.position.y = 0.04;
    this.treeGroup.add(snowBase);

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.14, 0.45, 10), trunkMat);
    trunk.position.y = 0.24;
    this.treeGroup.add(trunk);

    const tiers = [
      { y: 0.72, r: 0.78, h: 0.88 },
      { y: 1.24, r: 0.60, h: 0.78 },
      { y: 1.68, r: 0.42, h: 0.66 },
      { y: 2.04, r: 0.25, h: 0.50 },
    ];
    for (const t of tiers) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(t.r, t.h, 14), pineMat);
      cone.position.y = t.y;
      cone.castShadow = true;
      cone.receiveShadow = true;
      this.treeGroup.add(cone);

      const cap = new THREE.Mesh(new THREE.ConeGeometry(t.r * 0.55, t.h * 0.30, 14), snowMat);
      cap.position.y = t.y + t.h * 0.35;
      this.treeGroup.add(cap);
    }

    // 26 spiraling warm golden & ruby miniature decorations (initially unlit!)
    const bulbGeo = new THREE.SphereGeometry(0.042, 10, 8);
    const bulbPalette = [0xffcf7a, 0xffe4b2, 0xc93a56, 0xffbe68];
    for (let i = 0; i < 26; i++) {
      const ht = i / 25;
      const y = 0.45 + ht * 1.62;
      const r = 0.72 * (1 - ht * 0.76);
      const ang = ht * Math.PI * 6.5;
      const col = bulbPalette[i % bulbPalette.length];
      const mat = new THREE.MeshStandardMaterial({
        color: 0x524554,
        emissive: col,
        emissiveIntensity: 0,
        roughness: 0.28,
        metalness: 0.35,
      });
      const bulb = new THREE.Mesh(bulbGeo, mat);
      bulb.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
      this.treeGroup.add(bulb);
      this.treeBulbs.push({ mat, heightT: ht });
    }

    // Delicate warm star crown at top of tree
    this.treeStarMat = new THREE.MeshStandardMaterial({
      color: 0x826e5c,
      emissive: 0xffe09a,
      emissiveIntensity: 0,
      roughness: 0.25,
      metalness: 0.5,
    });
    const starMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), this.treeStarMat);
    starMesh.position.y = 2.34;
    this.treeGroup.add(starMesh);

    this.treeStarGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.glowTex,
        color: 0xffe2a8,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.treeStarGlow.position.y = 2.34;
    this.treeStarGlow.scale.set(1.1, 1.1, 1);
    this.treeGroup.add(this.treeStarGlow);

    // Interactive glowing golden glass ornament resting on a miniature snow mound beside the tree!
    this.ornamentGroup.position.copy(this.layout.ornamentPedestalPos);
    const orbMat = new THREE.MeshStandardMaterial({
      color: 0xf7d08a,
      emissive: 0xffb85c,
      emissiveIntensity: 0.95,
      roughness: 0.18,
      metalness: 0.45,
    });
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.088, 16, 14), orbMat);
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.030, 0.035, 10),
      new THREE.MeshStandardMaterial({ color: 0xe6c178, metalness: 0.7, roughness: 0.3 }),
    );
    cap.position.y = 0.095;
    const orbHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.glowTex,
        color: 0xffd088,
        transparent: true,
        opacity: 0.75,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    orbHalo.scale.set(0.65, 0.65, 1);
    this.ornamentGroup.add(orb, cap, orbHalo);
    this.group.add(this.ornamentGroup);

    const hit = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 10, 8),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hit.userData = { interactableId: 'tree:ornament' };
    this.ornamentGroup.add(hit);

    this.ornamentStart.copy(this.layout.ornamentPedestalPos);
    this.ornamentEnd.copy(this.layout.treePos).add(new THREE.Vector3(-0.34, 1.32, 0.32));

    return hit;
  }

  public triggerTreeOrnament(effects: EnvironmentEffects): boolean {
    if (this.treeLit || this.ornamentFlying) return false;
    this.ornamentFlying = true;
    this.ornamentFlyT = 0;
    effects.emitGoldenMotes(this.ornamentStart, 10, 0.25, 0.55);
    return true;
  }

  public snapTreeLit(lit: boolean): void {
    this.treeLit = lit;
    this.ornamentFlying = false;
    this.treeLightProgress = lit ? 1 : 0;
    this.ornamentGroup.position.copy(lit ? this.ornamentEnd : this.ornamentStart);
    this.applyTreeIllumination(this.treeLightProgress);
  }

  private applyTreeIllumination(p: number): void {
    for (const b of this.treeBulbs) {
      const bt = clamp((p - b.heightT * 0.72) / 0.28, 0, 1);
      b.mat.emissiveIntensity = easeOutCubic(bt) * 1.9;
      b.mat.color.setHex(bt > 0.1 ? 0xffe8c2 : 0x524554);
    }
    const starT = easeOutCubic(clamp((p - 0.78) / 0.22, 0, 1));
    this.treeStarMat.emissiveIntensity = starT * 2.4;
    (this.treeStarGlow.material as THREE.SpriteMaterial).opacity = starT * 0.85;
  }

  private buildRoseArchway(propsGltf: GLTF | null, roseGltf: GLTF | null): BloomingRose {
    this.archGroup.position.copy(this.layout.archPos);
    this.archGroup.rotation.y = this.layout.archYaw;
    this.group.add(this.archGroup);

    const archProp = AssetLoader.extractProp(propsGltf, 'Prop_Archway');
    if (archProp) {
      this.archGroup.add(archProp);
    } else {
      // Lightweight placeholder wrought-iron arch until public/models/props_world.glb is provided
      const ironMat = new THREE.MeshStandardMaterial({ color: 0x242029, roughness: 0.48, metalness: 0.6 });
      for (const sx of [-1.28, 1.28]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.035, 1.65, 8), ironMat);
        post.position.set(sx, 0.825, 0);
        this.archGroup.add(post);
      }
      const arc = new THREE.Mesh(new THREE.TorusGeometry(1.28, 0.032, 8, 28, Math.PI), ironMat);
      arc.position.set(0, 1.65, 0);
      this.archGroup.add(arc);
    }

    // Mystical translucent winter veil hiding the secret rose garden until arch blooms!
    this.archVeilMat = new THREE.MeshBasicMaterial({
      map: this.glowTex,
      color: 0x3b2848,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.archVeilMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 2.6), this.archVeilMat);
    this.archVeilMesh.position.set(0, 1.35, -0.05);
    this.archGroup.add(this.archVeilMesh);

    // Sculpted climbing dark-emerald vines spiraling around both arch pillars & over the arch!
    const vineMat = new THREE.MeshStandardMaterial({ color: 0x1e3222, roughness: 0.78 });
    for (const side of [-1, 1]) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 20; i++) {
        const u = i / 20;
        let x: number;
        let y: number;
        if (u < 0.55) {
          const pu = u / 0.55;
          x = side * 1.28 + Math.sin(pu * Math.PI * 3) * 0.08;
          y = 0.05 + pu * 1.62;
        } else {
          const au = (u - 0.55) / 0.45;
          const ang = side > 0 ? au * Math.PI * 0.5 : Math.PI - au * Math.PI * 0.5;
          x = Math.cos(ang) * 1.28;
          y = 1.65 + Math.sin(ang) * 0.92;
        }
        const z = Math.cos(u * Math.PI * 5) * 0.18;
        pts.push(new THREE.Vector3(x, y, z));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const tubeGeo = new THREE.TubeGeometry(curve, 36, 0.028, 6, false);
      const vineMesh = new THREE.Mesh(tubeGeo, vineMat);
      vineMesh.scale.setScalar(0.001);
      this.archGroup.add(vineMesh);
      this.archVineMeshes.push(vineMesh);
    }

    // 14 articulated archway roses cascading up & over the wrought-iron arch!
    for (let i = 0; i < 14; i++) {
      const frac = i / 13; // 0 (right base) -> 0.5 (crown) -> 1 (left base)
      let x: number;
      let y: number;
      if (frac < 0.25) {
        x = 1.25;
        y = 0.55 + (frac / 0.25) * 1.1;
      } else if (frac <= 0.75) {
        const a = ((frac - 0.25) / 0.5) * Math.PI;
        x = Math.cos(a) * 1.28;
        y = 1.65 + Math.sin(a) * 0.92;
      } else {
        x = -1.25;
        y = 1.65 - ((frac - 0.75) / 0.25) * 1.1;
      }
      const pal = i % 3 === 0 ? ROSE_PALETTES.ivory : i % 3 === 1 ? ROSE_PALETTES.burgundy : ROSE_PALETTES.pink;
      const r = new BloomingRose(`arch_rose_${i}`, roseGltf, pal, 0.76);
      r.stemGroup.position.set(0, -0.36, 0); // Nestle blossom head right onto arch iron!
      r.root.position.set(x, y, (i % 2 === 0 ? 0.16 : -0.16));
      r.root.rotation.set(0.5, (i % 2 === 0 ? 0 : Math.PI) + (Math.random() - 0.5) * 0.5, (x > 0 ? -0.35 : 0.35));
      r.root.scale.setScalar(0.001);
      this.archGroup.add(r.root);
      this.archRoses.push({ rose: r, delay: frac * 0.65 });
    }

    // Trigger Rosebud positioned invitingly on the right pillar facing the approaching couple!
    const bud = new BloomingRose('arch_trigger_bud', roseGltf, ROSE_PALETTES.burgundy, 1.15);
    bud.setBasePosition(this.layout.archBudPos);
    bud.root.rotation.set(0.35, -0.5, -0.35);
    bud.hitTarget.userData = { interactableId: 'arch:bud' };
    this.group.add(bud.root);
    return bud;
  }

  public triggerArchBloom(effects: EnvironmentEffects): boolean {
    if (this.archBlooming || this.archBloomProgress >= 0.99) return false;
    this.archBlooming = true;
    this.archBudRose.triggerBloom(effects);
    return true;
  }

  public snapArchBloomed(bloomed: boolean): void {
    this.archBlooming = false;
    this.archBloomProgress = bloomed ? 1 : 0;
    if (bloomed) {
      this.archBudRose.bloomed = true;
      this.archBudRose.targetBloom = 1;
      this.archBudRose.applyBloomPose(1);
    } else {
      this.archBudRose.resetToBud();
    }
    this.applyArchProgress(this.archBloomProgress);
  }

  private applyArchProgress(p: number): void {
    const vineScale = Math.max(0.001, easeOutCubic(clamp(p * 1.45, 0, 1)));
    for (const v of this.archVineMeshes) {
      v.scale.set(1, vineScale, 1);
    }
    for (const ar of this.archRoses) {
      const rt = clamp((p - ar.delay) / 0.35, 0, 1);
      const sc = easeOutBack(rt, 1.1) * 0.76;
      ar.rose.root.scale.setScalar(Math.max(0.001, sc));
      ar.rose.applyBloomPose(easeOutCubic(rt));
    }
    this.archVeilMat.opacity = Math.max(0, (1 - easeInOutCubic(clamp((p - 0.15) / 0.75, 0, 1))) * 0.72);
    this.archVeilMesh.visible = this.archVeilMat.opacity > 0.01;
  }

  private buildSecretGarden(roseGltf: GLTF | null): void {
    for (const cfg of this.layout.gardenRoses) {
      const pal = ROSE_PALETTES[cfg.id];
      const rose = new BloomingRose(cfg.id, roseGltf, pal, cfg.scale, cfg.interaction);
      rose.setBasePosition(cfg.pos);
      // Angle leaves nicely toward center of garden
      rose.root.rotation.y = Math.atan2(
        this.layout.gardenCenter.x - cfg.pos.x,
        this.layout.gardenCenter.z - cfg.pos.z,
      );
      this.group.add(rose.root);
      this.gardenRoses.push(rose);
    }
  }

  private buildPondAndBench(
    propsGltf: GLTF | null,
    roseGltf: GLTF | null,
  ): { pondHit: THREE.Mesh; secretHit: THREE.Mesh } {
    // 1. Cozy Snow-Dusted Wooden Bench
    const bench = AssetLoader.extractProp(propsGltf, 'Prop_Bench') ?? this.buildFallbackBench();
    bench.position.copy(this.layout.benchPos);
    bench.rotation.y = this.layout.benchYaw;
    this.group.add(bench);

    bench.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh && obj.name.includes('BenchSecretHeart')) {
        const m = obj as THREE.Mesh;
        this.benchSecretHeartMat = (m.material as THREE.MeshStandardMaterial).clone();
        m.material = this.benchSecretHeartMat;
      }
    });

    // Hidden secret heart touch zone tucked gently under front edge of bench!
    const secretHit = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 10, 8),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    secretHit.position.set(0, 0.24, 0.16);
    secretHit.userData = { interactableId: 'pond:secretHeart' };
    bench.add(secretHit);

    // 2. Glistening Frozen Miniature Pond
    const pondGroup = new THREE.Group();
    pondGroup.position.copy(this.layout.pondCenter);
    this.group.add(pondGroup);

    const iceGeo = new THREE.CircleGeometry(1.85, 36);
    iceGeo.rotateX(-Math.PI * 0.5);
    iceGeo.scale(1.18, 1, 0.88);
    const iceMat = new THREE.MeshStandardMaterial({
      color: 0x383452,
      emissive: 0x1e1932,
      emissiveIntensity: 0.45,
      roughness: 0.10,
      metalness: 0.62,
    });
    const iceMesh = new THREE.Mesh(iceGeo, iceMat);
    iceMesh.receiveShadow = true;
    pondGroup.add(iceMesh);

    // Soft snow-covered shoreline pebbles bordering the frozen pond
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x564c62, roughness: 0.86 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xe6dff0, roughness: 0.84 });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const rx = Math.cos(a) * 2.15;
      const rz = Math.sin(a) * 1.62;
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14 + (i % 3) * 0.05, 1), i % 2 === 0 ? snowMat : stoneMat);
      rock.scale.set(1.2, 0.55, 1.0);
      rock.position.set(rx, 0.03, rz);
      pondGroup.add(rock);
    }

    // Pool of expanding starlight reflection ripples on pond tap
    const rippleGeo = new THREE.PlaneGeometry(1, 1);
    rippleGeo.rotateX(-Math.PI * 0.5);
    for (let i = 0; i < 6; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: this.ringTex,
        color: 0xffe4c6,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(rippleGeo, mat);
      mesh.position.y = 0.025;
      mesh.visible = false;
      pondGroup.add(mesh);
      this.pondRipples.push({ mesh, mat, age: 0, active: false });
    }

    const pondHit = new THREE.Mesh(
      new THREE.CylinderGeometry(2.05, 2.05, 0.16, 20),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    pondHit.position.set(0, 0.05, 0);
    pondHit.userData = { interactableId: 'pond:ice' };
    pondGroup.add(pondHit);

    // 2 delicate interactive blossoms right beside the cozy bench (touch releases petals!)
    const benchRoseSpots: Array<[THREE.Vector3, RosePalette]> = [
      [new THREE.Vector3(-0.08, 0, -8.55), ROSE_PALETTES.burgundy],
      [new THREE.Vector3(1.52, 0, -9.95), ROSE_PALETTES.ivory],
    ];
    for (let i = 0; i < benchRoseSpots.length; i++) {
      const [pos, pal] = benchRoseSpots[i];
      const br = new BloomingRose(`pond_rose_${i}`, roseGltf, pal, 0.92);
      br.setBasePosition(pos);
      br.bloomed = true;
      br.targetBloom = 0.92;
      br.applyBloomPose(0.92);
      br.hitTarget.userData = { interactableId: `pond:flower:${i}`, pondRoseIndex: i };
      this.group.add(br.root);
      this.pondBenchFlowers.push(br);
    }

    return { pondHit, secretHit };
  }

  public triggerPondRipple(worldHit?: THREE.Vector3): void {
    const localPos = worldHit
      ? worldHit.clone().sub(this.layout.pondCenter)
      : new THREE.Vector3((Math.random() - 0.5) * 1.2, 0, (Math.random() - 0.5) * 0.9);
    for (const r of this.pondRipples) {
      if (r.active) continue;
      r.active = true;
      r.age = 0;
      r.mesh.visible = true;
      r.mesh.position.set(localPos.x, 0.028, localPos.z);
      r.mesh.scale.setScalar(0.18);
      break;
    }
  }

  public revealBenchSecretHeart(): void {
    this.benchSecretFound = true;
  }

  private buildFinalPathBlossoms(roseGltf: GLTF | null): void {
    // 10 delicate roses lining the Chapter 8 final walk that sprout & bloom alongside footsteps!
    for (let i = 0; i < 10; i++) {
      const t = 0.79 + i * 0.02;
      const pt = this.layout.getPointAt(t);
      const side = i % 2 === 0 ? 1 : -1;
      const pal = i % 3 === 0 ? ROSE_PALETTES.ivory : i % 3 === 1 ? ROSE_PALETTES.burgundy : ROSE_PALETTES.pink;
      const r = new BloomingRose(`final_path_${i}`, roseGltf, pal, 0.85);
      r.setBasePosition(new THREE.Vector3(pt.x + side * (0.95 + (i % 2) * 0.2), 0, pt.z));
      r.root.scale.setScalar(0.001);
      this.group.add(r.root);
      this.pathBlossoms.push({ rose: r, triggerT: t - 0.01 });
    }
  }

  private buildMailbox(propsGltf: GLTF | null): THREE.Mesh {
    this.mailboxGroup.position.copy(this.layout.mailboxPos);
    this.mailboxGroup.rotation.y = this.layout.mailboxYaw;
    this.group.add(this.mailboxGroup);

    const mb = AssetLoader.extractProp(propsGltf, 'Prop_Mailbox') ?? this.buildFallbackMailbox();
    this.mailboxGroup.add(mb);
    this.mailboxDoorPivot = mb.getObjectByName('Prop_MailboxDoorPivot') ?? null;
    mb.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh && obj.name.includes('MailboxHeart')) {
        const m = obj as THREE.Mesh;
        this.mailboxHeartMat = (m.material as THREE.MeshStandardMaterial).clone();
        m.material = this.mailboxHeartMat;
      }
    });

    // Warm golden glow shining out from inside the mailbox when opened!
    this.mailboxInnerGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.glowTex,
        color: 0xffd18c,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.mailboxInnerGlow.position.set(0, 1.02, 0.16);
    this.mailboxInnerGlow.scale.set(0.85, 0.85, 1);
    this.mailboxGroup.add(this.mailboxInnerGlow);

    // Cream envelope resting visibly inside the burgundy mailbox
    this.mailboxMiniEnvelope = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.016, 0.11),
      new THREE.MeshStandardMaterial({ color: 0xf4eadc, emissive: 0x5c3e26, emissiveIntensity: 0.35, roughness: 0.65 }),
    );
    this.mailboxMiniEnvelope.position.set(0, 0.92, 0.08);
    this.mailboxGroup.add(this.mailboxMiniEnvelope);

    const hit = new THREE.Mesh(
      new THREE.SphereGeometry(0.46, 10, 8),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hit.position.set(0, 1.02, 0.1);
    hit.userData = { interactableId: 'mailbox:open' };
    this.mailboxGroup.add(hit);
    return hit;
  }

  public triggerMailboxOpen(effects: EnvironmentEffects): boolean {
    if (this.mailboxOpening || this.mailboxOpenProgress >= 0.99) return false;
    this.mailboxOpening = true;
    effects.emitGoldenMotes(this.layout.mailboxPos.clone().add(new THREE.Vector3(0, 1.05, 0)), 14, 0.3, 0.55);
    return true;
  }

  public setMailboxEnvelopeTaken(taken: boolean): void {
    this.mailboxEnvelopeTaken = taken;
    this.mailboxMiniEnvelope.visible = !taken;
  }

  public snapMailboxOpen(open: boolean): void {
    this.mailboxOpening = false;
    this.mailboxOpenProgress = open ? 1 : 0;
    this.applyMailboxState(this.mailboxOpenProgress);
  }

  private applyMailboxState(p: number): void {
    if (this.mailboxDoorPivot) {
      // Swing front door down cleanly outward (+110° around X)
      this.mailboxDoorPivot.rotation.x = easeOutBack(clamp(p, 0, 1), 0.6) * 1.85;
    }
    (this.mailboxInnerGlow.material as THREE.SpriteMaterial).opacity = easeOutCubic(p) * 0.85;
    if (!this.mailboxEnvelopeTaken) {
      this.mailboxMiniEnvelope.visible = true;
      this.mailboxMiniEnvelope.position.z = 0.05 + easeOutCubic(p) * 0.16;
      this.mailboxMiniEnvelope.position.y = 0.92 + easeOutCubic(p) * 0.04;
    }
  }

  private buildStarlightConstellation(): THREE.Mesh {
    const count = 72;
    this.constellationPositions = new Float32Array(count * 3);
    this.constellationScatter = new Float32Array(count * 3);
    this.constellationHeart = new Float32Array(count * 3);

    const center = new THREE.Vector3(-0.7, 7.6, -21.5);
    for (let i = 0; i < count; i++) {
      // Scattered gentle stars high in night sky
      this.constellationScatter[i * 3] = center.x + (Math.random() - 0.5) * 18;
      this.constellationScatter[i * 3 + 1] = center.y + (Math.random() - 0.5) * 5 + 1.2;
      this.constellationScatter[i * 3 + 2] = center.z + (Math.random() - 0.5) * 6;

      // Delicate heart constellation parametric curve
      const t = (i / count) * Math.PI * 2;
      const hx = 16 * Math.pow(Math.sin(t), 3) * 0.135;
      const hy = (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * 0.135;
      const jitter = (Math.random() - 0.5) * 0.14;
      this.constellationHeart[i * 3] = center.x + hx + jitter;
      this.constellationHeart[i * 3 + 1] = center.y + hy + jitter;
      this.constellationHeart[i * 3 + 2] = center.z + (Math.random() - 0.5) * 0.35;

      this.constellationPositions[i * 3] = this.constellationScatter[i * 3];
      this.constellationPositions[i * 3 + 1] = this.constellationScatter[i * 3 + 1];
      this.constellationPositions[i * 3 + 2] = this.constellationScatter[i * 3 + 2];
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.constellationPositions, 3));
    const mat = new THREE.PointsMaterial({
      map: this.glowTex,
      color: 0xffe4be,
      size: 0.42,
      transparent: true,
      opacity: 0.18,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.constellationPoints = new THREE.Points(geo, mat);
    this.constellationPoints.frustumCulled = false;
    this.group.add(this.constellationPoints);

    const hit = new THREE.Mesh(
      new THREE.SphereGeometry(2.6, 10, 8),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hit.position.copy(center);
    hit.userData = { interactableId: 'finale:starHeart' };
    this.group.add(hit);
    return hit;
  }

  public stampFootprint(pos: THREE.Vector3, yaw: number): void {
    if (this.footprintCount >= this.maxFootprints) return;
    this.dummyObj.position.set(pos.x, 0.042, pos.z);
    this.dummyObj.rotation.set(0, yaw, 0);
    this.dummyObj.scale.setScalar(1);
    this.dummyObj.updateMatrix();
    this.footprintMesh.setMatrixAt(this.footprintCount, this.dummyObj.matrix);
    this.footprintCount++;
    this.footprintMesh.count = this.footprintCount;
    this.footprintMesh.instanceMatrix.needsUpdate = true;
  }

  public clearFootprints(): void {
    this.footprintCount = 0;
    this.footprintMesh.count = 0;
    this.footprintMesh.instanceMatrix.needsUpdate = true;
  }

  public setLanternLit(id: string, lit: boolean): void {
    const lan = this.lanterns.find((l) => l.id === id);
    if (lan) lan.lit = lit;
  }

  public boostLanternWarmth(index: number): void {
    const lan = this.lanterns[index];
    if (lan) {
      lan.lit = true;
      lan.warmBoost = 1.0;
    }
  }

  public updateProgressAlongPath(currentT: number, effects: EnvironmentEffects): void {
    // Auto-ignite lanterns gracefully as couple approaches them!
    for (const lan of this.lanterns) {
      if (lan.triggerT >= 0 && currentT >= lan.triggerT && !lan.lit) {
        lan.lit = true;
        effects.emitGoldenMotes(lan.lightPos, 7, 0.25, 0.4);
      }
    }

    // Chapter 8: Sprout & bloom roses gently beside footsteps along the final trail!
    for (const pb of this.pathBlossoms) {
      if (currentT >= pb.triggerT && !pb.rose.bloomed) {
        pb.rose.triggerBloom(effects);
      }
    }
  }

  public resetWorldForReplay(): void {
    this.clearFootprints();
    for (const lan of this.lanterns) {
      lan.lit = false;
      lan.intensity = 0;
      lan.warmBoost = 0;
    }
    this.snapTreeLit(false);
    this.snapArchBloomed(false);
    for (const gr of this.gardenRoses) gr.resetToBud();
    for (const pb of this.pathBlossoms) {
      pb.rose.resetToBud();
      pb.rose.root.scale.setScalar(0.001);
    }
    this.snapMailboxOpen(false);
    this.setMailboxEnvelopeTaken(false);
    this.benchSecretFound = false;
    this.constellationActive = false;
    this.constellationProgress = 0;
    this.targetWarmth = 0;
    this.worldBrightness = 0.04;
    this.targetBrightness = 0.04;
  }

  public update(
    dt: number,
    time: number,
    coupleCenter: THREE.Vector3,
    currentPathT: number,
    maxWalkT: number,
    activeState: string,
    effects: EnvironmentEffects,
  ): void {
    const safeDt = Math.min(dt, 0.05);

    // 1. Gradual atmospheric awakening & emotional warming across the journey!
    this.worldBrightness = damp(this.worldBrightness, this.targetBrightness, 1.8, safeDt);
    this.currentWarmth = damp(this.currentWarmth, this.targetWarmth, 1.2, safeDt);

    this.hemiLight.intensity = 0.24 + this.worldBrightness * (0.95 + this.currentWarmth * 0.35);
    this.hemiLight.color.setHex(0xa38bc4).lerp(new THREE.Color(0xdcb0c2), this.currentWarmth * 0.65);
    this.moonLight.intensity = 0.10 + this.worldBrightness * (1.15 + this.currentWarmth * 0.25);

    const skyMat = this.skyBackdrop.material as THREE.ShaderMaterial;
    if (skyMat.uniforms?.uWarmth) {
      skyMat.uniforms.uWarmth.value = this.currentWarmth;
    }

    // Warm studio key + rose-peach rim backlight follow the couple seamlessly for cinema miniature glow!
    this.coupleWarmLight.position.lerp(
      new THREE.Vector3(coupleCenter.x - 0.85, coupleCenter.y + 1.85, coupleCenter.z + 1.45),
      1 - Math.exp(-5 * safeDt),
    );
    this.coupleWarmLight.intensity = this.worldBrightness * (2.6 + this.currentWarmth * 0.9);

    this.coupleRimLight.position.lerp(
      new THREE.Vector3(coupleCenter.x + 1.05, coupleCenter.y + 1.75, coupleCenter.z - 1.35),
      1 - Math.exp(-5 * safeDt),
    );
    this.coupleRimLight.intensity = this.worldBrightness * (2.4 + this.currentWarmth * 0.8);

    // Assign the 2 pooled feature PointLights: in Chapter 5 bathe the 4 hero roses in lush studio warmth (Panel 3!),
    // otherwise track the two closest lit lanterns for genuine warm dynamic highlights!
    if (activeState === 'CH5_GARDEN_BLOOM' || activeState === 'CH6_BOUQUET_TRANSFORM') {
      const gc = this.layout.gardenCenter;
      this.featureLightA.position.lerp(new THREE.Vector3(gc.x, 1.65, gc.z + 1.05), 1 - Math.exp(-4 * safeDt));
      this.featureLightA.intensity = damp(this.featureLightA.intensity, 3.3, 4.5, safeDt);
      this.featureLightA.color.setHex(0xffd4ae);

      this.featureLightB.position.lerp(new THREE.Vector3(gc.x, 1.35, gc.z - 0.75), 1 - Math.exp(-4 * safeDt));
      this.featureLightB.intensity = damp(this.featureLightB.intensity, 2.4, 4.5, safeDt);
      this.featureLightB.color.setHex(0xffb4be);
    } else {
      const litLanterns = this.lanterns
        .filter((l) => l.intensity > 0.05)
        .sort((a, b) => a.lightPos.distanceToSquared(coupleCenter) - b.lightPos.distanceToSquared(coupleCenter));

      if (litLanterns[0]) {
        this.featureLightA.position.lerp(litLanterns[0].lightPos, 1 - Math.exp(-4 * safeDt));
        this.featureLightA.intensity = damp(this.featureLightA.intensity, litLanterns[0].intensity * (2.6 + litLanterns[0].warmBoost * 1.4), 5, safeDt);
        this.featureLightA.color.setHex(0xffbe74).lerp(new THREE.Color(0xff9686), litLanterns[0].warmBoost * 0.55);
      } else {
        this.featureLightA.intensity = damp(this.featureLightA.intensity, 0, 4, safeDt);
      }
      if (litLanterns[1]) {
        this.featureLightB.position.lerp(litLanterns[1].lightPos, 1 - Math.exp(-4 * safeDt));
        this.featureLightB.intensity = damp(this.featureLightB.intensity, litLanterns[1].intensity * 2.2, 5, safeDt);
        this.featureLightB.color.setHex(0xffc378);
      } else {
        this.featureLightB.intensity = damp(this.featureLightB.intensity, 0, 4, safeDt);
      }
    }

    // 2. Update lanterns glow & subtle organic candlelight flicker
    for (const lan of this.lanterns) {
      lan.intensity = damp(lan.intensity, lan.lit ? 1 : 0, 2.4, safeDt);
      lan.warmBoost = damp(lan.warmBoost, lan.warmBoost > 0.02 ? lan.warmBoost * 0.996 : 0, 0.25, safeDt);
      const flicker = 0.92 + 0.08 * Math.sin(time * 4.2 + lan.flickerPhase) * Math.cos(time * 2.7 + lan.flickerPhase);
      const eff = lan.intensity * flicker * (1 + lan.warmBoost * 0.45);

      if (lan.glassMat) {
        lan.glassMat.emissiveIntensity = eff * 2.8;
        lan.glassMat.color.setHex(lan.lit ? 0xffe0a8 : 0x5c4f5a);
      }
      const hm = lan.haloSprite.material as THREE.SpriteMaterial;
      hm.opacity = eff * 0.78;
      hm.color.setHex(0xffc67c).lerp(new THREE.Color(0xff988c), lan.warmBoost * 0.65);
      const hs = 0.95 + eff * 0.45;
      lan.haloSprite.scale.set(hs, hs, 1);

      lan.snowPoolMat.opacity = eff * 0.44;
      lan.snowPoolMat.color.setHex(0xffbd74).lerp(new THREE.Color(0xff9284), lan.warmBoost * 0.5);
    }

    // 3. Subtle glowing footprint path guides during walking states
    for (let i = 0; i < this.guideMarkers.length; i++) {
      const gm = this.guideMarkers[i];
      const gt = currentPathT + gm.offsetT;
      if (!this.guideVisible || gt > maxWalkT) {
        gm.mesh.visible = false;
        continue;
      }
      gm.mesh.visible = true;
      const pt = this.layout.getPointAt(gt);
      const tan = this.layout.getTangentAt(gt);
      const left = new THREE.Vector3(0, 1, 0).cross(tan).normalize();
      const stepOffset = (i % 2 === 0 ? 1 : -1) * 0.14;
      gm.mesh.position.set(pt.x + left.x * stepOffset, 0.048, pt.z + left.z * stepOffset);
      gm.mesh.rotation.y = Math.atan2(tan.x, tan.z);
      const wave = 0.5 + 0.5 * Math.sin(time * 3.4 - i * 0.72);
      gm.mat.opacity = 0.12 + wave * 0.34;
    }

    // 4. Chapter 3 Christmas tree ornament flight & sequential illumination
    if (this.ornamentFlying) {
      this.ornamentFlyT = clamp(this.ornamentFlyT + safeDt / 1.35, 0, 1);
      const e = easeInOutCubic(this.ornamentFlyT);
      this.ornamentGroup.position.lerpVectors(this.ornamentStart, this.ornamentEnd, e);
      this.ornamentGroup.position.y += Math.sin(e * Math.PI) * 0.65;
      this.ornamentGroup.rotation.y += safeDt * 4.0;
      if (this.ornamentFlyT >= 1) {
        this.ornamentFlying = false;
        this.treeLit = true;
        effects.emitGoldenMotes(this.layout.treePos.clone().add(new THREE.Vector3(0, 1.3, 0)), 22, 1.0, 0.9);
      }
    } else if (!this.treeLit) {
      // Gentle inviting levitation hover on the glowing ornament before interaction
      this.ornamentGroup.position.y = this.ornamentStart.y + Math.sin(time * 2.5) * 0.045;
      this.ornamentGroup.rotation.y = time * 0.8;
    }
    if (this.treeLit && this.treeLightProgress < 1) {
      this.treeLightProgress = clamp(this.treeLightProgress + safeDt / 1.85, 0, 1);
      this.applyTreeIllumination(this.treeLightProgress);
      if (Math.random() < safeDt * 6) {
        effects.emitGoldenMotes(this.layout.treePos.clone().add(new THREE.Vector3(0, 0.9, 0)), 2, 0.9, 0.7);
      }
    }

    // 5. Chapter 4 Rose Archway cascading vine & flower reveal
    this.archBudRose.update(safeDt, time, activeState === 'CH4_ARCH_BUD');
    if (this.archBlooming && this.archBloomProgress < 1) {
      this.archBloomProgress = clamp(this.archBloomProgress + safeDt / 2.6, 0, 1);
      this.applyArchProgress(this.archBloomProgress);
      if (Math.random() < safeDt * 8) {
        effects.emitPetals(this.layout.archPos.clone().add(new THREE.Vector3(0, 1.8, 0)), 1, 0x7c1c31, 1.8, 0.4);
      }
    }

    // 6. Chapter 5 Secret Rose Garden hero blossoms
    const inviteGarden = activeState === 'CH5_GARDEN_BLOOM';
    for (const gr of this.gardenRoses) {
      gr.update(safeDt, time, inviteGarden);
    }

    // 7. Chapter 7 Pond ripples, bench blossoms, and subtle shimmer on hidden under-bench heart
    for (const r of this.pondRipples) {
      if (!r.active) continue;
      r.age += safeDt;
      const dur = 2.1;
      if (r.age >= dur) {
        r.active = false;
        r.mesh.visible = false;
      } else {
        const u = r.age / dur;
        r.mesh.scale.setScalar(0.18 + easeOutCubic(u) * 2.1);
        r.mat.opacity = (1 - u) * 0.75;
      }
    }
    for (const br of this.pondBenchFlowers) {
      br.update(safeDt, time, false);
    }
    if (this.benchSecretHeartMat) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 2.8);
      this.benchSecretHeartMat.emissiveIntensity = this.benchSecretFound ? 2.4 : 0.7 + pulse * 0.9;
    }

    // 8. Chapter 8 footstep-blooming roses along final path
    for (const pb of this.pathBlossoms) {
      if (pb.rose.bloomed) {
        const s = damp(pb.rose.root.scale.x, 0.85, 3.8, safeDt);
        pb.rose.root.scale.setScalar(s);
        pb.rose.update(safeDt, time, false);
      }
    }

    // 9. Chapter 9 Romantic Mailbox opening animation
    if (this.mailboxOpening && this.mailboxOpenProgress < 1) {
      this.mailboxOpenProgress = clamp(this.mailboxOpenProgress + safeDt / 0.95, 0, 1);
      this.applyMailboxState(this.mailboxOpenProgress);
    }
    if (this.mailboxHeartMat) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 3.2);
      this.mailboxHeartMat.emissiveIntensity =
        activeState === 'CH9_MAILBOX_OPEN' ? 1.4 + pulse * 1.3 : 0.6 + pulse * 0.35;
    }

    // 10. Chapter 11 Luminous Starlight Constellation Heart!
    const targetConst = this.constellationActive ? 1 : 0;
    this.constellationProgress = damp(this.constellationProgress, targetConst, 0.85, safeDt);
    const cMat = this.constellationPoints.material as THREE.PointsMaterial;
    cMat.opacity = 0.14 + this.constellationProgress * 0.76 + Math.sin(time * 2.2) * 0.06 * this.constellationProgress;
    if (this.constellationProgress > 0.005) {
      const e = easeInOutCubic(this.constellationProgress);
      const count = this.constellationPositions.length / 3;
      for (let i = 0; i < count; i++) {
        const idx = i * 3;
        const twinkleY = Math.sin(time * 1.8 + i * 0.7) * 0.055 * e;
        this.constellationPositions[idx] =
          this.constellationScatter[idx] + (this.constellationHeart[idx] - this.constellationScatter[idx]) * e;
        this.constellationPositions[idx + 1] =
          this.constellationScatter[idx + 1] +
          (this.constellationHeart[idx + 1] - this.constellationScatter[idx + 1]) * e +
          twinkleY;
        this.constellationPositions[idx + 2] =
          this.constellationScatter[idx + 2] + (this.constellationHeart[idx + 2] - this.constellationScatter[idx + 2]) * e;
      }
      this.constellationPoints.geometry.attributes.position.needsUpdate = true;
    }
  }
}
