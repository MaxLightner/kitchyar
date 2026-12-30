import {boxInKitchenRegion,regionWallSpan,type KitchenRegion} from './kitchenRegion';
import {referenceDetails,type SmartPins,type SmartDetails} from './smartDetailPlanning';
import { APPLIANCE_CONFIGS, DEFAULT_PROJECT_SETTINGS, FRIDGE_FRAME_CM, FRIDGE_TOP_GAP_CM, FRIDGE_MODELS, SINK_MODELS } from './constants';
import { cooktopForWidth, COOKTOP_WIDTH_CM } from './cooktopDimensions';
import { resolveCabinetPlacement } from './cabinetPlacement';
import { detectCornerJunctions, getCornerBlockedZonesForWall, getWallVectors } from './cornerLogic';
import { createEmptyBox, createSteppedUpperBoxes, getBoxEquipmentFrontSpan, getWallTopAlignmentCm, placeApplianceWithCabinetRules, placeFridgeOnWall } from './doorRules';
import { getWallColumnSpans } from './openingRules';
import { applianceSupport, isLaundryMachine, overlapsSinkDeck, sinkMachineConflict } from './sinkGeometry';
import type { KitchenStylePreset } from './stylePresets';
import type { ApplianceKind, BoxKind, CabinetBox, CooktopModel, FridgeModel, ProjectSettings, ProjectState, SinkModel, Wall } from './types';

export type SmartEquipment = 'fridge' | ApplianceKind;
export interface SmartShellOptions {
  equipment?: readonly SmartEquipment[];
  compactFallback?: boolean;
  regenerate?: boolean;
  fridgeModel?: FridgeModel;
  fridgeHasFrame?: boolean;
  gasWidth?: number;
  cooktopModel?: CooktopModel;
  requireSinkModel?: boolean;
  sinkModel?: SinkModel;
  stepped?: boolean;
  stylePreset?: KitchenStylePreset;
  upperToCeiling?: boolean;
  upperHeightCm?: number;
  pins?:SmartPins;
  details?:SmartDetails;
}
type Span = { start:number; end:number };
const round=(x:number)=>+x.toFixed(2);
const workPoint=(wall:Wall,center:number,depth=32)=>{const v=getWallVectors(wall);return {x:wall.x1Cm+v.tx*center+v.nx*depth,y:wall.y1Cm+v.ty*center+v.ny*depth};};
function workDistance(project:ProjectState,wall:Wall,center:number,target:'sink'|'gas'|'fridge'){
 const point=workPoint(wall,center),pts=project.walls.flatMap(w=>target==='fridge'?w.boxes.filter(b=>b.type==='fridge').map(b=>workPoint(w,b.offsetX+b.width/2,b.depth/2)):w.appliances.filter(a=>a.kind===target).map(a=>workPoint(w,a.offsetX+a.width/2)));
 return Math.min(Infinity,...pts.map(p=>Math.hypot(p.x-point.x,p.y-point.y)));
}
const triangleCost=(d:number)=>Number.isFinite(d)?Math.max(0,120-d)*.8+Math.max(0,d-280)*.22:0;
function subtract(spans:Span[], blocked:Span[]):Span[] {
  for(const b of blocked){
    spans=spans.flatMap(s=>b.end<=s.start+.01||b.start>=s.end-.01?[s]:
      [{start:s.start,end:Math.min(s.end,b.start)},{start:Math.max(s.start,b.end),end:s.end}].filter(q=>q.end-q.start>=.1));
  }
  return spans;
}
function wallFree(project:ProjectState,wall:Wall,bottom:number,top:number,region?:KitchenRegion):Span[] {
  const scope=regionWallSpan(wall,region,62);if(!scope)return [];
  const overlaps=(y:number,h:number)=>y<top-.05&&y+h>bottom+.05;
  const blocks:Span[]=[
    ...(wall.openings??[]).filter(o=>overlaps(o.elevY,o.height)).map(o=>({start:o.offsetX,end:o.offsetX+o.width})),
    ...getWallColumnSpans(wall,project.columns??[]).filter(o=>overlaps(o.elevY,o.height)).map(o=>({start:o.startCm,end:o.endCm})),
    ...wall.boxes.filter(b=>overlaps(b.elevY,b.height)).map(b=>({start:b.offsetX,end:b.offsetX+b.width}))
  ];
  return subtract([scope],blocks).filter(s=>s.end-s.start>=30);
}
/** Budget appliances against uninterrupted usable worktop, not room perimeter. */
export function recommendedSmartEquipment(project:ProjectState):SmartEquipment[]{
  const st=project.settings??DEFAULT_PROJECT_SETTINGS;
  const spans=project.walls.flatMap(w=>wallFree(project,w,0,st.baseHeightCm).map(s=>s.end-s.start)).filter(n=>n>=90);
  const longest=Math.max(0,...spans),total=spans.reduce((a,b)=>a+b,0);
  const out:SmartEquipment[]=['fridge','sink','gas'];
  if(longest>=360||total>=430)out.push('washing');
  if(total>=510&&longest>=260)out.push('dishwasher');
  if(total>=580&&longest>=300)out.push('builtin-oven');
  if(total>=680&&longest>=360)out.push('microwave');
  return out;
}
function addRun(project:ProjectState,wall:Wall,kind:BoxKind,span:Span,stepped=false,tallSettings?:ProjectSettings):CabinetBox[] {
  const r=resolveCabinetPlacement(tallSettings?{...project,settings:tallSettings}:project,[{wallId:wall.id,startCm:span.start,widthCm:span.end-span.start}],kind);
  project.cornerOwners=r.owners;
  const result:CabinetBox[]=[];
  for(const sp of r.segments){
    if(sp.widthCm<30)continue;
    const boxes=stepped?createSteppedUpperBoxes(sp.startCm,sp.widthCm,tallSettings??project.settings,tallSettings?.wallCabHeightCm):
      [createEmptyBox(kind,sp.startCm,sp.widthCm,{settings:tallSettings??project.settings})];
    if(kind==='tall')boxes[0].height=getWallTopAlignmentCm(wall,project.walls,tallSettings??project.settings);
    if(boxes.some(b=>b.elevY+b.height>wall.height+.05))continue;
    // Generated runs and manually drawn runs use the same physical corner and unit engine.
    for(const b of boxes){b.smartGenerated=true;b.liveUnitLayout=true;if(b.type==='base')b.plinthStockLimitCm=180;wall.boxes.push(b);result.push(b);}
  }
  return result;
}

