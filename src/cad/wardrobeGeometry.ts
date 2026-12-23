import { CABINET_BOARD_CM, APPLIANCE_CONFIGS } from './constants';
import type { CabinetBox, Wall } from './types';

export const isTallRun = (box: CabinetBox) => box.type === 'closet' || box.type === 'tall';
export const isSharedWardrobe = (box: CabinetBox) => isTallRun(box) &&
  (box.constructionMode === 'shared' || (box.type === 'closet' && box.constructionMode !== 'independent'));
export const maxHingedDoorCm = (box: CabinetBox) => Math.max(120, Math.min(220, box.maxHingedDoorCm ?? 220));
const solid = (kind: string) => !['machine','hood','corner','corner-void','filler'].includes(kind);
// A shared partition is centred on the logical seam, not two adjacent boards.
export function sharedWardrobeSeam(box: CabinetBox, at: number): boolean {
  if (!isSharedWardrobe(box) || at <= .05 || at >= box.width - .05) return false;
  const units = box.units ?? [];
  const l = units.find(u => Math.abs(u.endCm-at)<.06);
  const r = units.find(u => Math.abs(u.startCm-at)<.06);
  return !!l && !!r && solid(l.kind) && solid(r.kind);
}
export function wardrobeOpeningBounds(box: CabinetBox, start: number, end: number, inset:{left:number;right:number}, scale:number) {
  const t= CABINET_BOARD_CM;
  return {
    left: start<=.05?t:inset.left+start*scale+(sharedWardrobeSeam(box,start)?t/2:t),
    right: end>=box.width-.05?box.width-t:inset.left+end*scale-(sharedWardrobeSeam(box,end)?t/2:t)
  };
}
// Height measured from the physical bottom above the plinth, independent of door style.
export function wardrobeHeightSeams(box:CabinetBox):number[]{
  if(!isTallRun(box))return [];
  const h=box.height-box.plinth-box.countertopCm, cap=maxHingedDoorCm(box);
  const cuts:number[]=[];let y=0;
  while(h-y>cap+.05){y+=Math.min(cap,h-y-35);cuts.push(y);}
  return cuts;
}
export function wardrobeSeamClear(box:CabinetBox,wall:Wall,start:number,end:number,y:number){
  const abs=box.elevY+box.plinth+y;
  return !wall.appliances.some(a=>a.boxId===box.id&&['builtin-oven','microwave'].includes(a.kind)&&
    a.offsetX-box.offsetX<end-.05&&a.offsetX+a.width-box.offsetX>start+.05&&
    abs>(a.elevY??82)-CABINET_BOARD_CM&&abs<(a.elevY??82)+(APPLIANCE_CONFIGS[a.kind].heightCm??60)+CABINET_BOARD_CM);
}
