import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { disposeObject } from './dispose';
import { buildProps, loadPropSet } from './propModels';
import type { PropSet } from './propCatalog';

const SET: PropSet = { block: ['b.glb'], wall: ['w.glb'], low: ['l.glb'], decor: ['d.glb'], skyline: ['s.glb'] };
const URLS: Record<string, string> = { 'b.glb': 'u/b', 'w.glb': 'u/w', 'l.glb': 'u/l', 'd.glb': 'u/d', 's.glb': 'u/s' };

describe('disposeObject', () => {
  it('frees instance buffers and own resources but keeps cached prop resources', async () => {
    const loader = async () => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()));
      return g;
    };
    const set = (await loadPropSet('ruins', 1000, loader, { set: SET, urls: URLS }))!;
    const props = buildProps([{ model: 'b.glb', x: 0, y: 0, z: 0, yaw: 0, w: 2, h: 2, d: 2, solid: true }], set, false);
    const inst = props.children[0] as THREE.InstancedMesh;
    const own = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    const scene = new THREE.Scene();
    scene.add(props, own);

    const events: string[] = [];
    inst.addEventListener('dispose', () => events.push('instances'));
    inst.geometry.addEventListener('dispose', () => events.push('shared geometry'));
    (inst.material as THREE.Material).addEventListener('dispose', () => events.push('shared material'));
    own.geometry.addEventListener('dispose', () => events.push('own geometry'));
    own.material.addEventListener('dispose', () => events.push('own material'));

    disposeObject(scene);

    expect(events.sort()).toEqual(['instances', 'own geometry', 'own material']);
  });
});
