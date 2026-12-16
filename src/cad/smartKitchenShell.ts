import { APPLIANCE_CONFIGS, BOX_PRESETS, DEFAULT_PROJECT_SETTINGS, FRIDGE_FRAME_CM, FRIDGE_MODELS, SINK_MODELS } from './constants';
import { resolveCabinetPlacement } from './cabinetPlacement';
import { detectCornerJunctions, getCornerBlockedZonesForWall } from './cornerLogic';
import { createEmptyBox, createSteppedUpperBoxes, getBoxUsableFrontSpan, placeApplianceWithCabinetRules, placeFridgeOnWall } from './doorRules';
import { getWallColumnSpans } from './openingRules';
import type { ApplianceKind, BoxKind, CabinetBox, FridgeModel, ProjectState, SinkModel, Wall } from './types';

export interface SmartShellOptions {
  regenerate?: boolean;
  fridgeModel?: FridgeModel;
  fridgeHasFrame?: boolean;
  gasWidth?: number;
  sinkModel?: SinkModel;
  stepped?: boolean;
}
type Span = { start:number; end:number };
const round=(x:number)=>+x.toFixed(2);
function subtract(spans:Span[], blocked:Span[]):Span[] {
  for(const b of blocked){
    spans=spans.flatMap(s=>b.end<=s.start+.01||b.start>=s.end-.01?[s]:
      [{start:s.start,end:Math.min(s.end,b.start)},{start:Math.max(s.start,b.end),end:s.end}].filter(q=>q.end-q.start>=.1));
  }
  return spans;
}
function wallFree(project:ProjectState,wall:Wall,bottom:number,top:number):Span[] {
  const overlaps=(y:number,h:number)=>y<top-.05&&y+h>bottom+.05;
  const blocks:Span[]=[
    ...(wall.openings??[]).filter(o=>overlaps(o.elevY,o.height)).map(o=>({start:o.offsetX,end:o.offsetX+o.width})),
    ...getWallColumnSpans(wall,project.columns??[]).filter(o=>overlaps(o.elevY,o.height)).map(o=>({start:o.startCm,end:o.endCm})),
    ...wall.boxes.filter(b=>overlaps(b.elevY,b.height)).map(b=>({start:b.offsetX,end:b.offsetX+b.width}))
  ];
  return subtract([{start:0,end:wall.length}],blocks).filter(s=>s.end-s.start>=30);
}
function addRun(project:ProjectState,wall:Wall,kind:BoxKind,span:Span,stepped=false):CabinetBox[] {
  const r=resolveCabinetPlacement(project,[{wallId:wall.id,startCm:span.start,widthCm:span.end-span.start}],kind);
  project.cornerOwners=r.owners;
  const result:CabinetBox[]=[];
  for(const sp of r.segments){
    if(sp.widthCm<30)continue;
    const boxes=stepped?createSteppedUpperBoxes(sp.startCm,sp.widthCm,project.settings):
      [createEmptyBox(kind,sp.startCm,sp.widthCm,{settings:project.settings})];
    if(boxes.some(b=>b.elevY+b.height>wall.height+.05))continue;
    for(const b of boxes){b.smartGenerated=true;wall.boxes.push(b);result.push(b);}
  }
  return result;
}

