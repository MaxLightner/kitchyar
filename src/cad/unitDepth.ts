import { getCornerBlockedZonesForWall } from './cornerLogic';
import { uid } from './doorRules';
import { resolveCabinetUnits, isVoidUnit } from './liveUnitLayout';
import { applianceSupport } from './sinkGeometry';
import type { ProjectState, CabinetBox, Wall } from './types';

export function pickUnitAt(box:CabinetBox,wall:Wall,relativeX:number){
  const units=box.units?.length?box.units:resolveCabinetUnits(box,wall);
  if(box.type==='fridge'||box.cornerAssemblyOwnerId)return null;
  const u=units.find(u=>!isVoidUnit(u)&&relativeX>=u.startCm-.05&&relativeX<=u.endCm+.05);
  return u?{boxId:box.id,startCm:u.startCm,endCm:u.endCm}:null;
}

export function changeSelectedUnitDepth(project:ProjectState,depth:number):boolean{
  const sel=project.selectedUnit,wall=project.walls.find(w=>w.id===project.activeWallId);
  const box=wall?.boxes.find(b=>b.id===sel?.boxId);
  if(!sel||!box||!wall||!Number.isFinite(depth)||depth<25||depth>100||box.type==='fridge'||box.cornerAssembly||box.cornerAssemblyOwnerId||box.linkedToBoxId||box.wardrobeCorner)return false;
  const units=resolveCabinetUnits(box,wall,getCornerBlockedZonesForWall(wall,project.walls,project.cornerOwners));
  const u=units.find(u=>Math.abs(u.startCm-sel.startCm)<.1&&Math.abs(u.endCm-sel.endCm)<.1);
  if(!u||isVoidUnit(u)||u.corner||u.applianceIds.length)return false;
  if(Math.abs(depth-box.depth)<.05)return true;
  if(u.startCm<.05&&u.endCm>box.width-.05){box.depth=depth;return true;}
  // Stepped/wardrobe and corner assemblies need their own linked cutter.
  if(box.steppedGroupId||box.wardrobePlan||box.manualCornerSide||box.constructionMode==='shared'||units.some(u=>u.corner||isVoidUnit(u)))return false;
  const spans=[{start:0,end:u.startCm},{start:u.startCm,end:u.endCm},{start:u.endCm,end:box.width}].filter(s=>s.end-s.start>.05);
  const owns=(s:{start:number;end:number},a:number,b:number)=>a>=s.start-.05&&b<=s.end+.05;
  const apps=wall.appliances.filter(a=>a.boxId===box.id);
  if(apps.some(a=>{const s=applianceSupport(a,wall);return !spans.some(p=>owns(p,s.start-box.offsetX,s.end-box.offsetX));}))return false;
  if(box.doors.some(d=>!spans.some(s=>owns(s,d.startCm,d.startCm+d.widthCm)))||box.shelves.some(sh=>!spans.some(s=>owns(s,sh.startCm,sh.endCm))))return false;
  const pieces=spans.map(s=>{
    const chosen=Math.abs(s.start-u.startCm)<.05&&Math.abs(s.end-u.endCm)<.05;
    const b=structuredClone(box);b.id=uid('box');b.offsetX+=s.start;b.width=+(s.end-s.start).toFixed(2);b.depth=chosen?depth:box.depth;
    b.doors=b.doors.filter(d=>owns(s,d.startCm,d.startCm+d.widthCm)).map(d=>({...d,startCm:d.startCm-s.start,unitId:undefined}));
    b.handles=b.handles.filter(h=>b.doors.some(d=>d.id===h.doorId));
    b.shelves=b.shelves.filter(sh=>owns(s,sh.startCm,sh.endCm)).map(sh=>({...sh,startCm:sh.startCm-s.start,endCm:sh.endCm-s.start,unitId:undefined}));
    b.wardrobeRods=b.wardrobeRods?.filter(r=>owns(s,r.startCm,r.endCm)).map(r=>({...r,startCm:r.startCm-s.start,endCm:r.endCm-s.start,unitId:undefined}));
    b.unitDividers=b.unitDividers.filter(x=>x>s.start+.05&&x<s.end-.05).map(x=>x-s.start);
    b.frames=b.frames?.filter(f=>f.side==='left'?s.start<.05:f.side==='right'?s.end>=box.width-.05:f.side==='seam'?f.seamCm!==undefined&&f.seamCm>s.start+.05&&f.seamCm<s.end-.05:true).map(f=>({...f,id:uid('fr'),seamCm:f.seamCm===undefined?undefined:f.seamCm-s.start}));
    b.units=undefined;b.liveUnitLayout=true;
    for(const a of apps){const sp=applianceSupport(a,wall);if(owns(s,sp.start-box.offsetX,sp.end-box.offsetX))a.boxId=b.id;}
    if(chosen){project.activeBoxId=b.id;project.selectedUnit={boxId:b.id,startCm:0,endCm:b.width};}
    return b;
  });
  wall.boxes.splice(wall.boxes.indexOf(box),1,...pieces);
  return true;
}
