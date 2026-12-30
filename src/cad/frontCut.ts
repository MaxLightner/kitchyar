import { canDoorOpenIn3D, getBoxFrameInsets, getDoorFrontPanels, uid } from './doorRules';
import { resolveCabinetUnits, liveBayFronts, unitToBay, isVoidUnit, attachUnitContents } from './liveUnitLayout';
import type { BlockedZone, CabinetBox, DoorUnit, Orientation, Wall } from './types';

const SNAP_CM = 4;
const MIN_WIDTH_CM = 22;
const MIN_HEIGHT_CM = 12;

export interface FrontCut {
  orientation: Orientation;
  x1: number;
  x2: number;
  y1: number;
  y2: number;
  at: number;
  snapped: boolean;
  doorId?: string;
  logicalStart: number;
  logicalEnd: number;
  row: number;
  ratio: number;
}

export function findFrontCut(
  wall: Wall, box: CabinetBox, orientation: Orientation, x: number, y: number,
  blocked: BlockedZone[] = [],
): FrontCut | null {
  if (box.type === 'fridge') return null;
  const inset = getBoxFrameInsets(box);
  const bottom = box.elevY + box.plinth + inset.bottom;
  const top = box.elevY + box.height - box.countertopCm - inset.top;
  const height = top - bottom;
  const width = box.width - inset.left - inset.right;
  const left = box.offsetX + inset.left;
  if (width <= 0 || height <= 0 || x < left || x > left + width || y < bottom || y > top) return null;
  const scale = width / box.width;
  const logicalX = (x - left) / scale;
  const door = box.doors.find(d => logicalX > d.startCm + 0.01 && logicalX < d.startCm + d.widthCm - 0.01);
  if (door?.hardwareKind === 'pantry-pullout' || door?.hardwareKind === 'lift-bifold' || door?.drawerBand || door?.kind === 'rail') return null;
  const logicalStart = door?.startCm ??
    Math.max(0, ...box.doors.map(d => d.startCm + d.widthCm).filter(end => end <= logicalX));
  const logicalEnd = door ? door.startCm + door.widthCm :
    Math.min(box.width, ...box.doors.map(d => d.startCm).filter(start => start >= logicalX));
  const x1 = left + logicalStart * scale;
  const x2 = left + logicalEnd * scale;
  const tier = box.type === 'wall' ? 'wall-lower' : box.type === 'wall-deep' ? 'wall-upper' : 'lower';
  if (blocked.some(zone => zone.tier === tier && zone.startCm < x2 - 1 && zone.endCm > x1 + 1)) return null;
  const rows = [0, ...(door?.drawerRatios ?? []), 1];
  const row = Math.max(0, rows.findIndex((ratio, i) => 1 - (y - bottom) / height >= ratio &&
    1 - (y - bottom) / height <= (rows[i + 1] ?? -1)));
  const y1 = top - rows[row + 1] * height;
  const y2 = top - rows[row] * height;
  const vertical = orientation === 'vertical';
  const lo = vertical ? x1 : y1, hi = vertical ? x2 : y2;
  const wanted = vertical ? x : y;
  const min = vertical ? MIN_WIDTH_CM : MIN_HEIGHT_CM;
  if (hi - lo < min * 2 || wanted < lo + min - SNAP_CM || wanted > hi - min + SNAP_CM) return null;
  const nearby = wall.boxes.filter(other => other.id !== box.id &&
    other.offsetX <= x2 + 65 && other.offsetX + other.width >= x1 - 65);
  const guides = vertical
    ? [...box.unitDividers.map(value => left + value * scale), ...nearby.flatMap(other => [other.offsetX, other.offsetX + other.width, ...other.doors.flatMap(d => [other.offsetX+d.startCm,other.offsetX+d.startCm+d.widthCm]), ...other.unitDividers.map(u=>other.offsetX+u)])]
    : horizontalGuideHeights(wall,x1,x2,box,door?.id);
  const thirds = [1 / 3, 1 / 2, 2 / 3].map(fraction => lo + (hi - lo) * fraction);
  const nearest = (values: number[],tolerance=SNAP_CM) => values
    .filter(value => value >= lo + min && value <= hi - min && Math.abs(value - wanted) <= tolerance)
    .sort((a, b) => Math.abs(a - wanted) - Math.abs(b - wanted))[0];
  const priority = vertical ? [] : horizontalPriorityGuides(wall,x1,x2,box,door?.id);
  const snap = nearest(priority,6) ?? nearest(guides,orientation==='horizontal'?6:SNAP_CM) ?? nearest(thirds);
  const at = snap ?? Math.max(lo + min, Math.min(hi - min, Math.round(wanted)));
  return { orientation, x1, x2, y1: vertical ? bottom : y1, y2: vertical ? top : y2, at,
    snapped: snap !== undefined, doorId: door?.id, logicalStart, logicalEnd, row,
    ratio: vertical ? (at - left) / scale : (top - at) / height };
}

