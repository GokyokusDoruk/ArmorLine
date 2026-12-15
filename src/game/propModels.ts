import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { markShared } from './dispose';
import { PROP_SETS, PROP_URLS, type PropSet, type PropSetKey } from './propCatalog';
import { fitScale, type PropPlacement } from './props';

export interface PropModel {
  /** Model normalized so its base sits on y=0 and it is centered on x/z. */
  root: THREE.Object3D;
  size: { w: number; h: number; d: number };
}

export interface LoadedPropSet {
  key: PropSetKey;
  models: Map<string, PropModel>;
}

type Loader = (url: string) => Promise<THREE.Object3D>;

const gltfLoad: Loader = async (url) => (await new GLTFLoader().loadAsync(url)).scene;

/**
 * In-flight and finished loads per loader and theme. Each caller applies its own timeout, and a load
 * that outlives one caller's timeout keeps going for the next. Failed loads are dropped so they retry.
 */
const cache = new Map<Loader, Map<PropSetKey, Promise<LoadedPropSet>>>();

function normalize(scene: THREE.Object3D): PropModel {
  // Kenney's Nature Kit exports metallicFactor 1; with no environment map that renders black.
  // Cached across battles, so Battle.dispose must not free them (see markShared).
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.geometry) markShared(mesh.geometry);
    const mats = mesh.material;
    for (const m of Array.isArray(mats) ? mats : mats ? [mats] : []) {
      markShared(m);
      const std = m as THREE.MeshStandardMaterial;
      if (std.isMeshStandardMaterial) std.metalness = Math.min(std.metalness, 0.1);
    }
  });
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(scene);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  scene.position.set(-center.x, -box.min.y, -center.z);
  const root = new THREE.Group();
  root.add(scene);
  root.updateMatrixWorld(true);
  return { root, size: { w: Math.max(size.x, 1e-3), h: Math.max(size.y, 1e-3), d: Math.max(size.z, 1e-3) } };
}

async function loadAll(key: PropSetKey, loader: Loader, catalog: { set: PropSet; urls: Record<string, string> }) {
  const { set, urls } = catalog;
  const names = [...new Set([...set.block, ...set.wall, ...set.low, ...set.decor, ...set.skyline])];
  const models = new Map<string, PropModel>();
  await Promise.all(
    names.map(async (n) => {
      const url = urls[n];
      if (!url) throw new Error(`missing prop file ${key}/${n}`);
      models.set(n, normalize(await loader(url)));
    }),
  );
  return { key, models };
}

/**
 * Loads one theme's models (cached). Resolves to null on error or after `timeoutMs`,
 * so the battle can start with plain boxes instead.
 */
export function loadPropSet(
  key: PropSetKey,
  timeoutMs = 4000,
  loader: Loader = gltfLoad,
  catalog = { set: PROP_SETS[key], urls: PROP_URLS[key] },
): Promise<LoadedPropSet | null> {
  let byKey = cache.get(loader);
  if (!byKey) cache.set(loader, (byKey = new Map()));
  let load = byKey.get(key);
  if (!load) {
    load = loadAll(key, loader, catalog);
    byKey.set(key, load);
    load.catch((e) => {
      byKey!.delete(key);
      console.warn('Harita modelleri yüklenemedi:', e);
    });
  }
  const pending = load;
  return new Promise<LoadedPropSet | null>((resolve) => {
    const timer = setTimeout(() => resolve(null), timeoutMs);
    pending.then(
      (s) => {
        clearTimeout(timer);
        resolve(s);
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      },
    );
  });
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/** Matrix placing a model: solid ones stretched into their box, decor scaled uniformly to its size. */
function placementMatrix(p: PropPlacement, size: PropModel['size'], out: THREE.Matrix4): THREE.Matrix4 {
  if (p.solid) {
    // A quarter turn puts the model's local X along world Z, so swap the box's world w/d.
    const quarter = Math.abs(Math.round(p.yaw / (Math.PI / 2))) % 2 === 1;
    const box = quarter ? { w: p.d, h: p.h, d: p.w } : p;
    const s = fitScale(size, box);
    _s.set(s.x, s.y, s.z);
  } else {
    const k = p.w / Math.max(size.w, size.h, size.d);
    _s.set(k, k, k);
  }
  _q.setFromAxisAngle(UP, p.yaw);
  _p.set(p.x, p.y, p.z);
  return out.compose(_p, _q, _s);
}

/** One InstancedMesh per mesh of each used model. */
export function buildProps(placements: PropPlacement[], set: LoadedPropSet, castShadow: boolean): THREE.Group {
  const group = new THREE.Group();
  const byModel = new Map<string, PropPlacement[]>();
  for (const p of placements) {
    if (!set.models.has(p.model)) continue;
    const list = byModel.get(p.model) ?? [];
    list.push(p);
    byModel.set(p.model, list);
  }
  for (const [name, list] of byModel) {
    const model = set.models.get(name)!;
    const solid = list[0].solid;
    model.root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const local = mesh.matrixWorld; // relative to the normalized root, which sits at the origin
      const inst = new THREE.InstancedMesh(mesh.geometry, mesh.material, list.length);
      list.forEach((p, i) => inst.setMatrixAt(i, placementMatrix(p, model.size, _m).multiply(local)));
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      inst.castShadow = castShadow && solid;
      inst.receiveShadow = castShadow;
      group.add(inst);
    });
  }
  return group;
}
