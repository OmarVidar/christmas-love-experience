import * as THREE from 'three';
import { clamp, easeOutCubic } from '../core/Easing';

interface FloatingPetal {
  mesh: THREE.Mesh;
  active: boolean;
  vel: THREE.Vector3;
  rotSpeed: THREE.Vector3;
  age: number;
  maxAge: number;
  baseScale: number;
}

interface GoldenMote {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
}

/**
 * Atmospheric Winter & Romantic Particle Effects:
 * - Iconic Chapter 1 single hero drifting snowflake landing gently in snow
 * - Delicate bokeh-style snowfall across the miniature world (never visual noise!)
 * - Warm rising golden stardust motes for Christmas tree, flower blooms, and bouquet
 * - Sculpted 3D floating crimson/blush/ivory rose petals
 * - Expanding warm snow light ripple when the couple's hands connect
 */
export class EnvironmentEffects {
  public readonly group = new THREE.Group();

  // Chapter 1 Hero Snowflake
  public readonly heroSnowflake: THREE.Sprite;
  private heroSnowProgress = 0;
  private heroSnowActive = true;
  private heroSnowStart = new THREE.Vector3(0.18, 2.35, 20.6);
  private heroSnowEnd = new THREE.Vector3(0.0, 0.06, 20.7);

  // Ambient snowfall points
  private snowPoints: THREE.Points;
  private snowPositions: Float32Array;
  private snowDrifts: Float32Array;
  private snowCount: number;
  private snowOpacity = 0;
  public targetSnowOpacity = 0.0;
  public snowSpeedScale = 1.0;

  // Golden rising motes
  private motePoints: THREE.Points;
  private motePositions: Float32Array;
  private motes: GoldenMote[] = [];
  private readonly moteCount = 96;

  // 3D floating rose petals pool
  private petals: FloatingPetal[] = [];
  private petalMaterialCache = new Map<number, THREE.MeshStandardMaterial>();
  private petalGeo: THREE.BufferGeometry;

  // Expanding warm snow wave ring (Chapter 1 hand-connect!)
  private snowWaveMesh: THREE.Mesh;
  private snowWaveMat: THREE.MeshBasicMaterial;
  private snowWaveAge = -1;

  // Soft bokeh dot texture
  private softDotTex: THREE.CanvasTexture;

