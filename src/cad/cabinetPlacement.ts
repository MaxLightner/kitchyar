import {createEmptyBox,createWall,getWallTopAlignmentCm} from './doorRules';
import { applianceSupport } from './sinkGeometry';
import { BOX_PRESETS, DEFAULT_PROJECT_SETTINGS } from './constants';
import { analyzeCornerJunction, computeMultiWallSweep, detectCornerJunctions, getBoxTier, type SweepSegment } from './cornerLogic';
import type { BoxKind, ProjectState, Wall } from './types';

function subtractBlockedIntervals(
  startCm: number,
  endCm: number,
  blocked: Array<{ start: number; end: number }>
): Array<{ start: number; end: number }> {
  let spans = [{ start: startCm, end: endCm }];
  for (const b of blocked) {
    const next: Array<{ start: number; end: number }> = [];
    for (const sp of spans) {
      if (b.end <= sp.start + 1 || b.start >= sp.end - 1) {
        next.push(sp);
      } else {
        if (b.start - sp.start >= 30) next.push({ start: sp.start, end: b.start });
        if (sp.end - b.end >= 30) next.push({ start: b.end, end: sp.end });
      }
    }
    spans = next;
  }
  return spans;
}

export function cabinetStarterSegment(wall: Wall, targetCm: number): SweepSegment {
  const widthCm = 60;
  const centered = Math.round((targetCm - widthCm / 2) / 5) * 5;
  const startCm = targetCm >= 0 && targetCm <= wall.length && wall.length >= widthCm
    ? Math.max(0, Math.min(wall.length - widthCm, centered)) : centered;
  return { wallId: wall.id, startCm, widthCm };
}

