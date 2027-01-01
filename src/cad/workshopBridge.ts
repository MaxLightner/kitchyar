import { resolveCabinetPlacement } from './cabinetPlacement';
import { getCornerBlockedZonesForWall } from './cornerLogic';
import { createEmptyBox, getBoxFrameInsets } from './doorRules';
import { getWallColumnSpans } from './openingRules';
import { buildUnitCarcasses, compositionOpening } from './unitManufacturing';
import type { CabinetBox, CabinetFinishId, ProjectState, Wall } from './types';
import type { UnitCell } from './unitComposition';
import { createPresetUnits } from '../components/workshop/cad/presets';
import { resolveUnit } from '../components/workshop/cad/engine';
import type { MaterialId, PieceInstance, RegionNode, UnitAssembly } from '../components/workshop/cad/types';

const referenceFinishes: Record<MaterialId, CabinetFinishId | undefined> = {
  white_matte:'warm-white', natural_oak:'natural-oak', smoked_walnut:'walnut', warm_cashmere:'cashmere',
  anthracite:'charcoal', fluted_oak:'natural-oak', clear_glass:undefined, brushed_alu:undefined, back_hdf:undefined,
};
export function workshopFinish(id: MaterialId) { return referenceFinishes[id]; }
const mm = (cm: number) => Math.round(cm*10);
const prefix = 'project-box:';
export const workshopBoxId = (id: string) => id.startsWith(prefix) ? id.slice(prefix.length) : undefined;
const overlaps = (a: number, b: number, c: number, d: number) => Math.min(b,d)-Math.max(a,c)>.05;

function controlledBox(wall: Wall, box: CabinetBox) {
  return box.type!=='fridge' && !box.linkedToBoxId && !box.steppedGroupId && !box.cornerAssembly && !box.cornerAssemblyOwnerId &&
    (!box.decor || box.decor.shape==='square') && !wall.appliances.some(a=>a.boxId===box.id||
      !a.boxId&&overlaps(a.offsetX,a.offsetX+a.width,box.offsetX,box.offsetX+box.width));
}

function piece(id: string, type: PieceInstance['type'], offsetYmm: number, overrides: Partial<PieceInstance> = {}): PieceInstance {
  const names: Record<PieceInstance['type'],string> = {
    shelf:'طبقه', drawer_bank:'کشوها', hanging_rod:'رخت‌آویز', door_single:'درب',
    door_double:'درب دولنگه', door_glass:'درب شیشه‌ای', led_strip:'نور LED', thick_shelf:'طبقه ضخیم', arch_niche:'نیچ قوسی',
  };
  return {id,type,labelFa:names[type],offsetYmm,offsetMode:'locked',heightMm:16,heightMode:'auto',
    frontSetbackMm:0,depthMode:'auto',thicknessMm:16,construction:'single',...overrides};
}

function transferCell(source: UnitCell | undefined, region: RegionNode): RegionNode {
  const panel=source?.split;
  if(!panel)return region;
  const position=panel.offsetCm;
  return {...region,split:{
    axis:panel.axis,positionMm:position===undefined?0:mm(position),ratio:panel.ratio,
    mode:position===undefined?'auto':'locked',dividerId:panel.id,
    dividerThicknessMm:16,dividerConstruction:panel.build==='boxed'?'thick_box_5cm':panel.build==='doubled'?'double':'single',hasPhysicalPanel:true,
    children:[transferCell(panel.lower,{id:region.id+'/a',labelFa:'دهانه ۱',pieces:[]}),
      transferCell(panel.upper,{id:region.id+'/b',labelFa:'دهانه ۲',pieces:[]})],
  }};
}

