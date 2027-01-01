import * as THREE from 'three';

export interface HoodMaterialLibrary {
  brushedSteel: THREE.MeshPhysicalMaterial;
  silverSteel: THREE.MeshPhysicalMaterial;
  darkTitaniumSteel: THREE.MeshPhysicalMaterial;
  brushedFaucetSteel: THREE.MeshPhysicalMaterial;
  chromeTrim: THREE.MeshPhysicalMaterial;
  copperAccent: THREE.MeshStandardMaterial;
  matteBlackSteel: THREE.MeshPhysicalMaterial;
  charcoalMatte: THREE.MeshPhysicalMaterial;
  pearlWhite: THREE.MeshPhysicalMaterial;
  darkChassis: THREE.MeshStandardMaterial;
  castIron: THREE.MeshStandardMaterial;
  burnerAluminum: THREE.MeshStandardMaterial;
  recessBlack: THREE.MeshStandardMaterial;
  blackGlass: THREE.MeshPhysicalMaterial;
  tintedClearGlass: THREE.MeshPhysicalMaterial;
  instaViewGlass: THREE.MeshPhysicalMaterial;
  fridgeInteriorGlow: THREE.MeshStandardMaterial;
  bottleGreen: THREE.MeshPhysicalMaterial;
  bottleOrange: THREE.MeshPhysicalMaterial;
  bottleCream: THREE.MeshStandardMaterial;
  aluminumFilter: THREE.MeshStandardMaterial;
  ledLens: THREE.MeshStandardMaterial;
  energySticker: THREE.MeshStandardMaterial;
  touchPanelDark: THREE.MeshStandardMaterial;
  blueLcdPanel: THREE.MeshStandardMaterial;
  tboxTouchStrip: THREE.MeshStandardMaterial;
  fridgeDisplayVertical: THREE.MeshStandardMaterial;
  fridgeDisplayHorizontal: THREE.MeshStandardMaterial;
  glassHob5Deck: THREE.MeshPhysicalMaterial;
  ceramicHob4Deck: THREE.MeshPhysicalMaterial;
  inductionHob4Deck: THREE.MeshPhysicalMaterial;
  gasFlameRing: THREE.MeshBasicMaterial;
  gasFlameGlow: THREE.MeshBasicMaterial;
  radiantCoilGlow: THREE.MeshBasicMaterial;
  gunmetalSink: THREE.MeshPhysicalMaterial;
  graniteBlack: THREE.MeshStandardMaterial;
  graniteBrown: THREE.MeshStandardMaterial;
  undercoatBlack: THREE.MeshStandardMaterial;
  perforatedSteel: THREE.MeshStandardMaterial;
  cuttingBoardSlate: THREE.MeshStandardMaterial;
  cuttingBoardWood: THREE.MeshStandardMaterial;
  washerDisplayPanel: THREE.MeshStandardMaterial;
  dishwasherDisplayPanel: THREE.MeshStandardMaterial;
  washerDrumGlass: THREE.MeshPhysicalMaterial;
  washerDrumSteel: THREE.MeshStandardMaterial;
  dispose: () => void;
}

function createBrushedMetalTexture(
  baseHex: string,
  streakLight: string,
  streakDark: string,
  anisotropy: number,
  vertical = false,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 512; i += 1) {
    const alpha = 0.04 + ((i * 37) % 13) * 0.011;
    ctx.fillStyle = i % 2 === 0 ? streakLight : streakDark;
    ctx.globalAlpha = alpha;
    if (vertical) {
      ctx.fillRect(i, 0, 1, 512);
    } else {
      ctx.fillRect(0, i, 512, 1);
    }
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = anisotropy;
  return tex;
}

function createBrushedRoughnessBumpTextures(
  minGray: number,
  maxGray: number,
  anisotropy: number,
  vertical = false,
): { roughnessMap: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const rCanvas = document.createElement('canvas');
  rCanvas.width = 512;
  rCanvas.height = 512;
  const rCtx = rCanvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = 512;
  bCanvas.height = 512;
  const bCtx = bCanvas.getContext('2d')!;

  const mid = Math.round((minGray + maxGray) * 0.5);
  rCtx.fillStyle = `rgb(${mid},${mid},${mid})`;
  rCtx.fillRect(0, 0, 512, 512);
  bCtx.fillStyle = 'rgb(128,128,128)';
  bCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 512; i += 1) {
    const t = ((i * 53 + 17) % 29) / 28;
    const g = Math.round(minGray + t * (maxGray - minGray));
    const bVal = Math.round(104 + t * 48);
    rCtx.fillStyle = `rgb(${g},${g},${g})`;
    bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    if (vertical) {
      rCtx.fillRect(i, 0, 1, 512);
      bCtx.fillRect(i, 0, 1, 512);
    } else {
      rCtx.fillRect(0, i, 512, 1);
      bCtx.fillRect(0, i, 512, 1);
    }
  }

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = anisotropy;

  return { roughnessMap, bumpMap };
}

