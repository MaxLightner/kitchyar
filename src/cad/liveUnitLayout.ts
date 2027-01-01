import { synchronizeIslandGroups } from './islandLayout';
import { defaultHandleLengthCm, allowedHandleOrient } from './handleGeometry';
import { normalizeKitchenHandles } from './frontLeafModel';
import { editWardrobe, installed } from './wardrobeLayout';
import { alignAboveFridge } from './fridgePlacement';
import { MIN_DOOR_CM, MAX_DOOR_CM, MIN_PANTRY_CM, CORNER_FILLER_CM } from './constants';
import { getCornerBlockedZonesForWall } from './cornerLogic';
import { applianceSupport, sinkCabinetSpan, sinkRackSpan } from './sinkGeometry';
import { effectiveHoodKind, getBoxUsableFrontSpan, getWallHorizontalDrawerRatios, uid } from './doorRules';
import type { ApplianceItem, BlockedZone, CabinetBox, CabinetUnit, CabinetUnitKind, DoorUnit, DoorStyle, ProjectState, Wall } from './types';

type Kind = CabinetUnitKind;
export type LiveBay = { start: number; end: number; kind: Kind; applianceIds?: string[]; coreStart?:number; coreEnd?:number; corner?:CabinetUnit['corner'] };
const round = (n: number) => +n.toFixed(2);
const EPS = .05;
const UNIT_LAYOUT_VERSION=3;
const machine = (a: ApplianceItem) => ['washing', 'dishwasher', 'builtin-oven', 'microwave'].includes(a.kind);
export const isLiveRun = (b: CabinetBox) => !b.linkedToBoxId && !b.decor && !b.cornerAssembly&&!b.cornerAssemblyOwnerId&& ['base', 'wall', 'wall-deep', 'tall'].includes(b.type);

/** A run owns its two endpoints; carcasses are derived from the available span,
 * not separate boxes that can drift apart. 40–60cm hinged leaves, paired first.
 * A 250cm run is 100 + 50 drawers + 100. Widths 60–80 are one drawer/lift bay. */
export function regularLiveBays(start: number, end: number, base: boolean, allowPantry=true): LiveBay[] {
  const width = end - start;
  if (!Number.isFinite(width)||width <= EPS) return [];
  if (width < MIN_PANTRY_CM - EPS) return [{start,end,kind:'filler'}];
  if (width < MIN_DOOR_CM - EPS) return [{ start, end, kind: allowPantry ? 'pantry' : 'filler' }];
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
    if(upper&&a.kind==='microwave'&&a.boxId===box.id){
      kind='oven';
    }else if(upper){
      if(a.kind!=='sink'&&a.kind!=='gas')continue;
      if(a.kind==='gas')span={start:a.offsetX,end:a.offsetX+a.width,hasTray:false};
      kind=a.kind==='sink'?'dish-rack':effectiveHoodKind(wall,a)==='hidden'?'hood-hidden':'hood';
      if(a.kind==='sink'){
        const rack=sinkRackSpan(a,wall);if(!rack||rack.boxId!==box.id)continue;span=rack;
      }else if(kind!=='hood'){
        const owner=wall.boxes.filter(b=>isUpper(b)&&!b.linkedToBoxId&&Math.min(b.offsetX+b.width,span.end)-Math.max(b.offsetX,span.start)>=Math.min(40,span.end-span.start)-EPS)
          .sort((a,b)=>a.elevY-b.elevY)[0];
        if(owner?.id!==box.id)continue;
      }
    }else{
      if(a.boxId?a.boxId!==box.id:!(box.type==='base'&&span.start>=box.offsetX-EPS&&span.end<=box.offsetX+box.width+EPS))continue;
      kind=a.kind==='sink'?'sink':a.kind==='gas'?'gas':a.kind==='washing'||a.kind==='dishwasher'?'machine':'oven';
      if(kind==='sink')span=sinkCabinetSpan(a,wall,box);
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
    if(b.kind!=='dish-rack'||b.end-b.start<=110)return[{...b,coreStart:b.start,coreEnd:b.end}];
    const n=Math.ceil((b.end-b.start)/110);
    return Array.from({length:n},(_,i)=>({...b,start:round(b.start+(b.end-b.start)*i/n),end:round(b.start+(b.end-b.start)*(i+1)/n),coreStart:round(b.start+(b.end-b.start)*i/n),coreEnd:round(b.start+(b.end-b.start)*(i+1)/n)}));
  });
}

export const adjustableEquipment=(kind:Kind)=>['sink','gas','dish-rack','hood-hidden'].includes(kind);
export const equipmentUnitMax=(kind:Kind)=>120;
export const allowanceKey=(b:Pick<LiveBay,'kind'|'applianceIds'>)=>b.kind+':'+(b.applianceIds??[]).slice().sort().join('+');
function canExtend(b: LiveBay | undefined, by: number): boolean {
  return !!b&&b.kind!=='gas'&&adjustableEquipment(b.kind)&&b.end-b.start+by<=Math.max(equipmentUnitMax(b.kind),(b.coreEnd??b.end)-(b.coreStart??b.start))+EPS;
}
function applyEquipmentAllowances(box:CabinetBox,fixed:LiveBay[],from:number,to:number){
  for(let i=0;i<fixed.length;i++){
    const b=fixed[i];
    if(!adjustableEquipment(b.kind)||b.coreStart===undefined||b.coreEnd===undefined)continue;
    const manual=box.equipmentUnitAllowances?.[allowanceKey(b)];
    if(!manual)continue;
    const maxWidth=Math.max(equipmentUnitMax(b.kind),b.coreEnd-b.coreStart);
    if(b.kind==='gas'){
      const margin=Math.max(0,Math.min(Math.max(manual.left,manual.right),(maxWidth-(b.coreEnd-b.coreStart))/2,b.coreStart-(fixed[i-1]?.end??from),(fixed[i+1]?.coreStart??fixed[i+1]?.start??to)-b.coreEnd));
      b.start=round(b.coreStart-margin);b.end=round(b.coreEnd+margin);continue;
    }
    const left=Math.min(Math.max(0,manual.left),Math.max(0,b.coreStart-(fixed[i-1]?.end??from)),maxWidth-(b.coreEnd-b.coreStart));
    const right=Math.min(Math.max(0,manual.right),Math.max(0,(fixed[i+1]?.coreStart??fixed[i+1]?.start??to)-b.coreEnd),maxWidth-(b.coreEnd-b.coreStart)-left);
    b.start=round(b.coreStart-left);b.end=round(b.coreEnd+right);
  }
}/** Appliance openings are anchors. The full sink deck defines the preferred cabinet,
 * except where installed equipment safely occupies the tray. Absorb non-useful slivers into its unit;
 * reserve useful narrow gaps for a pull-out instead. */
