import { buildUnitCarcasses } from './unitManufacturing';
import { getCornerBlockedZonesForWall } from './cornerLogic';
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
  | 'UNIT_BRACE'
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
  unitId?:string;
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
      
      const bodyD = Math.round(Math.max(12,box.depth-2)*10);

      const zones=getCornerBlockedZonesForWall(wall,project.walls,project.cornerOwners||{});
      for(const {unit,parts:blanks} of buildUnitCarcasses(box,wall,zones)){
        for(const p of blanks){
          const [x,y,z,X,Y,Z]=p.stock,dx=Math.round((X-x)*10),dy=Math.round((Y-y)*10),dz=Math.round((Z-z)*10);
          const isSide=p.kind==='side-left'||p.kind==='side-right',isBack=p.kind==='fiber';
          const category:CutPartCategory=isSide?'UNIT_SIDE':isBack?'UNIT_BACK':p.kind==='floor'?'UNIT_BOTTOM':p.kind==='roof'?'UNIT_TOP':'UNIT_BRACE';
          const dims=[dx,dy,dz].sort((a,b)=>a-b);
          const materialSig=isBack?backMat:boxMat;
          const widthMm=isSide?dz:isBack?dx:p.kind==='brace'?dims[2]:dx;
          const heightMm=isSide||isBack?dy:p.kind==='brace'?dims[1]:dz;
          parts.push({id:makeCutPartId({category,wallId:wall.id,boxId:box.id,subId:unit.id+'_'+p.id,materialSig}),category,wallId:wall.id,boxId:box.id,
            sourceItemId:p.id,unitId:unit.id,materialSig,widthMm,heightMm,thicknessMm:isSide?dx:isBack?dz:p.kind==='brace'?dims[0]:dy,
            grain:isBack?'none':isSide?'vertical':'horizontal',label:box.name+' / '+unit.kind+' '+unit.startCm+'–'+unit.endCm+' / '+p.id});
        }
      }
      // 5. Interior Shelves
      box.shelves.forEach((sh) => {
        const spanMm = Math.max(60, Math.round((sh.endCm - sh.startCm) * 10) - 2*boardMm);
        const isVert = sh.orient === 'vertical';
        parts.push({
          id: makeCutPartId({ category: 'SHELF', wallId: wall.id, boxId: box.id, subId: sh.id, materialSig: boxMat }),
          category: 'SHELF',
          wallId: wall.id,
          boxId: box.id,
          sourceItemId: sh.id,
          materialSig: boxMat,
          widthMm: isVert ? Math.max(80, bodyD - 40) : spanMm,
          heightMm: isVert ? Math.max(60, bodyH - boardMm * 2) : Math.max(80, bodyD - 40),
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
        const shelfD = Math.max(200, bodyD - 40);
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
