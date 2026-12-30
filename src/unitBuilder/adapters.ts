import * as THREE from 'three';
import type { CabinetBox } from '../cad/types';
import type { CutMasterPart, CutPartCategory } from '../cad/cutMasterIds';
import { resolveUnit } from './engine';
import { MATERIALS } from './materials';
import type { PartRole, UnitAssembly } from './types';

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

/** Maps resolveUnit(assembly).cutParts into KitchyAR's CutMasterPart[] format. */
export function assemblyToCutMasterParts(
  assembly: UnitAssembly,
  boxId: string,
  wallId = 'custom',
  fallbackMaterial?: string
): CutMasterPart[] {
  const resolved = resolveUnit(assembly);
  return resolved.cutParts
    .filter((p) => p.role !== 'hanging_rod' && p.role !== 'led_channel' && p.role !== 'arch_preview')
    .flatMap((p) => {
      const qty = Math.max(1, p.qty || 1);
      const list: CutMasterPart[] = [];
      for (let i = 0; i < qty; i++) {
        list.push({
          id: `ub_${boxId}_${p.id}_${i}`,
          category: ROLE_TO_CATEGORY[p.role] ?? 'UNIT_BRACE',
          wallId,
          boxId,
          sourceItemId: p.logicalId,
          unitId: assembly.id,
          materialSig: fallbackMaterial || `ub_${p.materialId}`,
          widthMm: Math.round(p.lengthMm),
          heightMm: Math.round(p.widthMm),
          thicknessMm: Math.round(p.thicknessMm),
          grain: p.grain === 'length' ? 'vertical' : p.grain === 'width' ? 'horizontal' : 'none',
          label: `${assembly.nameFa} / ${p.labelFa}`,
          operations: {
            band: {
              top: p.edgeBanding.top,
              bottom: p.edgeBanding.bottom,
              left: p.edgeBanding.left,
              right: p.edgeBanding.right,
            },
          },
        });
      }
      return list;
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

/** Builds a Three.js Group (in meters) from resolveUnit(assembly).geometries inside the kitchen 3D scene. */
export function buildAssemblyPreviewGroup(assembly: UnitAssembly, cmToM = 0.01): THREE.Group {
  const grp = new THREE.Group();
  grp.name = `unitBuilder_${assembly.id}`;
  const resolved = resolveUnit(assembly);
  const mmToM = cmToM * 0.1;
  const wM = assembly.structure.widthMm * mmToM;
  for (const g of resolved.geometries) {
    if (g.isPreview) continue;
    const def = MATERIALS[g.materialId] ?? MATERIALS.white_matte;
    const mat = new THREE.MeshStandardMaterial({
      color: def.colorHex,
      roughness: def.roughness,
      metalness: def.metalness,
      transparent: def.kind === 'glass' || !!g.isGlass,
      opacity: def.kind === 'glass' || g.isGlass ? 0.45 : 1,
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