export function applyFrontCut(box: CabinetBox, cut: FrontCut) {
  const original = box.doors.find(door => door.id === cut.doorId);
  const source: DoorUnit = original ?? {
    id: uid('door'), startCm: cut.logicalStart, widthCm: cut.logicalEnd - cut.logicalStart,
    kind: 'door', drawerRatios: [],
  };
  const handles = box.handles.filter(handle => handle.doorId === source.id);
  const others = box.doors.filter(door => door.id !== source.id);
  if (cut.orientation === 'vertical') {
    const width = cut.ratio - cut.logicalStart;
    const split = { ...source, id: uid('door'), startCm: cut.ratio, widthCm: cut.logicalEnd - cut.ratio };
    box.doors = [...others, { ...source, widthCm: width }, split].sort((a, b) => a.startCm - b.startCm);
    box.handles.push(...handles.map(handle => ({ ...handle, id: uid('hand'), doorId: split.id })));
    if (!box.unitDividers.some(divider => Math.abs(divider - cut.ratio) < 0.2)) {
      box.unitDividers = [...box.unitDividers, cut.ratio].sort((a, b) => a - b);
    }
  } else {
    const priorIds=source.frontLeafIds??Array.from({length:source.drawerRatios.length+1},(_,i)=>source.id+':leaf:'+i);
    const nextIds=[...priorIds];nextIds.splice(cut.row+1,0,uid('leaf'));
    const stackingHinges = source.frontCutHinges || source.kind === 'door' || source.kind === 'open';
    const door: DoorUnit = { ...source, kind: source.kind === 'drawer' ? 'drawer' : 'lift',
      frontLeafIds:source.kind==='drawer'?undefined:nextIds,frontCutHinges: stackingHinges, drawerRatios: [...source.drawerRatios, cut.ratio].sort((a, b) => a - b) };
    if(source.kind==='door'&&!source.drawerRatios.length){
      door.cutMount={hardwareKind:source.hardwareKind,handles:handles.map(({id,orient,xRatio,yRatio})=>({id,orient,xRatio,yRatio}))};
    }
    box.doors = [...others, door].sort((a, b) => a.startCm - b.startCm);
    if (canDoorOpenIn3D(box, source, cut.row)) {
      box.handles = [...box.handles.map(handle => handle.doorId === source.id && handle.rowIndex > cut.row
        ? { ...handle, rowIndex: handle.rowIndex + 1 } : handle),
        ...handles.filter(handle => handle.rowIndex === cut.row && handle.style !== 'handleless')
          .map(handle => ({ ...handle, id: uid('hand'), rowIndex: cut.row + 1 }))];
    }
  }
  return source.id;
}


/** The public pencil has only horizontal operations. Work on logical front ownership,
 * never on inferred screen rectangles or on the appliance void itself. */