function tryFridge(project:ProjectState,walls:Wall[],options:SmartShellOptions,variant:number,plannedSettings?:ProjectSettings):void{
  if(project.walls.some(w=>w.boxes.some(b=>b.type==='fridge')))return;
  // Model dimensions come from the existing appliance catalogue, not fixed rectangles.
  const model=options.fridgeModel??'fridge-sbs-homebar',cfg=FRIDGE_MODELS[model];
  if(!cfg)return;
  const frame=options.fridgeHasFrame??true,W=cfg.width+(frame?FRIDGE_FRAME_CM*2+2:0),H=cfg.height+FRIDGE_TOP_GAP_CM;
  const junctions=detectCornerJunctions(project.walls,project.cornerOwners);
  const pin=options.pins?.fridge;
  const candidates=walls.flatMap(w=>{
    if(w.height<H||pin&&pin.wallId!==w.id)return [];
    const top=getWallTopAlignmentCm(w,project.walls,plannedSettings??project.settings);
    return wallFree(project,w,0,top>=H+20?top:H,options.details?.region).flatMap(s=>{
      if(s.end-s.start<W+120)return [];
      const ends=[...new Set([...(pin?[Math.max(s.start,Math.min(s.end-W,pin.centerCm-W/2))]:[]),5*Math.ceil(s.start/5),5*Math.floor((s.end-W)/5)])];
      return ends.filter(x=>x>=s.start-.05&&x+W<=s.end+.05).map((x,i)=>{
        // A fridge next to an active perpendicular run would occupy the corner.
        const atCorner=junctions.some(j=>{
          const end=j.wallAId===w.id?j.wallAEnd:j.wallBId===w.id?j.wallBEnd:undefined;
          const other=j.wallAId===w.id?j.wallBId:j.wallAId;
          return !!end&&walls.some(o=>o.id===other)&&(end==='start'?x<64:x+W>w.length-64);
        });
        return {w,x,score:(atCorner?10000:0)+(pin?Math.abs(x+W/2-pin.centerCm):variant%2===i?0:10)-(s.end-s.start)*.01};
      });
    });
  }).filter(c=>c.score<9000).sort((a,b)=>a.score-b.score);
  // The explicit checklist may reserve a refrigerator at a run end.
  // Use the same carve command as manual placement, but never sacrifice an
  // existing appliance, tall column or authored corner assembly.
  if(options.equipment?.includes('fridge')&&!candidates.length){
    for(const w of walls.filter(w=>!pin||pin.wallId===w.id))for(const b of w.boxes.filter(b=>b.type==='base'&&boxInKitchenRegion(w,b,options.details?.region)&&!b.decor&&!b.cornerAssembly&&!b.cornerAssemblyOwnerId&&b.width>=W+120)){
      for(const x of ([...(pin?[Math.max(b.offsetX,Math.min(b.offsetX+b.width-W,pin.centerCm-W/2))]:[]),b.offsetX,b.offsetX+b.width-W]).filter(x=>x>=b.offsetX-.05&&x+W<=b.offsetX+b.width+.05)){
        if(junctions.some(j=>{
          const end=j.wallAId===w.id?j.wallAEnd:j.wallBId===w.id?j.wallBEnd:undefined;
          return end==='start'?x<64:end==='end'?x+W>w.length-64:false;
        }))continue;
        if(w.boxes.some(q=>(q.type==='tall'||q.type==='closet'||q.decor||q.cornerAssembly||q.cornerAssemblyOwnerId)&&x<q.offsetX+q.width&&x+W>q.offsetX))continue;
        candidates.push({w,x,score:100+(pin?Math.abs(x+W/2-pin.centerCm):0)});
      }
    }
  }
  for(const c of candidates){
    // Do not carve previously-entered user appliances or cabinets.
    if(c.w.appliances.some(a=>a.offsetX<c.x+W&&a.offsetX+a.width>c.x))continue;
    const before=new Set(c.w.boxes.map(b=>b.id));
    const trial:Wall=JSON.parse(JSON.stringify(c.w));
    const r=placeFridgeOnWall(trial,project.walls.map(w=>w.id===trial.id?trial:w),model,c.x,project.cornerOwners,frame,plannedSettings??project.settings);
    if(r.ok&&c.w.appliances.every(a=>trial.appliances.some(t=>t.id===a.id&&t.offsetX===a.offsetX))){
      for(const b of trial.boxes)if(!before.has(b.id)&&(b.type==='fridge'||b.linkedToBoxId===r.fridgeId))b.smartGenerated=true;
      Object.assign(c.w,trial);return;
    }
  }
}