export function planLiveUnitBays(box: CabinetBox, wall: Wall, zones: BlockedZone[] = [], preferred?:number[], splitWideSpans=false): LiveBay[] {
  if(box.linkedToBoxId&&box.fridgeSurroundInsetCm)return [{start:0,end:box.width,kind:'cabinet'}];
  let {startCm: from, endCm: to} = getBoxUsableFrontSpan(box, zones);
  const tier=box.type==='wall'?'wall-lower':box.type==='wall-deep'?'wall-upper':'lower';
  const owned=(s:number,e:number)=>zones.find(z=>(!z.boxId||z.boxId===box.id)&&z.tier===tier&&z.role==='blind-behind'&&z.cornerGeometry==='right-angle'&&overlaps(s+box.offsetX,e+box.offsetX,z.startCm,z.endCm));
  const leftOwner=from>EPS?owned(0,from):undefined,rightOwner=to<box.width-EPS?owned(to,box.width):undefined;
  // A manually declared blind corner is retained even after adding equipment
  // elsewhere in the run, not only while the cabinet is empty.
  const manual=!!box.manualCornerSide&&!leftOwner&&!rightOwner&&from<=EPS&&to>=box.width-EPS&&box.width>=box.depth+45-EPS;
  const manualLeft=manual&&box.manualCornerSide==='left',manualRight=manual&&box.manualCornerSide==='right';
  if(manualLeft)from=box.depth;
  if(manualRight)to=box.width-box.depth;
  const raw=equipmentBays(box,wall,from,to);
  const leftBlind=from,rightBlind=box.width-to;
  const leftAccess=leftOwner||manualLeft?Math.min(45,Math.max(0,(raw[0]?.start??to)-from)):0;
  from=round(from+(leftAccess>=40+CORNER_FILLER_CM-EPS?leftAccess:0));
  const rightAccess=rightOwner||manualRight?Math.min(45,Math.max(0,to-Math.max(from,raw.at(-1)?.end??from))):0;
  to=round(to-(rightAccess>=40+CORNER_FILLER_CM-EPS?rightAccess:0));
  if(box.manualCornerSide&&!leftOwner&&!rightOwner&&from<=EPS&&to>=box.width-EPS&&raw.length===0){
    const blind=Math.min(box.depth,Math.max(0,box.width-45));
        if(blind>=15&&box.width-blind>=40){
      const cw=Math.min(box.width,blind+45+(box.width-blind-45<15?Math.max(0,box.width-blind-45):0));
      return box.manualCornerSide==='left'?
        [{start:0,end:cw,kind:'corner',corner:{blindCm:blind,blindSide:'left'}},...regularLiveBays(cw,box.width,box.type==='base',!isUpper(box))]:
        [...regularLiveBays(0,box.width-cw,box.type==='base',!isUpper(box)),{start:box.width-cw,end:box.width,kind:'corner',corner:{blindCm:blind,blindSide:'right'}}];
    }
  }
  const fixed = equipmentBays(box, wall, from, to);
  applyEquipmentAllowances(box,fixed,from,to);
  // Optimize a sink bay against its actual bowl and adjacent usable space,
  // rather than enforcing exactly 80cm or a pair of 40cm doors.
  for(let i=0;i<fixed.length;i++){
    const b=fixed[i],w=b.end-b.start;
    if(b.kind!=='sink'||w>=80-EPS||w>=40-EPS&&w<=60+EPS||box.equipmentUnitAllowances?.[allowanceKey(b)])continue;
    const left=b.start-(fixed[i-1]?.end??from),right=(fixed[i+1]?.start??to)-b.end;
    const targets=w<40-EPS?[40]:[90,100,80];
    const useful=(n:number)=>n<=EPS||n>=MIN_DOOR_CM-EPS;
    let best:{l:number;r:number;score:number}|undefined;
    for(const target of targets){
      const need=target-w;if(need<0||need>left+right+EPS)continue;
      for(const l of [0,need,need/2,Math.min(left,need),Math.max(0,need-right)]){
        const r=need-l;if(l>left+EPS||r>right+EPS)continue;
        const score=(useful(left-l)?0:100)+(useful(right-r)?0:100)+Math.abs(target-90)*.15+Math.abs(l-r)*.05;
        if(!best||score<best.score)best={l,r,score};
      }
    }
    if(best&&(best.score<100||w<40-EPS)){b.start=round(b.start-best.l);b.end=round(b.end+best.r);}
  }
  // A cooktop is centered on its body. Absorb a sliver only when the opposite
  // side can grow by exactly the same amount without leaving another sliver.
  for(let i=0;i<fixed.length;i++){
    const b=fixed[i];if(b.kind!=='gas'||b.coreStart===undefined||b.coreEnd===undefined)continue;
    const left=b.start-(fixed[i-1]?.end??from),right=(fixed[i+1]?.start??to)-b.end;
    const grow=Math.max(left>EPS&&left<MIN_PANTRY_CM-EPS?left:0,right>EPS&&right<MIN_PANTRY_CM-EPS?right:0);
    const useful=(n:number)=>n<=EPS||n>=MIN_PANTRY_CM-EPS;
    if(grow>EPS&&grow<=Math.min(left,right)+EPS&&b.end-b.start+2*grow<=Math.max(equipmentUnitMax(b.kind),b.coreEnd-b.coreStart)+EPS&&useful(left-grow)&&useful(right-grow)){
      b.start=round(b.start-grow);b.end=round(b.end+grow);
    }
  }
  const result: LiveBay[] = [];
  const keepWashingClearance = (sink:LiveBay|undefined,neighbor:LiveBay|undefined) =>
    sink?.kind==='sink'&&neighbor?.kind==='machine'&&
    wall.appliances.some(a=>a.kind==='washing'&&neighbor.applianceIds?.includes(a.id))&&
    wall.appliances.some(a=>a.kind==='sink'&&sink.applianceIds?.includes(a.id)&&
      applianceSupport(a,wall).hasTray&&Math.abs((sink.coreEnd??sink.end)-(sink.coreStart??sink.start)-a.width)<=EPS);
  const cornerKind=(s:number,e:number):Kind=>zones.some(z=>(!z.boxId||z.boxId===box.id)&&z.tier===(box.type==='wall'?'wall-lower':box.type==='wall-deep'?'wall-upper':'lower')&&z.role==='side-profile'&&overlaps(s+box.offsetX,e+box.offsetX,z.startCm,z.endCm))?'corner-void':'corner';
  if(from>EPS)result.push({start:0,end:from,kind:cornerKind(0,from),corner:(leftOwner||manualLeft)&&from-leftBlind>=40?{blindCm:leftBlind,blindSide:'left',key:leftOwner?.cornerKey}:undefined});
  for (let i = 0; i <= fixed.length; i++) {
    const left = fixed[i-1], right = fixed[i];
    const start = left?.end ?? from, end = right?.start ?? to, gap = end-start;
    if (gap > EPS) {
      const absorbLimit=isUpper(box)?MIN_DOOR_CM:MIN_PANTRY_CM;
      // Beside a full sink, the washer's clearance is void space. Under a
      // tray it can still be absorbed into the reduced sink bay.
      if (gap <= 1 + EPS && (keepWashingClearance(left,right)||keepWashingClearance(right,left)))
        result.push({start,end,kind:'filler'});
      else if (gap < absorbLimit - EPS && canExtend(left, gap)) left!.end = end;
      else if (gap < absorbLimit - EPS && canExtend(right, gap)) right!.start = start;
      else {
        const seams=preferred?.filter(n=>n>start+15-EPS&&n<end-15+EPS).sort((a,b)=>a-b).filter((n,j,arr)=>j===0||n-arr[j-1]>=15-EPS);
        if(seams?.length||preferred&&(gap<=125+EPS||box.type==='closet')){
          const pts=[start,...(seams??[]),end];
          result.push(...pts.slice(1).flatMap((e,j):LiveBay[]=>{
            const s=pts[j],w=e-s;
            if(splitWideSpans&&w>2*MAX_DOOR_CM+EPS) return regularLiveBays(s,e,box.type==='base',!isUpper(box));
            return [{start:s,end:e,kind:w<15?'filler':w<40?(isUpper(box)?'filler':'pantry'):w>60&&w<80?(box.type==='base'?'drawers':'lift'):'cabinet'}];
          }));
        }else result.push(...regularLiveBays(start,end,box.type==='base',!isUpper(box)));
      }
    }
    if (right) result.push(right);
  }
  if(to<box.width-EPS)result.push({start:to,end:box.width,kind:cornerKind(to,box.width),corner:(rightOwner||manualRight)&&box.width-to-rightBlind>=40?{blindCm:rightBlind,blindSide:'right',key:rightOwner?.cornerKey}:undefined});
  return result;
}