function tryFridge(project:ProjectState,walls:Wall[],options:SmartShellOptions,variant:number):void{
  if(project.walls.some(w=>w.boxes.some(b=>b.type==='fridge')))return;
  // Model dimensions come from the existing appliance catalogue, not fixed rectangles.
  const model=options.fridgeModel??'fridge-sbs-homebar',cfg=FRIDGE_MODELS[model];
  if(!cfg)return;
  const frame=options.fridgeHasFrame??true,W=cfg.width+(frame?FRIDGE_FRAME_CM*2+2:0),H=cfg.height+(frame?FRIDGE_FRAME_CM:0);
  const junctions=detectCornerJunctions(project.walls,project.cornerOwners);
  const candidates=walls.flatMap(w=>{
    if(w.height<H+30)return [];
    return wallFree(project,w,0,H+30).flatMap(s=>{
      if(s.end-s.start<W+120)return [];
      const ends=[5*Math.ceil(s.start/5),5*Math.floor((s.end-W)/5)];
      return ends.map((x,i)=>{
        // A fridge next to an active perpendicular run would occupy the corner.
        const atCorner=junctions.some(j=>{
          const end=j.wallAId===w.id?j.wallAEnd:j.wallBId===w.id?j.wallBEnd:undefined;
          const other=j.wallAId===w.id?j.wallBId:j.wallAId;
          return !!end&&walls.some(o=>o.id===other)&&(end==='start'?x<64:x+W>w.length-64);
        });
        return {w,x,score:(atCorner?10000:0)+(variant%2===i?0:10)-(s.end-s.start)*.01};
      });
    });
  }).filter(c=>c.score<9000).sort((a,b)=>a.score-b.score);
  for(const c of candidates){
    // Do not carve previously-entered user appliances or cabinets.
    if(c.w.appliances.some(a=>a.offsetX<c.x+W&&a.offsetX+a.width>c.x))continue;
    const before=new Set(c.w.boxes.map(b=>b.id));
    const r=placeFridgeOnWall(c.w,project.walls,model,c.x,project.cornerOwners,frame,project.settings);
    if(r.ok){for(const b of c.w.boxes)if(!before.has(b.id))b.smartGenerated=true;return;}
  }
}

function placeSmartAppliance(project:ProjectState,walls:Wall[],kind:ApplianceKind,options:SmartShellOptions,variant:number):boolean{
  if(project.walls.some(w=>w.appliances.some(a=>a.kind===kind)))return false;
  const width=kind==='gas'?(options.gasWidth??APPLIANCE_CONFIGS.gas.width):
    kind==='sink'?(SINK_MODELS[options.sinkModel??'steel-2']?.width??APPLIANCE_CONFIGS.sink.width):APPLIANCE_CONFIGS[kind].width;
  const candidates:Array<{wall:Wall;box:CabinetBox;x:number;score:number}>=[];
  for(const wall of walls){
    const zones=getCornerBlockedZonesForWall(wall,project.walls,project.cornerOwners);
    for(const b of wall.boxes.filter(b=>b.type==='base'&&b.smartGenerated)){
      const u=getBoxUsableFrontSpan(b,zones);
      const spans=subtract([{start:b.offsetX+u.startCm,end:b.offsetX+u.endCm}],wall.appliances.map(a=>{
        const clearance=(kind==='gas'&&a.kind==='sink'||kind==='sink'&&a.kind==='gas')?30:0;
        return {start:a.offsetX-clearance,end:a.offsetX+a.width+clearance};
      }));
      for(const sp of spans){
        if(sp.end-sp.start<width-.1)continue;
        // Prefer a meaningful worktop to either side (no leftover sliver).
        const center=(sp.start+sp.end-width)/2;
        const positions=[sp.start,sp.end-width,center,...[30,45,60,90].flatMap(k=>[sp.start+k,sp.end-width-k])]
          .filter(x=>x>=sp.start-.05&&x+width<=sp.end+.05)
          .filter(x=>[x-sp.start,sp.end-x-width].every(g=>g<.1||g>=30-.1));
        for(const x of positions){
          const window=kind==='sink'?(wall.openings??[]).find(o=>o.kind==='window'&&o.elevY>=b.height&&x+width/2>=o.offsetX&&x+width/2<=o.offsetX+o.width):undefined;
          const sink=kind==='dishwasher'?wall.appliances.find(a=>a.kind==='sink'):undefined;
          const adjoining=sink?Math.min(Math.abs(x-sink.offsetX-sink.width),Math.abs(x+width-sink.offsetX)):0;
          const edgeBias=variant%2===0?x-sp.start:sp.end-width-x;
          const otherWork=kind==='gas'&&wall.appliances.some(a=>a.kind==='sink')?20:0;
          candidates.push({wall,box:b,x:round(x),score:-(sp.end-sp.start)*.1+(window?-100:0)+adjoining*.25+edgeBias*.025+otherWork});
        }
      }
    }
  }
  candidates.sort((a,b)=>a.score-b.score);
  for(const c of candidates){
    const r=placeApplianceWithCabinetRules(c.wall,project.walls,kind,c.box,c.x,project.cornerOwners,project.settings?.defaultHoodKind??'chimney',
      {customWidth:width,sinkModel:kind==='sink'?options.sinkModel??'steel-2':undefined});
    if(r.ok&&r.appliance){r.appliance.smartGenerated=true;return true;}
  }
  return false;
}

