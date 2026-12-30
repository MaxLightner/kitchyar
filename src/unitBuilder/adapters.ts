import * as THREE from 'three';
import type { CabinetBox } from '../cad/types';
import type { CutMasterPart, CutPartCategory } from '../cad/cutMasterIds';
import { MATERIALS } from './materials';
import type { GeometryBox3D, MaterialId, PartRole, RegionNode, UnitAssembly } from './types';

const ROLE_TO_CATEGORY: Record<PartRole, CutPartCategory> = {
  left_side: 'UNIT_SIDE',
  right_side: 'UNIT_SIDE',
  top: 'UNIT_TOP',
  bottom: 'UNIT_BOTTOM',
  back: 'UNIT_BACK',
  plinth: 'PLINTH',
  divider: 'UNIT_DIVIDER',
  shelf: 'SHELF',
  door: 'DOOR',
  drawer_front: 'DRAWER_FRONT',
  drawer_box: 'DRAWER_BODY',
  thick_skin: 'UNIT_BRACE',
  thick_strip: 'UNIT_BRACE',
  thick_core: 'UNIT_BRACE',
  waterfall: 'UNIT_SIDE',
  hanging_rod: 'UNIT_BRACE',
  led_channel: 'UNIT_BRACE',
  arch_preview: 'FILLER',
  extra_panel: 'SHELF',
};