function placeSmartAppliance(project:ProjectState,walls:Wall[],kind:ApplianceKind,options:SmartShellOptions,variant:number,allowTray=false):boolean{
  if(project.walls.some(w=>w.appliances.some(a=>a.kind===kind)))return false;
  const width=kind==='gas'?(options.cooktopModel?COOKTOP_WIDTH_CM[options.cooktopModel]:options.gasWidth??APPLIANCE_CONFIGS.gas.width):
    kind==='sink'?(SINK_MODELS[options.sinkModel??'steel-2']?.width??APPLIANCE_CONFIGS.sink.width):APPLIANCE_CONFIGS[kind].width;
  const candidates:Array<{wall:Wall;box:CabinetBox;x:number;score:number;cornerPenalty:number}>=[];
  const junctions=detectCornerJunctions(project.walls,project.cornerOwners);
  const cooking=kind==='sink'||kind==='gas';
  const pin=options.pins?.[kind];
  const cornerPenalty=(wall:Wall,x:number)=>{
    if(!cooking)return 0;
    const active=(end:'start'|'end')=>junctions.some(j=>{
      const own=j.wallAId===wall.id&&j.wallAEnd===end?j.wallBId:j.wallBId===wall.id&&j.wallBEnd===end?j.wallAId:null;
      return own!==null&&walls.some(w=>w.id===own);
    });
    const left=active('start')?Math.max(0,100-x):0;
    const right=active('end')?Math.max(0,100-(wall.length-x-width)):0;
    return left+right;
  };
  for(const wall of walls){
    if(pin&&pin.wallId!==wall.id)continue;
    const zones=getCornerBlockedZonesForWall(wall,project.walls,project.cornerOwners);
    for(const b of wall.boxes.filter(b=>b.type==='base'&&boxInKitchenRegion(wall,b,options.details?.region)&&!b.decor&&!b.cornerAssembly&&!b.cornerAssemblyOwnerId)){
      const u=getBoxEquipmentFrontSpan(b,zones);
      const spans=subtract([{start:b.offsetX+u.startCm,end:b.offsetX+u.endCm}], [...wall.boxes.filter(q=>q.type==='fridge'&&kind==='gas').map(q=>({start:q.offsetX-45,end:q.offsetX+q.width+45})),...wall.appliances.map(a=>{
        const clearance=(kind==='gas'&&a.kind==='sink'||kind==='sink'&&a.kind==='gas')?45:0;
        const machine=kind==='washing'||kind==='dishwasher';
        const span=machine&&a.kind==='sink'&&allowTray?applianceSupport(a,wall):{start:a.offsetX,end:a.offsetX+a.width};
        const bowlClearance=machine&&a.kind==='sink'?1:clearance;
        return {start:span.start-bowlClearance,end:span.end+bowlClearance};
      })]);
      for(const sp of spans){
        if(sp.end-sp.start<width-.1)continue;
        // Prefer a meaningful worktop to either side (no leftover sliver).
        const center=(sp.start+sp.end-width)/2;
        const positions=[...new Set([...(pin?[0,-15,15,-30,30,-60,60].map(d=>Math.max(sp.start,Math.min(sp.end-width,pin.centerCm-width/2+d))):[]),sp.start,sp.end-width,center,...[30,45,60,90].flatMap(k=>[sp.start+k,sp.end-width-k])])]
          .filter(x=>x>=sp.start-.05&&x+width<=sp.end+.05)
          .filter(x=>kind==='washing'||kind==='dishwasher'||[x-sp.start,sp.end-x-width].every(g=>g<.1||g>=30-.1));
        for(const x of positions){
          const window=kind==='sink'?(wall.openings??[]).find(o=>o.kind==='window'&&o.elevY>=b.height&&x+width/2>=o.offsetX&&x+width/2<=o.offsetX+o.width):undefined;
          const sink=(kind==='dishwasher'||kind==='washing')?wall.appliances.find(a=>a.kind==='sink'):undefined;
          const sinkSpan=sink?applianceSupport(sink,wall):undefined;
          const adjoining=sinkSpan?Math.min(Math.abs(x-sinkSpan.end),Math.abs(x+width-sinkSpan.start)):0;
          const machine=kind==='dishwasher'||kind==='washing';
          const sinkDistance=workDistance(project,wall,x+width/2,'sink');
          const otherSink=machine&&!sink&&Number.isFinite(sinkDistance)?70+Math.max(0,sinkDistance-80)*1.1:0;
          const fridge=wall.boxes.find(q=>q.type==='fridge');
          const fridgeGap=fridge?Math.max(0,x-fridge.offsetX-fridge.width,fridge.offsetX-x-width):180;
          const trianglePenalty=cooking?Math.max(0,90-fridgeGap)*.6+Math.max(0,fridgeGap-300)*.08+(walls.length>1?triangleCost(workDistance(project,wall,x+width/2,'fridge'))+triangleCost(workDistance(project,wall,x+width/2,kind==='gas'?'sink':'gas')):0):0;
          const edgeBias=variant%2===0?x-sp.start:sp.end-width-x;
          const otherWork=kind==='gas'&&wall.appliances.some(a=>a.kind==='sink')?20:0;
          const penalty=cornerPenalty(wall,x);
          const plinthWaste=(kind==='washing'||kind==='dishwasher')?([x-sp.start,sp.end-x-width].reduce((n,len)=>n+(len>.05?Math.ceil(len/180)*180-len:0),0))*.015:0;
          const workSides=cooking?Math.max(0,45-(x-sp.start))+Math.max(0,45-(sp.end-x-width)):0;
          candidates.push({wall,box:b,x:round(x),cornerPenalty:penalty,score:-(sp.end-sp.start)*.15+(window?-45:0)+adjoining*(machine?1.3:.25)+otherSink+trianglePenalty+edgeBias*.025+otherWork+workSides*1.8+penalty*30+plinthWaste+(pin?Math.abs(x+width/2-pin.centerCm)*.9:0)});
        }
      }
    }
  }
  candidates.sort((a,b)=>a.score-b.score);
  for(const c of candidates){
    const trial:Wall=JSON.parse(JSON.stringify(c.wall));
    const target=trial.boxes.find(b=>b.id===c.box.id)!;
    const r=placeApplianceWithCabinetRules(trial,project.walls.map(w=>w.id===trial.id?trial:w),kind,target,c.x,project.cornerOwners,project.settings?.defaultHoodKind??'chimney',
      {customWidth:width,sinkModel:kind==='sink'?options.sinkModel??'steel-2':undefined,avoidSinkTray:!allowTray});
    if(!r.ok||!r.appliance||r.replaced)continue;
    if(kind==='gas'&&(trial.boxes.some(q=>q.type==='fridge'&&r.appliance!.offsetX<q.offsetX+q.width+40&&r.appliance!.offsetX+r.appliance!.width>q.offsetX-40)||workDistance(project,trial,r.appliance.offsetX+r.appliance.width/2,'fridge')<85))continue;
    if(cooking&&trial.appliances.some(a=>a.kind===(kind==='gas'?'sink':'gas')&&r.appliance!.offsetX<a.offsetX+a.width+30&&r.appliance!.offsetX+r.appliance!.width>a.offsetX-30))continue;
    
    if(isLaundryMachine(r.appliance)&&trial.appliances.some(s=>s.kind==='sink'&&(sinkMachineConflict(r.appliance!,s,trial)||!allowTray&&overlapsSinkDeck(r.appliance!,s))))continue;
    const zones=getCornerBlockedZonesForWall(trial,project.walls.map(w=>w.id===trial.id?trial:w),project.cornerOwners);
    const u=getBoxEquipmentFrontSpan(target,zones),support=applianceSupport(r.appliance,trial);
    if(support.start>=target.offsetX+u.startCm-.05&&support.end<=target.offsetX+u.endCm+.05&&cornerPenalty(c.wall,r.appliance.offsetX)<=c.cornerPenalty+.1){r.appliance.smartGenerated=true;if(kind==='gas')r.appliance.cooktopModel=options.cooktopModel??cooktopForWidth(width);Object.assign(c.wall,trial);return true;}
  }
  return false;
}