export function liveBayFronts(bay: LiveBay, style: DoorStyle = 'flat', box?: CabinetBox): DoorUnit[] {
  const w=round(bay.end-bay.start);
  const common={doorStyle:style,drawerRatios:[] as number[]};
  if (isVoidUnit(bay)) return [];
  if(bay.kind==='oven')return box?.type==='base'?[]:[{...common,id:uid('door'),startCm:bay.start,widthCm:w,kind:'door',hingeSide:'left'}];
  if(bay.kind==='corner'){
    const c=bay.corner;if(!c)return [];
    const blind=c.blindCm+(c.key?CORNER_FILLER_CM:0);
    const start=c.blindSide==='left'?bay.start+blind:bay.start;
    const width=w-blind;
    return width>=40-EPS?[{...common,id:uid('door'),startCm:round(start),widthCm:round(width),kind:'door',hingeSide:c.blindSide==='left'?'right':'left'}]:[];
  }
  if (bay.kind==='gas' || bay.kind==='drawers') return [{...common,id:uid('door'),startCm:bay.start,widthCm:w,kind:'drawer',drawerRatios:[.22,.54]}];
  if (bay.kind==='pantry' && box && isUpper(box)) return [];
  if (bay.kind==='pantry') return [{...common,id:uid('door'),startCm:bay.start,widthCm:w,kind:'door',hardwareKind:'pantry-pullout'}];
  if (bay.kind==='lift' || bay.kind==='dish-rack'||bay.kind==='hood-hidden') return [{...common,id:uid('door'),startCm:bay.start,widthCm:w,kind:'lift',drawerRatios:box?getWallHorizontalDrawerRatios(box):[]}];
  const needed=Math.max(1,Math.ceil((w-EPS)/MAX_DOOR_CM));
  const count=box?.type==='tall'&&bay.kind==='cabinet'&&w>60&&w<80?1:Math.max(needed,w>=80-EPS?2:1);
  // Sink fronts must remain hinged even where a drawer would be attractive.
  // A 60–80cm sink uses an unequal/dual opening rather than drawers over plumbing.
  return Array.from({length:count},(_,i)=>{
    const start=round(bay.start+w*i/count),end=round(bay.start+w*(i+1)/count);
    return {...common,id:uid('door'),startCm:start,widthCm:round(end-start),kind:'door' as const,hingeSide:i%2===0?'left' as const:'right' as const};
  });
}

