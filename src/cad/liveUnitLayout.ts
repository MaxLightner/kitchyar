import { getCornerBlockedZonesForWall } from './cornerLogic';
import { applianceSupport } from './sinkGeometry';
import { getBoxUsableFrontSpan, getWallHorizontalDrawerRatios, uid } from './doorRules';
import type { ApplianceItem, BlockedZone, CabinetBox, DoorUnit, DoorStyle, ProjectState, Wall } from './types';

type Kind = 'cabinet' | 'drawers' | 'lift' | 'pantry' | 'sink' | 'gas' | 'machine' | 'hood' | 'dish-rack';
export type LiveBay = { start: number; end: number; kind: Kind };
const round = (n: number) => +n.toFixed(2);
const EPS = .05;
const machine = (a: ApplianceItem) => ['washing', 'dishwasher', 'builtin-oven', 'microwave'].includes(a.kind);
export const isLiveRun = (b: CabinetBox) => !b.linkedToBoxId && ['base', 'wall', 'wall-deep'].includes(b.type);

/** A run owns its two endpoints; carcasses are derived from the available span,
 * not separate boxes that can drift apart. 40–60cm hinged leaves, paired first.
 * A 250cm run is 100 + 50 drawers + 100. Widths 60–80 are one drawer/lift bay. */
export function regularLiveBays(start: number, end: number, base: boolean): LiveBay[] {
  const width = end - start;
  if (width < 15 - EPS) return [];
  if (width < 40 - EPS) return [{ start, end, kind: 'pantry' }];
  const min = Math.ceil((width - EPS) / 60), max = Math.floor((width + EPS) / 40);
  if (max < min) return [{ start, end, kind: base ? 'drawers' : 'lift' }];
  const leaves = Math.max(min, Math.min(max, Math.round(width / 50)));
  const single = leaves % 2 ? (leaves >= 5 ? 2 * Math.floor(leaves / 4) : leaves - 1) : -1;
  const result: LiveBay[] = [];
  for (let i = 0; i < leaves;) {
    const count = i === single || i === leaves - 1 ? 1 : 2;
    result.push({ start: round(start + width * i / leaves), end: round(start + width * (i + count) / leaves),
      kind: base && count === 1 && leaves >= 5 ? 'drawers' : 'cabinet' });
    i += count;
  }
  return result;
}

function equipmentBays(box: CabinetBox, wall: Wall, from: number, to: number): LiveBay[] {
  const base = box.type === 'base';
  const out: LiveBay[] = [];
  for (const a of wall.appliances) {
    if (base && a.boxId !== box.id) continue;
    if (!base && a.kind !== 'gas' && a.kind !== 'sink') continue;
    if (!base && wall.boxes.some(b => b !== box && b.type === 'wall' && b.elevY < box.elevY &&
      b.offsetX <= a.offsetX + EPS && b.offsetX + b.width >= a.offsetX + a.width - EPS)) continue;
    const span = base ? applianceSupport(a, wall) : { start: a.offsetX, end: a.offsetX + a.width };
    const start = Math.max(from, round(span.start - box.offsetX));
    const end = Math.min(to, round(span.end - box.offsetX));
    if (end - start <= EPS) continue;
    const kind: Kind = base ? a.kind === 'sink' ? 'sink' : a.kind === 'gas' ? 'gas' : 'machine' :
      a.kind === 'sink' || a.hoodKind === 'hidden' ? 'dish-rack' : 'hood';
    out.push({ start, end, kind });
  }
  out.sort((a,b) => a.start-b.start || b.end-a.end);
  const merged: LiveBay[] = [];
  for (const item of out) {
    const last = merged.at(-1);
    if (last && item.start < last.end - EPS) {
      last.end = Math.max(last.end, item.end);
      // A built-in oven underneath gas is an equipment opening instead of drawers.
      if (item.kind === 'machine') last.kind = 'machine';
    } else merged.push({ ...item });
  }
  return merged;
}

function canExtend(b: LiveBay | undefined, by: number): boolean {
  if (!b) return false;
  const w = b.end - b.start + by;
  return b.kind === 'sink' ? w <= 120 + EPS : b.kind === 'gas' ? w <= 110 + EPS :
    b.kind === 'dish-rack' ? w <= 120 + EPS : false;
}

/** Appliance openings are anchors. Sink *bowl support*, not the draining tray,
 * defines the minimum sink cabinet. Absorb non-useful slivers into its unit;
 * reserve useful narrow gaps for a pull-out instead. */
