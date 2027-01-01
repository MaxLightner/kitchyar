import { getCornerBlockedZonesForWall } from './cornerLogic';
import { applyDoorBrushPreview, applyHandlesToBoxDoors, computeDoorBrushPreview, getBoxFrameInsets, uid } from './doorRules';
import { CABINET_BOARD_CM, CABINET_FINISHES } from './constants';
import { buildUnitCarcasses, compositionOpening, fittedComposition } from './unitManufacturing';
import {
  evenlySpacedPanels, openUnitRecipe, resolveUnitComposition, splitUnitCell, unitPanelArray, unitPanelThickness, unitPartPrefix, type UnitCell, type UnitPanel,
} from './unitComposition';
import type { CabinetBox, CabinetFinishId, ProjectState, Wall } from './types';

export type CompositionEdit =
  | { kind: 'recipe'; profile: 'display' | 'island' | 'peninsula' }
  | { kind: 'split'; cell: string; axis: UnitPanel['axis']; ratio: number; build: UnitPanel['build'] }
  | { kind: 'array'; cell: string; axis: UnitPanel['axis']; build: UnitPanel['build']; count: number }
  | { kind: 'move'; panelId: string; ratio: number; offsetCm?: number }
  | { kind: 'front'; orientation:'vertical'|'horizontal' }
  | { kind: 'light'; enabled:boolean }
  | { kind: 'depth'; panelId:string; setbackCm:number }
  | { kind: 'mirror' }
  | { kind: 'finish'; panelId: string; finish?: CabinetFinishId }
  | { kind: 'align'; panelId: string; referenceId: string }
  | { kind: 'remove'; panelId: string }
  | { kind: 'wardrobe-shelf'; shelfId: string; heightCm: number };

function decorLayout(count: number, bottom: number, top: number): UnitCell {
  const height = top - bottom;
  const positions = evenlySpacedPanels(count).map(ratio => bottom + ratio * height);
  function make(index: number, y: number): UnitCell {
    if (index >= positions.length) return {};
    const position = positions[index];
    return splitUnitCell('decor-shelf-' + index, 'horizontal', (position - y) / (top - y),
      'board', {}, make(index + 1, position + CABINET_BOARD_CM / 2));
  }
  return make(0, bottom);
}

export function compositionEditor(project: ProjectState, wall: Wall, box: CabinetBox, position: number) {
  const zones = getCornerBlockedZonesForWall(wall, project.walls, project.cornerOwners);
  const carcass = buildUnitCarcasses(box, wall, zones, project.walls)
    .find(c => position >= c.unit.startCm - .001 && position < c.unit.endCm);
  if (!carcass) return;
  const opening = compositionOpening(box, carcass);
  if (!opening) return;
  const saved = box.unitCompositions?.find(c => c.unitId === carcass.unit.id);
  const layout = saved?.layout ?? (box.decor ? decorLayout(box.decor.shelves, opening.bottom, opening.top) : {});
  return {opening, layout, carcass, resolved: resolveUnitComposition(layout, opening)};
}

function editCell(tree: UnitCell, path: string, visit: (cell: UnitCell) => boolean, id = 'root'): boolean {
  if (path === id) return visit(tree);
  if (!tree.split) return false;
  return path.startsWith(id + '/a') ? editCell(tree.split.lower, path, visit, id + '/a')
    : path.startsWith(id + '/b') && editCell(tree.split.upper, path, visit, id + '/b');
}

