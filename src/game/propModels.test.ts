import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { PropSet } from './propCatalog';
import { buildProps, loadPropSet } from './propModels';
import type { PropPlacement } from './props';

const SET: PropSet = { block: ['b.glb'], wall: ['w.glb'], low: ['l.glb'], decor: ['d.glb'], skyline: ['s.glb'] };
const URLS: Record<string, string> = { 'b.glb': 'u/b', 'w.glb': 'u/w', 'l.glb': 'u/l', 'd.glb': 'u/d', 's.glb': 'u/s' };
const catalog = { set: SET, urls: URLS };

/** A 2x2x2 box sitting on y=0, centered on x/z. */
function fakeModel(): THREE.Object3D {
  const g = new THREE.Group();
  const geo = new THREE.BoxGeometry(2, 2, 2);
  geo.translate(0, 1, 0);
  g.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial()));
  return g;
}

describe('loadPropSet', () => {
  it('loads and measures', async () => {
    const set = await loadPropSet('ruins', 1000, async () => fakeModel(), catalog);
    expect(set).not.toBeNull();
    for (const name of Object.keys(URLS)) {
      const m = set!.models.get(name);
      expect(m, name).toBeDefined();
      expect(m!.size.w).toBeCloseTo(2);
      expect(m!.size.h).toBeCloseTo(2);
      expect(m!.size.d).toBeCloseTo(2);
    }
  });

  it('fully metallic materials are made matte', async () => {
    const metal = () => {
      const g = fakeModel();
      ((g.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial).metalness = 1;
      return Promise.resolve(g);
    };
    const set = await loadPropSet('ruins', 1000, metal, catalog);
    set!.models.get('b.glb')!.root.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (m) expect(m.metalness).toBeLessThanOrEqual(0.1);
    });
  });

  it('times out to null', async () => {
    const t0 = Date.now();
    const set = await loadPropSet('desert', 50, () => new Promise<THREE.Object3D>(() => {}), catalog);
    expect(set).toBeNull();
    expect(Date.now() - t0).toBeLessThan(200);
  });

  it('a slow earlier load does not stretch a later timeout', async () => {
    const never = () => new Promise<THREE.Object3D>(() => {});
    void loadPropSet('winter', 30000, never, catalog); // e.g. the garage prefetch
    const t0 = Date.now();
    const set = await loadPropSet('winter', 50, never, catalog);
    expect(set).toBeNull();
    expect(Date.now() - t0).toBeLessThan(200);
  });

  it('a load that outlives its timeout is kept for the next call', async () => {
    let calls = 0;
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const slow = async () => {
      calls++;
      await gate;
      return fakeModel();
    };
    expect(await loadPropSet('desert', 20, slow, catalog)).toBeNull();
    const callsAfterFirst = calls;
    release();
    const set = await loadPropSet('desert', 1000, slow, catalog);
    expect(set).not.toBeNull();
    expect(calls).toBe(callsAfterFirst);
  });

  it('fails to null', async () => {
    const set = await loadPropSet('industrial', 1000, async () => Promise.reject(new Error('404')), catalog);
    expect(set).toBeNull();
  });
});

describe('buildProps', () => {
  it('instances per model', async () => {
    const set = await loadPropSet('winter', 1000, async () => fakeModel(), catalog);
    const places: PropPlacement[] = [0, 1, 2].map((i) => ({
      model: 'b.glb', x: i * 10, y: 1 + i, z: -i * 5, yaw: 0, w: 4, h: 6, d: 4, solid: true,
    }));
    const group = buildProps(places, set!, true);
    const meshes: THREE.InstancedMesh[] = [];
    group.traverse((o) => {
      if ((o as THREE.InstancedMesh).isInstancedMesh) meshes.push(o as THREE.InstancedMesh);
    });
    expect(meshes).toHaveLength(1);
    expect(meshes[0].count).toBe(3);
    expect(meshes[0].castShadow).toBe(true);
    const m = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    places.forEach((p, i) => {
      meshes[0].getMatrixAt(i, m);
      pos.setFromMatrixPosition(m);
      expect(pos.x).toBeCloseTo(p.x);
      expect(pos.y).toBeCloseTo(p.y);
      expect(pos.z).toBeCloseTo(p.z);
    });
  });
});