export type HorizontalPencilMode = 'free'|'single'|'equal3'|'stepped3'|'equal4';
export const HORIZONTAL_PENCIL_MODES = [
  {id:'free',label:'تقسیم آزاد',lines:[50]},
  {id:'single',label:'تک کشو بالا',lines:[24]},
  {id:'equal3',label:'سه کشو مساوی',lines:[33,67]},
  {id:'stepped3',label:'سه کشو نامتقارن',lines:[22,54]},
  {id:'equal4',label:'چهار کشو',lines:[25,50,75]},
] as const;
// Materialize the existing physical divisions before authoring a new one.
export function materializeTallSeams(wall:Wall,box:CabinetBox,door:DoorUnit):boolean{
  if(door.manualFrontSize||!['tall','closet'].includes(box.type)||door.kind!=='door'||door.hardwareKind==='pantry-pullout'||door.drawerBand||door.lowerDrawers)return false;
  if(wall.appliances.some(a=>a.boxId===box.id&&a.offsetX<box.offsetX+door.startCm+door.widthCm-.05&&a.offsetX+a.width>box.offsetX+door.startCm+.05))return false;
  const inset=getBoxFrameInsets(box),h=box.height-box.plinth-box.countertopCm-inset.top-inset.bottom;
  const panels=getDoorFrontPanels(box,door,wall).sort((a,b)=>a.trimTop-b.trimTop);
  if(panels.length<2||h<=0)return false;
  door.drawerRatios=panels.slice(1).map(p=>p.trimTop/h);
  door.frontLeafIds=panels.map(p=>p.door.id);
  door.kind='lift';door.frontCutHinges=true;door.tallDoorSplit=false;
  return true;
}
export type HeightSeam={boxId:string;doorId:string;y:number;x1:number;x2:number};
export function horizontalFrontSeams(wall:Wall,box:CabinetBox):HeightSeam[]{
  if(box.type==='fridge'||box.cornerAssembly||box.cornerAssemblyOwnerId)return [];
  const f=getBoxFrameInsets(box),top=box.elevY+box.height-box.countertopCm-f.top,h=top-(box.elevY+box.plinth+f.bottom);
  const scale=(box.width-f.left-f.right)/box.width,left=box.offsetX+f.left;
  return box.doors.flatMap(source=>{
    if(source.hardwareKind==='lift-bifold'||source.hardwareKind==='pantry-pullout'||source.lowerDrawers||source.drawerBand)return [];
    const door=structuredClone(source);
    materializeTallSeams(wall,box,door);
    if(door.kind!=='lift'&&door.kind!=='drawer')return [];
    return door.drawerRatios.map(r=>({boxId:box.id,doorId:source.id,y:top-r*h,x1:left+door.startCm*scale,x2:left+(door.startCm+door.widthCm)*scale}));
  });
}
/** Use authored seams first, then countertop tops rather than carcass/door tops. */
function horizontalPriorityGuides(wall:Wall,x1:number,x2:number,box?:CabinetBox,doorId?:string):number[]{
 const nearby=wall.boxes.filter(b=>b.offsetX<=x2+125&&b.offsetX+b.width>=x1-125);
 return [...nearby.flatMap(b=>horizontalFrontSeams(wall,b).filter(s=>!(b.id===box?.id&&s.doorId===doorId)&&s.x1<=x2+125&&s.x2>=x1-125).map(s=>s.y)),
 ...nearby.filter(b=>b.type==='base'&&b.countertopCm>0).map(b=>b.elevY+b.height)];
}
/** Physical seams (including other columns of the same tall run), before arbitrary fractions. */
export function horizontalGuideHeights(wall:Wall,x1:number,x2:number,box?:CabinetBox,doorId?:string):number[]{
 const relevant=wall.boxes.filter(b=>b.offsetX<=x2+125&&b.offsetX+b.width>=x1-125);
 const seams=relevant.flatMap(b=>horizontalFrontSeams(wall,b).filter(s=>!(b.id===box?.id&&s.doorId===doorId)&&s.x1<=x2+125&&s.x2>=x1-125).map(s=>s.y));
 const levels=relevant.filter(b=>b.id!==box?.id).flatMap(b=>{const f=getBoxFrameInsets(b);return [b.elevY+b.height,b.elevY+b.height-b.countertopCm-f.top,b.elevY+b.plinth+f.bottom,b.elevY];});
 return [...seams,...levels,...wall.appliances.filter(a=>a.elevY!==undefined&&a.offsetX<=x2+125&&a.offsetX+a.width>=x1-125).flatMap(a=>[a.elevY!,a.elevY!+(a.kind==='microwave'?38:60)])];
}
export function nearestHorizontalFrontSeam(wall:Wall,box:CabinetBox,x:number,y:number,tolerance=4):HeightSeam|undefined{
  return horizontalFrontSeams(wall,box).filter(s=>x>=s.x1-.1&&x<=s.x2+.1&&Math.abs(s.y-y)<=tolerance).sort((a,b)=>Math.abs(a.y-y)-Math.abs(b.y-y))[0];
}
export function removeHorizontalFrontSeam(wall:Wall,box:CabinetBox,doorId:string,y:number):{ok:boolean;message:string}{
 const original=box.doors.find(d=>d.id===doorId);if(!original)return {ok:false,message:'درز پیدا نشد'};
 const door=structuredClone(original);materializeTallSeams(wall,box,door);
 if(door.kind!=='lift'&&door.kind!=='drawer'||door.drawerBand||door.lowerDrawers||door.hardwareKind==='pantry-pullout'||door.hardwareKind==='lift-bifold')return {ok:false,message:'این تقسیم متعلق به یراق یا ساختار مستقل است'};
 if(wall.appliances.some(a=>a.boxId===box.id&&a.offsetX<box.offsetX+door.startCm+door.widthCm-.05&&a.offsetX+a.width>box.offsetX+door.startCm+.05))return {ok:false,message:'تقسیم تجهیز قابل حذف نیست'};
 const f=getBoxFrameInsets(box),top=box.elevY+box.height-box.countertopCm-f.top,h=top-box.elevY-box.plinth-f.bottom;
 const idx=door.drawerRatios.findIndex(r=>Math.abs(top-r*h-y)<.15);
 if(idx<0)return {ok:false,message:'درز پیدا نشد'};
 const mergedHeight=((door.drawerRatios[idx+1]??1)-(door.drawerRatios[idx-1]??0))*h;
 door.manualFrontSize=true;
 const ids=door.frontLeafIds;const removed=ids?.[idx+1];
 if([idx,idx+1].some(row=>door.frontLeafSettings?.[ids?.[row]??door.id+':leaf:'+row]?.pencilPattern)){
   return {ok:false,message:'این تقسیم مرز یک ردیف کشو است'};
 }
 door.drawerRatios.splice(idx,1);if(ids)ids.splice(idx+1,1);
 if(removed&&door.frontLeafSettings)delete door.frontLeafSettings[removed];
 if(!door.drawerRatios.length&&door.kind==='lift'){door.kind='door';door.frontCutHinges=false;door.frontLeafIds=undefined;door.frontLeafSettings=undefined;door.hardwareKind=door.cutMount?.hardwareKind;door.tallDoorSplit=false;
   // Restore surviving hardware only. Do not recreate intentionally deleted handles.
   for(const mount of door.cutMount?.handles??[]){
     const h=box.handles.find(h=>h.doorId===door.id&&h.id===mount.id&&h.rowIndex===0);
     if(h)Object.assign(h,mount);
   }
   delete door.cutMount;
   delete original.cutMount;
 }
 box.handles=box.handles.filter(hh=>hh.doorId!==door.id||hh.rowIndex!==idx+1).map(hh=>hh.doorId===door.id&&hh.rowIndex>idx+1?{...hh,rowIndex:hh.rowIndex-1}:hh);
 Object.assign(original,door);return {ok:true,message:mergedHeight>190.05||door.kind==='drawer'&&mergedHeight>60?'درز ادغام شد؛ ابعاد غیرمعمول، یراق و ساخت بررسی شود':'خط تقسیم حذف شد و دو بخش ادغام شدند'};
}
export function resizeHorizontalFrontSeam(wall:Wall,box:CabinetBox,doorId:string,fromY:number,toY:number):boolean{
  const source=box.doors.find(d=>d.id===doorId);if(!source||!Number.isFinite(toY))return false;
  const door=structuredClone(source);materializeTallSeams(wall,box,door);
  if(door.hardwareKind==='lift-bifold'||door.hardwareKind==='pantry-pullout'||door.lowerDrawers||door.drawerBand||(door.kind!=='lift'&&door.kind!=='drawer'))return false;
  const f=getBoxFrameInsets(box),top=box.elevY+box.height-box.countertopCm-f.top,h=top-box.elevY-box.plinth-f.bottom;
  const idx=door.drawerRatios.findIndex(r=>Math.abs(top-r*h-fromY)<.1);if(idx<0||h<24)return false;
  const ratio=(top-toY)/h,lo=door.drawerRatios[idx-1]??0,hi=door.drawerRatios[idx+1]??1;
  const min=12/h;
  if(ratio<lo+min-.0001||ratio>hi-min+.0001)return false;
  door.drawerRatios[idx]=ratio;Object.assign(source,door);return true;
}
export function applyHorizontalPencil(wall:Wall,box:CabinetBox,x0:number,x1:number,y:number,mode:HorizontalPencilMode,blocked:BlockedZone[]=[]):number{
  if(box.type==='fridge'||box.cornerAssembly||box.cornerAssemblyOwnerId)return 0;
  const inset=getBoxFrameInsets(box),left=box.offsetX+inset.left;
  const scale=(box.width-inset.left-inset.right)/box.width;
  const bottom=box.elevY+box.plinth+inset.bottom,top=box.elevY+box.height-box.countertopCm-inset.top,h=top-bottom;
  if(scale<=0||h<24||y<bottom||y>top)return 0;
  const low=(Math.min(x0,x1)-left)/scale,high=(Math.max(x0,x1)-left)/scale;
  const upper=box.type==='wall'||box.type==='wall-deep',tall=box.type==='tall'||box.type==='closet';
  if(upper&&mode!=='free')return 0;
  const hit=(d:DoorUnit)=>d.startCm<=high+.01&&d.startCm+d.widthCm>=low-.01;
  const safe=(d:DoorUnit)=>!['open','rail','fridge'].includes(d.kind)&&d.hardwareKind!=='pantry-pullout'&&d.hardwareKind!=='lift-bifold'&&
    !(box.units??[]).some(u=>u.startCm<d.startCm+d.widthCm-.01&&u.endCm>d.startCm+.01&&u.applianceIds.length>0);
  // The retired door brush used to decorate bare carcasses. The pencil
  // now owns that operation, but only inside the touched physical bay.
  if(mode==='free'&&(y-bottom<12||top-y<12))return 0;
  const units=resolveCabinetUnits(box,wall,blocked);
  for(const u of units){
    if(isVoidUnit(u)||u.kind==='corner'||u.kind==='pantry'||u.applianceIds.length||u.endCm<low-.01||u.startCm>high+.01)continue;
    if(box.doors.some(d=>d.startCm<u.endCm-.01&&d.startCm+d.widthCm>u.startCm+.01))continue;
    box.doors.push(...liveBayFronts(unitToBay(u),'flat',box).map(d=>({...d,unitId:u.id})));
  }
  let count=0;
  const ids=new Set<string>();
  const original=[...box.doors];
  const overlapsAppliance=(d:DoorUnit)=>wall.appliances.some(a=>a.boxId===box.id&&
    a.offsetX<left+(d.startCm+d.widthCm)*scale&&a.offsetX+a.width>left+d.startCm*scale);
  // A sweep across ordinary tall columns is the lower-stack operation.
  // Local edits and sweeps over customized fronts keep their leaf targets.
  if(tall&&mode!=='free'&&mode!=='single'){
    const columns=original.filter(d=>Math.min(high,d.startCm+d.widthCm)-Math.max(low,d.startCm)>.01);
    const drawers=mode==='equal4'?4:3;
    if(columns.length>1&&h>=drawers*20+30&&columns.every(d=>
      safe(d)&&!overlapsAppliance(d)&&d.kind==='door'&&!d.drawerRatios.length&&!d.drawerBand&&
      !d.lowerDrawers?.inside&&!d.frontLeafIds?.length&&!Object.keys(d.frontLeafSettings??{}).length&&
      (!d.hardwareKind||d.hardwareKind==='hinged'||d.hardwareKind==='push-to-open')
    )){
      for(const d of columns){
        d.lowerDrawers={inside:false,count:drawers,heightCm:drawers*20,layout:mode==='stepped3'?'stepped':'equal'};
      }
      return columns.length;
    }
  }
  for(const d of original){
    if(ids.has(d.id)||!hit(d)||!safe(d))continue;
    if(mode==='free'){
      if(Object.values(d.frontLeafSettings??{}).some(v=>v.pencilPattern))continue;
      if(upper){
        const unit=units.find(u=>u.id===d.unitId||d.startCm>=u.startCm-.01&&d.startCm+d.widthCm<=u.endCm+.01);
        const group=unit?original.filter(other=>other.startCm>=unit.startCm-.01&&other.startCm+other.widthCm<=unit.endCm+.01):[d];
        if(group.some(v=>!safe(v)))continue;
        const guide=horizontalGuideHeights(wall,left+d.startCm*scale,left+(d.startCm+d.widthCm)*scale,box,d.id).filter(v=>v>=bottom+12&&v<=top-12&&Math.abs(v-y)<=6).sort((a,b)=>Math.abs(a-y)-Math.abs(b-y))[0];
        const ratio=(top-(guide??y))/h;
        if(y-bottom<12||top-y<12)continue;
        const start=Math.min(...group.map(v=>v.startCm)),end=Math.max(...group.map(v=>v.startCm+v.widthCm));
        if(group.length>1&&group.every(v=>v.kind==='door'&&!v.drawerRatios.length&&!v.frontLeafSettings)) {
          const first=group[0];
          const merged:DoorUnit={...first,startCm:start,widthCm:end-start,kind:'lift',drawerRatios:[ratio],frontLeafIds:[uid('leaf'),uid('leaf')],frontCutHinges:false,hardwareKind:undefined,hingeSide:undefined,manualFrontSize:true};
          group.forEach(v=>ids.add(v.id));
          box.doors=box.doors.filter(v=>!group.some(g=>g.id===v.id));box.doors.push(merged);
          box.handles=box.handles.filter(v=>!group.some(g=>g.id===v.doorId));
          count++;continue;
        }
      }
      const x=left+(d.startCm+d.widthCm/2)*scale;
      const working=tall?structuredClone(box):box;
      const wd=working.doors.find(v=>v.id===d.id)!;
      if(tall)materializeTallSeams(wall,working,wd);
      const cut=findFrontCut(wall,working,'horizontal',x,y,blocked);
      if(!cut)continue;
      if(tall)Object.assign(d,wd);
      applyFrontCut(box,cut);
      const result=box.doors.find(v=>v.id===d.id);
      if(result){if(upper){result.frontCutHinges=false;result.manualFrontSize=true;}if(tall)result.tallDoorSplit=false;}
      count++;ids.add(d.id);continue;
    }
    const ratios=mode==='equal3'?[1/3,2/3]:mode==='stepped3'?[.22,.54]:[.25,.5,.75];
    if(tall){
      const panel=getDoorFrontPanels(box,d,wall).find(p=>y>=bottom+p.trimBottom&&y<=top-p.trimTop);
      if(!panel||panel.door.hardwareKind==='lift-bifold'||panel.door.hardwareKind==='pantry-pullout')continue;
      if(overlapsAppliance(d))continue;
      const span=h-panel.trimTop-panel.trimBottom;
      const edges=[0,...ratios,1];
      const minimum=Math.min(...edges.slice(1).map((r,i)=>(r-edges[i])*span));
      if((mode==='single'&&span<47)||(mode!=='single'&&minimum<18))continue;
      const pencilPattern=mode==='single'?{drawerRatios:[],drawerBand:{position:'top' as const,ratio:20/span}}:{drawerRatios:ratios};
      const id=panel.door.frontLeafParentId?panel.door.id:d.id+':section:0';
      d.frontLeafSettings={...d.frontLeafSettings,[id]:{...d.frontLeafSettings?.[id],pencilPattern}};
      count++;continue;
    }
    if(mode==='single'){
      d.kind='door';d.drawerRatios=[];d.lowerDrawers=undefined;d.frontCutHinges=false;
      d.drawerBand={position:'top',ratio:Math.min(.35,20/h)};
    }else{
      d.kind='drawer';d.drawerRatios=ratios;d.drawerBand=undefined;d.lowerDrawers=undefined;d.frontCutHinges=false;
    }
    delete d.cutMount;d.hardwareKind=undefined;d.hingeSide=undefined;d.frontLeafIds=undefined;d.frontLeafSettings=undefined;
    box.handles=box.handles.filter(v=>v.doorId!==d.id);
    count++;ids.add(d.id);
  }
  box.doors.sort((a,b)=>a.startCm-b.startCm);
  return count;
}

