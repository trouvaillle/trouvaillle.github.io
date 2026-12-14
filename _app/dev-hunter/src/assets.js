// Asset loading: GLB models (Kenney, CC0) and Poly Haven textures.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MODELS, TEXTURES } from './config.js';

const KIT_TUNING = {
  car: { metalness: 0.42, roughness: 0.3, env: 1.05 },
  commercial: { metalness: 0.05, roughness: 0.78, env: 0.7 },
  suburban: { metalness: 0.02, roughness: 0.86, env: 0.6 },
  industrial: { metalness: 0.12, roughness: 0.72, env: 0.7 },
  roads: { metalness: 0.18, roughness: 0.62, env: 0.8 },
  nature: { metalness: 0.0, roughness: 0.9, env: 0.5 },
  default: { metalness: 0.08, roughness: 0.78, env: 0.7 },
};

function kitFor(path) {
  if (path.startsWith('car/')) return 'car';
  if (path.startsWith('city-commercial/')) return 'commercial';
  if (path.startsWith('city-suburban/')) return 'suburban';
  if (path.startsWith('city-industrial/')) return 'industrial';
  if (path.startsWith('city-roads/') || path.startsWith('racing/') || path.startsWith('retro-urban/')) return 'roads';
  if (path.startsWith('nature/')) return 'nature';
  return 'default';
}

export class AssetLibrary {
  constructor(renderer) {
    this.renderer = renderer;
    this.models = new Map();
    this.textures = new Map();
    this.failed = [];
    this.maxAnisotropy = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 4;
    this.baseUrl = new URL('../models/', import.meta.url);
    this.textureUrl = new URL('../', import.meta.url);
  }

  async load(onProgress = () => {}) {
    const manager = new THREE.LoadingManager();
    let lastReport = 0;
    manager.onProgress = (_url, loaded, total) => {
      const pct = total ? loaded / total : 0;
      if (pct - lastReport > 0.005 || pct === 1) {
        lastReport = pct;
        onProgress(pct);
      }
    };

    const gltfLoader = new GLTFLoader(manager);
    const textureLoader = new THREE.TextureLoader(manager);

    const modelJobs = [];
    for (const [key, path] of Object.entries(MODELS.cars)) modelJobs.push([key, path]);
    for (const [key, path] of Object.entries(MODELS.buildings)) modelJobs.push([key, path]);
    for (const [key, path] of Object.entries(MODELS.props)) modelJobs.push([key, path]);

    const textureJobs = [
      ['sky', TEXTURES.sky, true],
      ['asphalt', TEXTURES.asphalt, true],
      ['asphaltNormal', TEXTURES.asphaltNormal, false],
      ['asphaltRough', TEXTURES.asphaltRough, false],
      ['concrete', TEXTURES.concrete, true],
      ['concreteNormal', TEXTURES.concreteNormal, false],
      ['grass', TEXTURES.grass, true],
      ['grassNormal', TEXTURES.grassNormal, false],
    ];

    const modelPromises = modelJobs.map(([key, path]) =>
      new Promise((resolve) => {
        gltfLoader.load(
          new URL(path, this.baseUrl).href,
          (gltf) => {
            this.models.set(key, this.prepareModel(key, path, gltf.scene));
            resolve();
          },
          undefined,
          (error) => {
            this.failed.push({ key, path, error: String(error && error.message ? error.message : error) });
            resolve();
          },
        );
      }),
    );

    const texturePromises = textureJobs.map(([key, path, srgb]) =>
      new Promise((resolve) => {
        textureLoader.load(
          new URL(path, this.textureUrl).href,
          (tex) => {
            tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
            tex.anisotropy = this.maxAnisotropy;
            tex.wrapS = THREE.RepeatWrapping;
            tex.wrapT = THREE.RepeatWrapping;
            this.textures.set(key, tex);
            resolve();
          },
          undefined,
          () => {
            this.failed.push({ key, path, error: 'texture' });
            resolve();
          },
        );
      }),
    );

    await Promise.all([...modelPromises, ...texturePromises]);
    onProgress(1);
    return this;
  }

  prepareModel(key, path, scene) {
    const kit = KIT_TUNING[kitFor(path)];
    const materials = new Set();
    scene.updateWorldMatrix(true, true);
    scene.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.castShadow = true;
      obj.receiveShadow = true;
      const list = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of list) {
        if (!mat || materials.has(mat)) continue;
        materials.add(mat);
        if (mat.map) mat.map.anisotropy = this.maxAnisotropy;
        if ('metalness' in mat) mat.metalness = kit.metalness;
        if ('roughness' in mat) mat.roughness = kit.roughness;
        if ('envMapIntensity' in mat) mat.envMapIntensity = kit.env;
        if (mat.side === THREE.DoubleSide) mat.side = THREE.FrontSide;
        mat.needsUpdate = true;
      }
    });
    const box = new THREE.Box3().setFromObject(scene);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    return {
      key,
      path,
      scene,
      size,
      center,
      box,
      wheels: scene.children.filter((c) => /wheel/i.test(c.name)),
    };
  }

  has(key) {
    return this.models.has(key);
  }

  model(key) {
    return this.models.get(key) || null;
  }

  /** Clone a model template (geometry and materials are shared, transforms are not). */
  clone(key) {
    const entry = this.models.get(key);
    if (!entry) return null;
    return entry.scene.clone(true);
  }

  texture(key) {
    return this.textures.get(key) || null;
  }

  dispose() {
    const seenGeo = new Set();
    const seenMat = new Set();
    for (const entry of this.models.values()) {
      entry.scene.traverse((obj) => {
        if (obj.geometry && !seenGeo.has(obj.geometry)) {
          seenGeo.add(obj.geometry);
          obj.geometry.dispose();
        }
        const list = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
        for (const mat of list) {
          if (seenMat.has(mat)) continue;
          seenMat.add(mat);
          mat.dispose();
        }
      });
    }
    for (const tex of this.textures.values()) tex.dispose();
    this.models.clear();
    this.textures.clear();
  }
}

/* -------------------------------------------------------------------------- */
/* Public helpers                                                            */
/* -------------------------------------------------------------------------- */

/** Fit a cloned model inside a width / length / height box, resting on y = 0. */
export function fitModel(object, size, target) {
  const sx = target.width ? target.width / Math.max(0.0001, size.x) : null;
  const sz = target.length ? target.length / Math.max(0.0001, size.z) : null;
  const sy = target.height ? target.height / Math.max(0.0001, size.y) : null;
  const scaleX = sx || sy || sz || 1;
  const scaleY = sy || scaleX;
  const scaleZ = sz || sx || sy || 1;
  object.scale.set(scaleX, scaleY, scaleZ);
  return object;
}

export function modelTextureCount(scene) {
  let n = 0;
  scene.traverse((obj) => {
    if (obj.isMesh && obj.material && obj.material.map) n += 1;
  });
  return n;
}
