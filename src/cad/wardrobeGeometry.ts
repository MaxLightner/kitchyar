import { CABINET_BOARD_CM, APPLIANCE_CONFIGS } from './constants';
import type { CabinetBox, Wall } from './types';

export const isTallRun = (box: CabinetBox) => box.type === 'closet' || box.type === 'tall';
export const isSharedWardrobe = (box: CabinetBox) => isTallRun(box) &&
  (box.constructionMode === 'shared' || (box.type === 'closet' && box.constructionMode !== 'independent'));
export const maxHingedDoorCm = (box: CabinetBox) => Math.max(120, Math.min(box.type==='tall'?190:210, box.maxHingedDoorCm ?? (box.type==='tall'?190:210)));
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
export function wardrobeHeightSeams(box:CabinetBox,wall?:Wall):number[]{
  if(!isTallRun(box))return [];
  const h=box.height-box.plinth-box.countertopCm, cap=maxHingedDoorCm(box);
  // Kitchen tall cabinets use a full-height main leaf plus a useful small
  // upper compartment. Do not shrink the cabinet or change its alignment.
  // Explicit wardrobe/closet designs retain their authored layout rules.
  if(box.type==='tall'&&!box.wardrobePlan){
    const cuts:number[]=[];let y=0;
    const drawerHeights=box.doors.filter(d=>d.kind==='door').map(d=>d.lowerDrawers&&!d.lowerDrawers.inside?Math.max(18,Math.min(h-30,d.lowerDrawers.heightCm)):0);
    // If every front has the same external drawer band, that band already
    // divides the tall cabinet. Use its real manufacturing seam.
    if(drawerHeights.length&&drawerHeights[0]>=18&&drawerHeights.every(v=>Math.abs(v-drawerHeights[0])<.05)){
      y=drawerHeights[0];cuts.push(y);
    }
    while(h-y>cap+.05){y+=Math.min(cap,h-y-18);cuts.push(y);}
    return cuts;
  }
  const origin=box.elevY+box.plinth;
  const adjacent=wall?.boxes.filter(b=>b.id!==box.id&&['base','wall','wall-deep'].includes(b.type)&&Math.min(Math.abs(b.offsetX+b.width-box.offsetX),Math.abs(box.offsetX+box.width-b.offsetX))<=5)??[];
  const base=adjacent.filter(b=>b.type==='base');
  const candidates=box.type==='tall'?[...adjacent.map(b=>b.elevY+b.height),...(base.length?[]:[86])]
    .map(v=>v-origin).filter(v=>v>=35&&v<=h-35).sort((a,b)=>a-b).filter((v,i,a)=>i===0||v-a[i-1]>=35):[];
  const cuts:number[]=[];let y=0;
  if(h>cap+.05&&candidates.length){for(const v of candidates){if(v-y>=35&&v-y<=cap&&h-v>=35){cuts.push(v);y=v;}}}
  while(h-y>cap+.05){y+=Math.min(cap,h-y-35);cuts.push(y);}
  return cuts;
}
export function wardrobeSeamClear(box:CabinetBox,wall:Wall,start:number,end:number,y:number){
  const abs=box.elevY+box.plinth+y;
  return !wall.appliances.some(a=>a.boxId===box.id&&['builtin-oven','microwave'].includes(a.kind)&&
    a.offsetX-box.offsetX<end-.05&&a.offsetX+a.width-box.offsetX>start+.05&&
    abs>(a.elevY??82)-CABINET_BOARD_CM&&abs<(a.elevY??82)+(APPLIANCE_CONFIGS[a.kind].heightCm??60)+CABINET_BOARD_CM);
}
