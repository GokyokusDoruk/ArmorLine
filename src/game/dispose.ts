import * as THREE from 'three';

/** Marks geometry/material that outlive a battle (the theme model cache); disposeObject leaves them alone. */
export function markShared(resource: THREE.BufferGeometry | THREE.Material): void {
  resource.userData.shared = true;
}

/** Frees GPU resources under `root`: instance buffers, and geometry/materials not marked shared. */
export function disposeObject(root: THREE.Object3D): void {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
    if (m.geometry && !m.geometry.userData.shared) m.geometry.dispose();
    const mats = m.material as THREE.Material | THREE.Material[] | undefined;
    for (const mat of Array.isArray(mats) ? mats : mats ? [mats] : []) if (!mat.userData.shared) mat.dispose();
  });
}