/** Caller passes a private project draft, which is discarded on any error. */
export function editUnitComposition(project: ProjectState, wall: Wall, box: CabinetBox, position: number, edit: CompositionEdit) {
  const context = compositionEditor(project, wall, box, position);
  if (!context) return 'یک دهانهٔ مستطیلی بدون تجهیزات انتخاب کنید';
  const {opening, carcass, resolved} = context;
  if (edit.kind === 'front') {
    if(box.decor||box.wardrobePlan) return 'تنظیم درِ دکور و نمای کمد در بخش کاربری همین باکس است';
    const zones=getCornerBlockedZonesForWall(wall,project.walls,project.cornerOwners);
    const brush=computeDoorBrushPreview(box,position,edit.orientation,2,0,0,zones,50);
    if(!brush.ok)return brush.reason??'جای نصب نمای انتخابی مناسب نیست';
    if(edit.orientation==='horizontal' && box.unitCompositions?.some(c=>c.unitId===carcass.unit.id&&c.layout.split) &&
       brush.items.some(front=>front.kind==='drawer'||front.drawerBand))return 'کشو به فضای خالی نیاز دارد. ابتدا تقسیم‌های داخل این دهانه را اصلاح کنید.';
    const installed=applyDoorBrushPreview(box,position,brush,zones);
    if(!installed.ok)return installed.message??'نما ثبت نشد';
    const ids=box.doors.filter(d=>d.startCm>=carcass.unit.startCm-.05&&d.startCm+d.widthCm<=carcass.unit.endCm+.05&&
      !box.handles.some(h=>h.doorId===d.id)).map(d=>d.id);
    if(ids.length)applyHandlesToBoxDoors(box,ids,box.preferredHandleStyle??'simple','vertical',undefined,zones);
    return null;
  }
  if (edit.kind === 'light') {
    if(!box.decor)return 'نور داخلی برای دهانهٔ دکور در دسترس است';
    box.decor.light=edit.enabled;
    return null;
  }
  if (edit.kind === 'wardrobe-shelf') {
    const shelf = box.shelves.find(s => s.id === edit.shelfId && s.orient !== 'vertical' &&
      s.startCm >= carcass.unit.startCm - .05 && s.endCm <= carcass.unit.endCm + .05);
    const frame = getBoxFrameInsets(box);
    const h = box.height - box.plinth - box.countertopCm - frame.bottom - frame.top;
    const bottom = edit.heightCm - CABINET_BOARD_CM / 2, top = edit.heightCm + CABINET_BOARD_CM / 2;
    const wardrobeBay = box.wardrobePlan?.bays.find(b => Math.abs(b.start - carcass.unit.startCm) < .1);
    if (!shelf || !wardrobeBay || wardrobeBay.equipment || wardrobeBay.corner || wardrobeBay.pullout ||
        wardrobeBay.mode !== 'shelves' || wardrobeBay.drawers || !Number.isFinite(edit.heightCm) ||
        bottom < opening.bottom || top > opening.top) return 'طبقهٔ آزاد کمد را انتخاب کنید و ارتفاع داخل دهانه را وارد کنید';
    const shelfY = (ratio: number) => frame.bottom + h * (1 - ratio);
    const current = shelfY(shelf.yRatio);
    if (box.shelves.some(s => s.id !== shelf.id && s.startCm < shelf.endCm && s.endCm > shelf.startCm &&
        (s.orient === 'vertical' || Math.abs(shelfY(s.yRatio) - edit.heightCm) < CABINET_BOARD_CM + 2)) ||
        carcass.parts.some(p => p.kind === 'shelf' && (p.stock[1] < top && p.stock[4] > bottom ||
          current < p.stock[1] && edit.heightCm > p.stock[4] || edit.heightCm < p.stock[1] && current > p.stock[4]))) {
      return 'ارتفاع جدید با طبقه یا جداکننده تداخل دارد';
    }
    shelf.wardrobeShelfHeightCm = edit.heightCm - frame.bottom;
    shelf.yRatio = 1 - shelf.wardrobeShelfHeightCm / h;
    return null;
  }
  let layout = structuredClone(context.layout);
  if (edit.kind === 'recipe') {
    if (box.unitCompositions?.some(c => c.unitId === carcass.unit.id && c.layout.split)) return 'برای جایگزینی نمونه ابتدا قطعات این دهانه را پاک کنید';
    layout = openUnitRecipe(edit.profile, opening, box.decor?.glass);
    if (!layout.split) return 'فضای کافی برای این نمونه وجود ندارد';
  } else if (edit.kind === 'mirror') {
    if(!layout.split)return 'ابتدا قطعه‌ای در دهانه قرار دهید';
    for(const {panel,bounds,cell:path,position} of resolved.panels){
      if(panel.axis!=='vertical')continue;
      editCell(layout,path,cell=>{
        cell.split!.ratio=1-(position-bounds.left)/(bounds.right-bounds.left);
        if(cell.split!.offsetCm!==undefined)cell.split!.offsetCm=bounds.right-position;
        return true;
      });
    }
    const swap=(cell:UnitCell)=>{
      if(!cell.split)return;
      if(cell.split.axis==='vertical')[cell.split.lower,cell.split.upper]=[cell.split.upper,cell.split.lower];
      swap(cell.split.lower);
      swap(cell.split.upper);
    };
    swap(layout);
  } else if (edit.kind === 'split') {
    if (!resolved.cells.some(c => c.id === edit.cell) || !editCell(layout, edit.cell, cell => {
      cell.split = splitUnitCell(uid('panel'), edit.axis, edit.ratio, edit.build).split;
      return true;
    })) return 'یک فضای خالی را انتخاب کنید';
  } else if (edit.kind === 'array') {
    const region = resolved.cells.find(c => c.id === edit.cell);
    if (!region || !Number.isInteger(edit.count) || edit.count < 2 || edit.count > 12 ||
        !editCell(layout, edit.cell, cell => {
          cell.split = unitPanelArray(region.bounds, edit.axis, edit.count, edit.build, () => uid('panel')).split;
          return Boolean(cell.split);
        })) return 'برای تکثیر، دهانهٔ خالی و تعداد بین ۲ و ۱۲ را انتخاب کنید';
  } else {
    const found = resolved.panels.find(p => p.panel.id === edit.panelId);
    const alignment = edit.kind === 'align' && resolved.panels.find(p => p.panel.id === edit.referenceId);
    if (!found || !editCell(layout, found.cell, cell => {
      const panel = cell.split!;
      if (edit.kind === 'move') {
        panel.ratio = edit.ratio;
        panel.offsetCm = edit.offsetCm;
      } else if (edit.kind === 'align') {
        if (!alignment || alignment.panel.id === panel.id || alignment.panel.axis !== panel.axis) return false;
        const start = panel.axis === 'horizontal' ? found.bounds.bottom : found.bounds.left;
        const end = panel.axis === 'horizontal' ? found.bounds.top : found.bounds.right;
        panel.ratio = (alignment.position - start) / (end - start);
        panel.offsetCm = undefined;
      } else if (edit.kind === 'depth') {
        if(!Number.isFinite(edit.setbackCm)||edit.setbackCm<0)return false;
        panel.frontSetbackCm=edit.setbackCm;
      } else if (edit.kind === 'finish') {
        if (edit.finish !== undefined && !Object.hasOwn(CABINET_FINISHES,edit.finish)) return false;
        panel.finish=edit.finish;
      } else {
        if (panel.lower.split || panel.upper.split) return false;
        delete cell.split;
      }
      return true;
    })) return 'ابتدا قطعه‌های وابسته به این تقسیم را حذف کنید';
  }
  const previous = box.unitCompositions;
  box.unitCompositions = [...(previous ?? []).filter(c => c.unitId !== carcass.unit.id), {unitId: carcass.unit.id, layout}];
  const previousShelves = box.decor?.shelves;
  if (box.decor) box.decor.shelves = 0;
  const fixedCarcass = {...carcass, parts: carcass.parts.filter(p =>
    !p.id.startsWith(unitPartPrefix) && !(previousShelves && p.id.startsWith('decor-shelf-')))};
  if (!fittedComposition(box, wall, fixedCarcass)) {
    box.unitCompositions = previous;
    if (box.decor && previousShelves !== undefined) box.decor.shelves = previousShelves;
    return 'برای این قطعه فضای آزاد کافی نیست یا با بدنه، طبقه، کشو یا رگال تداخل دارد';
  }
  return null;
}