/** The simple wardrobe preset starts with hinged fronts. Physical height
 * bands are shared by the elevation, 3D view and cut list. */
export function initialSimpleClosetFronts(box: CabinetBox, wall: Wall, zones: BlockedZone[]): DoorUnit[] {
  return planLiveUnitBays(box,wall,zones).flatMap(bay=>
    isVoidUnit(bay)||bay.kind==='corner'||bay.kind==='oven'||bay.end-bay.start<40-EPS
      ? [] : liveBayFronts({...bay,kind:'cabinet'},box.preferredDoorStyle??'flat',box));
}

/** Logical door extents cover the body; actual reveal gaps are rendered separately. */
export function frontsCoverSpan(doors:DoorUnit[],start:number,end:number):boolean{
  const sorted=doors.slice().sort((a,b)=>a.startCm-b.startCm);
  let x=start;
  for(const d of sorted){if(Math.abs(d.startCm-x)>EPS||d.widthCm<=EPS)return false;x=d.startCm+d.widthCm;}
  return sorted.length>0&&Math.abs(x-end)<=EPS;
}
export function unitToBay(u:CabinetUnit):LiveBay{return {start:u.startCm,end:u.endCm,kind:u.kind,applianceIds:u.applianceIds,coreStart:u.coreStartCm,coreEnd:u.coreEndCm,corner:u.corner};}
const ordinary=(k:Kind)=>['cabinet','drawers','lift'].includes(k);
const compatible=(u:CabinetUnit,b:LiveBay)=>u.kind===b.kind||ordinary(u.kind)&&ordinary(b.kind);
const overlapWidth=(a:number,b:number,c:number,d:number)=>Math.max(0,Math.min(b,d)-Math.max(a,c));
function sameEquipment(u:CabinetUnit,b:LiveBay){return u.kind===b.kind&&!!u.applianceIds.length&&u.applianceIds.slice().sort().join('+')===(b.applianceIds??[]).slice().sort().join('+');}
function makeUnits(box:CabinetBox,bays:LiveBay[]):CabinetUnit[]{
  const used=new Set<string>(),old=box.units??[];
  return bays.map(b=>{
    const candidates=old.filter(u=>!used.has(u.id)&&compatible(u,b)&&(sameEquipment(u,b)||!u.applianceIds.length&&!b.applianceIds?.length&&overlaps(u.startCm,u.endCm,b.start,b.end)));
    candidates.sort((a,c)=>Number(sameEquipment(c,b))-Number(sameEquipment(a,b))||overlapWidth(c.startCm,c.endCm,b.start,b.end)-overlapWidth(a.startCm,a.endCm,b.start,b.end));
    const id=candidates[0]?.id??uid('unit');used.add(id);
    return {id,startCm:b.start,endCm:b.end,widthCm:round(b.end-b.start),heightCm:Math.max(0,box.height-box.plinth-box.countertopCm),depthCm:box.depth,kind:b.kind,applianceIds:b.applianceIds||[],frontIds:[],shelfIds:[],coreStartCm:b.coreStart,coreEndCm:b.coreEnd,corner:b.corner};
  });
}export function installLiveSeams(box:CabinetBox,bays:LiveBay[]){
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
    for(const rod of box.wardrobeRods??[])if(rod.startCm>=u.startCm-EPS&&rod.endCm<=u.endCm+EPS)rod.unitId=u.id;
  }
  if(addHandles)for(const d of box.doors){
    if(['open','rail','fridge'].includes(d.kind))continue;
    const h=d.kind==='drawer'||d.kind==='lift';
    const exemplar=box.handles.find(x=>x.doorId===d.id);
    const style=exemplar?.style??box.preferredHandleStyle??(d.hardwareKind==='push-to-open'?'handleless':'simple');
    if(!exemplar && style==='handleless' && d.kind==='door' && (!d.hardwareKind||d.hardwareKind==='hinged'))d.hardwareKind='push-to-open';
    const orient=allowedHandleOrient(style,exemplar?.orient??(h||style==='f-profile'&&box.type!=='tall'&&box.type!=='closet'?'horizontal':'vertical'));
    for(let row=0;row<(h?d.drawerRatios.length+1:1);row++)if(!box.handles.some(x=>x.doorId===d.id&&x.rowIndex===row))box.handles.push({id:uid('hnd'),doorId:d.id,rowIndex:row,style,lengthCm:exemplar?.lengthCm??defaultHandleLengthCm(style),orient,finish:exemplar?.finish??box.preferredHandleFinish,xRatio:h ? .5 : d.hingeSide==='right' ? .14 : .86,yRatio:d.kind==='lift' ? .82 : h ? .5 : isUpper(box) ? .82 : .18});
  }
  if(addHandles)normalizeKitchenHandles(box);
}
// Wardrobe authoring is an independent structural solver; its bays are canonical.
function wardrobePlanBays(box:CabinetBox,wall:Wall,zones:BlockedZone[]):LiveBay[]|null{
  const plan=box.wardrobePlan?.bays;if(!plan?.length)return null;
  const span=box.wardrobeCorner?{startCm:0,endCm:box.width}:getBoxUsableFrontSpan(box,zones),apps=installed(wall,box);
  if(Math.abs(plan[0].start-span.startCm)>EPS||Math.abs(plan.at(-1)!.end-span.endCm)>EPS||
    plan.some((b,i)=>b.end-b.start<EPS||i>0&&Math.abs(b.start-plan[i-1].end)>EPS))return null;
  const actual=equipmentBays(box,wall,span.startCm,span.endCm);
  const bays:LiveBay[]=plan.map(b=>{
    const anchor=actual.find(a=>a.kind==='oven'&&Math.abs(a.start-b.start)<.1&&Math.abs(a.end-b.end)<.1);
    return {start:b.start,end:b.end,kind:b.equipment?'oven':b.corner?'corner':b.pullout?'pantry':'cabinet',corner:b.corner,applianceIds:anchor?.applianceIds,coreStart:anchor?.coreStart,coreEnd:anchor?.coreEnd};
  });
  if(bays.some(b=>b.kind==='oven'&&!b.applianceIds?.length)||apps.some(a=>!bays.some(b=>b.applianceIds?.includes(a.id))))return null;
  if(span.startCm>EPS)bays.unshift({start:0,end:span.startCm,kind:'corner-void'});
  if(span.endCm<box.width-EPS)bays.push({start:span.endCm,end:box.width,kind:'corner-void'});
  return bays;
}
export function resolveCabinetUnits(box:CabinetBox,wall:Wall,zones:BlockedZone[]=[]):CabinetUnit[]{
  if(box.cornerAssemblyOwnerId)return [];
  if(box.decor)return [{id:box.id+'_decor',kind:'cabinet',startCm:0,endCm:box.width,widthCm:box.width,heightCm:box.height-box.plinth-box.countertopCm,depthCm:box.depth,applianceIds:[],frontIds:box.doors.map(d=>d.id),shelfIds:[]}];
  if(box.cornerAssembly)return [{id:box.id+'_surround',kind:'corner',startCm:0,endCm:box.width,widthCm:box.width,heightCm:box.height-box.plinth-box.countertopCm,depthCm:box.depth,applianceIds:[],frontIds:[],shelfIds:[]}];
  if(box.type==='fridge')return [];
  const authored=wardrobePlanBays(box,wall,zones);
  if(authored){
    if(box.units?.length===authored.length&&authored.every((b,i)=>Math.abs(b.start-box.units![i].startCm)<EPS&&Math.abs(b.end-box.units![i].endCm)<EPS&&b.kind===box.units![i].kind))return box.units;
    return authored.map((b,i)=>({id:box.units?.find(u=>Math.abs(u.startCm-b.start)<EPS&&Math.abs(u.endCm-b.end)<EPS)?.id??box.id+'_wardrobe_'+i,startCm:b.start,endCm:b.end,widthCm:round(b.end-b.start),heightCm:Math.max(0,box.height-box.plinth-box.countertopCm),depthCm:box.depth,kind:b.kind,applianceIds:b.applianceIds??[],frontIds:[],shelfIds:[],corner:b.corner,coreStartCm:b.coreStart,coreEndCm:b.coreEnd}));
  }
  if(box.units?.length&&Math.abs(box.units.at(-1)!.endCm-box.width)<EPS&&box.units.every(u=>!adjustableEquipment(u.kind)||u.coreStartCm!==undefined))return box.units;
  const bays=wardrobePlanBays(box,wall,zones)??planLiveUnitBays(box,wall,zones,box.unitDividers.length||box.doors.length?box.unitDividers:undefined);
  return bays.map((b,i)=>({id:box.id+'_legacy_'+i,startCm:b.start,endCm:b.end,widthCm:round(b.end-b.start),heightCm:Math.max(0,box.height-box.plinth-box.countertopCm),depthCm:box.depth,kind:b.kind,applianceIds:b.applianceIds||[],frontIds:[],shelfIds:[],coreStartCm:b.coreStart,coreEndCm:b.coreEnd,corner:b.corner}));
}
function seamsOutsideSinkMove(box:CabinetBox,anchors:LiveBay[]):number[]|undefined {
  const units=box.units??[];
  const moved=units.flatMap(unit=>{
    if(unit.kind!=='sink'||unit.coreStartCm===undefined||unit.coreEndCm===undefined)return [];
    const anchor=anchors.find(b=>sameEquipment(unit,b));
    if(anchor?.coreStart===undefined||anchor.coreEnd===undefined)return [];
    const delta=anchor.coreStart-unit.coreStartCm;
    if(Math.abs(delta)<=EPS||Math.abs(anchor.coreEnd-unit.coreEndCm-delta)>EPS)return [];
    return [[Math.min(unit.startCm,anchor.start),Math.max(unit.endCm,anchor.end)]];
  });
  if(!moved.length)return undefined;
  return units.filter(unit=>!unit.applianceIds.length&&
    moved.every(([start,end])=>unit.endCm<start-EPS||unit.startCm>end+EPS))
    .flatMap(unit=>[unit.startCm,unit.endCm]);
}