export function resolveCabinetPlacement(
  project: Pick<ProjectState, 'walls' | 'cornerOwners' | 'settings'>,
  requested: SweepSegment[],
  kind: BoxKind,
  suggestedOwners?: Record<string, string>,
  flipOverrides?: Record<string, 1 | -1>
) {
  const walls = flipOverrides
    ? project.walls.map(w => flipOverrides[w.id] ? { ...w, flipSide: flipOverrides[w.id] } : w)
    : project.walls;
  const owners = { ...project.cornerOwners };
  const settings = project.settings || DEFAULT_PROJECT_SETTINGS;
  const segments = requested.map(segment => ({ ...segment }));
  if (suggestedOwners) {
    for (const [key, ownerId] of Object.entries(suggestedOwners)) {
      if (!owners[key]) {
        owners[key] = ownerId;
      }
    }
  }

  if (segments.length === 1) {
    const seg = segments[0];
    const w = walls.find((x) => x.id === seg.wallId);
    if (w) {
      const tier = kind === 'wall' ? 'wall-lower' : kind === 'wall-deep' ? 'wall-upper' : 'lower';
      const depthSetback = kind === 'wall' ? 32 : kind === 'wall-deep' ? 58 : kind === 'fridge' ? 70 : 60;
      const junctions = detectCornerJunctions(walls, owners);
      for (const j of junctions) {
        const isA = j.wallAId === w.id;
        const isB = j.wallBId === w.id;
        if (!isA && !isB) continue;
        const myEnd = isA ? j.wallAEnd : j.wallBEnd;
        const otherId = isA ? j.wallBId : j.wallAId;
        const otherEnd = isA ? j.wallBEnd : j.wallAEnd;
        const otherWall = walls.find((x) => x.id === otherId);
        if (!otherWall) continue;
        const geom = analyzeCornerJunction(w, myEnd, otherWall, otherEnd);
        if (geom.kind !== 'inside-90') continue;

        const touchesCorner =
          (myEnd === 'start' && seg.startCm <= 5 && seg.startCm + seg.widthCm >= -5) ||
          (myEnd === 'end' && seg.startCm <= w.length + 5 && seg.startCm + seg.widthCm >= w.length - 5);
        if (!touchesCorner) continue;

        const otherCornerBox = otherWall.boxes.find((ob) => {
          if (getBoxTier(ob) !== tier && !(kind==='wall-deep'&&getBoxTier(ob)==='wall-lower')) return false;
          return otherEnd === 'start' ? ob.offsetX <= 5 : ob.offsetX + ob.width >= otherWall.length - 5;
        });

        if (otherCornerBox) {
          owners[j.key] = otherWall.id;
          if (otherCornerBox.liveUnitLayout && kind!=='fridge') {
            // If the previous row already contains equipment in the required
            // access frontage, give the new, unobstructed row ownership.
            const distance=otherEnd==='start'?otherCornerBox.offsetX:otherWall.length-otherCornerBox.offsetX-otherCornerBox.width;
            const needs=depthSetback+45-distance;
            const blocked=otherWall.appliances.some(a=>{
              const span=applianceSupport(a,otherWall);
              return span.start<otherCornerBox.offsetX+otherCornerBox.width-.05&&span.end>otherCornerBox.offsetX+.05&&
                (otherEnd==='start'?span.start<depthSetback+45-.05:span.end>otherWall.length-depthSetback-45+.05);
            });
            if((blocked||otherCornerBox.width<needs-.05)&&seg.widthCm>=otherCornerBox.depth+45-.05)owners[j.key]=w.id;
            continue;
          }
          if (myEnd === 'start' && seg.startCm < depthSetback) {
            const delta = depthSetback - seg.startCm;
            seg.startCm = depthSetback;
            seg.widthCm = Math.max(0, seg.widthCm - delta);
          } else if (myEnd === 'end' && seg.startCm + seg.widthCm > w.length - depthSetback) {
            seg.widthCm = Math.max(0, w.length - depthSetback - seg.startCm);
          }
        } else if (!owners[j.key]) {
          owners[j.key] = w.id;
        }
      }
    }
  }

  const placements: SweepSegment[] = [];
  let blockedByOpening = false;

  const boxPreset = BOX_PRESETS[kind] || BOX_PRESETS.base;
  const candElevY = kind === 'wall' || kind === 'wall-deep' ? settings.wallCabElevCm : boxPreset.elevY;
  const candH =
    kind === 'base'
      ? settings.baseHeightCm
      : kind === 'wall'
      ? settings.wallCabHeightCm
      : kind === 'wall-deep' ? 100 : boxPreset.height;

  segments.forEach((seg) => {
    if (seg.widthCm < 30) return;
    const w = walls.find((x) => x.id === seg.wallId);
    if (!w || (kind==='wall-deep'&&candElevY+candH>w.height)) return;

    const newTier = kind === 'wall' ? 'wall-lower' : kind === 'wall-deep' ? 'wall-upper' : 'lower';
    const blockedSpans: Array<{ start: number; end: number }> = [];

    for (const existing of w.boxes) {
      if (kind === 'tall') {
        if (existing.type === 'tall' || existing.type === 'fridge' || existing.type === 'closet') {
          blockedSpans.push({ start: existing.offsetX, end: existing.offsetX + existing.width });
        }
        continue;
      }
      if (kind==='wall-deep') {
        if(existing.elevY>=candElevY+candH-.1||existing.elevY+existing.height<=candElevY+.1)continue;
      } else if (getBoxTier(existing) !== newTier) continue;
      blockedSpans.push({ start: existing.offsetX, end: existing.offsetX + existing.width });
    }
    for (const op of w.openings || []) {
      const opTop = op.elevY + op.height;
      const boxTop = kind==='tall'?getWallTopAlignmentCm(w,walls,settings):candElevY+candH;
      if (candElevY < opTop - 1 && boxTop > op.elevY + 1) {
        blockedSpans.push({ start: op.offsetX, end: op.offsetX + op.width });
        blockedByOpening = true;
      }
    }

    for (const placement of placements) {
      if (placement.wallId === w.id) blockedSpans.push({ start: placement.startCm, end: placement.startCm + placement.widthCm });
    }
    const start = seg.startCm;
    const end = seg.startCm + seg.widthCm;
    const validSpans = subtractBlockedIntervals(start, end, blockedSpans);
    validSpans.forEach((sp) => {
      const finalW = +(sp.end - sp.start).toFixed(2);
      if (finalW < 30) return;
      placements.push({ wallId: w.id, startCm: sp.start, widthCm: finalW });
    });
  });
  return { segments: placements, owners, blockedByOpening };
}


export interface CabinetRowDraft {
  kind: BoxKind;
  starter: SweepSegment;
  offsetCm: number;
  flipOverrides?: Record<string, 1 | -1>;
  continued?: boolean;
}

type CabinetProject = Pick<ProjectState, 'walls' | 'cornerOwners' | 'settings'>;

export function startCabinetRow(
  project: CabinetProject, wall: Wall, offsetCm: number, kind: BoxKind,
  flipOverrides?: Record<string, 1 | -1>
): CabinetRowDraft | null {
  const { segments } = resolveCabinetPlacement(project, [cabinetStarterSegment(wall, offsetCm)], kind, undefined, flipOverrides);
  const starter = segments.find(segment => offsetCm >= segment.startCm && offsetCm <= segment.startCm + segment.widthCm)
    ?? segments[0];
  return starter ? { kind, starter, offsetCm, flipOverrides } : null;
}

