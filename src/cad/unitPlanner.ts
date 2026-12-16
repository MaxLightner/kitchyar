import { CABINET_BOARD_CM, DRAWER_MIN_CM, DRAWER_MAX_CM, MIN_DOOR_CM, MAX_DOOR_CM } from './constants';
import type { CabinetBox, DoorStyle, DoorUnit, FacadeMount, FrameSide } from './types';
import { uid } from './doorRules';

export interface PlannedUnit {
  startCm: number;
  endCm: number;
  kind: 'single' | 'double' | 'drawers';
  leaves: Array<{ startCm: number; widthCm: number }>;
}
const round = (v: number) => +v.toFixed(2);

/** Plan real one/two-leaf carcass bays before producing front panels. A centered
 * singleton in a five-leaf base run becomes drawers when hardware width permits.
 * Never invent a 3-leaf carcass. Dimensions conserve the precise input span. */
export function planFrontModules(startCm: number, endCm: number, opts: {
  allowDrawers?: boolean; variant?: number; preferredDoorCm?: number;
} = {}): PlannedUnit[] {
  const width = endCm - startCm;
  if (!Number.isFinite(width) || width < MIN_DOOR_CM - .01) return [];
  const min = Math.ceil((width - .01) / MAX_DOOR_CM);
  const max = Math.floor((width + .01) / MIN_DOOR_CM);
  if (max < min) return [];
  const target = opts.preferredDoorCm ?? ([45, 50, 40][Math.abs(opts.variant ?? 0) % 3]);
  const count = Math.max(min, Math.min(max, Math.round(width / target)));
  const each = width / count;
  const leaves = Array.from({length: count}, (_,i) => {
    const a = round(startCm + i*each), b = i===count-1?round(endCm):round(startCm+(i+1)*each);
    return {startCm:a,widthCm:round(b-a)};
  });
  // Odd spans get one structurally independent singleton. Five is specifically
  // pair + singleton + pair; other long odd runs put the singleton on a pair boundary.
  const singleAt = count===1?0:count===3?(opts.variant === 1 ? 0 : 2):
    count%2===1?2*Math.floor(count/4):-1;
  const result: PlannedUnit[] = [];
  for (let i=0;i<count;) {
    const n=i===singleAt||i===count-1?1:2;
    const ls=leaves.slice(i,i+n), span=ls[0].widthCm;
    const drawer=n===1 && !!opts.allowDrawers && count>=5 && span>=DRAWER_MIN_CM-.01 && span<=DRAWER_MAX_CM+.01;
    result.push({startCm:ls[0].startCm,endCm:round(ls.at(-1)!.startCm+ls.at(-1)!.widthCm),
      kind:drawer?'drawers':n===2?'double':'single',leaves:ls});
    i+=n;
  }
  return result;
}

export function plannedFronts(unit: PlannedUnit, style: DoorStyle='flat', variant=0): DoorUnit[] {
  if (unit.kind==='drawers') return [{id:uid('door'),startCm:unit.startCm,widthCm:round(unit.endCm-unit.startCm),
    kind:'drawer',doorStyle:style,drawerRatios:variant%2===0?[.22,.54]:[1/3,2/3]}];
  return unit.leaves.map((l,i)=>({id:uid('door'),...l,kind:'door',doorStyle:style,
    hingeSide:i===0?'left':'right',drawerRatios:[]}));
}

/** Use the existing frame machinery so 2D, 3D, handles, and appliance openings
 * share one definition. Presets own only their generated strips; manual frames
 * are retained, and no arbitrary width change occurs on existing projects. */
export function setFacadeMount(box: CabinetBox, mount: FacadeMount, frameWidthCm=5): boolean {
  if (box.type==='fridge') return false;
  const old=(box.frames??[]).filter(f=>!f.facadePreset);
  const width=mount==='overlay'?0:mount==='body-inset'?CABINET_BOARD_CM:Math.max(3,Math.min(11,frameWidthCm));
  const visibleHeight=box.height-box.plinth-box.countertopCm;
  const manual=(side:FrameSide)=>old.filter(f=>f.side===side).reduce((m,f)=>Math.max(m,f.widthCm),0);
  if (box.width-Math.max(width,manual('left'))-Math.max(width,manual('right'))<MIN_DOOR_CM-2 ||
      visibleHeight-Math.max(width,manual('top'))-Math.max(width,manual('bottom'))<15) return false;
  box.facadeMount=mount;
  box.frames=old;
  if (width>0) for (const side of ['left','right','top','bottom'] as const) {
    if (!old.some(f=>f.side===side)) box.frames.push({id:uid('fr'),side,widthCm:width,facadePreset:true});
  }
  return true;
}