/** Reflow owner contents, not independent door/shelf coordinates.
 * Old arrays are compatibility projections; match the previous unit first,
 * then regenerate valid fronts and transfer its internal contents. */
function reflowBox(box: CabinetBox, wall: Wall, zones: BlockedZone[], before?: CabinetBox, preserve=false, equipmentChanged=false, manual=false, retainedSeams?:number[]) {
  const edited=!!before&&box.unitEditRevision!==before.unitEditRevision;
  const inputUnits=box.units??[];
  const previous=before??box;
  const oldUnits=(previous.units??inputUnits).slice();
  const sourceDoors=(manual&&!edited?box.doors:previous.doors).slice();
  const sourceShelves=(manual&&!edited?box.shelves:previous.shelves).slice();
  const sourceHandles=(manual&&!edited?box.handles:previous.handles).slice();
  const incomingDoors=box.doors.slice(),incomingHandles=box.handles.slice();
  const bays=planLiveUnitBays(box,wall,zones,preserve?box.unitDividers:retainedSeams,!preserve&&retainedSeams!==undefined);
  for(const b of bays){const old=inputUnits.find(u=>Math.abs(u.startCm-b.start)<EPS&&Math.abs(u.endCm-b.end)<EPS);if(old&&b.kind==='cabinet'&&!old.applianceIds.length&&['drawers','lift'].includes(old.kind))b.kind=old.kind;}
  installLiveSeams(box,bays);
  const oldFor=(u:CabinetUnit,b:LiveBay)=>oldUnits.find(o=>o.id===u.id&&compatible(o,b))??oldUnits.filter(o=>compatible(o,b)&&(
    sameEquipment(o,b)||!o.applianceIds.length&&!b.applianceIds?.length&&overlaps(o.startCm,o.endCm,b.start,b.end)
  )).sort((a,c)=>Number(sameEquipment(c,b))-Number(sameEquipment(a,b))||overlapWidth(c.startCm,c.endCm,b.start,b.end)-overlapWidth(a.startCm,a.endCm,b.start,b.end))[0];
  const doorsOf=(u:CabinetUnit,ds:DoorUnit[])=>ds.filter(d=>d.unitId===u.id||!d.unitId&&d.startCm>=u.startCm-EPS&&d.startCm+d.widthCm<=u.endCm+EPS);
  const fullyDesigned=oldUnits.length>0&&oldUnits.filter(u=>!isVoidUnit(u)&&u.kind!=='oven'&&!(u.kind==='corner'&&!u.corner)).every(u=>doorsOf(u,sourceDoors).length>0);
  const next:DoorUnit[]=[],usedDoors=new Set<string>(),nextHandles:typeof box.handles=[];
  for(const [i,b] of bays.entries()){
    const u=box.units![i];
    if(isVoidUnit(b)||b.kind==='oven'&&box.type==='base'||b.kind==='corner'&&!b.corner)continue;
    const old=oldFor(u,b),oldDoors=old?doorsOf(old,sourceDoors).sort((a,c)=>a.startCm-c.startCm):[];
    const inside=incomingDoors.filter(d=>d.startCm>=b.start-EPS&&d.startCm+d.widthCm<=b.end+EPS);
    const baseStyle=oldDoors[0]?.doorStyle??inside[0]?.doorStyle??sourceDoors[0]?.doorStyle??box.preferredDoorStyle??'flat';
    const frontArea=b.corner?{s:b.corner.blindSide==='left'?b.start+b.corner.blindCm+(b.corner.key?CORNER_FILLER_CM:0):b.start,e:b.corner.blindSide==='right'?b.end-b.corner.blindCm-(b.corner.key?CORNER_FILLER_CM:0):b.end}:{s:b.start,e:b.end};
    const valid=(d:DoorUnit)=>d.startCm>=frontArea.s-EPS&&d.startCm+d.widthCm<=frontArea.e+EPS;
    const requiresCoverage=isLiveRun(box)&&!box.wardrobePlan&&!b.corner&&b.kind!=='oven';
    const complete=(ds:DoorUnit[])=>!requiresCoverage||frontsCoverSpan(ds,frontArea.s,frontArea.e)&&ds.every(d=>d.kind!=='door'||d.manualFrontSize||d.widthCm<=MAX_DOOR_CM+EPS||box.type==='tall'&&d.widthCm<80&&ds.length===1||d.hardwareKind==='pantry-pullout')&& (b.kind!=='sink'||ds.every(d=>d.kind==='door'&&!d.drawerBand&&d.hardwareKind!=='pantry-pullout'));
    const exactOld=!!old&&Math.abs(old.startCm-b.start)<EPS&&Math.abs(old.endCm-b.end)<EPS&&JSON.stringify(old.corner)===JSON.stringify(b.corner);
    // A front belongs to its unit, not a coordinate range. A moving gas
    // drawer (or temporary pantry) must not seed new ordinary fronts in a
    // previously bare row merely because its old coordinates overlap it.
    const relatedFront=sourceDoors.some(d=>{
      if(!overlaps(d.startCm,d.startCm+d.widthCm,b.start,b.end))return false;
      const owner=oldUnits.find(o=>d.unitId===o.id||!d.unitId&&d.startCm>=o.startCm-EPS&&d.startCm+d.widthCm<=o.endCm+EPS);
      return !owner||compatible(owner,b)&&(!owner.applianceIds.length&&!b.applianceIds?.length||sameEquipment(owner,b));
    });
    let fronts:DoorUnit[]=[];
    if(manual&&!edited){
      // Explicit brush/eraser operations are authoritative. Do not refill a
      // deliberately erased front until a structural edit affects its unit.
      fronts=inside.filter(valid);
    }else if(exactOld&&oldDoors.length&&oldDoors.every(valid)&&complete(oldDoors)){
      fronts=oldDoors.map(d=>({...d}));
    }else if(!before&&inside.length&&inside.every(valid)&&!b.corner&&complete(inside)){
      fronts=inside;
    }else if(oldDoors.length===1&&oldDoors[0].manualFrontSize&&!b.applianceIds?.length&&!isVoidUnit(b)&&!b.corner){
      fronts=[{...oldDoors[0],startCm:b.start,widthCm:round(b.end-b.start)}];
    }else if(oldDoors.length||relatedFront||fullyDesigned||b.corner||(b.kind==='pantry'&&(equipmentChanged||edited))||adjustableEquipment(b.kind)&&equipmentChanged){
      fronts=liveBayFronts(b,baseStyle,box).map((d,j)=>{
        const prior=oldDoors[j];
        if(!prior||usedDoors.has(prior.id)||prior.kind!==d.kind||prior.hardwareKind!==d.hardwareKind)return d;
        return {...prior,...d,id:prior.id,doorStyle:prior.doorStyle??d.doorStyle,finish:prior.finish,drawerRatios:prior.kind===d.kind?prior.drawerRatios:d.drawerRatios};
      });
    }
    // An accessible corner must have a real front, even on migration of the
    // former blind rectangular corner. Auto pantries appear during equipment edits.
    if(!fronts.length&&(b.corner||b.kind==='pantry'&&(equipmentChanged||edited)||b.kind==='oven'&&isUpper(box)&&equipmentChanged))fronts=liveBayFronts(b,baseStyle,box);
    for(const d of fronts){
      if(!valid(d)||usedDoors.has(d.id))continue;
      d.unitId=u.id;next.push(d);usedDoors.add(d.id);
      // Incoming edits (including a style change) replace the previous row.
      const byRow=new Map<number,typeof box.handles[number]>();
      for(const h of [...sourceHandles,...incomingHandles])if(h.doorId===d.id)byRow.set(h.rowIndex??0,h);
      for(const h of byRow.values())nextHandles.push({...h});
    }
  }
  box.doors=next.sort((a,b)=>a.startCm-b.startCm);box.handles=nextHandles;
  const shelfOK=(b:LiveBay)=>['cabinet','pantry','lift','dish-rack','corner'].includes(b.kind)&&(!b.corner||b.end-b.start>=55);
  const usedShelves=new Set<string>(),nextShelves:typeof box.shelves=[];
  for(const [i,b] of bays.entries()){
    if(!shelfOK(b))continue;
    const u=box.units![i],old=oldFor(u,b);
    if(manual&&!edited||!old){
      for(const sh of box.shelves.filter(sh=>sh.startCm>=b.start-EPS&&sh.endCm<=b.end+EPS)){
        if(usedShelves.has(sh.id))continue;usedShelves.add(sh.id);nextShelves.push({...sh,unitId:u.id});
      }
      continue;
    }
    const shelves=sourceShelves.filter(s=>s.unitId===old.id||!s.unitId&&s.startCm>=old.startCm-EPS&&s.endCm<=old.endCm+EPS);
    for(const sh of shelves){
      const ow=Math.max(EPS,old.endCm-old.startCm),nw=b.end-b.start;
      const start=round(b.start+Math.max(0,Math.min(1,(sh.startCm-old.startCm)/ow))*nw);
      const end=round(b.start+Math.max(0,Math.min(1,(sh.endCm-old.startCm)/ow))*nw);
      if(end-start<15-EPS)continue;
      const id=usedShelves.has(sh.id)?uid('shelf'):sh.id;
      usedShelves.add(id);nextShelves.push({...sh,id,unitId:u.id,startCm:start,endCm:end});
    }
  }
  box.shelves=nextShelves;
  box.frames=box.frames?.filter(f=>f.side!=='seam'||box.unitDividers.some(n=>Math.abs(n-(f.seamCm??-100))<EPS));
  attachUnitContents(box,true,before);
  box.unitLayoutVersion=UNIT_LAYOUT_VERSION;
}/** A click is a hint. Prefer a valid opening near it over a sliver that cannot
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
      const canAbsorb=kind==='sink'||g.neighbor?.kind==='sink';
      score+=canAbsorb?6:kind==='gas'?100:10000;
    }
    if(score<bestScore-EPS){bestScore=score;best=x;}
  }
  return best===undefined||bestScore>=10000?undefined:round(best);
}

/** Only changed runs, not unrelated wall/material/selection edits. Called for
 * live drag drafts as well as committed changes, so unit geometry never lags. */
