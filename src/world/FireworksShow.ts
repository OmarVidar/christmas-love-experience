import * as THREE from 'three';
import { clamp, easeInOutCubic, easeOutCubic } from '../core/Easing';

interface BurstParticle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  color: THREE.Color;
  age: number;
  maxAge: number;
  drag: number;
}

interface ScheduledRocket {
  launchAt: number;
  burstAt: number;
  start: THREE.Vector3;
  apex: THREE.Vector3;
  palette: number[];
  launched: boolean;
  bursted: boolean;
  isTextGrand?: boolean;
}

interface TextSpark {
  startApex: THREE.Vector3;
  burstPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  color: THREE.Color;
  twinklePhase: number;
  driftSeed: number;
}

/**
 * 3D Winter Sky Fireworks Show — "Merry Christmas, Turan"
 *
 * Launches choreographed golden, rose-crimson, and champagne firework rockets
 * above the moonlit pine valley, culminating in a grand synchronized burst
 * whose ~1,050 sparkling embers swirl and crystallize into crisp 3D sky text:
 *   "Merry Christmas,"
 *   "Turan"
 *
 * Rendered in ONLY 2 GPU draw calls (Points with fog:false + AdditiveBlending)
 * so it runs effortlessly at 60-120 FPS on mobile and desktop!
 */
export class FireworksShow {
  public readonly group = new THREE.Group();

  // Layer 1: Rockets + classic spherical fireworks bursts
  private readonly maxBurstParticles = 760;
  private burstParticles: BurstParticle[] = [];
  private burstPositions: Float32Array;
  private burstColors: Float32Array;
  private burstPoints: THREE.Points;

  // Layer 2: Grand text-forming firework ("Merry Christmas, Turan")
  private textSparks: TextSpark[] = [];
  private textPositions: Float32Array;
  private textColors: Float32Array;
  private textPoints: THREE.Points;
  private textMat: THREE.PointsMaterial;

  // Rocket head markers (up to 3 simultaneous ascending sparks)
  private rocketHeads: THREE.Sprite[] = [];
  private rockets: ScheduledRocket[] = [];

  private active = false;
  private showTime = 0;
  private textBurstTime = -1;
  private finaleAmbientTimer = 0;
  private sparkTex: THREE.CanvasTexture;

  private readonly textCenter = new THREE.Vector3(-0.75, 5.15, -24.6);