function createMicroGrainRoughnessTexture(
  minGray: number,
  maxGray: number,
  anisotropy: number,
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const mid = Math.round((minGray + maxGray) * 0.5);
  ctx.fillStyle = `rgb(${mid},${mid},${mid})`;
  ctx.fillRect(0, 0, size, size);

  let seed = 9001;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 4000; i += 1) {
    const x = Math.floor(rand() * size);
    const y = Math.floor(rand() * size);
    const g = Math.round(minGray + rand() * (maxGray - minGray));
    ctx.fillStyle = `rgb(${g},${g},${g})`;
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = anisotropy;
  return tex;
}

function createAluminumMeshTextures(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  cCtx.fillStyle = '#aeb6bf';
  cCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#505050';
  bCtx.fillRect(0, 0, size, size);

  const step = 8;
  cCtx.lineWidth = 2;
  bCtx.lineWidth = 2.5;
  for (let i = -size; i < size * 2; i += step) {
    cCtx.strokeStyle = '#dde3ea';
    cCtx.beginPath();
    cCtx.moveTo(i, 0);
    cCtx.lineTo(i + size, size);
    cCtx.stroke();

    cCtx.strokeStyle = '#8b95a1';
    cCtx.beginPath();
    cCtx.moveTo(i + size, 0);
    cCtx.lineTo(i, size);
    cCtx.stroke();

    bCtx.strokeStyle = '#ebebeb';
    bCtx.beginPath();
    bCtx.moveTo(i, 0);
    bCtx.lineTo(i + size, size);
    bCtx.stroke();
    bCtx.beginPath();
    bCtx.moveTo(i + size, 0);
    bCtx.lineTo(i, size);
    bCtx.stroke();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 3);
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 3);
  bumpMap.anisotropy = anisotropy;

  return { map, bumpMap };
}