function computeBoxGeometries(assembly: UnitAssembly): GeometryBox3D[] {
  const s = assembly.structure;
  const t = Math.max(8, s.panelThicknessMm || 16);
  const plinth = s.hasPlinth ? Math.max(0, s.plinthHeightMm || 0) : 0;
  const bodyH = Math.max(50, s.heightMm - plinth);
  const bodyY0 = plinth;
  const backT = s.hasBackPanel ? Math.max(3, s.backThicknessMm || 3) : 0;
  const between = s.joinery === 'between';
  const sideY0 = between ? bodyY0 + (s.hasBottomPanel ? t : 0) : bodyY0;
  const sideH = between ? Math.max(20, bodyH - (s.hasBottomPanel ? t : 0) - (s.hasTopPanel ? t : 0)) : bodyH;
  const horizX0 = between ? 0 : t;
  const horizW = between ? s.widthMm : Math.max(20, s.widthMm - 2 * t);
  const geos: GeometryBox3D[] = [
    { meshId: `${assembly.id}_left`, logicalId: 'left', breadcrumb: ['بدنه', 'پهلوی چپ'], role: 'left_side', labelFa: 'پهلوی چپ', cx: t / 2, cy: sideY0 + sideH / 2, cz: s.depthMm / 2, sx: t, sy: sideH, sz: s.depthMm, materialId: s.carcassMaterialId, grainAxis: 'y' },
    { meshId: `${assembly.id}_right`, logicalId: 'right', breadcrumb: ['بدنه', 'پهلوی راست'], role: 'right_side', labelFa: 'پهلوی راست', cx: s.widthMm - t / 2, cy: sideY0 + sideH / 2, cz: s.depthMm / 2, sx: t, sy: sideH, sz: s.depthMm, materialId: s.carcassMaterialId, grainAxis: 'y' },
  ];
  if (s.hasBottomPanel) {
    geos.push({ meshId: `${assembly.id}_bottom`, logicalId: 'bottom', breadcrumb: ['بدنه', 'کف'], role: 'bottom', labelFa: 'کف یونیت', cx: horizX0 + horizW / 2, cy: bodyY0 + t / 2, cz: s.depthMm / 2, sx: horizW, sy: t, sz: s.depthMm, materialId: s.carcassMaterialId, grainAxis: 'x' });
  }
  if (s.hasTopPanel) {
    geos.push({ meshId: `${assembly.id}_top`, logicalId: 'top', breadcrumb: ['بدنه', 'سقف'], role: 'top', labelFa: 'سقف یونیت', cx: horizX0 + horizW / 2, cy: s.heightMm - t / 2, cz: s.depthMm / 2, sx: horizW, sy: t, sz: s.depthMm, materialId: s.carcassMaterialId, grainAxis: 'x' });
  }
  if (s.hasBackPanel) {
    geos.push({ meshId: `${assembly.id}_back`, logicalId: 'back', breadcrumb: ['بدنه', 'پشت'], role: 'back', labelFa: 'پشت (فیبر)', cx: s.widthMm / 2, cy: bodyY0 + bodyH / 2, cz: backT / 2, sx: Math.max(20, s.widthMm - 2 * t + 10), sy: Math.max(20, bodyH - 2 * t + 10), sz: backT, materialId: s.backMaterialId, grainAxis: 'none' });
  }
  if (plinth > 0) {
    geos.push({ meshId: `${assembly.id}_plinth`, logicalId: 'plinth', breadcrumb: ['بدنه', 'پاخور'], role: 'plinth', labelFa: 'پاخور', cx: s.widthMm / 2, cy: plinth / 2, cz: Math.max(20, s.depthMm - 50), sx: s.widthMm, sy: plinth, sz: t, materialId: s.carcassMaterialId, grainAxis: 'x' });
  }

  const walk = (node: RegionNode, x0: number, x1: number, y0: number, y1: number) => {
    for (const p of node.pieces || []) {
      const mat: MaterialId = p.materialId ?? (p.type.startsWith('door_') || p.type === 'drawer_bank' ? s.frontMaterialId : s.carcassMaterialId);
      const pw = Math.max(20, x1 - x0);
      if (p.type === 'shelf' || p.type === 'thick_shelf') {
        const pt = p.type === 'thick_shelf' ? Math.max(t, p.thicknessMm || 32) : t;
        geos.push({ meshId: `${assembly.id}_${p.id}`, logicalId: p.id, breadcrumb: [node.labelFa, p.labelFa], role: 'shelf', labelFa: p.labelFa, cx: (x0 + x1) / 2, cy: Math.min(y1 - pt / 2, y0 + p.offsetYmm), cz: backT + (s.depthMm - backT - p.frontSetbackMm) / 2, sx: pw, sy: pt, sz: Math.max(40, s.depthMm - backT - p.frontSetbackMm), materialId: mat, grainAxis: 'x' });
      } else if (p.type === 'hanging_rod') {
        geos.push({ meshId: `${assembly.id}_${p.id}`, logicalId: p.id, breadcrumb: [node.labelFa, p.labelFa], role: 'hanging_rod', labelFa: p.labelFa, cx: (x0 + x1) / 2, cy: Math.min(y1 - 30, y0 + p.offsetYmm), cz: s.depthMm * 0.55, sx: pw, sy: 24, sz: 24, materialId: 'brushed_alu', grainAxis: 'none', isMetal: true });
      }
    }
    if (!node.split) return;
    const sp = node.split;
    const dt = Math.max(t, sp.dividerThicknessMm || t);
    if (sp.axis === 'vertical') {
      const mid = Math.min(x1 - 40, Math.max(x0 + 40, x0 + sp.positionMm));
      if (sp.hasPhysicalPanel) {
        geos.push({ meshId: `${assembly.id}_${sp.dividerId}`, logicalId: sp.dividerId, breadcrumb: [node.labelFa, 'جداکننده'], role: 'divider', labelFa: 'دیواره میانی', cx: mid, cy: (y0 + y1) / 2, cz: backT + (s.depthMm - backT) / 2, sx: dt, sy: Math.max(20, y1 - y0), sz: Math.max(40, s.depthMm - backT), materialId: sp.dividerMaterialId ?? s.carcassMaterialId, grainAxis: 'y' });
      }
      walk(sp.children[0], x0, mid - dt / 2, y0, y1);
      walk(sp.children[1], mid + dt / 2, x1, y0, y1);
    } else {
      const mid = Math.min(y1 - 40, Math.max(y0 + 40, y0 + sp.positionMm));
      if (sp.hasPhysicalPanel) {
        geos.push({ meshId: `${assembly.id}_${sp.dividerId}`, logicalId: sp.dividerId, breadcrumb: [node.labelFa, 'طبقه ثابت'], role: 'divider', labelFa: 'طبقه میانی', cx: (x0 + x1) / 2, cy: mid, cz: backT + (s.depthMm - backT) / 2, sx: Math.max(20, x1 - x0), sy: dt, sz: Math.max(40, s.depthMm - backT), materialId: sp.dividerMaterialId ?? s.carcassMaterialId, grainAxis: 'x' });
      }
      walk(sp.children[0], x0, x1, y0, mid - dt / 2);
      walk(sp.children[1], x0, x1, mid + dt / 2, y1);
    }
  };
  walk(assembly.rootRegion, t, s.widthMm - t, bodyY0 + (s.hasBottomPanel ? t : 0), s.heightMm - (s.hasTopPanel ? t : 0));
  return geos;
}

/** Maps a custom UnitAssembly into KitchyAR's CutMasterPart[] format. */
export function assemblyToCutMasterParts(
  assembly: UnitAssembly,
  boxId: string,
  wallId = 'custom',
  fallbackMaterial?: string
): CutMasterPart[] {
  const geos = computeBoxGeometries(assembly).filter((g) => g.role !== 'hanging_rod' && g.role !== 'led_channel' && g.role !== 'arch_preview');
  return geos.map((g, i) => {
    const dims = [Math.round(g.sx), Math.round(g.sy), Math.round(g.sz)].sort((a, b) => a - b);
    const mat = MATERIALS[g.materialId];
    return {
      id: `ub_${boxId}_${g.logicalId}_${i}`,
      category: ROLE_TO_CATEGORY[g.role] ?? 'UNIT_BRACE',
      wallId,
      boxId,
      sourceItemId: g.logicalId,
      unitId: assembly.id,
      materialSig: fallbackMaterial || `ub_${g.materialId}`,
      widthMm: dims[2],
      heightMm: dims[1],
      thicknessMm: dims[0],
      grain: g.grainAxis === 'y' ? 'vertical' : g.grainAxis === 'x' ? 'horizontal' : 'none',
      label: `${assembly.nameFa} / ${g.labelFa}`,
      operations: { band: { top: true, bottom: g.role === 'door' || g.role === 'drawer_front', left: false, right: false } },
    };
  });
}