export function continueCabinetRow(
  draft: CabinetRowDraft, wallId: string, targetCm: number, pieces: SweepSegment[],
): CabinetRowDraft | null {
  let nearest: { edge: number; distance: number } | undefined;
  for (const piece of pieces) {
    if (piece.wallId !== wallId) continue;
    const choices = draft.starter.wallId === wallId
      ? [targetCm >= draft.offsetCm ? piece.startCm + piece.widthCm : piece.startCm]
      : [piece.startCm, piece.startCm + piece.widthCm];
    for (const edge of choices) {
      const distance = Math.abs(targetCm - edge);
      if (!nearest || distance < nearest.distance) nearest = { edge, distance };
    }
  }
  if (!nearest) return null;
  return {
    kind: draft.kind, offsetCm: nearest.edge, continued: true,
    starter: { wallId, startCm: nearest.edge, widthCm: 0 },
  };
}

export function previewCabinetRow(project: CabinetProject, draft: CabinetRowDraft, targetWallId: string, targetCm: number) {
  const { kind, starter, offsetCm, flipOverrides } = draft;
  const walls = flipOverrides
    ? project.walls.map(wall => flipOverrides[wall.id] ? { ...wall, flipSide: flipOverrides[wall.id] } : wall)
    : project.walls;
  const { segments: requested, suggestedOwners } = computeMultiWallSweep(
    walls, starter.wallId, offsetCm, targetWallId, targetCm, kind, project.cornerOwners, true, starter
  );
  const resolved = resolveCabinetPlacement(project, requested, kind, suggestedOwners, flipOverrides);
  if (draft.continued) {
    const sameWall = targetWallId === starter.wallId;
    const direction = Math.sign(targetCm - offsetCm);
    const segments = sameWall
      ? resolved.segments.filter(segment => direction > 0
        ? Math.abs(segment.startCm - offsetCm) <= 1.1
        : direction < 0 && Math.abs(segment.startCm + segment.widthCm - offsetCm) <= 1.1)
      : resolved.segments;
    const valid = (!sameWall || Math.abs(targetCm - offsetCm) >= 15) &&
      segments.some(segment => segment.wallId === targetWallId);
    return { requested: valid ? segments : [], suggestedOwners, segments: valid ? segments : [], valid };
  }
  const keepsStarter = resolved.segments.some(segment =>
    segment.wallId === starter.wallId &&
    segment.startCm <= starter.startCm + 0.5 &&
    segment.startCm + segment.widthCm >= starter.startCm + starter.widthCm - 0.5
  );
  const valid = keepsStarter && resolved.segments.some(segment => segment.wallId === targetWallId);
  return { requested, suggestedOwners, segments: valid ? resolved.segments : [starter], valid };
}

export type FreeRunPoint={x:number;y:number};
export const isFreestandingKind=(kind:BoxKind)=>kind==='base'||kind==='tall';
/** An internal coordinate axis reuses cabinet transforms without creating a room wall. */
export function freestandingRunGeometry(start:FreeRunPoint,end:FreeRunPoint,kind:BoxKind,corner?:'left'|'right'){
  const dx=end.x-start.x,dy=end.y-start.y;
  const vertical=Math.abs(dy)>Math.abs(dx),direction=vertical?(dy<0?-1:1):(dx<0?-1:1);
  const depth=BOX_PRESETS[kind].depth;
  const distance=Math.abs(vertical?dy:dx);
  const width=Math.max(corner?depth+45:30,distance<15?60:Math.round(distance));
  const finish={x:start.x+(vertical?0:direction*width),y:start.y+(vertical?direction*width:0)};
  return {start,finish,width,depth,angle:vertical?(direction>0?90:-90):(direction>0?0:180)};
}
export function createFreestandingRun(project:Pick<ProjectState,'walls'|'settings'>,kind:BoxKind,start:FreeRunPoint,end:FreeRunPoint,corner?:'left'|'right'):Wall|null{
  if(!isFreestandingKind(kind)||![start.x,start.y,end.x,end.y].every(Number.isFinite))return null;
  const g=freestandingRunGeometry(start,end,kind,corner);
  const axis=createWall('Independent unit run',g.start.x,g.start.y,g.finish.x,g.finish.y,1,(project.walls.some(w=>!w.cabinetAxis)?Math.max(...project.walls.filter(w=>!w.cabinetAxis).map(w=>w.height)):project.settings?.wallHeightCm??300));
  axis.cabinetAxis=true;
  const box=createEmptyBox(kind,0,g.width,{settings:project.settings});
  box.liveUnitLayout=true;box.manualCornerSide=corner;
  if(kind==='tall'){
    box.height=getWallTopAlignmentCm(axis,project.walls,project.settings);
  }
  axis.boxes=[box];return axis;
}