import { alignAboveFridge } from './fridgePlacement';
import { MIN_DOOR_CM, MAX_DOOR_CM, MIN_PANTRY_CM } from './constants';
import { getCornerBlockedZonesForWall } from './cornerLogic';
import { applianceSupport } from './sinkGeometry';
import { effectiveHoodKind, getBoxUsableFrontSpan, getWallHorizontalDrawerRatios, uid } from './doorRules';
import type { ApplianceItem, BlockedZone, CabinetBox, CabinetUnit, CabinetUnitKind, DoorUnit, DoorStyle, ProjectState, Wall } from './types';

type Kind = CabinetUnitKind;
export type LiveBay = { start: number; end: number; kind: Kind; applianceIds?: string[] };
const round = (n: number) => +n.toFixed(2);
const EPS = .05;
const machine = (a: ApplianceItem) => ['washing', 'dishwasher', 'builtin-oven', 'microwave'].includes(a.kind);
export const isLiveRun = (b: CabinetBox) => !b.linkedToBoxId && ['base', 'wall', 'wall-deep', 'tall'].includes(b.type);

/** A run owns its two endpoints; carcasses are derived from the available span,
 * not separate boxes that can drift apart. 40–60cm hinged leaves, paired first.
 * A 250cm run is 100 + 50 drawers + 100. Widths 60–80 are one drawer/lift bay. */