export function synchronizeLiveUnitLayouts(previous:ProjectState,next:ProjectState,source:ProjectState=previous) {
  previous=source;
  if(previous===next)return;
  synchronizeIslandGroups(next);
  const validDecorHosts=new Set(next.walls.flatMap(w=>w.boxes.map(b=>b.id)));
  next.decorObjects=next.decorObjects?.filter(o=>validDecorHosts.has(o.boxId));
  // Deletion of either footprint removes the whole shared corner assembly.
  const all=next.walls.flatMap(w=>w.boxes);
  const remove=new Set<string>();
  for(const b of all){
    if(b.cornerAssembly&&!all.some(q=>q.id===b.cornerAssembly!.returnBoxId&&q.cornerAssemblyOwnerId===b.id))remove.add(b.id);
    if(b.cornerAssemblyOwnerId&&!all.some(q=>q.id===b.cornerAssemblyOwnerId&&q.cornerAssembly?.returnBoxId===b.id))remove.add(b.id);
  }
  for(const w of next.walls)w.boxes=w.boxes.filter(b=>!remove.has(b.id));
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
    const geo=(b:CabinetBox,w:Wall,z:BlockedZone[])=>JSON.stringify([b.offsetX,b.width,b.depth,b.elevY,b.height,b.plinth,b.countertopCm,b.fridgeSurroundInsetCm,b.manualCornerSide,getBoxUsableFrontSpan(b,z),z.filter(q=>(!q.boxId||q.boxId===b.id)&&q.startCm<b.offsetX+b.width&&q.endCm>b.offsetX).map(q=>[q.cornerKey,q.role,q.tier,q.startCm,q.endCm,q.cornerGeometry]),isUpper(b)?w.boxes.filter(isUpper).map(c=>[c.id,c.offsetX,c.width,c.elevY,c.height]):null]);
    const equipment=(b:CabinetBox,w:Wall)=>JSON.stringify(w.appliances.filter(a=>isUpper(b)?a.kind==='gas'||a.kind==='sink'||a.boxId===b.id:a.boxId===b.id).map(a=>[a.id,a.kind,a.offsetX,a.width,a.sinkModel,a.hoodKind,a.elevY]));
    const design=(b:CabinetBox)=>JSON.stringify([b.unitDividers,b.doors,b.shelves,b.equipmentUnitAllowances,b.unitEditRevision,b.wardrobePlan,b.wardrobeRods,b.constructionMode,b.maxHingedDoorCm]);
    for(const box of wall.boxes){
      if(box.type==='fridge'||box.workshopAssembly)continue;
      if(box.decor){box.liveUnitLayout=false;box.units=resolveCabinetUnits(box,wall,zones);box.unitDividers=[];box.shelves=[];continue;}
      if(box.cornerAssembly||box.cornerAssemblyOwnerId){box.units=resolveCabinetUnits(box,wall,zones);continue;}
      const before=prior?.boxes.find(b=>b.id===box.id);
      if(prior&&!before&&box.units?.length)box.units=undefined; // copied/split run gets independent unit IDs
      const geometryChanged=!before||geo(box,wall,zones)!==geo(before,prior!,oldZones);
      const span=getBoxUsableFrontSpan(box,zones);
      const actualAnchors=equipmentBays(box,wall,span.startCm,span.endCm);
      const anchors=(bays:LiveBay[])=>JSON.stringify(bays.filter(b=>b.applianceIds?.length).map(b=>[b.kind,b.applianceIds?.slice().sort(),b.coreStart,b.coreEnd]));
      const staleAnchors=!!box.units?.length&&anchors(box.units.map(unitToBay))!==anchors(actualAnchors);
      const invalidUpperPantry=isUpper(box)&&(box.units?.some(u=>u.kind==='pantry')||box.doors.some(d=>d.hardwareKind==='pantry-pullout'));
       const repairOldLayout=!!box.units?.length&&isLiveRun(box)&&(!!invalidUpperPantry||(box.unitLayoutVersion??0)<2&&actualAnchors.length>0||box.unitLayoutVersion!==UNIT_LAYOUT_VERSION&&actualAnchors.some(b=>b.kind==='sink'||b.kind==='dish-rack'));
      const equipmentChanged=!before||equipment(box,wall)!==equipment(before,prior!)||staleAnchors||repairOldLayout;
      const designChanged=!!before&&design(box)!==design(before);
      const migrating=!box.units?.length||box.units.some(u=>adjustableEquipment(u.kind)&&u.coreStartCm===undefined||u.kind==='corner'&&!u.corner&&zones.some(z=>z.cornerGeometry==='right-angle'&&z.role==='blind-behind'&&(!z.boxId||z.boxId===box.id)));
      if(isLiveRun(box))box.liveUnitLayout=true;
      if(box.wardrobePlan&&(box.type==='closet'||box.type==='tall')){
        if(before?.wardrobePlan&&JSON.stringify(box.unitDividers)!==JSON.stringify(before.unitDividers)&&JSON.stringify(box.wardrobePlan)===JSON.stringify(before.wardrobePlan)){
          const pts=[box.wardrobePlan.bays[0].start,...box.unitDividers.filter(n=>n>box.wardrobePlan!.bays[0].start+EPS&&n<box.wardrobePlan!.bays.at(-1)!.end-EPS),box.wardrobePlan.bays.at(-1)!.end];
          if(pts.length===box.wardrobePlan.bays.length+1)box.wardrobePlan.bays=box.wardrobePlan.bays.map((b,i)=>({...b,start:pts[i],end:pts[i+1]}));
        }
        let plan=wardrobePlanBays(box,wall,zones);
        const authored=JSON.stringify(box.wardrobePlan)!==JSON.stringify(before?.wardrobePlan);
        if(!plan||before&&geometryChanged&&!authored){
          const draft=structuredClone(box);
          const draftWall={...wall,boxes:wall.boxes.map(b=>b.id===box.id?draft:b),appliances:structuredClone(wall.appliances)};
          const draftProject={...next,walls:next.walls.map(w=>w.id===wall.id?draftWall:w)};
          if(!editWardrobe(draftProject,draftWall,draft,{kind:'layout',settings:{}})){
            Object.assign(box,draft);plan=wardrobePlanBays(box,wall,zones);
          }else if(before?.wardrobePlan&&geometryChanged&&!equipmentChanged){
            // An invalid resize must not erase designed contents.
            Object.assign(box,structuredClone(before));plan=wardrobePlanBays(box,wall,zones);
          }
        }
        if(plan){
          installLiveSeams(box,plan);attachUnitContents(box,true,before);
          box.unitLayoutVersion=UNIT_LAYOUT_VERSION;continue;
        }
        // An equipment edit can invalidate an old plan. Do not retain stale authoritative metadata.
        box.wardrobePlan=undefined;
      }
      if(!migrating&&!geometryChanged&&!equipmentChanged&&!designChanged&&!invalidUpperPantry)continue;
      const preserve=!staleAnchors&&!repairOldLayout&&((!geometryChanged&&!equipmentChanged&&designChanged)||(!before&&!!box.units?.length)||migrating&&(box.doors.length>0||box.unitDividers.length>0)||box.type==='closet'||!!box.linkedToBoxId);
      const retainedSeams=before&&!geometryChanged&&equipmentChanged ? seamsOutsideSinkMove(before,actualAnchors) : undefined;
      reflowBox(box,wall,zones,before,preserve,equipmentChanged&&(!!before||repairOldLayout),!geometryChanged&&!equipmentChanged&&designChanged,retainedSeams);
    }
  }
}
export function initializeProjectUnits(project:ProjectState):ProjectState{
  synchronizeLiveUnitLayouts({...project,walls:[]},project);
  return project;
}

