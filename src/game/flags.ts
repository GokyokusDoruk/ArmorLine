import * as THREE from 'three';
import type { Nation } from '../data/tanks';

/**
 * National flags painted on the tanks, drawn on a canvas (no image files). 3:2 ratio.
 * Germany uses today's black-red-gold flag.
 */
const W = 192;
const H = 128;

function drawFlag(ctx: CanvasRenderingContext2D, nation: Nation): void {
  const rect = (c: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };
  switch (nation) {
    case 'france':
      rect('#0055a4', 0, 0, W / 3, H);
      rect('#ffffff', W / 3, 0, W / 3, H);
      rect('#ef4135', (2 * W) / 3, 0, W / 3 + 1, H);
      break;
    case 'germany':
      rect('#000000', 0, 0, W, H / 3);
      rect('#dd0000', 0, H / 3, W, H / 3);
      rect('#ffce00', 0, (2 * H) / 3, W, H / 3 + 1);
      break;
    case 'usa': {
      for (let i = 0; i < 13; i++) rect(i % 2 === 0 ? '#b22234' : '#ffffff', 0, (i * H) / 13, W, H / 13 + 1);
      const cw = W * 0.4;
      const ch = (H * 7) / 13;
      rect('#3c3b6e', 0, 0, cw, ch);
      ctx.fillStyle = '#ffffff';
      for (let r = 0; r < 5; r++) {
        for (let c = 0; c < 6; c++) {
          ctx.beginPath();
          ctx.arc(cw * (0.09 + c * 0.164), ch * (0.12 + r * 0.19), 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }
    case 'uk': {
      rect('#012169', 0, 0, W, H);
      ctx.lineCap = 'butt';
      const diag = (color: string, width: number) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(W, H);
        ctx.moveTo(W, 0);
        ctx.lineTo(0, H);
        ctx.stroke();
      };
      diag('#ffffff', 26);
      diag('#c8102e', 9);
      rect('#ffffff', W / 2 - 21, 0, 42, H);
      rect('#ffffff', 0, H / 2 - 21, W, 42);
      rect('#c8102e', W / 2 - 13, 0, 26, H);
      rect('#c8102e', 0, H / 2 - 13, W, 26);
      break;
    }
    case 'ussr': {
      rect('#cc0000', 0, 0, W, H);
      ctx.fillStyle = '#ffd700';
      ctx.font = `bold ${Math.round(H * 0.42)}px serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('☭', W * 0.2, H * 0.36);
      // small star above the hammer and sickle
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 8 : 3.4;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        ctx.lineTo(W * 0.2 + Math.cos(a) * r, H * 0.1 + Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.strokeStyle = '#ffd700';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      break;
    }
  }
  // thin dark border so the flag reads on any paint
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, W - 4, H - 4);
}

const cache = new Map<Nation, THREE.Texture>();

export function flagTexture(nation: Nation): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  let t = cache.get(nation);
  if (!t) {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    drawFlag(ctx, nation);
    t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    cache.set(nation, t);
  }
  return t;
}

