import { CABINET_BACK_CM } from './constants';
import { findParentBoxForAppliance, getBoxFrameInsets, getDoorFrontPanels } from './doorRules';
import type {
  CabinetBox,
  DoorUnit,
  ProjectState,
  Wall,
} from './types';

export type CutPartCategory =
  | 'UNIT_SIDE'
  | 'UNIT_TOP'
  | 'UNIT_BOTTOM'
  | 'UNIT_DIVIDER'
  | 'UNIT_BACK'
  | 'DOOR'
  | 'DRAWER_FRONT'
  | 'SHELF'
  | 'OVEN_SHELF'
  | 'FILLER'
  | 'PLINTH';

export interface CutMasterPart {
  /** Globally unique deterministic part ID for CutMaster & BOM tracking */
  id: string;
  category: CutPartCategory;
  wallId: string;
  boxId: string;
  sourceItemId?: string;
  /** Material + color + texture key so CutMaster groups sheets accurately */
  materialSig: string;
  widthMm: number;
  heightMm: number;
  thicknessMm: number;
  grain: 'vertical' | 'horizontal' | 'none';
  label: string;
}

function sanitizeToken(raw?: string | null): string {
  if (!raw) return 'default';
  return raw
    .trim()
    .toLowerCase()
    .replace(/^#/, 'hex-')
    .replace(/[^a-z0-9_-]+/g, '-');
}

/**
 * Builds a deterministic material signature including finish, texture, and custom hex color.
 * Changing finish, texture, or color automatically produces a distinct signature for CutMaster.
 */
export function buildMaterialSignature(
  project: ProjectState,
  box: CabinetBox,
  door?: DoorUnit,
  isBackPanel = false,
): string {
  if (isBackPanel) {
    return `back-hdf-${CABINET_BACK_CM*10}mm_white`;
  }
  const finish = sanitizeToken(door?.finish ?? box.finish ?? project.cabinetFinish ?? 'warm-white');
  const texture = sanitizeToken(box.texture ?? project.cabinetTexture ?? 'smooth');
  const color = box.color ? `_${sanitizeToken(box.color)}` : '';
  return `${finish}_${texture}${color}`;
}

/**
 * Generates a distinct, structured part ID separating doors, unit carcasses, back panels,
 * shelves, dividers, and fillers, while encoding the active material/color/texture signature.
 */
export function makeCutPartId(params: {
  category: CutPartCategory;
  wallId: string;
  boxId: string;
  subId: string | number;
  materialSig: string;
}): string {
  const w = sanitizeToken(params.wallId);
  const b = sanitizeToken(params.boxId);
  const s = sanitizeToken(String(params.subId));
  return `${params.category}__${w}__${b}__${s}__${params.materialSig}`;
}

/**
 * Extracts a complete, CutMaster-ready list of physical panels from the project.
 * Doors, carcass sides/tops/bottoms, back panels (skipping sink plumbing cutout),
 * dividers, interior shelves, and full-depth oven/microwave support shelves each get unique IDs.
 */
export function collectCutMasterParts(project: ProjectState): CutMasterPart[] {
  const parts: CutMasterPart[] = [];
  const boardMm = 16;

  for (const wall of project.walls) {
    for (const box of wall.boxes) {
      const boxMat = buildMaterialSignature(project, box);
      const backMat = buildMaterialSignature(project, box, undefined, true);
      const bodyHeightCm = Math.max(14, box.height - (box.plinth ?? 0) - (box.countertopCm ?? 0));
      const bodyH = Math.round(bodyHeightCm * 10);
      const bodyW = Math.round(box.width * 10);
      const bodyD = Math.round(box.depth * 10);

      // 1. Carcass Left & Right Side Panels
      for (const side of ['L', 'R'] as const) {
        parts.push({
          id: makeCutPartId({ category: 'UNIT_SIDE', wallId: wall.id, boxId: box.id, subId: side, materialSig: boxMat }),
          category: 'UNIT_SIDE',
          wallId: wall.id,
          boxId: box.id,
          materialSig: boxMat,
          widthMm: bodyD,
          heightMm: bodyH,
          thicknessMm: boardMm,
          grain: 'vertical',
          label: `${box.name} - Side ${side}`,
        });
      }

      // 2. Carcass Bottom & Top Panels
      const innerW = Math.max(60, bodyW - boardMm * 2);
      parts.push({
        id: makeCutPartId({ category: 'UNIT_BOTTOM', wallId: wall.id, boxId: box.id, subId: 'bot', materialSig: boxMat }),
        category: 'UNIT_BOTTOM',
        wallId: wall.id,
        boxId: box.id,
        materialSig: boxMat,
        widthMm: innerW,
        heightMm: bodyD,
        thicknessMm: boardMm,
        grain: 'horizontal',
        label: `${box.name} - Bottom`,
      });
      parts.push({
        id: makeCutPartId({ category: 'UNIT_TOP', wallId: wall.id, boxId: box.id, subId: 'top', materialSig: boxMat }),
        category: 'UNIT_TOP',
        wallId: wall.id,
        boxId: box.id,
        materialSig: boxMat,
        widthMm: innerW,
        heightMm: bodyD,
        thicknessMm: boardMm,
        grain: 'horizontal',
        label: `${box.name} - Top`,
      });

      // 3. Back Panel (distinct ID; omit full back for sink units to leave plumbing clearance)
      const hasSink = wall.appliances.some(
        (a) =>
          a.kind === 'sink' &&
          findParentBoxForAppliance(wall, a)?.id === box.id,
      );
      if (!hasSink) {
        parts.push({
          id: makeCutPartId({ category: 'UNIT_BACK', wallId: wall.id, boxId: box.id, subId: 'back', materialSig: backMat }),
          category: 'UNIT_BACK',
          wallId: wall.id,
          boxId: box.id,
          materialSig: backMat,
          widthMm: Math.max(60, bodyW - 4),
          heightMm: Math.max(60, bodyH - 4),
          thicknessMm: CABINET_BACK_CM * 10,
          grain: 'none',
          label: `${box.name} - Back Panel`,
        });
      }

      // 4. Unit Dividers
      box.unitDividers.forEach((seamCm, idx) => {
        parts.push({
          id: makeCutPartId({
            category: 'UNIT_DIVIDER',
            wallId: wall.id,
            boxId: box.id,
            subId: `${idx}_${Math.round(seamCm)}`,
            materialSig: boxMat,
          }),
          category: 'UNIT_DIVIDER',
          wallId: wall.id,
          boxId: box.id,
          materialSig: boxMat,
          widthMm: Math.max(80, bodyD - 20),
          heightMm: Math.max(60, bodyH - boardMm * 2),
          thicknessMm: boardMm,
          grain: 'vertical',
          label: `${box.name} - Divider #${idx + 1}`,
        });
      });

      // 5. Interior Shelves
      box.shelves.forEach((sh) => {
        const spanMm = Math.max(60, Math.round((sh.endCm - sh.startCm) * 10) - boardMm);
        const isVert = sh.orient === 'vertical';
        parts.push({
          id: makeCutPartId({ category: 'SHELF', wallId: wall.id, boxId: box.id, subId: sh.id, materialSig: boxMat }),
          category: 'SHELF',
          wallId: wall.id,
          boxId: box.id,
          sourceItemId: sh.id,
          materialSig: boxMat,
          widthMm: isVert ? Math.max(80, bodyD - 20) : spanMm,
          heightMm: isVert ? Math.max(60, bodyH - boardMm * 2) : Math.max(80, bodyD - 20),
          thicknessMm: boardMm,
          grain: isVert ? 'vertical' : 'horizontal',
          label: `${box.name} - Shelf ${sh.id}`,
        });
      });

      // 6. Full-Depth Load-Bearing Shelves below & above Built-in Oven / Microwave
      const boxBuiltIns = wall.appliances.filter(
        (a) =>
          (a.kind === 'builtin-oven' || a.kind === 'microwave') &&
          findParentBoxForAppliance(wall, a)?.id === box.id,
      );
      for (const app of boxBuiltIns) {
        const shelfW = Math.max(100, Math.round(app.width * 10) - boardMm);
        const shelfD = Math.max(200, bodyD - 20);
        for (const pos of ['bottom', 'top'] as const) {
          parts.push({
            id: makeCutPartId({
              category: 'OVEN_SHELF',
              wallId: wall.id,
              boxId: box.id,
              subId: `${app.id}_${pos}`,
              materialSig: boxMat,
            }),
            category: 'OVEN_SHELF',
            wallId: wall.id,
            boxId: box.id,
            sourceItemId: app.id,
            materialSig: boxMat,
            widthMm: shelfW,
            heightMm: shelfD,
            thicknessMm: 18,
            grain: 'horizontal',
            label: `${box.name} - ${app.kind} ${pos} support shelf`,
          });
        }
      }

      // 7. Doors & Drawer Fronts (each carries its own door finish + box texture/color signature)
      const frame = getBoxFrameInsets(box);
      const widthScale = Math.max(0.2, (box.width - frame.left - frame.right) / Math.max(1, box.width));
      for (const source of box.doors) {
        if (source.kind === 'open' || source.kind === 'rail' || source.kind === 'fridge') continue;
        const panels = getDoorFrontPanels(box, source, wall);
        panels.forEach(({door, trimTop, trimBottom}, section) => {
          const partId = panels.length === 1 ? door.id : door.id + '_section_' + section;
          const materialSig = buildMaterialSignature(project, box, door);
          const height = bodyH - (frame.top + frame.bottom + trimTop + trimBottom) * 10;
          const widthMm = Math.round(door.widthCm * widthScale * 10) - 4;
          const band = door.drawerBand;
          const cuts = band ? [band.position === 'top' ? band.ratio : 1 - band.ratio]
            : door.kind === 'lift' || door.kind === 'drawer' ? door.drawerRatios : [];
          const edges = [0, ...cuts, 1];
          edges.slice(1).forEach((end, row) => {
            const heightMm = Math.round(height * end) - Math.round(height * edges[row]) - 4;
            if (widthMm <= 0 || heightMm <= 0) return;
            const drawerBand = band && !door.tallDoorSplit && (band.position === 'top' ? row === 0 : row === 1);
            const category = door.kind === 'drawer' || drawerBand ? 'DRAWER_FRONT' : 'DOOR';
            const subId = edges.length > 2 ? partId + '_r' + row : partId;
            parts.push({
              id: makeCutPartId({category, wallId: wall.id, boxId: box.id, subId, materialSig}),
              category, wallId: wall.id, boxId: box.id, sourceItemId: source.id, materialSig,
              widthMm, heightMm, thicknessMm: 18,
              grain: category === 'DRAWER_FRONT' ? 'horizontal' : 'vertical',
              label: box.name + ' - ' + subId,
            });
          });
        });
      }
    }
  }

  return parts;
}