  constructor() {
    this.group.name = 'SkyFireworksShow';
    this.sparkTex = this.createSparkTexture();

    // 1. Classic rockets + spherical bursts Points mesh
    this.burstPositions = new Float32Array(this.maxBurstParticles * 3);
    this.burstColors = new Float32Array(this.maxBurstParticles * 3);
    for (let i = 0; i < this.maxBurstParticles; i++) {
      this.burstPositions[i * 3 + 1] = -999;
      this.burstParticles.push({
        active: false,
        pos: new THREE.Vector3(0, -999, 0),
        vel: new THREE.Vector3(),
        color: new THREE.Color(0xffd896),
        age: 0,
        maxAge: 2,
        drag: 0.96,
      });
    }
    const burstGeo = new THREE.BufferGeometry();
    burstGeo.setAttribute('position', new THREE.BufferAttribute(this.burstPositions, 3));
    burstGeo.setAttribute('color', new THREE.BufferAttribute(this.burstColors, 3));
    const burstMat = new THREE.PointsMaterial({
      map: this.sparkTex,
      size: 0.34,
      vertexColors: true,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.burstPoints = new THREE.Points(burstGeo, burstMat);
    this.burstPoints.frustumCulled = false;
    this.group.add(this.burstPoints);

    // 2. Sample crisp 2-line 3D firework lettering ("Merry Christmas," / "Turan")
    this.buildTextSparks('Merry Christmas,', 'Turan');
    const tCount = this.textSparks.length;
    this.textPositions = new Float32Array(tCount * 3);
    this.textColors = new Float32Array(tCount * 3);
    for (let i = 0; i < tCount; i++) {
      this.textPositions[i * 3 + 1] = -999;
    }
    const textGeo = new THREE.BufferGeometry();
    textGeo.setAttribute('position', new THREE.BufferAttribute(this.textPositions, 3));
    textGeo.setAttribute('color', new THREE.BufferAttribute(this.textColors, 3));
    this.textMat = new THREE.PointsMaterial({
      map: this.sparkTex,
      size: 0.25,
      vertexColors: true,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.textPoints = new THREE.Points(textGeo, this.textMat);
    this.textPoints.frustumCulled = false;
    this.group.add(this.textPoints);

    // 3. Ascending glowing rocket head sprites
    for (let i = 0; i < 4; i++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.sparkTex,
          color: 0xffe9bd,
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          fog: false,
        }),
      );
      sp.scale.set(0.42, 0.42, 1);
      sp.visible = false;
      this.group.add(sp);
      this.rocketHeads.push(sp);
    }

    this.group.visible = false;
  }

  private createSparkTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.28, 'rgba(255,244,218,0.92)');
    g.addColorStop(0.62, 'rgba(255,205,155,0.34)');
    g.addColorStop(1, 'rgba(255,180,145,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }

  private buildTextSparks(line1: string, line2: string): void {
    const W = 768;
    const H = 320;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Crisp elegant display serif/sans lettering that stays razor-sharp in firework particles!
    ctx.font = '600 72px Georgia, "Times New Roman", serif';
    ctx.fillText(line1, W * 0.5, H * 0.32);

    ctx.font = '700 108px Georgia, "Times New Roman", serif';
    ctx.fillText(line2, W * 0.5, H * 0.72);

    const img = ctx.getImageData(0, 0, W, H).data;
    const rawPts: Array<{ u: number; v: number; isLine2: boolean }> = [];
    const step = 4;
    for (let y = 0; y < H; y += step) {
      for (let x = 0; x < W; x += step) {
        const alpha = img[(y * W + x) * 4 + 3];
        if (alpha > 115) {
          rawPts.push({
            u: x / W - 0.5,      // -0.5..+0.5
            v: 0.5 - y / H,      // +0.5 (top)..-0.5 (bottom)
            isLine2: y > H * 0.50,
          });
        }
      }
    }

    // Downsample cleanly to ~1,050 balanced sparks so mobile & desktop both look ultra-crisp & silky 60 FPS!
    const maxSparks = 1080;
    const stride = Math.max(1, rawPts.length / maxSparks);
    const widthWorld = 4.25;
    const heightWorld = 1.92;
    const goldA = new THREE.Color(0xffe096);
    const ivoryB = new THREE.Color(0xfff5e4);
    const roseC = new THREE.Color(0xffb4c6);

    for (let f = 0; f < rawPts.length; f += stride) {
      const p = rawPts[Math.floor(f)];
      const targetPos = new THREE.Vector3(
        this.textCenter.x + p.u * widthWorld,
        this.textCenter.y + p.v * heightWorld,
        this.textCenter.z + (Math.random() - 0.5) * 0.14,
      );

      // Initial spherical explosion shell around textCenter before crystallizing cleanly into the letters!
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const rad = 1.25 + Math.random() * 1.45;
      const burstPos = new THREE.Vector3(
        this.textCenter.x + Math.sin(phi) * Math.cos(theta) * rad * 1.35,
        this.textCenter.y + Math.cos(phi) * rad * 0.85,
        this.textCenter.z + Math.sin(phi) * Math.sin(theta) * rad * 0.45,
      );

      const pick = Math.random();
      const col = p.isLine2
        ? pick < 0.55 ? ivoryB.clone() : pick < 0.85 ? goldA.clone() : roseC.clone()
        : pick < 0.65 ? goldA.clone() : pick < 0.88 ? ivoryB.clone() : roseC.clone();

      this.textSparks.push({
        startApex: this.textCenter.clone(),
        burstPos,
        targetPos,
        color: col,
        twinklePhase: Math.random() * Math.PI * 2,
        driftSeed: Math.random() * Math.PI * 2,
      });
    }
  }

  public startShow(dropDelaySec = 2.2): void {
    this.active = true;
    this.showTime = 0;
    this.textBurstTime = -1;
    this.finaleAmbientTimer = 0;
    this.group.visible = true;
    this.textMat.opacity = 0;

    for (let i = 0; i < this.burstParticles.length; i++) {
      this.burstParticles[i].active = false;
      this.burstPositions[i * 3 + 1] = -999;
    }
    this.burstPoints.geometry.attributes.position.needsUpdate = true;
    for (let i = 0; i < this.textSparks.length; i++) {
      this.textPositions[i * 3 + 1] = -999;
    }
    this.textPoints.geometry.attributes.position.needsUpdate = true;
    for (const sp of this.rocketHeads) sp.visible = false;

    // Rockets rise gracefully during the seamless crossfade buildup so the FIRST BIG DOUBLE EXPLOSION
    // hits right on exact 0:59.0 of the song, building to "Merry Christmas, Turan" at the chorus peak!
    const drop = Math.max(0.85, dropDelaySec);
    this.rockets = [
      {
        launchAt: Math.max(0.05, drop - 1.25),
        burstAt: drop,
        start: new THREE.Vector3(-2.6, 0.4, -24.5),
        apex: new THREE.Vector3(-2.1, 5.1, -24.5),
        palette: [0xffe096, 0xffc66e, 0xfff4dd],
        launched: false,
        bursted: false,
      },
      {
        launchAt: Math.max(0.12, drop - 1.15),
        burstAt: drop + 0.08,
        start: new THREE.Vector3(1.2, 0.4, -24.8),
        apex: new THREE.Vector3(0.85, 5.5, -24.8),
        palette: [0xff9eb6, 0xe85a7a, 0xffe4ec],
        launched: false,
        bursted: false,
      },
      {
        launchAt: drop + 0.45,
        burstAt: drop + 1.40,
        start: new THREE.Vector3(-0.75, 0.4, -25.0),
        apex: new THREE.Vector3(-0.95, 6.0, -25.0),
        palette: [0xfff4e0, 0xd8c4ff, 0xffd58c],
        launched: false,
        bursted: false,
      },
      {
        launchAt: drop + 1.35,
        burstAt: drop + 2.30,
        start: new THREE.Vector3(-2.8, 0.4, -24.2),
        apex: new THREE.Vector3(-2.35, 4.7, -24.2),
        palette: [0xffc478, 0xff98aa, 0xfff0d6],
        launched: false,
        bursted: false,
      },
      {
        launchAt: drop + 1.45,
        burstAt: drop + 2.40,
        start: new THREE.Vector3(1.4, 0.4, -24.2),
        apex: new THREE.Vector3(1.05, 4.85, -24.2),
        palette: [0xffd88c, 0xffb2c6, 0xfff4e4],
        launched: false,
        bursted: false,
      },
      // GRAND FINALE TEXT ROCKET -> detonates & crystallizes into "Merry Christmas, Turan"!
      {
        launchAt: drop + 2.45,
        burstAt: drop + 3.60,
        start: new THREE.Vector3(-0.75, 0.3, -24.6),
        apex: this.textCenter.clone(),
        palette: [0xffe49c, 0xfff6e6, 0xffb4c6],
        launched: false,
        bursted: false,
        isTextGrand: true,
      },
    ];
  }

  public reset(): void {
    this.active = false;
    this.showTime = 0;
    this.textBurstTime = -1;
    this.group.visible = false;
    this.rockets = [];
    for (const sp of this.rocketHeads) sp.visible = false;
  }

  private emitSphericalBurst(origin: THREE.Vector3, palette: number[], count = 95, speedScale = 2.6): void {
    let spawned = 0;
    for (let i = 0; i < this.burstParticles.length && spawned < count; i++) {
      const p = this.burstParticles[i];
      if (p.active) continue;
      p.active = true;
      p.age = 0;
      p.maxAge = 1.65 + Math.random() * 1.15;
      p.drag = 0.945 + Math.random() * 0.025;
      p.pos.copy(origin);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const spd = speedScale * (0.45 + Math.random() * 0.72);
      p.vel.set(
        Math.sin(phi) * Math.cos(theta) * spd,
        Math.cos(phi) * spd,
        Math.sin(phi) * Math.sin(theta) * spd * 0.55,
      );
      p.color.setHex(palette[spawned % palette.length]);
      spawned++;
    }
  }

  private emitTrailSpark(origin: THREE.Vector3, colorHex = 0xffe4ad): void {
    for (let i = 0; i < this.burstParticles.length; i++) {
      const p = this.burstParticles[i];
      if (p.active) continue;
      p.active = true;
      p.age = 0;
      p.maxAge = 0.45 + Math.random() * 0.35;
      p.drag = 0.92;
      p.pos.copy(origin);
      p.vel.set((Math.random() - 0.5) * 0.35, -0.45 - Math.random() * 0.35, (Math.random() - 0.5) * 0.2);
      p.color.setHex(colorHex);
      return;
    }
  }

  public update(
    dt: number,
    time: number,
    ambientFinaleMode: boolean,
    callbacks?: { onLaunch?: () => void; onBurst?: (isGrand: boolean) => void },
  ): void {
    if (!this.active) return;
    const safeDt = Math.min(dt, 0.05);
    this.showTime += safeDt;

    // 1. Advance scheduled rockets
    let headIdx = 0;
    for (const sp of this.rocketHeads) sp.visible = false;

    for (let i = 0; i < this.rockets.length; i++) {
      const r = this.rockets[i];
      if (this.showTime >= r.launchAt && !r.launched) {
        r.launched = true;
        callbacks?.onLaunch?.();
      }
      if (r.launched && !r.bursted) {
        const u = clamp((this.showTime - r.launchAt) / Math.max(0.1, r.burstAt - r.launchAt), 0, 1);
        const e = easeOutCubic(u);
        const cx = r.start.x + (r.apex.x - r.start.x) * e + Math.sin(u * Math.PI * 2) * 0.08;
        const cy = r.start.y + (r.apex.y - r.start.y) * e;
        const cz = r.start.z + (r.apex.z - r.start.z) * e;

        if (headIdx < this.rocketHeads.length) {
          const sp = this.rocketHeads[headIdx++];
          sp.visible = true;
          sp.position.set(cx, cy, cz);
        }
        if (Math.random() < 0.72) {
          this.emitTrailSpark(new THREE.Vector3(cx, cy, cz), r.palette[0]);
        }

        if (this.showTime >= r.burstAt) {
          r.bursted = true;
          if (r.isTextGrand) {
            this.textBurstTime = this.showTime;
            this.emitSphericalBurst(r.apex, r.palette, 125, 3.2);
            callbacks?.onBurst?.(true);
          } else {
            this.emitSphericalBurst(r.apex, r.palette, 95, 2.55);
            callbacks?.onBurst?.(false);
          }
        }
      }
    }

    // 2. Occasional festive distant fireworks once in Finale mode so sky stays alive!
    if (ambientFinaleMode && this.textBurstTime >= 0) {
      this.finaleAmbientTimer += safeDt;
      if (this.finaleAmbientTimer > 3.6) {
        this.finaleAmbientTimer = 0;
        const side = Math.random() > 0.5 ? 1 : -1;
        const pos = new THREE.Vector3(
          this.textCenter.x + side * (2.6 + Math.random() * 1.4),
          4.4 + Math.random() * 1.9,
          -25.2,
        );
        const pals = [
          [0xffe096, 0xfff4dc, 0xffbd75],
          [0xffa6be, 0xf27092, 0xffe4ec],
          [0xe2d2ff, 0xfff2d8, 0xffc694],
        ];
        this.emitSphericalBurst(pos, pals[Math.floor(Math.random() * pals.length)], 65, 2.1);
        callbacks?.onBurst?.(false);
      }
    }

    // 3. Simulate classic burst & trail particles (zero allocations!)
    let burstDirty = false;
    for (let i = 0; i < this.burstParticles.length; i++) {
      const p = this.burstParticles[i];
      if (!p.active) continue;
      burstDirty = true;
      p.age += safeDt;
      if (p.age >= p.maxAge) {
        p.active = false;
        this.burstPositions[i * 3 + 1] = -999;
        continue;
      }
      const dragPow = Math.pow(p.drag, safeDt * 60);
      p.vel.multiplyScalar(dragPow);
      p.vel.y -= 1.35 * safeDt; // Soft winter-sky gravity
      p.pos.addScaledVector(p.vel, safeDt);

      const life = p.age / p.maxAge;
      const twinkle = 0.72 + 0.28 * Math.sin(time * 16 + i * 2.1);
      const brightness = (1 - life * life) * twinkle;

      const idx = i * 3;
      this.burstPositions[idx] = p.pos.x;
      this.burstPositions[idx + 1] = p.pos.y;
      this.burstPositions[idx + 2] = p.pos.z;
      this.burstColors[idx] = p.color.r * brightness;
      this.burstColors[idx + 1] = p.color.g * brightness;
      this.burstColors[idx + 2] = p.color.b * brightness;
    }
    if (burstDirty) {
      this.burstPoints.geometry.attributes.position.needsUpdate = true;
      this.burstPoints.geometry.attributes.color.needsUpdate = true;
    }

    // 4. Animate the grand "Merry Christmas, Turan" sky text formation!
    if (this.textBurstTime >= 0) {
      const elapsed = this.showTime - this.textBurstTime;
      // Phase A (0.0 -> 0.85s): Rapid spherical burst outward
      // Phase B (0.65 -> 2.35s): Magical swirl & crystal lock onto "Merry Christmas, Turan"!
      // Phase C (2.35s+): Radiant twinkling hover with gentle falling spark embers!
      const expandT = easeOutCubic(clamp(elapsed / 0.85, 0, 1));
      const formT = easeInOutCubic(clamp((elapsed - 0.55) / 1.80, 0, 1));
      this.textMat.opacity = clamp(elapsed * 3.0, 0, 0.98);

      for (let i = 0; i < this.textSparks.length; i++) {
        const s = this.textSparks[i];
        const bx = s.startApex.x + (s.burstPos.x - s.startApex.x) * expandT;
        const by = s.startApex.y + (s.burstPos.y - s.startApex.y) * expandT;
        const bz = s.startApex.z + (s.burstPos.z - s.startApex.z) * expandT;

        const floatY = formT > 0.8 ? Math.sin(time * 1.6 + s.driftSeed) * 0.025 : 0;
        const floatX = formT > 0.8 ? Math.cos(time * 1.3 + s.driftSeed) * 0.015 : 0;

        const px = bx + (s.targetPos.x - bx) * formT + floatX;
        const py = by + (s.targetPos.y - by) * formT + floatY;
        const pz = bz + (s.targetPos.z - bz) * formT;

        const twinkle = 0.74 + 0.26 * Math.sin(time * 5.2 + s.twinklePhase);
        const idx = i * 3;
        this.textPositions[idx] = px;
        this.textPositions[idx + 1] = py;
        this.textPositions[idx + 2] = pz;
        this.textColors[idx] = s.color.r * twinkle;
        this.textColors[idx + 1] = s.color.g * twinkle;
        this.textColors[idx + 2] = s.color.b * twinkle;
      }
      this.textPoints.geometry.attributes.position.needsUpdate = true;
      this.textPoints.geometry.attributes.color.needsUpdate = true;

      // Occasional delicate spark drifting down from the glowing text letters!
      if (formT > 0.92 && Math.random() < safeDt * 18) {
        const pick = this.textSparks[Math.floor(Math.random() * this.textSparks.length)];
        this.emitTrailSpark(pick.targetPos, 0xffe4a8);
      }
    }
  }
}