/** Wall-only first draft. Deliberately preserves existing manual cabinetry.
 * "Another design" replaces only auto-generated kitchens, never manual boxes.
 * The entire result is committed once by the editor, with undo available. */
export function generateKitchenShell(project:ProjectState,options:SmartShellOptions={}):{boxesAdded:number;appliancesAdded:number}{
  const hasManual=project.walls.some(w=>w.boxes.some(b=>b.type!=='fridge'&&!b.smartGenerated&&!b.linkedToBoxId));
  const existing=project.walls.some(w=>w.boxes.some(b=>b.type!=='fridge'&&(!b.linkedToBoxId||b.smartGenerated)));
  if(hasManual||(!options.regenerate&&existing))return {boxesAdded:0,appliancesAdded:0};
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
  const ranked=project.walls.map(w=>({w,space:wallFree(project,w,0,st.baseHeightCm).reduce((s,i)=>s+i.end-i.start,0)}))
    .filter(r=>r.space>=60).sort((a,b)=>b.space-a.space);
  // Keep a connected 1–3 wall layout; leave the entry side free rather than fill every wall.
  const primary=ranked[variant%2===1&&ranked.length>1?1:0]?.w;
  if(!primary)return {boxesAdded:0,appliancesAdded:0};
  const junctions=detectCornerJunctions(project.walls,project.cornerOwners);
  const selected=[primary];
  const limit=variant%3===2?3:2;
  while(selected.length<limit){
    const neighbor=ranked.find(({w,space})=>space>=120&&!selected.includes(w)&&selected.some(a=>junctions.some(j=>(j.wallAId===a.id&&j.wallBId===w.id)||(j.wallBId===a.id&&j.wallAId===w.id))));
    if(!neighbor)break;selected.push(neighbor.w);
  }
  const beforeBoxes=project.walls.flatMap(w=>w.boxes).length;
  const beforeApps=project.walls.flatMap(w=>w.appliances).length;
  tryFridge(project,selected,options,variant);
  for(const w of selected){
    if(w.height<st.baseHeightCm)continue;
    for(const sp of wallFree(project,w,0,st.baseHeightCm))addRun(project,w,'base',sp);
  }
  for(const kind of ['sink','gas','dishwasher','washing'] as const)placeSmartAppliance(project,selected,kind,options,variant);
  const stepped=options.stepped??variant%3===1;
  for(const w of selected){
    const top=st.wallCabElevCm+(stepped?100:st.wallCabHeightCm);
    if(top>w.height+.05)continue;
    const chimney=w.appliances.filter(a=>a.kind==='gas'&&(a.hoodKind??st.defaultHoodKind)!=='hidden')
      .map(a=>({start:a.offsetX,end:a.offsetX+a.width}));
    const spans=subtract(wallFree(project,w,st.wallCabElevCm,top),chimney).filter(s=>s.end-s.start>=30);
    for(const sp of spans)addRun(project,w,stepped?'wall-deep':'wall',sp,stepped);
  }
  return {boxesAdded:Math.max(0,project.walls.flatMap(w=>w.boxes).length-beforeBoxes),
    appliancesAdded:Math.max(0,project.walls.flatMap(w=>w.appliances).length-beforeApps)};
}
