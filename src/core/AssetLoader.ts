import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

export interface LoadedAssets {
  girlfriend: GLTF | null;
  boyfriend: GLTF | null;
  roseBloom: GLTF | null;
  bouquetWrap: GLTF | null;
  propsWorld: GLTF | null;
  giftBox: GLTF | null;
}

interface ModelManifest {
  autoLoadAll?: boolean;
  available?: string[];
}

export class AssetLoader {
  private loader = new GLTFLoader();
  private cache = new Map<string, Promise<GLTF | null>>();
  private manifestPromise: Promise<ModelManifest> | null = null;

  private async getManifest(): Promise<ModelManifest> {
    if (!this.manifestPromise) {
      this.manifestPromise = fetch('./models/manifest.json')
        .then((res) => (res.ok ? (res.json() as Promise<ModelManifest>) : { autoLoadAll: false, available: [] }))
        .catch(() => ({ autoLoadAll: false, available: [] }));
    }
    return this.manifestPromise;
  }

  private async isModelAvailable(filename: string): Promise<boolean> {
    const manifest = await this.getManifest();
    if (manifest.autoLoadAll) return true;
    return Array.isArray(manifest.available) && manifest.available.includes(filename);
  }

  public async loadGLB(url: string): Promise<GLTF | null> {
    const filename = url.split('/').pop() ?? url;
    const available = await this.isModelAvailable(filename);
    if (!available) return null;

    const existing = this.cache.get(url);
    if (existing) return existing;

    const promise = new Promise<GLTF | null>((resolve) => {
      this.loader.load(
        url,
        (gltf) => {
          // Ensure meshes cast/receive soft shadows and use crisp sRGB textures
          gltf.scene.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              const mesh = obj as THREE.Mesh;
              mesh.castShadow = true;
              mesh.receiveShadow = true;
            }
          });
          resolve(gltf);
        },
        undefined,
        (err) => {
          console.warn(`[AssetLoader] Fallback stand-in active for ${url}:`, err);
          resolve(null);
        },
      );
    });

    this.cache.set(url, promise);
    return promise;
  }

  /**
   * Progressive loading:
   * 1. Critical assets needed for Chapter 1 opening load first so the user enters quickly.
   * 2. Upcoming environment/character assets preload seamlessly in the background.
   */
  public async loadCritical(): Promise<{
    girlfriend: GLTF | null;
    roseBloom: GLTF | null;
    propsWorld: GLTF | null;
    giftBox: GLTF | null;
  }> {
    const [girlfriend, roseBloom, propsWorld, giftBox] = await Promise.all([
      this.loadGLB('./models/girlfriend.glb'),
      this.loadGLB('./models/rose_bloom.glb'),
      this.loadGLB('./models/props_world.glb'),
      this.loadGLB('./models/gift_box.glb'),
    ]);
    return { girlfriend, roseBloom, propsWorld, giftBox };
  }

  public async loadSecondary(): Promise<{
    boyfriend: GLTF | null;
    bouquetWrap: GLTF | null;
  }> {
    const [boyfriend, bouquetWrap] = await Promise.all([
      this.loadGLB('./models/boyfriend.glb'),
      this.loadGLB('./models/bouquet_wrap.glb'),
    ]);
    return { boyfriend, bouquetWrap };
  }

  public static cloneSkinned(source: THREE.Object3D): THREE.Object3D {
    return SkeletonUtils.clone(source);
  }

  public static extractProp(propsGltf: GLTF | null, name: string): THREE.Object3D | null {
    if (!propsGltf) return null;
    const node = propsGltf.scene.getObjectByName(name);
    if (!node) return null;
    const cloned = node.clone(true);
    cloned.position.set(0, 0, 0);
    cloned.rotation.set(0, 0, 0);
    return cloned;
  }
}