  constructor(snowCount = 180, petalPoolSize = 56) {
    this.snowCount = snowCount;
    this.softDotTex = this.createSoftBokehTexture();

    // 1. Chapter 1 Hero Snowflake
    const heroMat = new THREE.SpriteMaterial({
      map: this.createSnowflakeCrystalTexture(),
      color: 0xf7f1ec,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
    });
    this.heroSnowflake = new THREE.Sprite(heroMat);
    this.heroSnowflake.scale.set(0.13, 0.13, 1);
    this.heroSnowflake.position.copy(this.heroSnowStart);
    this.group.add(this.heroSnowflake);

    // 2. Delicate layered ambient snowfall
    const snowGeo = new THREE.BufferGeometry();
    this.snowPositions = new Float32Array(snowCount * 3);
    this.snowDrifts = new Float32Array(snowCount * 3);
    for (let i = 0; i < snowCount; i++) {
      this.snowPositions[i * 3] = (Math.random() - 0.5) * 26;
      this.snowPositions[i * 3 + 1] = Math.random() * 11 + 0.1;
      this.snowPositions[i * 3 + 2] = Math.random() * 52 - 26;
      this.snowDrifts[i * 3] = 0.25 + Math.random() * 0.45;     // Fall speed
      this.snowDrifts[i * 3 + 1] = Math.random() * Math.PI * 2; // Sway phase
      this.snowDrifts[i * 3 + 2] = 0.25 + Math.random() * 0.5;  // Sway amp
    }
    snowGeo.setAttribute('position', new THREE.BufferAttribute(this.snowPositions, 3));
    const snowMat = new THREE.PointsMaterial({
      map: this.softDotTex,
      color: 0xf4edf6,
      size: 0.16,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.snowPoints = new THREE.Points(snowGeo, snowMat);
    this.snowPoints.frustumCulled = false;
    this.group.add(this.snowPoints);

    // 3. Rising golden stardust motes (pooled)
    const moteGeo = new THREE.BufferGeometry();
    this.motePositions = new Float32Array(this.moteCount * 3);
    for (let i = 0; i < this.moteCount; i++) {
      this.motePositions[i * 3 + 1] = -999;
      this.motes.push({
        active: false,
        pos: new THREE.Vector3(0, -999, 0),
        vel: new THREE.Vector3(),
        age: 0,
        maxAge: 2,
      });
    }
    moteGeo.setAttribute('position', new THREE.BufferAttribute(this.motePositions, 3));
    const moteMat = new THREE.PointsMaterial({
      map: this.softDotTex,
      color: 0xffd596,
      size: 0.14,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.motePoints = new THREE.Points(moteGeo, moteMat);
    this.motePoints.frustumCulled = false;
    this.group.add(this.motePoints);

    // 4. Sculpted curved 3D petal pool
    this.petalGeo = this.createCurvedPetalGeometry();
    for (let i = 0; i < petalPoolSize; i++) {
      const mat = this.getPetalMaterial(0x7c1c31);
      const mesh = new THREE.Mesh(this.petalGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.petals.push({
        mesh,
        active: false,
        vel: new THREE.Vector3(),
        rotSpeed: new THREE.Vector3(),
        age: 0,
        maxAge: 4,
        baseScale: 1,
      });
    }

    // 5. Warm expanding snow light wave (Chapter 1 hand-touch reveal)
    this.snowWaveMat = new THREE.MeshBasicMaterial({
      map: this.createRingGlowTexture(),
      color: 0xffcf94,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.snowWaveMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.snowWaveMat);
    this.snowWaveMesh.rotation.x = -Math.PI * 0.5;
    this.snowWaveMesh.position.set(0, 0.04, 20.5);
    this.snowWaveMesh.visible = false;
    this.group.add(this.snowWaveMesh);
  }

  private getPetalMaterial(colorHex: number): THREE.MeshStandardMaterial {
    let mat = this.petalMaterialCache.get(colorHex);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({
        color: colorHex,
        roughness: 0.62,
        metalness: 0.02,
        side: THREE.DoubleSide,
      });
      this.petalMaterialCache.set(colorHex, mat);
    }
    return mat;
  }

  private createCurvedPetalGeometry(): THREE.BufferGeometry {
    const geo = new THREE.PlaneGeometry(0.085, 0.11, 4, 4);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      // Taper into teardrop petal + cup curve
      const yn = y / 0.055; // -1..1
      const widthScale = Math.max(0.2, Math.cos(yn * 1.15) * (yn < 0 ? 0.72 : 1.0));
      const nx = x * widthScale;
      const nz = -(nx * nx * 24 + y * y * 8);
      pos.setXYZ(i, nx, y, nz);
    }
    geo.computeVertexNormals();
    return geo;
  }

  private createSoftBokehTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, 'rgba(255,252,248,1)');
    g.addColorStop(0.4, 'rgba(255,248,242,0.72)');
    g.addColorStop(1, 'rgba(255,245,238,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }

  private createSnowflakeCrystalTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 58);
    g.addColorStop(0, 'rgba(255,252,248,0.95)');
    g.addColorStop(0.25, 'rgba(246,238,246,0.48)');
    g.addColorStop(1, 'rgba(246,238,246,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);

    // Delicate 6-fold snow crystal arms
    ctx.translate(64, 64);
    ctx.strokeStyle = 'rgba(255,252,250,0.92)';
    ctx.lineCap = 'round';
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 3);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -34);
      ctx.moveTo(0, -16);
      ctx.lineTo(-8, -24);
      ctx.moveTo(0, -16);
      ctx.lineTo(8, -24);
      ctx.moveTo(0, -25);
      ctx.lineTo(-5, -30);
      ctx.moveTo(0, -25);
      ctx.lineTo(5, -30);
      ctx.stroke();
      ctx.restore();
    }
    return new THREE.CanvasTexture(c);
  }