export function workshopUnitForBox(project: ProjectState, wall: Wall, box: CabinetBox): UnitAssembly {
  const id=prefix+box.id;
  if(box.workshopAssembly)return {...structuredClone(box.workshopAssembly),id};
  const category=wall.island&&!wall.island.edgeModule&&!wall.island.sideDecor?'island':
    box.type==='closet'||box.type==='tall'&&!box.decor?'wardrobe':'shelf';
  const finish=(Object.keys(referenceFinishes) as MaterialId[]).find(key=>referenceFinishes[key]&&referenceFinishes[key]===box.finish)??'white_matte';
  const depth=box.depth;
  const structure: UnitAssembly['structure']={
    widthMm:mm(box.width),heightMm:mm(box.height),depthMm:mm(depth),panelThicknessMm:16,backThicknessMm:3,hasBackPanel:true,
    hasPlinth:box.plinth>0,plinthHeightMm:mm(box.plinth),hasTopPanel:true,hasBottomPanel:true,
    hasWaterfallLeft:false,hasWaterfallRight:false,joinery:'between',slopeTopLeftDeltaMm:0,slopeTopRightDeltaMm:0,
    carcassMaterialId:finish,frontMaterialId:finish,backMaterialId:'back_hdf',continuousGrain:false,extraPanels:[],
  };
  const zones=getCornerBlockedZonesForWall(wall,project.walls,project.cornerOwners);
  const carcasses=buildUnitCarcasses(box,wall,zones,project.walls).filter(c=>c.unit.endCm-c.unit.startCm>15&&!c.unit.applianceIds.length);
  const frame=getBoxFrameInsets(box);
  const h=box.height-box.plinth-box.countertopCm-frame.bottom-frame.top;
  const defaultRegion: RegionNode = {id:id+'/root',labelFa:'فضای اصلی',pieces:[]};
  const makeRegion=(index: number, start: number): RegionNode=>{
    const carcass=carcasses[index];
    if(!carcass)return defaultRegion;
    const leaf: RegionNode={id:id+'/bay/'+index,labelFa:'دهانهٔ '+(index+1),pieces:[]};
    const {unit}=carcass;
    const within=(left:number,right:number)=>left>=unit.startCm-.05&&right<=unit.endCm+.05;
    for(const shelf of box.shelves.filter(sh=>sh.orient!=='vertical'&&within(sh.startCm,sh.endCm))){
      leaf.pieces.push(piece(shelf.id,'shelf',mm(frame.bottom+h*(1-shelf.yRatio)-1.6)));
    }
    for(const rod of (box.wardrobeRods??[]).filter(sh=>within(sh.startCm,sh.endCm))){
      leaf.pieces.push(piece(rod.id,'hanging_rod',mm(frame.bottom+h*rod.yRatio-1.6)));
    }
    const fronts=box.doors.filter(d=>within(d.startCm,d.startCm+d.widthCm)&&['door','drawer'].includes(d.kind));
    const first=fronts[0];
    if(first){
      const type=first.kind==='drawer'?'drawer_bank':first.doorStyle==='glass'?'door_glass':fronts.length>1?'door_double':'door_single';
      leaf.pieces.push(piece(first.id,type,0,{heightMm:mm(h),drawerCount:first.drawerRatios.length+1}));
    }
    if(box.decor?.light)leaf.pieces.push(piece(id+'/led','led_strip',mm(h)-34));
    if(box.decor?.shelves){
      for(let i=1;i<=box.decor.shelves;i++)leaf.pieces.push(piece(id+'/shelf/'+i,'shelf',mm(h*i/(box.decor.shelves+1))));
    }
    const layout=box.unitCompositions?.find(c=>c.unitId===unit.id)?.layout;
    const converted=transferCell(compositionOpening(box,carcass)?layout:undefined,leaf);
    if(index===carcasses.length-1)return converted;
    const seam=unit.endCm;
    const next=makeRegion(index+1,seam+.8);
    return {id:id+'/group/'+index,labelFa:'ردیف بدنه',pieces:[],split:{
      axis:'vertical',mode:'locked',positionMm:mm(seam-start),ratio:.5,dividerId:id+'/divider/'+index,dividerThicknessMm:16,
      dividerConstruction:'single',hasPhysicalPanel:true,children:[converted,next],
    }};
  };
  return {id,nameFa:'پروژه · '+wall.name+' · '+box.name,category,structure,rootRegion:makeRegion(0,1.6),
    worldXmm:0,worldZmm:0,rotationDeg:0,updatedAt:0,
    neighbors:wall.boxes.filter(b=>b.id!==box.id).map(b=>({id:b.id,labelFa:b.name,
      xMm:mm(b.offsetX-box.offsetX),yMm:mm(b.elevY-box.elevY),zMm:0,widthMm:mm(b.width),heightMm:mm(b.height),depthMm:mm(b.depth)})),
  };
}

export function workshopUnits(project: ProjectState) {
  const records=new Map(project.workshopUnits?.map(unit=>[unit.id,unit]));
  return [
    ...createPresetUnits().map(unit=>records.get(unit.id)??unit),
    ...project.walls.flatMap(w=>w.boxes.filter(b=>controlledBox(w,b)).map(b=>workshopUnitForBox(project,w,b))),
  ];
}

export function canPlaceWorkshopUnit(project: ProjectState, unit: UnitAssembly) {
  return !workshopBoxId(unit.id)&&project.walls.some(w=>w.id===project.activeWallId&&!w.cabinetAxis);
}