/** Converts a legacy KitchyAR tall/closet CabinetBox (cm) into a UnitAssembly (mm). */
export function legacyTallBoxToAssembly(box: CabinetBox): UnitAssembly {
  if (box.customAssembly) return structuredClone(box.customAssembly);
  const widthMm = Math.round(Math.max(30, box.width) * 10);
  const heightMm = Math.round(Math.max(40, box.height) * 10);
  const depthMm = Math.round(Math.max(20, box.depth) * 10);
  const plinthHeightMm = Math.round(Math.max(0, box.plinth ?? 10) * 10);
  const pieces = (box.wardrobeRods || []).map((r, i) => ({
    id: r.id || `rod_${i}`,
    type: 'hanging_rod' as const,
    labelFa: 'رگال لباس',
    offsetYmm: Math.round(Math.max(200, (heightMm - plinthHeightMm) * (r.yRatio ?? 0.72))),
    offsetMode: 'auto' as const,
    heightMm: 24,
    heightMode: 'locked' as const,
    frontSetbackMm: 0,
    depthMode: 'auto' as const,
    thicknessMm: 24,
    construction: 'single' as const,
  }));
  return {
    schemaVersion: 1,
    id: `ub_${box.id}`,
    nameFa: box.name || 'یونیت سفارشی',
    category: box.type === 'closet' ? 'wardrobe' : 'shelf',
    worldXmm: Math.round(box.offsetX * 10),
    worldZmm: 0,
    rotationDeg: 0,
    updatedAt: Date.now(),
    neighbors: [],
    structure: {
      widthMm,
      heightMm,
      depthMm,
      panelThicknessMm: 16,
      backThicknessMm: 3,
      hasBackPanel: true,
      hasPlinth: plinthHeightMm > 0,
      plinthHeightMm,
      hasTopPanel: true,
      hasBottomPanel: true,
      hasWaterfallLeft: false,
      hasWaterfallRight: false,
      joinery: 'between',
      slopeTopLeftDeltaMm: 0,
      slopeTopRightDeltaMm: 0,
      carcassMaterialId: 'white_matte',
      frontMaterialId: 'natural_oak',
      backMaterialId: 'back_hdf',
      continuousGrain: true,
      extraPanels: [],
    },
    rootRegion: {
      id: `reg_${box.id}_root`,
      labelFa: 'فضای اصلی',
      pieces,
    },
  };
}

/** Returns outer dimensions in cm for Smart Design / kitchen box placement. */
export function assemblyToBoxPatch(assembly: UnitAssembly): Pick<CabinetBox, 'width' | 'height' | 'depth' | 'plinth' | 'name'> {
  return {
    name: assembly.nameFa,
    width: +(assembly.structure.widthMm / 10).toFixed(1),
    height: +(assembly.structure.heightMm / 10).toFixed(1),
    depth: +(assembly.structure.depthMm / 10).toFixed(1),
    plinth: assembly.structure.hasPlinth ? +(assembly.structure.plinthHeightMm / 10).toFixed(1) : 0,
  };
}

/** Builds a Three.js Group (in meters) representing the UnitAssembly inside the kitchen 3D scene. */
export function buildAssemblyPreviewGroup(assembly: UnitAssembly, cmToM = 0.01): THREE.Group {
  const grp = new THREE.Group();
  grp.name = `unitBuilder_${assembly.id}`;
  const mmToM = cmToM * 0.1;
  const wM = assembly.structure.widthMm * mmToM;
  for (const g of computeBoxGeometries(assembly)) {
    const def = MATERIALS[g.materialId] ?? MATERIALS.white_matte;
    const mat = new THREE.MeshStandardMaterial({
      color: def.colorHex,
      roughness: def.roughness,
      metalness: def.metalness,
      transparent: def.kind === 'glass',
      opacity: def.kind === 'glass' ? 0.45 : 1,
    });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(g.sx * mmToM, g.sy * mmToM, g.sz * mmToM), mat);
    mesh.position.set(g.cx * mmToM - wM / 2, g.cy * mmToM, g.cz * mmToM);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = { unitBuilderId: assembly.id, logicalId: g.logicalId, role: g.role };
    grp.add(mesh);
  }
  return grp;
}