  private createRingGlowTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(64, 64, 22, 64, 64, 62);
    g.addColorStop(0, 'rgba(255,220,165,0)');
    g.addColorStop(0.62, 'rgba(255,214,155,0.65)');
    g.addColorStop(0.84, 'rgba(255,190,150,0.85)');
    g.addColorStop(1, 'rgba(255,180,145,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }

  public resetHeroSnowflake(): void {
    this.heroSnowProgress = 0;
    this.heroSnowActive = true;
    this.heroSnowflake.visible = true;
    (this.heroSnowflake.material as THREE.SpriteMaterial).opacity = 0.96;
    this.heroSnowflake.position.copy(this.heroSnowStart);
  }

  public hideHeroSnowflake(): void {
    this.heroSnowActive = false;
    this.heroSnowflake.visible = false;
  }

  public triggerSnowLightWave(origin: THREE.Vector3): void {
    this.snowWaveMesh.position.set(origin.x, 0.045, origin.z);
    this.snowWaveMesh.scale.set(0.3, 0.3, 1);
    this.snowWaveMesh.visible = true;
    this.snowWaveAge = 0;
  }

  public emitGoldenMotes(origin: THREE.Vector3, count = 12, spread = 0.5, rise = 0.7): void {
    let spawned = 0;
    for (const m of this.motes) {
      if (m.active) continue;
      m.active = true;
      m.age = 0;
      m.maxAge = 2.0 + Math.random() * 1.8;
      m.pos.set(
        origin.x + (Math.random() - 0.5) * spread,
        origin.y + Math.random() * 0.35,
        origin.z + (Math.random() - 0.5) * spread,
      );
      m.vel.set(
        (Math.random() - 0.5) * 0.22,
        rise * (0.65 + Math.random() * 0.75),
        (Math.random() - 0.5) * 0.22,
      );
      spawned++;
      if (spawned >= count) break;
    }
  }

  public emitPetals(origin: THREE.Vector3, count = 10, colorHex = 0x7c1c31, spread = 0.45, lift = 0.65): void {
    const mat = this.getPetalMaterial(colorHex);
    let spawned = 0;
    for (const p of this.petals) {
      if (p.active) continue;
      p.active = true;
      p.age = 0;
      p.maxAge = 3.2 + Math.random() * 2.4;
      p.baseScale = 0.75 + Math.random() * 0.65;
      p.mesh.material = mat;
      p.mesh.visible = true;
      p.mesh.position.set(
        origin.x + (Math.random() - 0.5) * spread,
        origin.y + Math.random() * 0.28,
        origin.z + (Math.random() - 0.5) * spread,
      );
      p.mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      p.vel.set(
        (Math.random() - 0.5) * 0.55,
        lift * (0.55 + Math.random() * 0.75),
        (Math.random() - 0.5) * 0.55,
      );
      p.rotSpeed.set(
        (Math.random() - 0.5) * 2.4,
        (Math.random() - 0.5) * 2.4,
        (Math.random() - 0.5) * 2.4,
      );
      spawned++;
      if (spawned >= count) break;
    }
  }

  public update(dt: number, time: number, reducedMotion: boolean): void {
    const safeDt = Math.min(dt, 0.05);

    // 1. Chapter 1 Hero Snowflake graceful S-drift landing on the snow patch
    if (this.heroSnowActive) {
      this.heroSnowProgress = clamp(this.heroSnowProgress + safeDt * (reducedMotion ? 0.55 : 0.34), 0, 1);
      const t = easeOutCubic(this.heroSnowProgress);
      const sway = Math.sin(this.heroSnowProgress * Math.PI * 2.6) * 0.24 * (1 - t);
      this.heroSnowflake.position.lerpVectors(this.heroSnowStart, this.heroSnowEnd, t);
      this.heroSnowflake.position.x += sway;
      (this.heroSnowflake.material as THREE.SpriteMaterial).rotation = time * 0.45;
      if (this.heroSnowProgress >= 0.92) {
        const fade = 1 - (this.heroSnowProgress - 0.92) / 0.08;
        (this.heroSnowflake.material as THREE.SpriteMaterial).opacity = Math.max(0, fade * 0.95);
        if (this.heroSnowProgress >= 1) {
          this.heroSnowActive = false;
          this.heroSnowflake.visible = false;
        }
      }
    }

    // 2. Ambient snowfall
    this.snowOpacity += (this.targetSnowOpacity - this.snowOpacity) * (1 - Math.exp(-2.2 * safeDt));
    const sMat = this.snowPoints.material as THREE.PointsMaterial;
    sMat.opacity = this.snowOpacity;
    const fallMul = (reducedMotion ? 0.32 : 1.0) * this.snowSpeedScale;
    for (let i = 0; i < this.snowCount; i++) {
      const idx = i * 3;
      const spd = this.snowDrifts[idx];
      const phase = this.snowDrifts[idx + 1];
      const amp = this.snowDrifts[idx + 2];
      this.snowPositions[idx + 1] -= spd * fallMul * safeDt;
      this.snowPositions[idx] += Math.sin(time * 0.75 + phase) * amp * 0.25 * safeDt;
      if (this.snowPositions[idx + 1] < 0.05) {
        this.snowPositions[idx + 1] = 10.5 + Math.random() * 1.5;
      }
    }
    this.snowPoints.geometry.attributes.position.needsUpdate = true;

    // 3. Golden stardust motes
    let motesDirty = false;
    for (let i = 0; i < this.motes.length; i++) {
      const m = this.motes[i];
      if (!m.active) continue;
      motesDirty = true;
      m.age += safeDt;
      if (m.age >= m.maxAge) {
        m.active = false;
        this.motePositions[i * 3 + 1] = -999;
        continue;
      }
      m.pos.x += (m.vel.x + Math.sin(time * 2.2 + i) * 0.08) * safeDt;
      m.pos.y += m.vel.y * safeDt;
      m.pos.z += (m.vel.z + Math.cos(time * 2.0 + i) * 0.08) * safeDt;
      this.motePositions[i * 3] = m.pos.x;
      this.motePositions[i * 3 + 1] = m.pos.y;
      this.motePositions[i * 3 + 2] = m.pos.z;
    }
    if (motesDirty) {
      this.motePoints.geometry.attributes.position.needsUpdate = true;
    }

    // 4. Floating 3D petals
    for (const p of this.petals) {
      if (!p.active) continue;
      p.age += safeDt;
      if (p.age >= p.maxAge) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      const life = p.age / p.maxAge;
      // Gentle buoyancy slowing upward velocity into slow fluttering drift
      p.vel.y = p.vel.y * (1 - safeDt * 0.9) - 0.14 * safeDt;
      p.mesh.position.x += (p.vel.x + Math.sin(time * 1.8 + p.baseScale * 6) * 0.14) * safeDt;
      p.mesh.position.y += p.vel.y * safeDt;
      p.mesh.position.z += (p.vel.z + Math.cos(time * 1.5 + p.baseScale * 4) * 0.12) * safeDt;
      p.mesh.rotation.x += p.rotSpeed.x * safeDt;
      p.mesh.rotation.y += p.rotSpeed.y * safeDt;
      p.mesh.rotation.z += p.rotSpeed.z * safeDt;

      const fadeScale = life < 0.12 ? life / 0.12 : life > 0.75 ? (1 - life) / 0.25 : 1;
      p.mesh.scale.setScalar(Math.max(0.001, p.baseScale * fadeScale));
    }

    // 5. Snow light wave ripple
    if (this.snowWaveAge >= 0) {
      this.snowWaveAge += safeDt;
      const dur = 1.9;
      if (this.snowWaveAge >= dur) {
        this.snowWaveAge = -1;
        this.snowWaveMesh.visible = false;
      } else {
        const u = this.snowWaveAge / dur;
        const r = 0.4 + easeOutCubic(u) * 7.8;
        this.snowWaveMesh.scale.set(r, r, 1);
        this.snowWaveMat.opacity = (1 - u) * 0.78;
      }
    }
  }
}