export function planLiveUnitBays(box: CabinetBox, wall: Wall, zones: BlockedZone[] = []): LiveBay[] {
  const {startCm: from, endCm: to} = getBoxUsableFrontSpan(box, zones);
  const fixed = equipmentBays(box, wall, from, to);
  for(let i=0;i<fixed.length;i++){
    const b=fixed[i],w=b.end-b.start;
    if(b.kind!=='sink'||w<=60+EPS||w>=80-EPS)continue;
    const need=80-w;
    const left=b.start-(fixed[i-1]?.end??from), right=(fixed[i+1]?.start??to)-b.end;
    if(right>=need-EPS)b.end=round(b.end+need);
    else if(left>=need-EPS)b.start=round(b.start-need);
    else if(left+right>=need-EPS){b.start=round(b.start-left);b.end=round(b.end+need-left);}
  }
  const result: LiveBay[] = [];
  for (let i = 0; i <= fixed.length; i++) {
    const left = fixed[i-1], right = fixed[i];
    const start = left?.end ?? from, end = right?.start ?? to, gap = end-start;
    if (gap > EPS) {
      // Under a sink a 1cm machine installation clearance remains inside the
      // sink bay, not an independent carcass. A 15cm+ bay can take a pull-out.
      if (gap < 15 - EPS && canExtend(left, gap)) left!.end = end;
      else if (gap < 15 - EPS && canExtend(right, gap)) right!.start = start;
      else result.push(...regularLiveBays(start, end, box.type === 'base'));
    }
    if (right) result.push(right);
  }
  return result;
}

export function liveBayFronts(bay: LiveBay, style: DoorStyle = 'flat', box?: CabinetBox): DoorUnit[] {
  const w=round(bay.end-bay.start);
  const common={doorStyle:style,drawerRatios:[] as number[]};
  if (bay.kind==='machine' || bay.kind==='hood') return [];
  if (bay.kind==='gas' || bay.kind==='drawers') return [{...common,id:uid('door'),startCm:bay.start,widthCm:w,kind:'drawer',drawerRatios:[.22,.54]}];
  if (bay.kind==='pantry' || (bay.kind==='sink' && w<40-EPS)) return [{...common,id:uid('door'),startCm:bay.start,widthCm:w,kind:'door',hardwareKind:'pantry-pullout'}];
  if (bay.kind==='lift' || bay.kind==='dish-rack') return [{...common,id:uid('door'),startCm:bay.start,widthCm:w,kind:'lift',drawerRatios:box?getWallHorizontalDrawerRatios(box):[]}];
  const count=w>=80-EPS?2:1;
  // Sink fronts must remain hinged even where a drawer would be attractive.
  // A 60–80cm sink uses an unequal/dual opening rather than drawers over plumbing.
  return Array.from({length:count},(_,i)=>{
    const start=round(bay.start+w*i/count),end=round(bay.start+w*(i+1)/count);
    return {...common,id:uid('door'),startCm:start,widthCm:round(end-start),kind:'door' as const,hingeSide:i===0?'left' as const:'right' as const};
  });
}

export function installLiveSeams(box: CabinetBox, bays: LiveBay[]) {
  box.unitDividers = [...new Set(bays.flatMap(b=>[b.start,b.end]).map(round))]
    .filter(n=>n>2 && n<box.width-2).sort((a,b)=>a-b);
}

/** Keep unaffected fronts and handles. When an already fully designed run changes
 * length, fill its new bays too; an undressed run stays undressed. */
function reflowBox(box: CabinetBox, wall: Wall, zones: BlockedZone[], before?: CabinetBox) {
  const bays=planLiveUnitBays(box,wall,zones);
  installLiveSeams(box,bays);
  const existing=box.doors.slice();
  const previous=before ?? box;
  const covered=previous.doors.reduce((sum,d)=>sum+d.widthCm,0);
  const openingWidth=wall.appliances.filter(a=>a.boxId===box.id&&machine(a)).reduce((sum,a)=>sum+a.width,0);
  const dressed=covered>0 && covered>=Math.max(1,previous.width-openingWidth)*.8;
  const style=existing.find(d=>d.doorStyle)?.doorStyle ?? 'flat';
  const next: DoorUnit[]=[];
  for (const b of bays) {
    if (b.kind==='machine' || b.kind==='hood') continue;
    const inside=existing.filter(d=>d.startCm>=b.start-EPS && d.startCm+d.widthCm<=b.end+EPS);
    const isEquipment=b.kind==='sink'||b.kind==='gas'||b.kind==='dish-rack';
    const hasEquipmentFront=isEquipment && existing.some(d=>d.startCm<b.end-EPS&&d.startCm+d.widthCm>b.start+EPS);
    const total=inside.reduce((sum,d)=>sum+d.widthCm,0);
    if (inside.length && (!hasEquipmentFront || Math.abs(total-(b.end-b.start))<EPS) &&
        (!dressed || Math.abs(total-(b.end-b.start))<EPS)) {
      next.push(...inside);
    } else if (dressed || hasEquipmentFront) {
      next.push(...liveBayFronts(b,style,box));
    }
  }
  box.doors=next.sort((a,b)=>a.startCm-b.startCm);
  const ids=new Set(box.doors.map(d=>d.id));
  box.handles=box.handles.filter(h=>ids.has(h.doorId));
  box.shelves=box.shelves.filter(s=>bays.some(b=>['cabinet','pantry','lift','dish-rack'].includes(b.kind)&&s.startCm>=b.start-EPS&&s.endCm<=b.end+EPS));
  box.frames=box.frames?.filter(f=>f.side!=='seam'||box.unitDividers.some(n=>Math.abs(n-(f.seamCm??-100))<EPS));
}