function hasEquipment(project:ProjectState,kind:SmartEquipment):boolean {
  return kind==='fridge'?project.walls.some(w=>w.boxes.some(b=>b.type==='fridge')):project.walls.some(w=>w.appliances.some(a=>a.kind===kind));
}
function addRequestedAppliances(project:ProjectState,walls:Wall[],options:SmartShellOptions,variant:number) {
  for(const kind of ['sink','gas','dishwasher','washing'] as const){
    if(options.equipment&&!options.equipment.includes(kind))continue;
    if(hasEquipment(project,kind))continue;
    if(placeSmartAppliance(project,walls,kind,options,variant))continue;
    if(options.compactFallback===false)continue;
    // Only after exhausting normal positions on ALL available walls may
    // a laundry machine share the drain tray; the bowl stays protected.
    if((kind==='washing'||kind==='dishwasher')&&placeSmartAppliance(project,walls,kind,options,variant,true))continue;
    if(kind==='sink'&&!options.requireSinkModel&&options.sinkModel!=='steel-1')placeSmartAppliance(project,walls,kind,{...options,sinkModel:'steel-1'},variant);
    if(kind==='gas'&&!options.cooktopModel&&(options.gasWidth??90)>60){
      if(!placeSmartAppliance(project,walls,kind,{...options,gasWidth:60},variant))placeSmartAppliance(project,walls,kind,{...options,gasWidth:30},variant);
    }
  }
}
function addBuiltIns(project:ProjectState,walls:Wall[],options:SmartShellOptions) {
  for(const kind of ['builtin-oven','microwave'] as const){
    if(!options.equipment?.includes(kind)||hasEquipment(project,kind))continue;
    const pin=options.pins?.[kind];
    const candidates=walls.filter(w=>!pin||pin.wallId===w.id).flatMap(w=>w.boxes.filter(b=>boxInKitchenRegion(w,b,options.details?.region)&&!b.decor&&!b.cornerAssembly&&!b.cornerAssemblyOwnerId&&
      (b.type==='tall'||kind==='builtin-oven'&&b.type==='base'||kind==='microwave'&&(b.type==='wall'||b.type==='wall-deep'))).flatMap(b=>{
      const gas=w.appliances.find(a=>a.kind==='gas'&&a.offsetX>=b.offsetX&&a.offsetX+a.width<=b.offsetX+b.width);
      const width=APPLIANCE_CONFIGS[kind].width;
      return [{w,b,x:kind==='builtin-oven'&&b.type==='base'&&gas?gas.offsetX+(gas.width-width)/2:pin?Math.max(b.offsetX,Math.min(b.offsetX+b.width-width,pin.centerCm-width/2)):b.offsetX,
        score:(gas&&kind==='builtin-oven'?0:b.type==='tall'?20:80)+(kind==='builtin-oven'?Math.min(250,workDistance(project,w,b.offsetX+b.width/2,'gas'))*.4:0)+(kind==='builtin-oven'&&w.appliances.some(a=>a.kind==='sink'&&Math.abs(a.offsetX+a.width/2-b.offsetX-b.width/2)<100)?120:0)+(pin?Math.abs(b.offsetX+b.width/2-pin.centerCm)*.9:0)}];
    })).sort((a,b)=>a.score-b.score);
    for(const c of candidates){
      if(c.b.type==='base'&&!c.w.appliances.some(a=>a.kind==='gas'&&a.offsetX<=c.x+.1&&a.offsetX+a.width>=c.x+APPLIANCE_CONFIGS[kind].width-.1))continue;
      const trial:Wall=JSON.parse(JSON.stringify(c.w));
      const r=placeApplianceWithCabinetRules(trial,project.walls.map(w=>w.id===trial.id?trial:w),kind,trial.boxes.find(b=>b.id===c.b.id)!,c.x,project.cornerOwners,project.settings?.defaultHoodKind??'chimney');
      if(r.ok&&r.appliance&&!r.replaced&&trial.appliances.length===c.w.appliances.length+1){r.appliance.smartGenerated=true;Object.assign(c.w,trial);break;}
    }
  }
}
export function missingSmartEquipment(project:ProjectState,options:SmartShellOptions):SmartEquipment[]{
  return (options.equipment??[]).filter(kind=>!hasEquipment(project,kind));
}
/** Wall-only first draft. Deliberately preserves existing manual cabinetry.
 * "Another design" replaces only auto-generated kitchens, never manual boxes.
 * The entire result is committed once by the editor, with undo available. */