export function regularLiveBays(start: number, end: number, base: boolean): LiveBay[] {
  const width = end - start;
  if (!Number.isFinite(width)||width <= EPS) return [];
  if (width < MIN_PANTRY_CM - EPS) return [{start,end,kind:'filler'}];
  if (width < MIN_DOOR_CM - EPS) return [{ start, end, kind: 'pantry' }];
  const min = Math.ceil((width - EPS) / MAX_DOOR_CM), max = Math.floor((width + EPS) / MIN_DOOR_CM);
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

export const isVoidUnit=(u:Pick<LiveBay,'kind'>)=>['machine','hood','filler','corner-void'].includes(u.kind);
const isUpper=(b:CabinetBox)=>['wall','wall-deep'].includes(b.type);
const overlaps=(a:number,b:number,c:number,d:number)=>a<d-EPS&&b>c+EPS;
function equipmentBays(box: CabinetBox, wall: Wall, from: number, to: number): LiveBay[] {
  const upper=isUpper(box);
  if(box.linkedToBoxId)return [];
  const out:LiveBay[]=[];
  for(const a of wall.appliances){
    let span=applianceSupport(a,wall);
    let kind:Kind;
    if(upper){
      if(a.kind!=='sink'&&a.kind!=='gas')continue;
      if(a.kind==='gas')span={start:a.offsetX,end:a.offsetX+a.width,hasTray:false};
      kind=a.kind==='sink'?'dish-rack':effectiveHoodKind(wall,a)==='hidden'?'hood-hidden':'hood';
      if(kind!=='hood'){
        const owner=wall.boxes.filter(b=>isUpper(b)&&!b.linkedToBoxId&&Math.min(b.offsetX+b.width,span.end)-Math.max(b.offsetX,span.start)>=Math.min(40,span.end-span.start)-EPS)
          .sort((a,b)=>a.elevY-b.elevY)[0];
        if(owner?.id!==box.id)continue;
      }
    }else{
      if(a.boxId?a.boxId!==box.id:!(box.type==='base'&&span.start>=box.offsetX-EPS&&span.end<=box.offsetX+box.width+EPS))continue;
      kind=a.kind==='sink'?'sink':a.kind==='gas'?'gas':a.kind==='washing'||a.kind==='dishwasher'?'machine':'oven';
    }
    const start=round(Math.max(from,span.start-box.offsetX)),end=round(Math.min(to,span.end-box.offsetX));
    if(end-start>EPS)out.push({start,end,kind,applianceIds:[a.id]});
  }
  const voids=out.filter(isVoidUnit), solids=out.filter(b=>!isVoidUnit(b)).flatMap(b=>{
    let spans=[b];
    for(const v of voids)spans=spans.flatMap(s=>!overlaps(s.start,s.end,v.start,v.end)?[s]:[{...s,end:Math.min(s.end,v.start)},{...s,start:Math.max(s.start,v.end)}].filter(t=>t.end-t.start>EPS));
    return spans;
  });
  const merged:LiveBay[]=[];
  for(const item of [...voids,...solids].sort((a,b)=>a.start-b.start||b.end-a.end)){
    const last=merged.at(-1);
    if(last&&item.start<last.end-EPS){
      last.end=Math.max(last.end,item.end);
      last.applianceIds=[...new Set([...(last.applianceIds??[]),...(item.applianceIds??[])])];
      if(item.kind==='oven')last.kind='oven';
    }else merged.push({...item});
  }
  return merged.flatMap(b=>{
    if(b.kind!=='dish-rack'||b.end-b.start<=110)return[b];
    const n=Math.ceil((b.end-b.start)/110);
    return Array.from({length:n},(_,i)=>({...b,start:round(b.start+(b.end-b.start)*i/n),end:round(b.start+(b.end-b.start)*(i+1)/n)}));
  });
}

function canExtend(b: LiveBay | undefined, by: number): boolean {
  if (!b) return false;
  const w = b.end - b.start + by;
  return b.kind === 'sink' ? w <= 120 + EPS : b.kind === 'gas' ? w <= 110 + EPS :
    b.kind === 'dish-rack' ? w <= 110 + EPS : false;
}

/** Appliance openings are anchors. Sink *bowl support*, not the draining tray,
 * defines the minimum sink cabinet. Absorb non-useful slivers into its unit;
 * reserve useful narrow gaps for a pull-out instead. */
export function planLiveUnitBays(box: CabinetBox, wall: Wall, zones: BlockedZone[] = [], preferred?:number[]): LiveBay[] {
  if(box.linkedToBoxId&&box.fridgeSurroundInsetCm)return [{start:0,end:box.width,kind:'cabinet'}];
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
  const cornerKind=(s:number,e:number):Kind=>zones.some(z=>(!z.boxId||z.boxId===box.id)&&z.tier===(box.type==='wall'?'wall-lower':box.type==='wall-deep'?'wall-upper':'lower')&&z.role==='side-profile'&&overlaps(s+box.offsetX,e+box.offsetX,z.startCm,z.endCm))?'corner-void':'corner';
  if(from>EPS)result.push({start:0,end:from,kind:cornerKind(0,from)});
  for (let i = 0; i <= fixed.length; i++) {
    const left = fixed[i-1], right = fixed[i];
    const start = left?.end ?? from, end = right?.start ?? to, gap = end-start;
    if (gap > EPS) {
      // Under a sink a 1cm machine installation clearance remains inside the
      // sink bay, not an independent carcass. A 15cm+ bay can take a pull-out.
      if (gap < 15 - EPS && canExtend(left, gap)) left!.end = end;
      else if (gap < 15 - EPS && canExtend(right, gap)) right!.start = start;
      else {
        const seams=preferred?.filter(n=>n>start+15-EPS&&n<end-15+EPS).sort((a,b)=>a-b).filter((n,j,arr)=>j===0||n-arr[j-1]>=15-EPS);
        if(seams?.length||preferred&&(gap<=125+EPS||box.type==='closet')){
          const pts=[start,...(seams??[]),end];result.push(...pts.slice(1).map((e,j):LiveBay=>({start:pts[j],end:e,kind:e-pts[j]<15?'filler':e-pts[j]<40?'pantry':'cabinet'})));
        }else result.push(...regularLiveBays(start,end,box.type==='base'));
      }
    }
    if (right) result.push(right);
  }
  if(to<box.width-EPS)result.push({start:to,end:box.width,kind:cornerKind(to,box.width)});
  return result;
}

export function liveBayFronts(bay: LiveBay, style: DoorStyle = 'flat', box?: CabinetBox): DoorUnit[] {
  const w=round(bay.end-bay.start);
  const common={doorStyle:style,drawerRatios:[] as number[]};
  if (isVoidUnit(bay)||bay.kind==='corner'||bay.kind==='oven') return [];
  if (bay.kind==='gas' || bay.kind==='drawers') return [{...common,id:uid('door'),startCm:bay.start,widthCm:w,kind:'drawer',drawerRatios:[.22,.54]}];
  if (bay.kind==='pantry' || (bay.kind==='sink' && w<40-EPS)) return [{...common,id:uid('door'),startCm:bay.start,widthCm:w,kind:'door',hardwareKind:'pantry-pullout'}];
  if (bay.kind==='lift' || bay.kind==='dish-rack'||bay.kind==='hood-hidden') return [{...common,id:uid('door'),startCm:bay.start,widthCm:w,kind:'lift',drawerRatios:box?getWallHorizontalDrawerRatios(box):[]}];
  const count=w>=80-EPS?2:1;
  // Sink fronts must remain hinged even where a drawer would be attractive.
  // A 60–80cm sink uses an unequal/dual opening rather than drawers over plumbing.
  return Array.from({length:count},(_,i)=>{
    const start=round(bay.start+w*i/count),end=round(bay.start+w*(i+1)/count);
    return {...common,id:uid('door'),startCm:start,widthCm:round(end-start),kind:'door' as const,hingeSide:i===0?'left' as const:'right' as const};
  });
}

export function unitToBay(u:CabinetUnit):LiveBay{return {start:u.startCm,end:u.endCm,kind:u.kind,applianceIds:u.applianceIds};}
function makeUnits(box:CabinetBox,bays:LiveBay[]):CabinetUnit[]{
  const used=new Set<string>();
  return bays.map(b=>{
    const old=box.units?.find(u=>!used.has(u.id)&&overlaps(u.startCm,u.endCm,b.start,b.end)&&Math.abs(u.startCm-b.start)+Math.abs(u.endCm-b.end)<Math.max(3,(b.end-b.start)*.4));
    const id=old?.id??uid('unit');used.add(id);
    return {id,startCm:b.start,endCm:b.end,widthCm:round(b.end-b.start),heightCm:Math.max(0,box.height-box.plinth-box.countertopCm),depthCm:box.depth,kind:b.kind,applianceIds:b.applianceIds||[],frontIds:[],shelfIds:[]};
  });
}
export function installLiveSeams(box:CabinetBox,bays:LiveBay[]){
  box.units=makeUnits(box,bays);
  box.unitDividers=[...new Set(bays.flatMap(b=>[b.start,b.end]).map(round))].filter(n=>n>EPS&&n<box.width-EPS).sort((a,b)=>a-b);
}
export function attachUnitContents(box:CabinetBox,addHandles=false,prior?:CabinetBox){
  for(const u of box.units??[]){
    u.frontIds=[];u.shelfIds=[];
    const ds=box.doors.filter(d=>d.startCm>=u.startCm-EPS&&d.startCm+d.widthCm<=u.endCm+EPS);
    if(ds.length&&!u.applianceIds.length&&!isVoidUnit(u)&&u.kind!=='corner')u.kind=ds.some(d=>d.kind==='drawer')?'drawers':ds.some(d=>d.kind==='lift')?'lift':ds.some(d=>d.hardwareKind==='pantry-pullout')?'pantry':'cabinet';
    for(const d of ds){d.unitId=u.id;u.frontIds.push(d.id);}
    for(const sh of box.shelves.filter(sh=>sh.startCm>=u.startCm-EPS&&sh.endCm<=u.endCm+EPS)){sh.unitId=u.id;u.shelfIds.push(sh.id);}
  }
  if(addHandles)for(const d of box.doors){
    if(['open','rail','fridge'].includes(d.kind)||prior?.doors.some(x=>x.id===d.id))continue;
    const h=d.kind==='drawer'||d.kind==='lift';
    for(let row=0;row<(h?d.drawerRatios.length+1:1);row++)if(!box.handles.some(x=>x.doorId===d.id&&x.rowIndex===row))box.handles.push({id:uid('hnd'),doorId:d.id,rowIndex:row,style:'simple',lengthCm:16,orient:h?'horizontal':'vertical',xRatio:h ? .5 : d.hingeSide==='right' ? .14 : .86,yRatio:h ? .5 : isUpper(box) ? .82 : .18});
  }
}
export function resolveCabinetUnits(box:CabinetBox,wall:Wall,zones:BlockedZone[]=[]):CabinetUnit[]{
  if(box.type==='fridge')return [];
  if(box.units?.length&&Math.abs(box.units.at(-1)!.endCm-box.width)<EPS)return box.units;
  const bays=planLiveUnitBays(box,wall,zones,box.unitDividers.length||box.doors.length?box.unitDividers:undefined);
  return bays.map((b,i)=>({id:box.id+'_legacy_'+i,startCm:b.start,endCm:b.end,widthCm:round(b.end-b.start),heightCm:Math.max(0,box.height-box.plinth-box.countertopCm),depthCm:box.depth,kind:b.kind,applianceIds:b.applianceIds||[],frontIds:[],shelfIds:[]}));
}
/** Keep unaffected fronts and handles. When an already fully designed run changes
 * length, fill its new bays too; an undressed run stays undressed. */
function reflowBox(box: CabinetBox, wall: Wall, zones: BlockedZone[], before?: CabinetBox, preserve=false, equipmentChanged=false, manual=false) {
  const bays=planLiveUnitBays(box,wall,zones,preserve?box.unitDividers:undefined);
  for(const b of bays){const old=box.units?.find(u=>Math.abs(u.startCm-b.start)<EPS&&Math.abs(u.endCm-b.end)<EPS);if(old&&b.kind==='cabinet'&&!old.applianceIds.length&&['drawers','lift'].includes(old.kind))b.kind=old.kind;}
  installLiveSeams(box,bays);
  const existing=box.doors.slice();
  const previous=before ?? box;
  const covered=previous.doors.reduce((sum,d)=>sum+d.widthCm,0);
  const openingWidth=wall.appliances.filter(a=>a.boxId===box.id&&machine(a)).reduce((sum,a)=>sum+a.width,0);
  const dressed=covered>0 && covered>=Math.max(1,previous.width-openingWidth)*.8;
  const style=existing.find(d=>d.doorStyle)?.doorStyle ?? 'flat';
  const next: DoorUnit[]=[];
  for (const b of bays) {
    if (isVoidUnit(b)||b.kind==='corner') continue;
    const inside=existing.filter(d=>d.startCm>=b.start-EPS && d.startCm+d.widthCm<=b.end+EPS);
    const isEquipment=b.kind==='sink'||b.kind==='gas'||b.kind==='dish-rack'||b.kind==='hood-hidden';
    const hasEquipmentFront=isEquipment && existing.some(d=>d.startCm<b.end-EPS&&d.startCm+d.widthCm>b.start+EPS);
    const total=inside.reduce((sum,d)=>sum+d.widthCm,0);
    if (inside.length && inside.every((d,i)=>inside.every((other,j)=>i===j||!overlaps(d.startCm,d.startCm+d.widthCm,other.startCm,other.startCm+other.widthCm))) && (!isEquipment||inside.every(d=>b.kind==='sink'?d.kind==='door':b.kind==='gas'?d.kind==='drawer':d.kind==='lift')) && (!hasEquipmentFront || Math.abs(total-(b.end-b.start))<EPS) &&
        (manual || !dressed || Math.abs(total-(b.end-b.start))<EPS)) {
      next.push(...inside);
    } else if ((!manual&&dressed) || hasEquipmentFront || isEquipment&&equipmentChanged) {
      next.push(...liveBayFronts(b,style,box));
    }
  }
  box.doors=next.sort((a,b)=>a.startCm-b.startCm);
  const ids=new Set(box.doors.map(d=>d.id));
  box.handles=box.handles.filter(h=>ids.has(h.doorId));
  box.shelves=box.shelves.filter(s=>bays.some(b=>['cabinet','pantry','lift','dish-rack'].includes(b.kind)&&s.startCm>=b.start-EPS&&s.endCm<=b.end+EPS));
  box.frames=box.frames?.filter(f=>f.side!=='seam'||box.unitDividers.some(n=>Math.abs(n-(f.seamCm??-100))<EPS));
  attachUnitContents(box,true,before);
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
    const seams=[box.offsetX,...box.unitDividers.map(s=>s+box.offsetX),box.offsetX+box.width];
    let score=Math.abs(x-desired)+Math.min(15,...seams.flatMap(s=>[Math.abs(s-x),Math.abs(s-x-width)]))*1.5;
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
    for(const fridge of wall.boxes.filter(b=>b.type==='fridge'))alignAboveFridge(wall,fridge);
    const zones=getCornerBlockedZonesForWall(wall,next.walls,next.cornerOwners);
    const oldZones=prior?getCornerBlockedZonesForWall(prior,previous.walls,previous.cornerOwners):[];
    // A fridge cut can create a new right-side box id. Reattach surviving
    // equipment to the physical body carrying its actual support span.
    for(const a of wall.appliances) {
      const span=applianceSupport(a,wall);
      const owner=wall.boxes.find(b=>b.id===a.boxId);
      const fits=(b:CabinetBox)=>b.offsetX<=span.start+EPS&&b.offsetX+b.width>=span.end-EPS;
      if((!owner||!fits(owner))&&(!owner||owner.type==='base')) {
        const found=wall.boxes.find(b=>b.type==='base'&&fits(b));
        if(found)a.boxId=found.id;
      }
    }
    const geo=(b:CabinetBox,w:Wall,z:BlockedZone[])=>JSON.stringify([b.offsetX,b.width,b.depth,b.elevY,b.height,b.plinth,b.countertopCm,b.fridgeSurroundInsetCm,getBoxUsableFrontSpan(b,z),isUpper(b)?w.boxes.filter(isUpper).map(c=>[c.id,c.offsetX,c.width,c.elevY,c.height]):null]);
    const equipment=(b:CabinetBox,w:Wall)=>JSON.stringify(w.appliances.filter(a=>isUpper(b)?a.kind==='gas'||a.kind==='sink':a.boxId===b.id).map(a=>[a.id,a.kind,a.offsetX,a.width,a.sinkModel,a.hoodKind,a.elevY]));
    const design=(b:CabinetBox)=>JSON.stringify([b.unitDividers,b.doors,b.shelves]);
    for(const box of wall.boxes){
      if(box.type==='fridge')continue;
      const before=prior?.boxes.find(b=>b.id===box.id);
      if(prior&&!before&&box.units?.length)box.units=undefined; // copied/split run gets independent unit IDs
      const geometryChanged=!before||geo(box,wall,zones)!==geo(before,prior!,oldZones);
      const equipmentChanged=!before||equipment(box,wall)!==equipment(before,prior!);
      const designChanged=!!before&&design(box)!==design(before);
      const migrating=!box.units?.length;
      if(isLiveRun(box))box.liveUnitLayout=true;
      if(!migrating&&!geometryChanged&&!equipmentChanged&&!designChanged)continue;
      const preserve=(!geometryChanged&&!equipmentChanged&&designChanged)||(!before&&!!box.units?.length)||migrating&&(box.doors.length>0||box.unitDividers.length>0)||box.type==='closet'||!!box.linkedToBoxId;
      reflowBox(box,wall,zones,before,preserve,equipmentChanged&&!!before,!geometryChanged&&!equipmentChanged&&designChanged);
    }
  }
}
export function initializeProjectUnits(project:ProjectState):ProjectState{
  synchronizeLiveUnitLayouts({...project,walls:[]},project);
  return project;
}