function createControlStripTexture(
  variant: 'dark-icons' | 'blue-lcd' | 'tbox-strip',
  anisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#090b0f';
  ctx.fillRect(0, 0, 512, 96);

  if (variant === 'blue-lcd') {
    ctx.fillStyle = '#155e9e';
    ctx.fillRect(156, 18, 200, 60);
    ctx.strokeStyle = '#60a5fa';
    ctx.lineWidth = 2;
    ctx.strokeRect(156, 18, 200, 60);

    ctx.fillStyle = '#e0f2fe';
    ctx.font = 'bold 28px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('02', 206, 48);

    ctx.fillRect(250, 52, 8, 12);
    ctx.fillRect(264, 44, 8, 20);
    ctx.fillRect(278, 36, 8, 28);
    ctx.fillStyle = '#93c5fd';
    ctx.fillRect(292, 28, 8, 36);

    ctx.fillStyle = '#cbd5e1';
    for (let i = 0; i < 5; i += 1) {
      ctx.beginPath();
      ctx.arc(176 + i * 40, 84, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.strokeStyle = '#e2e8f0';
    ctx.fillStyle = '#e2e8f0';
    ctx.lineWidth = 2.6;

    ctx.beginPath();
    ctx.arc(140, 48, 10, -Math.PI * 0.35, Math.PI * 1.35);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(140, 35);
    ctx.lineTo(140, 46);
    ctx.stroke();

    ctx.fillRect(178, 46, 16, 4);

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 28px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(variant === 'tbox-strip' ? '88' : '03', 256, 49);

    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(318, 46, 16, 4);
    ctx.fillRect(324, 40, 4, 16);

    ctx.beginPath();
    ctx.arc(372, 48, 8, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function createFridgeDisplayTexture(
  orientation: 'vertical' | 'horizontal',
  anisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = orientation === 'vertical' ? 96 : 512;
  canvas.height = orientation === 'vertical' ? 320 : 64;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#07090d';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  if (orientation === 'vertical') {
    ctx.fillStyle = '#7dd3fc';
    ctx.font = 'bold 26px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('-18', 48, 56);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 22px monospace';
    ctx.fillText('04°', 48, 112);

    ctx.fillStyle = '#94a3b8';
    for (let i = 0; i < 5; i += 1) {
      ctx.fillRect(28, 152 + i * 30, 40, 4);
    }
  } else {
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 24px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('-18°C', 110, 32);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText('03°C', 256, 32);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('ECO  EXPRESS', 404, 32);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function createEnergyLabelTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 128, 192);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 124, 188);

  const bars = ['#16a34a', '#22c55e', '#84cc16', '#eab308', '#f97316', '#ef4444'];
  bars.forEach((col, idx) => {
    ctx.fillStyle = col;
    ctx.fillRect(14, 24 + idx * 24, 44 + idx * 10, 15);
  });

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('A+', 92, 39);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function createGlassHob5DeckTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 640;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#07090c';
  ctx.fillRect(0, 0, 1024, 640);

  // Subtle white curved graphic guide lines matching image_c5986847.png
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.45)';
  ctx.lineWidth = 2.5;

  const lines: Array<[number, number, number, number, number, number]> = [
    [325, 535, 310, 320, 210, 185],
    [380, 535, 355, 450, 195, 420],
    [472, 535, 472, 410, 512, 300],
    [568, 535, 620, 390, 815, 220],
    [625, 535, 680, 500, 775, 430],
  ];
  for (const [x0, y0, cx, cy, x1, y1] of lines) {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cx, cy, x1, y1);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(226, 232, 240, 0.65)';
  ctx.font = 'bold 16px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ALBORZ', 475, 495);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function createCeramicHob4DeckTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 640;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#06070a';
  ctx.fillRect(0, 0, 1024, 640);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.72)';
  ctx.lineWidth = 3;

  // Top-left medium ring
  ctx.beginPath();
  ctx.arc(210, 220, 112, 0, Math.PI * 2);
  ctx.stroke();

  // Bottom-left small ring
  ctx.beginPath();
  ctx.arc(315, 455, 76, 0, Math.PI * 2);
  ctx.stroke();

  // Center dual-ring large radiant zone
  ctx.beginPath();
  ctx.arc(512, 275, 132, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(512, 275, 78, 0, Math.PI * 2);
  ctx.stroke();

  // Right-side two cross (+) bridge markings matching image_56bb491f.png
  const drawCross = (cx: number, cy: number, r: number) => {
    ctx.beginPath();
    ctx.moveTo(cx - r, cy);
    ctx.lineTo(cx + r, cy);
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx, cy + r);
    ctx.stroke();
  };
  drawCross(790, 185, 72);
  drawCross(790, 385, 72);

  // Front-right capacitive touch controls
  ctx.fillStyle = 'rgba(226, 232, 240, 0.8)';
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('−   0   +       ◯   |', 680, 560);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function createInductionHob4DeckTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 640;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#050608';
  ctx.fillRect(0, 0, 1024, 640);

  const zones: Array<[number, number, number, number]> = [
    [255, 195, 104, 52],
    [255, 440, 128, 64],
    [765, 195, 122, 60],
    [765, 440, 96, 48],
  ];

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.78)';
  ctx.lineWidth = 3;
  for (const [cx, cy, rOuter, rInner] of zones) {
    ctx.beginPath();
    ctx.arc(cx, cy, rOuter, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
    ctx.beginPath();
    ctx.arc(cx, cy, rInner, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.78)';
  }

  // Front-center/right sleek touch dots
  ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
  for (let i = 0; i < 6; i += 1) {
    ctx.beginPath();
    ctx.arc(440 + i * 32, 575, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Self-illuminated radial gas flame strip texture (alpha + electric blue/cyan glow, zero physics).
 */
function createGasFlameStripTexture(anisotropy: number): THREE.CanvasTexture {
  const width = 512;
  const height = 128;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, width, height);

  // Subtle horizontal blue base glow band connecting all flame nozzles
  const baseBand = ctx.createLinearGradient(0, height, 0, height - 38);
  baseBand.addColorStop(0, 'rgba(186, 230, 253, 0.88)');
  baseBand.addColorStop(0.4, 'rgba(56, 189, 248, 0.68)');
  baseBand.addColorStop(1, 'rgba(29, 78, 216, 0.0)');
  ctx.fillStyle = baseBand;
  ctx.fillRect(0, height - 38, width, 38);

  const petals = 28;
  const step = width / petals;

  for (let i = 0; i < petals; i += 1) {
    const cx = (i + 0.5) * step;
    const petalH = 92 + ((i * 19) % 24);
    const halfW = step * 0.44;

    // Outer vivid blue/cyan flame tongue
    const outerGrad = ctx.createLinearGradient(cx, height, cx, height - petalH);
    outerGrad.addColorStop(0.0, 'rgba(240, 249, 255, 1.0)');
    outerGrad.addColorStop(0.28, 'rgba(56, 189, 248, 0.98)');
    outerGrad.addColorStop(0.68, 'rgba(37, 99, 235, 0.88)');
    outerGrad.addColorStop(1.0, 'rgba(30, 64, 175, 0.0)');

    ctx.fillStyle = outerGrad;
    ctx.beginPath();
    ctx.moveTo(cx - halfW, height);
    ctx.quadraticCurveTo(cx - halfW * 0.72, height - petalH * 0.56, cx, height - petalH);
    ctx.quadraticCurveTo(cx + halfW * 0.72, height - petalH * 0.56, cx + halfW, height);
    ctx.closePath();
    ctx.fill();

    // Hot white-cyan core inside each nozzle jet
    const coreH = petalH * 0.58;
    const coreGrad = ctx.createLinearGradient(cx, height, cx, height - coreH);
    coreGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.98)');
    coreGrad.addColorStop(0.5, 'rgba(125, 211, 252, 0.85)');
    coreGrad.addColorStop(1.0, 'rgba(56, 189, 248, 0.0)');
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.moveTo(cx - halfW * 0.45, height);
    ctx.quadraticCurveTo(cx - halfW * 0.3, height - coreH * 0.6, cx, height - coreH);
    ctx.quadraticCurveTo(cx + halfW * 0.3, height - coreH * 0.6, cx + halfW * 0.45, height);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = anisotropy;
  return tex;
}

function createRadialGlowTexture(
  variant: 'blue-gas' | 'radiant-red',
  anisotropy: number,
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;
  const grad = ctx.createRadialGradient(cx, cy, 18, cx, cy, size * 0.48);

  if (variant === 'blue-gas') {
    grad.addColorStop(0.0, 'rgba(56, 189, 248, 0.0)');
    grad.addColorStop(0.38, 'rgba(125, 211, 252, 0.82)');
    grad.addColorStop(0.62, 'rgba(37, 99, 235, 0.5)');
    grad.addColorStop(0.85, 'rgba(29, 78, 216, 0.16)');
    grad.addColorStop(1.0, 'rgba(29, 78, 216, 0.0)');
  } else {
    grad.addColorStop(0.0, 'rgba(255, 214, 153, 0.25)');
    grad.addColorStop(0.32, 'rgba(255, 92, 26, 0.88)');
    grad.addColorStop(0.64, 'rgba(220, 38, 38, 0.76)');
    grad.addColorStop(0.86, 'rgba(185, 28, 28, 0.28)');
    grad.addColorStop(1.0, 'rgba(185, 28, 28, 0.0)');
  }

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  if (variant === 'radiant-red') {
    // Crisp concentric glowing coil rings
    ctx.strokeStyle = 'rgba(255, 237, 213, 0.85)';
    ctx.lineWidth = 5;
    for (const r of [36, 56, 76, 94]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function createGraniteTextures(
  baseHex: string,
  speckLight: string,
  speckDark: string,
  anisotropy: number,
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  cCtx.fillStyle = baseHex;
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  let seed = 1337;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 3200; i += 1) {
    const x = Math.floor(nextRand() * size);
    const y = Math.floor(nextRand() * size);
    const r = 0.6 + nextRand() * 1.4;
    const isLight = nextRand() > 0.55;
    cCtx.fillStyle = isLight ? speckLight : speckDark;
    cCtx.globalAlpha = 0.14 + nextRand() * 0.25;
    cCtx.fillRect(x, y, r, r);

    bCtx.fillStyle = isLight ? '#aaaaaa' : '#555555';
    bCtx.globalAlpha = 0.28;
    bCtx.fillRect(x, y, r, r);
  }
  cCtx.globalAlpha = 1;
  bCtx.globalAlpha = 1;

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);
  bumpMap.anisotropy = anisotropy;

  return { map, bumpMap };
}

function createPerforatedSteelTextures(
  baseHex: string,
  holeHex: string,
  anisotropy: number,
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 256;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = size;
  cCanvas.height = size;
  const cCtx = cCanvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;

  cCtx.fillStyle = baseHex;
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#d0d0d0';
  bCtx.fillRect(0, 0, size, size);

  const step = 16;
  for (let y = step / 2; y < size; y += step) {
    for (let x = step / 2; x < size; x += step) {
      cCtx.fillStyle = holeHex;
      cCtx.beginPath();
      cCtx.arc(x, y, 3.6, 0, Math.PI * 2);
      cCtx.fill();

      bCtx.fillStyle = '#242424';
      bCtx.beginPath();
      bCtx.arc(x, y, 3.8, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);
  bumpMap.anisotropy = anisotropy;

  return { map, bumpMap };
}

function createLaundryDisplayTexture(
  kind: 'washer' | 'dishwasher',
  anisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#090c10';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 508, 124);

  if (kind === 'washer') {
    // Digital LED timer + temperature / spin bars
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 46px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('1:25', 142, 54);

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('40°C   1200', 142, 96);

    // Subtle status dots and icons on right half
    ctx.fillStyle = '#94a3b8';
    for (let r = 0; r < 2; r += 1) {
      for (let c = 0; c < 4; c += 1) {
        ctx.beginPath();
        ctx.arc(286 + c * 52, 42 + r * 42, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(442, 84, 8, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Dishwasher horizontal touch strip with 00:40 timer and program icons
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 40px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('00:40', 256, 58);

    ctx.fillStyle = '#94a3b8';
    for (const x of [66, 114, 162, 350, 398, 446]) {
      ctx.fillRect(x - 10, 48, 20, 20);
    }
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(228, 92, 56, 5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

export function createHoodMaterialLibrary(
  anisotropy: number,
  _isSoftwareGl: boolean,
): HoodMaterialLibrary {
  const textures: THREE.Texture[] = [];
  const materials: THREE.Material[] = [];

  const steelTex = createBrushedMetalTexture(
    '#bcc6d3',
    '#ecf2f8',
    '#7e8a9a',
    anisotropy,
  );
  const silverTex = createBrushedMetalTexture(
    '#d2dbe6',
    '#f4f8fc',
    '#9aa6b6',
    anisotropy,
  );
  const faucetSteelTex = createBrushedMetalTexture(
    '#d4dde7',
    '#ffffff',
    '#8c99a8',
    anisotropy,
    true,
  );
  const darkTitaniumTex = createBrushedMetalTexture(
    '#525b68',
    '#798494',
    '#343b45',
    anisotropy,
  );
  const blackGrainTex = createBrushedMetalTexture(
    '#252a33',
    '#3a4250',
    '#151920',
    anisotropy,
  );
  const steelMaps = createBrushedRoughnessBumpTextures(42, 90, anisotropy);
  const faucetMaps = createBrushedRoughnessBumpTextures(22, 54, anisotropy, true);
  const blackRoughTex = createMicroGrainRoughnessTexture(65, 118, anisotropy);
  const whiteRoughTex = createMicroGrainRoughnessTexture(32, 60, anisotropy);
  const meshTex = createAluminumMeshTextures(anisotropy);
  const darkPanelTex = createControlStripTexture('dark-icons', anisotropy);
  const bluePanelTex = createControlStripTexture('blue-lcd', anisotropy);
  const tboxPanelTex = createControlStripTexture('tbox-strip', anisotropy);
  const fridgeVertTex = createFridgeDisplayTexture('vertical', anisotropy);
  const fridgeHorizTex = createFridgeDisplayTexture('horizontal', anisotropy);
  const energyTex = createEnergyLabelTexture(anisotropy);
  const glassHob5Tex = createGlassHob5DeckTexture(anisotropy);
  const ceramicHob4Tex = createCeramicHob4DeckTexture(anisotropy);
  const inductionHob4Tex = createInductionHob4DeckTexture(anisotropy);
  const gasFlameTex = createGasFlameStripTexture(anisotropy);
  const blueGlowTex = createRadialGlowTexture('blue-gas', anisotropy);
  const radiantGlowTex = createRadialGlowTexture('radiant-red', anisotropy);
  const gunmetalTex = createBrushedMetalTexture(
    '#3b424c',
    '#5c6674',
    '#242930',
    anisotropy,
  );
  const graniteBlackTex = createGraniteTextures('#16181c', '#2b2f36', '#0a0b0d', anisotropy);
  const graniteBrownTex = createGraniteTextures('#432e24', '#63483b', '#281b15', anisotropy);
  const perfSteelTex = createPerforatedSteelTextures('#aeb6c2', '#1f242b', anisotropy);
  const drumSteelTex = createPerforatedSteelTextures('#bcc5d0', '#3d4550', anisotropy);
  const washerDispTex = createLaundryDisplayTexture('washer', anisotropy);
  const dishwasherDispTex = createLaundryDisplayTexture('dishwasher', anisotropy);

  textures.push(
    steelTex,
    silverTex,
    faucetSteelTex,
    darkTitaniumTex,
    blackGrainTex,
    steelMaps.roughnessMap,
    steelMaps.bumpMap,
    faucetMaps.roughnessMap,
    faucetMaps.bumpMap,
    blackRoughTex,
    whiteRoughTex,
    meshTex.map,
    meshTex.bumpMap,
    darkPanelTex,
    bluePanelTex,
    tboxPanelTex,
    fridgeVertTex,
    fridgeHorizTex,
    energyTex,
    glassHob5Tex,
    ceramicHob4Tex,
    inductionHob4Tex,
    gasFlameTex,
    blueGlowTex,
    radiantGlowTex,
    gunmetalTex,
    graniteBlackTex.map,
    graniteBlackTex.bumpMap,
    graniteBrownTex.map,
    graniteBrownTex.bumpMap,
    perfSteelTex.map,
    perfSteelTex.bumpMap,
    drumSteelTex.map,
    drumSteelTex.bumpMap,
    washerDispTex,
    dishwasherDispTex,
  );

  const brushedSteel = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: steelTex,
    roughnessMap: steelMaps.roughnessMap,
    bumpMap: steelMaps.bumpMap,
    bumpScale: 0.0022,
    metalness: 0.92,
    roughness: 0.92,
    anisotropy: 0.88,
    clearcoat: 0.18,
    clearcoatRoughness: 0.22,
    envMapIntensity: 1.45,
  });

  const silverSteel = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: silverTex,
    roughnessMap: steelMaps.roughnessMap,
    bumpMap: steelMaps.bumpMap,
    bumpScale: 0.0018,
    metalness: 0.86,
    roughness: 0.88,
    anisotropy: 0.82,
    clearcoat: 0.24,
    clearcoatRoughness: 0.16,
    envMapIntensity: 1.4,
  });

  const darkTitaniumSteel = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: darkTitaniumTex,
    roughnessMap: steelMaps.roughnessMap,
    bumpMap: steelMaps.bumpMap,
    bumpScale: 0.002,
    metalness: 0.84,
    roughness: 0.92,
    anisotropy: 0.75,
    clearcoat: 0.2,
    clearcoatRoughness: 0.22,
    envMapIntensity: 1.32,
  });

  const brushedFaucetSteel = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: faucetSteelTex,
    roughnessMap: faucetMaps.roughnessMap,
    bumpMap: faucetMaps.bumpMap,
    bumpScale: 0.0015,
    metalness: 0.96,
    roughness: 0.86,
    anisotropy: 0.92,
    clearcoat: 0.45,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.65,
  });

  const chromeTrim = new THREE.MeshPhysicalMaterial({
    color: 0xf4f7fb,
    metalness: 0.98,
    roughness: 0.07,
    clearcoat: 0.55,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.75,
  });

  const copperAccent = new THREE.MeshStandardMaterial({
    color: 0xc27c4e,
    metalness: 0.9,
    roughness: 0.2,
    envMapIntensity: 1.3,
  });

  const matteBlackSteel = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: blackGrainTex,
    roughnessMap: blackRoughTex,
    metalness: 0.36,
    roughness: 0.9,
    clearcoat: 0.24,
    clearcoatRoughness: 0.26,
    envMapIntensity: 1.1,
  });

  const charcoalMatte = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: blackGrainTex,
    roughnessMap: steelMaps.roughnessMap,
    bumpMap: steelMaps.bumpMap,
    bumpScale: 0.0018,
    metalness: 0.46,
    roughness: 0.86,
    anisotropy: 0.7,
    clearcoat: 0.5,
    clearcoatRoughness: 0.16,
    envMapIntensity: 1.25,
  });

  const pearlWhite = new THREE.MeshPhysicalMaterial({
    color: 0xf4f7fa,
    roughnessMap: whiteRoughTex,
    metalness: 0.04,
    roughness: 0.82,
    clearcoat: 0.94,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.15,
  });

  const darkChassis = new THREE.MeshStandardMaterial({
    color: 0x111419,
    metalness: 0.22,
    roughness: 0.58,
    envMapIntensity: 0.7,
  });

  const castIron = new THREE.MeshStandardMaterial({
    color: 0x1a1d22,
    metalness: 0.32,
    roughness: 0.78,
    envMapIntensity: 0.65,
  });

  const burnerAluminum = new THREE.MeshStandardMaterial({
    color: 0x9aa3af,
    metalness: 0.76,
    roughness: 0.34,
    envMapIntensity: 1.0,
  });

  const recessBlack = new THREE.MeshStandardMaterial({
    color: 0x040507,
    metalness: 0.05,
    roughness: 0.9,
  });

  const blackGlass = new THREE.MeshPhysicalMaterial({
    color: 0x050608,
    metalness: 0.04,
    roughness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 0.72,
  });

  const tintedClearGlass = new THREE.MeshPhysicalMaterial({
    color: 0x5c6b7a,
    metalness: 0.08,
    roughness: 0.07,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
    side: THREE.DoubleSide,
    envMapIntensity: 1.2,
  });

  const instaViewGlass = new THREE.MeshPhysicalMaterial({
    color: 0x1e2530,
    metalness: 0.08,
    roughness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    envMapIntensity: 1.15,
  });

  const fridgeInteriorGlow = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xfff5e4,
    emissiveIntensity: 0.68,
    roughness: 0.4,
    metalness: 0.05,
  });

  const bottleGreen = new THREE.MeshPhysicalMaterial({
    color: 0x16a34a,
    roughness: 0.14,
    metalness: 0.05,
    clearcoat: 0.9,
  });

  const bottleOrange = new THREE.MeshPhysicalMaterial({
    color: 0xf59e0b,
    roughness: 0.18,
    metalness: 0.02,
    clearcoat: 0.8,
  });

  const bottleCream = new THREE.MeshPhysicalMaterial({
    color: 0xe2e8f0,
    roughness: 0.22,
    metalness: 0.05,
    clearcoat: 0.6,
  });

  const aluminumFilter = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: meshTex.map,
    bumpMap: meshTex.bumpMap,
    bumpScale: 0.008,
    metalness: 0.65,
    roughness: 0.38,
    envMapIntensity: 1.0,
  });

  const ledLens = new THREE.MeshStandardMaterial({
    color: 0xfff8e7,
    emissive: 0xffe4a0,
    emissiveIntensity: 1.5,
    roughness: 0.2,
    metalness: 0.1,
  });

  const energySticker = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: energyTex,
    roughness: 0.35,
    metalness: 0.05,
  });

  const touchPanelDark = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: darkPanelTex,
    emissiveMap: darkPanelTex,
    emissive: 0xffffff,
    emissiveIntensity: 0.45,
    roughness: 0.12,
    metalness: 0.1,
  });

  const blueLcdPanel = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: bluePanelTex,
    emissiveMap: bluePanelTex,
    emissive: 0xffffff,
    emissiveIntensity: 0.55,
    roughness: 0.14,
    metalness: 0.1,
  });

  const tboxTouchStrip = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tboxPanelTex,
    emissiveMap: tboxPanelTex,
    emissive: 0xffffff,
    emissiveIntensity: 0.45,
    roughness: 0.1,
    metalness: 0.1,
  });

  const fridgeDisplayVertical = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: fridgeVertTex,
    emissiveMap: fridgeVertTex,
    emissive: 0xffffff,
    emissiveIntensity: 0.65,
    roughness: 0.14,
    metalness: 0.1,
  });

  const fridgeDisplayHorizontal = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: fridgeHorizTex,
    emissiveMap: fridgeHorizTex,
    emissive: 0xffffff,
    emissiveIntensity: 0.65,
    roughness: 0.14,
    metalness: 0.1,
  });

  const glassHob5Deck = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: glassHob5Tex,
    metalness: 0.05,
    roughness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 0.78,
  });

  const ceramicHob4Deck = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: ceramicHob4Tex,
    metalness: 0.05,
    roughness: 0.07,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 0.78,
  });

  const inductionHob4Deck = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: inductionHob4Tex,
    metalness: 0.05,
    roughness: 0.07,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 0.78,
  });

  // Self-illuminated Mesh + Alpha flames (no physics, unlit MeshBasicMaterial)
  const gasFlameRing = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    map: gasFlameTex,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });

  const gasFlameGlow = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    map: blueGlowTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    toneMapped: false,
  });

  const radiantCoilGlow = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    map: radiantGlowTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    toneMapped: false,
  });

  const gunmetalSink = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: gunmetalTex,
    roughnessMap: steelMaps.roughnessMap,
    bumpMap: steelMaps.bumpMap,
    bumpScale: 0.0022,
    metalness: 0.86,
    roughness: 0.98,
    anisotropy: 0.8,
    clearcoat: 0.24,
    clearcoatRoughness: 0.2,
    envMapIntensity: 1.38,
  });

  const graniteBlack = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: graniteBlackTex.map,
    bumpMap: graniteBlackTex.bumpMap,
    bumpScale: 0.005,
    metalness: 0.08,
    roughness: 0.58,
    clearcoat: 0.14,
    clearcoatRoughness: 0.45,
    envMapIntensity: 0.95,
  });

  const graniteBrown = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: graniteBrownTex.map,
    bumpMap: graniteBrownTex.bumpMap,
    bumpScale: 0.005,
    metalness: 0.08,
    roughness: 0.56,
    clearcoat: 0.14,
    clearcoatRoughness: 0.42,
    envMapIntensity: 0.95,
  });

  const undercoatBlack = new THREE.MeshStandardMaterial({
    color: 0x171a1f,
    metalness: 0.08,
    roughness: 0.88,
    envMapIntensity: 0.45,
  });

  const perforatedSteel = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: perfSteelTex.map,
    bumpMap: perfSteelTex.bumpMap,
    bumpScale: 0.006,
    metalness: 0.78,
    roughness: 0.34,
    envMapIntensity: 0.95,
  });

  const cuttingBoardSlate = new THREE.MeshStandardMaterial({
    color: 0xcbd2da,
    metalness: 0.12,
    roughness: 0.62,
    envMapIntensity: 0.7,
  });

  const cuttingBoardWood = new THREE.MeshStandardMaterial({
    color: 0x8a5a36,
    metalness: 0.04,
    roughness: 0.58,
    envMapIntensity: 0.65,
  });

  const washerDisplayPanel = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: washerDispTex,
    emissiveMap: washerDispTex,
    emissive: 0xffffff,
    emissiveIntensity: 0.6,
    roughness: 0.12,
    metalness: 0.1,
  });

  const dishwasherDisplayPanel = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: dishwasherDispTex,
    emissiveMap: dishwasherDispTex,
    emissive: 0xffffff,
    emissiveIntensity: 0.6,
    roughness: 0.12,
    metalness: 0.1,
  });

  const washerDrumGlass = new THREE.MeshPhysicalMaterial({
    color: 0x3b4856,
    metalness: 0.08,
    roughness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    envMapIntensity: 1.2,
  });

  const washerDrumSteel = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: drumSteelTex.map,
    bumpMap: drumSteelTex.bumpMap,
    bumpScale: 0.007,
    metalness: 0.86,
    roughness: 0.24,
    side: THREE.DoubleSide,
    envMapIntensity: 1.05,
  });

  materials.push(
    brushedSteel,
    silverSteel,
    darkTitaniumSteel,
    brushedFaucetSteel,
    chromeTrim,
    copperAccent,
    matteBlackSteel,
    charcoalMatte,
    pearlWhite,
    darkChassis,
    castIron,
    burnerAluminum,
    recessBlack,
    blackGlass,
    tintedClearGlass,
    instaViewGlass,
    fridgeInteriorGlow,
    bottleGreen,
    bottleOrange,
    bottleCream,
    aluminumFilter,
    ledLens,
    energySticker,
    touchPanelDark,
    blueLcdPanel,
    tboxTouchStrip,
    fridgeDisplayVertical,
    fridgeDisplayHorizontal,
    glassHob5Deck,
    ceramicHob4Deck,
    inductionHob4Deck,
    gasFlameRing,
    gasFlameGlow,
    radiantCoilGlow,
    gunmetalSink,
    graniteBlack,
    graniteBrown,
    undercoatBlack,
    perforatedSteel,
    cuttingBoardSlate,
    cuttingBoardWood,
    washerDisplayPanel,
    dishwasherDisplayPanel,
    washerDrumGlass,
    washerDrumSteel,
  );

  return {
    brushedSteel,
    silverSteel,
    darkTitaniumSteel,
    brushedFaucetSteel,
    chromeTrim,
    copperAccent,
    matteBlackSteel,
    charcoalMatte,
    pearlWhite,
    darkChassis,
    castIron,
    burnerAluminum,
    recessBlack,
    blackGlass,
    tintedClearGlass,
    instaViewGlass,
    fridgeInteriorGlow,
    bottleGreen,
    bottleOrange,
    bottleCream,
    aluminumFilter,
    ledLens,
    energySticker,
    touchPanelDark,
    blueLcdPanel,
    tboxTouchStrip,
    fridgeDisplayVertical,
    fridgeDisplayHorizontal,
    glassHob5Deck,
    ceramicHob4Deck,
    inductionHob4Deck,
    gasFlameRing,
    gasFlameGlow,
    radiantCoilGlow,
    gunmetalSink,
    graniteBlack,
    graniteBrown,
    undercoatBlack,
    perforatedSteel,
    cuttingBoardSlate,
    cuttingBoardWood,
    washerDisplayPanel,
    dishwasherDisplayPanel,
    washerDrumGlass,
    washerDrumSteel,
    dispose: () => {
      textures.forEach((t) => t.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