export function generateKitchenShell(project:ProjectState,options:SmartShellOptions={}):{boxesAdded:number;appliancesAdded:number}{
 if(options.details?.region&&options.pins){
   options={...options,pins:Object.fromEntries(Object.entries(options.pins).filter(([,pin])=>{
    const w=project.walls.find(w=>w.id===pin.wallId),span=w&&regionWallSpan(w,options.details!.region,62);return span&&pin.centerCm>=span.start&&pin.centerCm<=span.end;
   }))};
 }

  const hasManual=project.walls.some(w=>w.boxes.some(b=>boxInKitchenRegion(w,b,options.details?.region)&&b.type!=='fridge'&&!b.smartGenerated&&!b.linkedToBoxId));
  const existing=project.walls.some(w=>w.boxes.some(b=>boxInKitchenRegion(w,b,options.details?.region)&&b.type!=='fridge'&&(!b.linkedToBoxId||b.smartGenerated)));
  if(hasManual||(!options.regenerate&&existing)){
    // Old callers request fronts only. The editor's explicit checklist enables
    // completion of existing runs, retaining placed equipment and cabinetry.
    if(!options.equipment)return {boxesAdded:0,appliancesAdded:0};
    const beforeBoxes=project.walls.flatMap(w=>w.boxes).length;
    const beforeApps=project.walls.flatMap(w=>w.appliances).length;
    if(options.equipment.includes('fridge'))tryFridge(project,project.walls.filter(w=>!w.island),options,0);
    addRequestedAppliances(project,project.walls.filter(w=>!w.island),options,0);
    addBuiltIns(project,project.walls.filter(w=>!w.island),options);
    return {boxesAdded:Math.max(0,project.walls.flatMap(w=>w.boxes).length-beforeBoxes),appliancesAdded:Math.max(0,project.walls.flatMap(w=>w.appliances).length-beforeApps)};
  }
  if(options.regenerate){
    if(!project.walls.some(w=>w.boxes.some(b=>b.smartGenerated)))return {boxesAdded:0,appliancesAdded:0};
    for(const w of project.walls){
      // A hand-placed appliance within a generated run protects that run.
      const protectedIds=new Set(w.appliances.filter(a=>!a.smartGenerated).map(a=>a.boxId));
      w.boxes=w.boxes.filter(b=>!b.smartGenerated||protectedIds.has(b.id));
      w.appliances=w.appliances.filter(a=>!a.smartGenerated);
    }
  }
  const variant=options.regenerate?(project.smartLayoutVariant??0)+1:0;
  project.smartLayoutVariant=variant;
  const st=project.settings??DEFAULT_PROJECT_SETTINGS;
  const stepped=options.stepped??(options.stylePreset?!!options.stylePreset.twoTierWallCabinets:variant%3===1);
  // Style changes the shell itself: integrated layouts reserve more tall
  // storage; classic/Shaker and practical linear layouts leave worktop.
  const language=options.stylePreset?.smartLayout??'balanced';
  let tallSettings:ProjectSettings={...st,wallCabHeightCm:options.upperHeightCm??(stepped?Math.max(100,st.wallCabHeightCm):language==='integrated'?Math.max(90,st.wallCabHeightCm):st.wallCabHeightCm)};
  const plannedTop=(w:Wall)=>getWallTopAlignmentCm(w,project.walls,tallSettings);
  const ranked=project.walls.filter(w=>!w.cabinetAxis).map(w=>({w,space:wallFree(project,w,0,st.baseHeightCm,options.details?.region).reduce((s,i)=>s+i.end-i.start,0)}))
    .filter(r=>r.space>=60).sort((a,b)=>b.space-a.space);
  // Keep a connected 1–3 wall layout; leave the entry side free rather than fill every wall.
  const preferred=options.details?.mode==='peninsula'&&options.details.peninsula?ranked.find(r=>r.w.id===options.details!.peninsula!.wallId)?.w:undefined;
  const primary=preferred??ranked[variant%2===1&&ranked.length>1?1:0]?.w;
  if(!primary)return {boxesAdded:0,appliancesAdded:0};
  const junctions=detectCornerJunctions(project.walls,project.cornerOwners);
  const selected=[primary];
  const limit=variant%3===2?3:2;
  while(selected.length<limit){
    const neighbor=ranked.find(({w,space})=>space>=120&&!selected.includes(w)&&selected.some(a=>junctions.some(j=>(j.wallAId===a.id&&j.wallBId===w.id)||(j.wallBId===a.id&&j.wallAId===w.id))));
    if(!neighbor)break;selected.push(neighbor.w);
  }
  for(const pin of Object.values(options.pins??{})){const w=ranked.find(r=>r.w.id===pin.wallId)?.w;if(w&&!selected.includes(w))selected.push(w);}
  // Reserve the return along the wall at the requested end BEFORE allocating
  // base/tall storage. Upper units may remain; explicit equipment pins retain priority.
  const penReserved=new Map<string,Span>();
  if(options.details?.mode==='peninsula'||options.details?.mode==='reference'&&referenceDetails(options.stylePreset).mode==='peninsula'){
    const end=options.details.peninsula?.side==='left'?'start':'end';
    const length=(options.details.peninsula?.length??120)+66;
    for(const j of junctions){
      const a=j.wallAId===primary.id&&j.wallAEnd===end,b=j.wallBId===primary.id&&j.wallBEnd===end;
      if(!a&&!b)continue;
      const id=a?j.wallBId:j.wallAId,other=project.walls.find(w=>w.id===id),otherEnd=a?j.wallBEnd:j.wallAEnd;
      if(!other)continue;
      const span=otherEnd==='start'?{start:0,end:Math.min(other.length,length)}:{start:Math.max(0,other.length-length),end:other.length};
      if(Object.values(options.pins??{}).some(pin=>pin.wallId===id&&pin.centerCm+45>span.start&&pin.centerCm-45<span.end))continue;
      penReserved.set(id,span);
    }
  }
  const usableFree=(w:Wall,bottom:number,top:number)=>subtract(wallFree(project,w,bottom,top,options.details?.region),bottom<st.baseHeightCm&&penReserved.has(w.id)?[penReserved.get(w.id)!]:[]).filter(q=>q.end-q.start>=30);
  if(options.upperToCeiling){
    const commonTop=Math.min(...selected.map(w=>w.height));
    if(commonTop>st.wallCabElevCm+45)tallSettings={...tallSettings,wallCabHeightCm:commonTop-st.wallCabElevCm};
  }
  const beforeBoxes=project.walls.flatMap(w=>w.boxes).length;
  const beforeApps=project.walls.flatMap(w=>w.appliances).length;
  if(!options.equipment||options.equipment.includes('fridge'))tryFridge(project,selected.filter(w=>!penReserved.has(w.id)||options.pins?.fridge?.wallId===w.id),options,variant,tallSettings);
  // Tall storage is optional; reserve worktop first. Built-ins get a single
  // tall column if the room has enough remaining linear length.
  const requested=options.equipment??['fridge','sink','gas','dishwasher','washing'];
  const reserve=requested.reduce((sum,k)=>sum+(k==='sink'?(SINK_MODELS[options.sinkModel??'steel-2']?.width??90):k==='gas'?(options.cooktopModel?COOKTOP_WIDTH_CM[options.cooktopModel]:options.gasWidth??90):k==='washing'||k==='dishwasher'?60:0),120);
  const available=selected.reduce((sum,w)=>sum+usableFree(w,0,plannedTop(w)).reduce((n,s)=>n+s.end-s.start,0),0);
  const tallCap=language==='integrated'?240:language==='compact'?60:180;
  if(options.equipment&&available>=reserve+60&&(requested.includes('builtin-oven')||requested.includes('microwave')||available>=(language==='integrated'?300:language==='compact'?600:420))){
    const choices=selected.flatMap(w=>usableFree(w,0,plannedTop(w)).filter(s=>s.end-s.start>=120).map(s=>({w,s}))).sort((a,b)=>(b.s.end-b.s.start)-(a.s.end-a.s.start));
    const j=detectCornerJunctions(project.walls,project.cornerOwners);
    for(const {w,s} of choices){
      const endBlocked=(end:'start'|'end')=>j.some(x=>(x.wallAId===w.id&&x.wallAEnd===end)||(x.wallBId===w.id&&x.wallBEnd===end));
      // Allocate 60/120/180cm only if at least one practical worktop run remains.
      const maxTall=Math.min(tallCap,Math.floor((available-reserve)/60)*60,Math.floor((s.end-s.start-120)/60)*60);
      for(let width=maxTall;width>=60;width-=60){
        const fromLeft=s.start>65||!endBlocked('start');
        const fromRight=s.end<w.length-65||!endBlocked('end');
        if(!fromLeft&&!fromRight)continue;
        const start=fromLeft?s.start:s.end-width;
        if(Object.entries(options.pins??{}).some(([k,p])=>p.wallId===w.id&&k!=='fridge'&&k!=='builtin-oven'&&k!=='microwave'&&p.centerCm+60>start&&p.centerCm-60<start+width))continue;
        if(addRun(project,w,'tall',{start,end:start+width},false,tallSettings).length){break;}
      }
      if(w.boxes.some(b=>b.type==='tall'&&b.smartGenerated))break;
    }
  }
  for(const w of selected){
    if(w.height<st.baseHeightCm)continue;
    for(const sp of usableFree(w,0,st.baseHeightCm))addRun(project,w,'base',sp);
  }
  addRequestedAppliances(project,selected,options,variant);
  for(const w of selected){
    const top=st.wallCabElevCm+tallSettings.wallCabHeightCm;
    if(top>w.height+.05)continue;
    // The same upper run owns the dedicated hood bay; do not remove its span.
    const spans=wallFree(project,w,st.wallCabElevCm,top,options.details?.region);
    for(const sp of spans)addRun(project,w,stepped?'wall-deep':'wall',sp,stepped,tallSettings);
  }
  addBuiltIns(project,selected,options);
  return {boxesAdded:Math.max(0,project.walls.flatMap(w=>w.boxes).length-beforeBoxes),
    appliancesAdded:Math.max(0,project.walls.flatMap(w=>w.appliances).length-beforeApps)};
}