function allowedBox(project: ProjectState, wall: Wall, template: CabinetBox, next: CabinetBox) {
  const x=next.offsetX,X=x+next.width,y=next.elevY,Y=y+next.height;
  if(x<-.05||X>wall.length+.05||y<0||Y>wall.height+.05)return false;
  const occupied=(a:number,w:number,b:number,h:number)=>overlaps(x,X,a,a+w)&&overlaps(y,Y,b,b+h);
  if(wall.boxes.some(b=>b.id!==template.id&&occupied(b.offsetX,b.width,b.elevY,b.height))||
     wall.openings?.some(o=>occupied(o.offsetX,o.width,o.elevY,o.height))||
     getWallColumnSpans(wall,project.columns??[]).some(c=>occupied(c.startCm,c.endCm-c.startCm,c.elevY,c.height))||
     wall.appliances.some(a=>a.boxId===template.id||overlaps(x,X,a.offsetX,a.offsetX+a.width)))return false;
  return !getCornerBlockedZonesForWall(wall,project.walls,project.cornerOwners).some(z=>
    overlaps(x,X,z.startCm,z.endCm)&&(!z.boxId||z.boxId===next.id)&&(z.role==='blind-behind'||z.role==='side-profile'));
}

export function saveWorkshopUnit(project: ProjectState, input: UnitAssembly, place = false): {next?: ProjectState; issue?: string} {
  const unit=structuredClone(input);
  const s=unit.structure;
  if(![s.widthMm,s.heightMm,s.depthMm].every(n=>Number.isFinite(n)&&n>=150&&n<=6000))
    return {issue:'ابعاد مجموعه معتبر نیست.'};
  const resolved=resolveUnit(unit);
  if(resolved.warnings.some(w=>w.severity==='error'))return {issue:'پیش از ثبت، خطاهای ساخت مجموعه را برطرف کنید.'};
  unit.neighbors=[];
  const next=structuredClone(project);
  const hostId=workshopBoxId(unit.id);
  if(!hostId&&!place){
    const units=next.workshopUnits??[];
    next.workshopUnits=[...units.filter(u=>u.id!==unit.id),unit];
    return {next};
  }
  const wall=next.walls.find(w=>hostId?w.boxes.some(b=>b.id===hostId):w.id===next.activeWallId&&!w.cabinetAxis);
  if(!wall)return {issue:'برای قرار دادن مجموعه یک دیوار واقعی انتخاب کنید.'};
  const previous=wall.boxes.find(b=>b.id===hostId);
  if(previous&&!controlledBox(wall,previous))return {issue:'این بدنه با تجهیزات یا یونیت دیگری درگیر است.'};
  const width=s.widthMm/10;
  const kind=unit.category==='wardrobe'||s.heightMm>1600?'closet':'base';
  const template=previous??createEmptyBox(kind,0,width,{settings:next.settings});
  const box: CabinetBox={...template,width,height:s.heightMm/10,depth:s.depthMm/10,plinth:s.hasPlinth?s.plinthHeightMm/10:0,
    countertopCm:0,liveUnitLayout:false,workshopAssembly:unit,smartGenerated:false};
  if(previous){
    if(!allowedBox(next,wall,previous,box))return {issue:'مجموعه با بدنه، بازشو، تجهیزات یا سقف تداخل دارد.'};
    wall.boxes=wall.boxes.map(b=>b.id===previous.id?box:b);
  }else {
    const candidates=[0,...wall.boxes.map(b=>b.offsetX+b.width),...(wall.openings??[]).map(o=>o.offsetX+o.width)].sort((a,b)=>a-b);
    const start=candidates.find(startCm=>{
      const fit=resolveCabinetPlacement(next,[{wallId:wall.id,startCm,widthCm:width}],kind);
      return fit.segments.some(span=>Math.abs(span.startCm-startCm)<.05&&Math.abs(span.widthCm-width)<.05)&&
        allowedBox(next,wall,template,{...box,offsetX:startCm});
    });
    if(start===undefined)return {issue:'روی دیوار فعال فضای آزاد کافی برای این مجموعه وجود ندارد.'};
    box.offsetX=start;
    box.name=unit.nameFa;
    wall.boxes.push(box);
  }
  unit.id=prefix+box.id;
  next.activeBoxId=box.id;
  next.activeWallId=wall.id;
  next.selectedDoorId=null;
  next.selectedUnit=null;
  return {next};
}