/** Open exposed surfaces with actual clearances for the existing decor planner. */
export function composedDisplayShelves(project: ProjectState, wall: Wall, box: CabinetBox) {
  if (!box.decor || !box.unitCompositions?.length) return;
  const design=compositionEditor(project,wall,box,box.width/2);
  if(!design?.resolved.ok)return [];
  return design.resolved.cells.flatMap(({bounds})=>{
    const hasShelf=design.resolved.panels.some(({panel,position,bounds: span})=>
      panel.axis==='horizontal'&&Math.abs(position+unitPanelThickness(panel)/2-bounds.bottom)<.05&&
      span.left<=bounds.left+.05&&span.right>=bounds.right-.05);
    return hasShelf?[bounds]:[];
  }).sort((a,b)=>a.bottom-b.bottom||a.left-b.left);
}

export function invalidUnitCompositionChange(before: ProjectState, after: ProjectState) {
  const prior = new Map(before.walls.flatMap(w => w.boxes.map(b => [b.id, b] as const)));
  for (const wall of after.walls) for (const box of wall.boxes) {
    if(box.workshopAssembly)continue;
    const layouts = box.unitCompositions?.filter(c => c.layout.split);
    if (!layouts?.length) continue;
    const previous = prior.get(box.id);
    // Pure selection changes never affect manufacturing.
    if (previous === box && before.walls.find(w => w.id === wall.id) === wall) continue;
    const zones = getCornerBlockedZonesForWall(wall, after.walls, after.cornerOwners);
    const carcasses = buildUnitCarcasses(box, wall, zones, after.walls);
    if (layouts.some(c => !carcasses.find(carcass => carcass.unit.id === c.unitId && fittedComposition(box, wall, carcass)))) {
      return 'این تغییر با قطعات یونیت بیلدر تداخل دارد. ابتدا دهانه یا قطعهٔ وابسته را در یونیت بیلدر اصلاح کنید.';
    }
  }
}
