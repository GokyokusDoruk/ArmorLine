import * as THREE from 'three';
import { PROP_SETS } from './propCatalog';
import { buildProps, type LoadedPropSet } from './propModels';
import { planProps, type PropPlacement } from './props';
import type { MapTheme } from './themes';
import { ARENA_HALF, MAP, OBSTACLES, heightAt, rng } from './world';

export interface WorldView {
  /** Keeps the sun's shadow box centered on the player. */
  followShadow(target: THREE.Vector3): void;
}

export interface WorldOptions {
  quality: 'high' | 'low';
  props: LoadedPropSet | null;
}

const SHADOW_HALF = 40;

/** Dirt/sand/snow/asphalt look: theme base color with darker and lighter blotches and fine grain. */
function groundTexture(theme: MapTheme, seed: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const r = rng(seed);
  g.fillStyle = theme.ground.base;
  g.fillRect(0, 0, 256, 256);
  for (const [color, n, rad] of [
    [theme.ground.dark, 26, 28],
    [theme.ground.light, 20, 22],
  ] as const) {
    for (let i = 0; i < n; i++) {
      const x = r() * 256;
      const y = r() * 256;
      const rr = rad * (0.4 + r());
      g.globalAlpha = 0.18 + r() * 0.2;
      g.fillStyle = color;
      // draw wrapped so the texture tiles without seams
      for (const ox of [-256, 0, 256]) {
        for (const oy of [-256, 0, 256]) {
          g.beginPath();
          g.ellipse(x + ox, y + oy, rr, rr * (0.5 + r() * 0.5), r() * Math.PI, 0, Math.PI * 2);
          g.fill();
        }
      }
    }
  }
  for (let i = 0; i < 2600; i++) {
    g.globalAlpha = 0.12 + r() * 0.18;
    g.fillStyle = r() < 0.5 ? theme.ground.dark : theme.ground.light;
    g.fillRect(r() * 256, r() * 256, 1 + r() * 2, 1 + r() * 2);
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  const rep = Math.max(4, Math.round(ARENA_HALF / 8));
  t.repeat.set(rep, rep);
  t.anisotropy = 4;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function terrain(theme: MapTheme, receiveShadow: boolean): THREE.Mesh {
  const size = ARENA_HALF * 2 + 60;
  const geo = new THREE.PlaneGeometry(size, size, Math.round(size / 2.4), Math.round(size / 2.4));
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  let maxH = 0.001;
  for (let i = 0; i < pos.count; i++) {
    const h = heightAt(pos.getX(i), pos.getZ(i));
    pos.setY(i, h);
    maxH = Math.max(maxH, h);
  }
  for (let i = 0; i < pos.count; i++) {
    // valleys a bit darker, hilltops full brightness
    const k = 0.82 + 0.18 * Math.min(1, Math.max(0, pos.getY(i) / maxH));
    colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = k;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ map: groundTexture(theme, MAP.seed), vertexColors: true, roughness: 0.95, metalness: 0 }),
  );
  mesh.receiveShadow = receiveShadow;
  return mesh;
}

/** Plain boxes: used when the theme's models could not be loaded. */
function fallbackObstacles(theme: MapTheme, shadows: boolean): THREE.Group {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: theme.wall, roughness: 0.85, metalness: 0.05 });
  const lowMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(theme.wall).multiplyScalar(0.8), roughness: 0.9 });
  for (const o of OBSTACLES) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(o.maxX - o.minX, o.maxY - o.minY, o.maxZ - o.minZ), o.kind === 'low' ? lowMat : mat);
    m.position.set((o.minX + o.maxX) / 2, (o.minY + o.maxY) / 2, (o.minZ + o.maxZ) / 2);
    m.castShadow = m.receiveShadow = shadows;
    group.add(m);
  }
  return group;
}

function boundary(theme: MapTheme): THREE.Group {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: theme.wall, roughness: 0.9 });
  const len = ARENA_HALF * 2 + 4;
  for (let i = 0; i < 4; i++) {
    const horiz = i < 2;
    const s = i % 2 === 0 ? -1 : 1;
    const wall = new THREE.Mesh(new THREE.BoxGeometry(horiz ? len : 2, 4, horiz ? 2 : len), mat);
    wall.position.set(horiz ? 0 : s * (ARENA_HALF + 1), 1, horiz ? s * (ARENA_HALF + 1) : 0);
    group.add(wall);
  }
  return group;
}

/** Big shapes in a ring outside the arena so the horizon isn't empty. */
function skylinePlacements(models: string[], seed: number): PropPlacement[] {
  const r = rng(seed * 31 + 7);
  const out: PropPlacement[] = [];
  const n = 40;
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2 + r() * 0.08;
    const dist = ARENA_HALF * (1.3 + r() * 0.5);
    const s = 12 + r() * 18;
    const x = Math.cos(ang) * dist;
    const z = Math.sin(ang) * dist;
    out.push({ model: models[Math.floor(r() * models.length)] ?? '', x, y: heightAt(x, z) - 0.5, z, yaw: r() * Math.PI * 2, w: s, h: s, d: s, solid: false });
  }
  return out;
}

function fallbackSkyline(theme: MapTheme, seed: number): THREE.Group {
  const group = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ color: new THREE.Color(theme.wall).multiplyScalar(0.7) });
  const geo = new THREE.BoxGeometry(1, 1, 1);
  for (const p of skylinePlacements([''], seed)) {
    const m = new THREE.Mesh(geo, mat);
    m.scale.set(p.w * 0.8, p.h, p.w * 0.8);
    m.position.set(p.x, p.y + p.h / 2, p.z);
    group.add(m);
  }
  return group;
}

/** Draws the current map (MAP / OBSTACLES) into the scene. */
export function buildWorld(scene: THREE.Scene, opts: WorldOptions): WorldView {
  const theme = MAP.theme;
  const high = opts.quality === 'high';
  scene.background = new THREE.Color(theme.sky);
  scene.fog = new THREE.Fog(theme.fog, ARENA_HALF * theme.fogNear, ARENA_HALF * theme.fogFar);

  scene.add(new THREE.HemisphereLight(theme.hemi.sky, theme.hemi.ground, theme.hemi.intensity));
  const sun = new THREE.DirectionalLight(theme.sun.color, theme.sun.intensity);
  const sunDir = new THREE.Vector3(...theme.sun.dir).normalize();
  sun.position.copy(sunDir).multiplyScalar(120);
  scene.add(sun, sun.target);
  if (high) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    const cam = sun.shadow.camera;
    cam.left = cam.bottom = -SHADOW_HALF;
    cam.right = cam.top = SHADOW_HALF;
    cam.near = 1;
    cam.far = 260;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.04;
  }

  scene.add(terrain(theme, high));
  if (opts.props) {
    const set = PROP_SETS[opts.props.key];
    scene.add(buildProps(planProps(OBSTACLES, set, MAP.seed, high ? 1 : 0.5), opts.props, high));
    scene.add(buildProps(skylinePlacements(set.skyline, MAP.seed), opts.props, false));
  } else {
    scene.add(fallbackObstacles(theme, high));
    scene.add(fallbackSkyline(theme, MAP.seed));
  }
  scene.add(boundary(theme));

  return {
    followShadow(target: THREE.Vector3): void {
      if (!high) return;
      sun.target.position.set(target.x, 0, target.z);
      sun.position.copy(sunDir).multiplyScalar(120).add(sun.target.position);
    },
  };
}