/** A click is a hint. Prefer a valid opening near it over a sliver that cannot
 * make a module; preserve already mounted equipment. Actual size never changes. */
export function chooseLiveOffset(box:CabinetBox,wall:Wall,kind:ApplianceItem['kind'],width:number,
  desired:number,min:number,max:number,valid:(x:number)=>boolean,ignoreId?:string):number|undefined {
  const fixed=wall.appliances.filter(a=>a.boxId===box.id&&a.id!==ignoreId)
    .map(a=>({...applianceSupport(a,wall),kind:a.kind}));
  const candidates = new Set<number>([desired,min,max]);
  for (const x of [box.offsetX,...box.unitDividers.map(s=>box.offsetX+s),box.offsetX+box.width,
    ...fixed.flatMap(s=>[s.start,s.end,s.start-1,s.end+1])]) {
    candidates.add(x);candidates.add(x-width);
  }
  for (let x=Math.ceil(min);x<=max;x++) candidates.add(x);
  let best:number|undefined, bestScore=Infinity;
  for (const x of candidates) {
    if(x<min-EPS||x>max+EPS||!valid(x)) continue;
    const left=fixed.filter(s=>s.end<=x+EPS).sort((a,b)=>b.end-a.end)[0];
    const right=fixed.filter(s=>s.start>=x+width-EPS).sort((a,b)=>a.start-b.start)[0];
    const gaps=[{n:x-(left?.end??min),neighbor:left},{n:(right?.start??max+width)-(x+width),neighbor:right}];
    let score=Math.abs(x-desired);
    for(const g of gaps) if(g.n>EPS&&g.n<15-EPS) {
      const canAbsorb=kind==='sink'||kind==='gas'||g.neighbor?.kind==='sink'||g.neighbor?.kind==='gas';
      score+=canAbsorb?6:10000;
    }
    if(score<bestScore-EPS){bestScore=score;best=x;}
  }
  return best===undefined||bestScore>=10000?undefined:round(best);
}

/** Only changed runs, not unrelated wall/material/selection edits. Called for
 * live drag drafts as well as committed changes, so unit geometry never lags. */
export function synchronizeLiveUnitLayouts(previous:ProjectState,next:ProjectState) {
  if(previous===next)return;
  for(const wall of next.walls) {
    const prior=previous.walls.find(w=>w.id===wall.id);
    const zones=getCornerBlockedZonesForWall(wall,next.walls,next.cornerOwners);
    const oldZones=prior?getCornerBlockedZonesForWall(prior,previous.walls,previous.cornerOwners):[];
    // A fridge cut can create a new right-side box id. Reattach surviving
    // equipment to the physical body carrying its actual support span.
    for(const a of wall.appliances) {
      const span=applianceSupport(a,wall);
      const owner=wall.boxes.find(b=>b.id===a.boxId);
      const fits=(b:CabinetBox)=>b.offsetX<=span.start+EPS&&b.offsetX+b.width>=span.end-EPS;
      if((!owner||!fits(owner))&&(!owner||owner.type==='base')) {
        const found=wall.boxes.find(b=>b.type==='base'&&b.liveUnitLayout&&fits(b));
        if(found)a.boxId=found.id;
      }
    }
    const signature=(b:CabinetBox,w:Wall,z:BlockedZone[])=>JSON.stringify([
      b.offsetX,b.width,b.depth,b.elevY,b.height,getBoxUsableFrontSpan(b,z),
      w.appliances.filter(a=>b.type==='base'?a.boxId===b.id:
        (a.kind==='gas'||a.kind==='sink')&&a.offsetX<b.offsetX+b.width&&a.offsetX+a.width>b.offsetX)
        .map(a=>[a.id,a.kind,a.offsetX,a.width,a.sinkModel,a.hoodKind])
    ]);
    for(const box of wall.boxes) {
      if(!isLiveRun(box))continue;
      const before=prior?.boxes.find(b=>b.id===box.id);
      if(!box.liveUnitLayout) {
        // Existing manually designed projects are not silently converted.
        if(!before&&!box.doors.length&&!box.unitDividers.length)box.liveUnitLayout=true;
        else if(before&&signature(box,wall,zones)!==signature(before,prior!,oldZones)&&
          !before.doors.length&&!before.unitDividers.length)box.liveUnitLayout=true;
        else continue;
      }
      if(!before||!before.liveUnitLayout||signature(box,wall,zones)!==signature(before,prior!,oldZones)) {
        reflowBox(box,wall,zones,before);
      }
    }
  }
}