/** Explicit vertical mode converts an appliance-free upper's lift front into two
 * full-height hinged leaves in the SAME physical unit. */
export function findVerticalPencil(wall:Wall,box:CabinetBox,x:number,y:number,zones:BlockedZone[]=[]):FrontCut|null{
 if(box.type!=='wall'&&box.type!=='wall-deep')return null;
 const f=getBoxFrameInsets(box),left=box.offsetX+f.left,scale=(box.width-f.left-f.right)/box.width,local=(x-left)/scale;
 const d=box.doors.find(q=>q.kind==='lift'&&local>=q.startCm&&local<=q.startCm+q.widthCm);
 if(!d||d.widthCm<44||scale<=0)return null;
 const unit=resolveCabinetUnits(box,wall,zones).find(u=>d.startCm>=u.startCm-.05&&d.startCm+d.widthCm<=u.endCm+.05);
 if(!unit||unit.applianceIds.length||!['cabinet','lift'].includes(unit.kind))return null;
 const bottom=box.elevY+box.plinth+f.bottom,top=box.elevY+box.height-box.countertopCm-f.top;if(y<bottom||y>top)return null;
 const ratio=d.startCm+d.widthCm/2;return {orientation:'vertical',x1:left+d.startCm*scale,x2:left+(d.startCm+d.widthCm)*scale,y1:bottom,y2:top,at:left+ratio*scale,snapped:true,doorId:d.id,logicalStart:d.startCm,logicalEnd:d.startCm+d.widthCm,row:0,ratio};
}
export function applyVerticalPencil(wall:Wall,box:CabinetBox,x:number,y:number,zones:BlockedZone[]=[]):number{
 const cut=findVerticalPencil(wall,box,x,y,zones);if(!cut)return 0;
 const d=box.doors.find(q=>q.id===cut.doorId);if(!d)return 0;
 const count=Math.max(2,Math.ceil(d.widthCm/60)),start=d.startCm,width=d.widthCm;
 const front:DoorUnit={...d,kind:'door',drawerRatios:[],frontLeafIds:undefined,frontLeafSettings:undefined,frontCutHinges:false,hardwareKind:'hinged',drawerBand:undefined,lowerDrawers:undefined,manualFrontSize:true,cutMount:undefined};
 const doors=Array.from({length:count},(_,i)=>({...front,id:i===0?d.id:uid('door'),startCm:+(start+width*i/count).toFixed(2),widthCm:+((start+width*(i+1)/count)-(start+width*i/count)).toFixed(2),hingeSide:i%2===0?'left' as const:'right' as const}));
 box.doors=[...box.doors.filter(q=>q.id!==d.id),...doors].sort((a,b)=>a.startCm-b.startCm);box.handles=box.handles.filter(h=>h.doorId!==d.id);attachUnitContents(box,true);return 1;
}
export function nearestVerticalFrontSeam(wall:Wall,box:CabinetBox,x:number,y:number,tolerance=5):{leftId:string;at:number}|undefined{
 const f=getBoxFrameInsets(box),scale=(box.width-f.left-f.right)/box.width,left=box.offsetX+f.left;
 if(y<box.elevY+box.plinth+f.bottom||y>box.elevY+box.height-box.countertopCm-f.top)return;
 const doors=box.doors.slice().sort((a,b)=>a.startCm-b.startCm);
 const units=resolveCabinetUnits(box,wall);
 for(let i=0;i<doors.length-1;i++){
   const a=doors[i],b=doors[i+1],at=a.startCm+a.widthCm;
   if(Math.abs(at-b.startCm)>.1||Math.abs(x-(left+at*scale))>tolerance||box.unitDividers.some(s=>Math.abs(s-at)<.2))continue;
   if(!['door','lift'].includes(a.kind)||a.kind!==b.kind||a.drawerBand||b.drawerBand||a.lowerDrawers||b.lowerDrawers||a.hardwareKind==='pantry-pullout'||b.hardwareKind==='pantry-pullout'||a.hardwareKind==='lift-bifold'||b.hardwareKind==='lift-bifold'||JSON.stringify(a.drawerRatios)!==JSON.stringify(b.drawerRatios))continue;
   if(units.some(u=>u.startCm<=a.startCm+.05&&u.endCm>=b.startCm+b.widthCm-.05&&!u.applianceIds.length))return {leftId:a.id,at};
 }
}
export function removeVerticalFrontSeam(wall:Wall,box:CabinetBox,leftId:string,at:number):{ok:boolean;message:string}{
 const a=box.doors.find(d=>d.id===leftId),b=box.doors.find(d=>Math.abs(d.startCm-at)<.1&&d.id!==leftId);
 if(!a||!b||!nearestVerticalFrontSeam(wall,box,box.offsetX+getBoxFrameInsets(box).left+at*(box.width-getBoxFrameInsets(box).left-getBoxFrameInsets(box).right)/box.width,box.elevY+box.plinth+(box.height-box.plinth-box.countertopCm)/2))return {ok:false,message:'درز قابل ادغام نیست'};
 a.widthCm=+(b.startCm+b.widthCm-a.startCm).toFixed(2);a.manualFrontSize=true;a.frontLeafSettings=undefined;a.frontLeafIds=undefined;
 box.doors=box.doors.filter(d=>d.id!==b.id);box.handles=box.handles.filter(h=>h.doorId!==b.id);attachUnitContents(box,true);
 return {ok:true,message:a.widthCm>60?'درز حذف شد؛ درب غیرمعمول، یراق و ساخت بررسی شود':'درز حذف و درها ادغام شدند'};
}
