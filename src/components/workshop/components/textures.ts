import * as THREE from 'three';
import { getMaterial } from '../cad/materials';
import { MaterialId } from '../cad/types';

export interface ProceduralMaterialSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Generates crisp procedural PBR CanvasTextures (albedo + bump) with zero external 404 assets.
 */
export function buildMaterialTextures(
  materialId: MaterialId,
  maxAnisotropy: number,
): ProceduralMaterialSet | null {
  const def = getMaterial(materialId);
  if (def.kind === 'glass' || def.kind === 'metal') return null;

  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const rand = seededRandom(materialId.length * 1337 + def.colorHex.charCodeAt(1) * 31);

  ctx.fillStyle = def.colorHex;
  ctx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  if (def.kind === 'wood') {
    // Rich architectural straight + cathedral wood grain
    const base = new THREE.Color(def.colorHex);
    const grain = new THREE.Color(def.grainHex);
    for (let x = 0; x < size; x++) {
      const wave = Math.sin((x / size) * Math.PI * 10) * 0.15 + Math.sin((x / size) * Math.PI * 28) * 0.08;
      const noise = (rand() - 0.5) * 0.18;
      const t = Math.max(0, Math.min(1, 0.28 + wave + noise));
      const c = base.clone().lerp(grain, t);
      ctx.fillStyle = `rgb(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)})`;
      ctx.fillRect(x, 0, 1, size);

      const bv = Math.round(110 + (1 - t) * 40);
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(x, 0, 1, size);
    }
    // Fine open-pore streaks
    ctx.strokeStyle = def.grainHex;
    ctx.globalAlpha = 0.18;
    bCtx.strokeStyle = '#505050';
    bCtx.globalAlpha = 0.35;
    for (let i = 0; i < 65; i++) {
      const sx = rand() * size;
      const sy = rand() * size;
      const len = 40 + rand() * 140;
      const drift = (rand() - 0.5) * 6;
      ctx.lineWidth = 0.6 + rand() * 1.4;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(sx + drift, sy + len * 0.5, sx, sy + len);
      ctx.stroke();

      bCtx.lineWidth = ctx.lineWidth;
      bCtx.beginPath();
      bCtx.moveTo(sx, sy);
      bCtx.quadraticCurveTo(sx + drift, sy + len * 0.5, sx, sy + len);
      bCtx.stroke();
    }
    ctx.globalAlpha = 1;
    bCtx.globalAlpha = 1;
  } else if (def.kind === 'fluted') {
    // Vertical fluted MDF slats (real architectural reed relief)
    const slats = 16;
    const slatW = size / slats;
    const base = new THREE.Color(def.colorHex);
    const dark = new THREE.Color(def.grainHex);
    for (let i = 0; i < slats; i++) {
      const x0 = i * slatW;
      const grad = ctx.createLinearGradient(x0, 0, x0 + slatW, 0);
      grad.addColorStop(0, '#' + dark.getHexString());
      grad.addColorStop(0.18, '#' + base.clone().multiplyScalar(0.92).getHexString());
      grad.addColorStop(0.5, '#' + base.clone().multiplyScalar(1.06).getHexString());
      grad.addColorStop(0.82, '#' + base.clone().multiplyScalar(0.9).getHexString());
      grad.addColorStop(1, '#' + dark.clone().multiplyScalar(0.75).getHexString());
      ctx.fillStyle = grad;
      ctx.fillRect(x0, 0, slatW, size);

      const bGrad = bCtx.createLinearGradient(x0, 0, x0 + slatW, 0);
      bGrad.addColorStop(0, '#101010');
      bGrad.addColorStop(0.2, '#b0b0b0');
      bGrad.addColorStop(0.5, '#ffffff');
      bGrad.addColorStop(0.8, '#b0b0b0');
      bGrad.addColorStop(1, '#101010');
      bCtx.fillStyle = bGrad;
      bCtx.fillRect(x0, 0, slatW, size);
    }
  } else {
    // Subtle micro-stipple for matte MDF lacquer / HDF
    const base = new THREE.Color(def.colorHex);
    for (let i = 0; i < 2400; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const d = (rand() - 0.5) * 0.03;
      const c = base.clone().offsetHSL(0, 0, d);
      ctx.fillStyle = `rgb(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)})`;
      ctx.fillRect(x, y, 2, 2);

      const bv = Math.round(122 + rand() * 14);
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(x, y, 2, 2);
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = Math.min(8, maxAnisotropy);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = Math.min(8, maxAnisotropy);

  return { map, bumpMap };
}

/**
 * Soft radial contact shadow texture for grounded cabinet presence.
 */
export function buildContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 16, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.28)');
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.12)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Computes real-scale millimeter UVs on a BoxGeometry so resizing a panel NEVER stretches texture grain!
 * Also supports continuous grain world-space offsets across adjacent doors & drawers.
 */
export function applyRealScaleBoxUVs(
  geom: THREE.BoxGeometry,
  sxMm: number,
  syMm: number,
  szMm: number,
  tileWidthMm: number,
  tileHeightMm: number,
  grainAxis: 'x' | 'y' | 'z' | 'none',
  worldOffsetXmm = 0,
  worldOffsetYmm = 0,
) {
  const pos = geom.attributes.position;
  const norm = geom.attributes.normal;
  const uv = geom.attributes.uv;
  if (!pos || !norm || !uv) return;

  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const px = pos.getX(i) * 1000 + sxMm / 2 + worldOffsetXmm;
    const py = pos.getY(i) * 1000 + syMm / 2 + worldOffsetYmm;
    const pz = pos.getZ(i) * 1000 + szMm / 2;

    let u = 0;
    let v = 0;
    if (nx > 0.5) {
      u = pz / tileWidthMm;
      v = py / tileHeightMm;
    } else if (ny > 0.5) {
      if (grainAxis === 'x') {
        u = pz / tileWidthMm;
        v = px / tileHeightMm;
      } else {
        u = px / tileWidthMm;
        v = pz / tileHeightMm;
      }
    } else {
      if (grainAxis === 'x') {
        u = py / tileWidthMm;
        v = px / tileHeightMm;
      } else {
        u = px / tileWidthMm;
        v = py / tileHeightMm;
      }
    }
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
}
