import type {ProjectState,FrameSide,CabinetFinishId} from './types';
import type {KitchenStylePreset} from './stylePresets';
import {getBoxSideExposure,placeFrameOnBox} from './doorRules';
import {getCornerBlockedZonesForWall} from './cornerLogic';
import {boxInKitchenRegion,type KitchenRegion} from './kitchenRegion';
// External surrounds, not CNC door profiles. Only references with a visible frame.
const recipes:Record<string,{tiers:('wall'|'wall-deep'|'tall'|'base')[];width:number}> = {
 CM16:{tiers:['wall'],width:5},Fara:{tiers:['wall-deep'],width:3},CM20:{tiers:['wall-deep'],width:3},
 CM24:{tiers:['wall-deep'],width:3},CM25:{tiers:['wall-deep'],width:3},ArioFlat:{tiers:['wall-deep'],width:3},
 Dgraygloss:{tiers:['wall','wall-deep','tall'],width:5},Dgreywood:{tiers:['wall-deep','tall'],width:5},
 SSstep:{tiers:['wall-deep'],width:5},Arch1:{tiers:['tall'],width:3},
};
export function applySmartFrames(project:ProjectState,preset?:KitchenStylePreset,region?:KitchenRegion){
 const recipe=preset?.referenceId&&recipes[preset.referenceId];if(!recipe)return 0;
 let n=0;
 for(const w of project.walls){
  if(w.cabinetAxis)continue;
  const zones=getCornerBlockedZonesForWall(w,project.walls,project.cornerOwners);
  for(const b of w.boxes){
   if(!b.smartGenerated||!boxInKitchenRegion(w,b,region)||b.decor||b.cornerAssembly||b.cornerAssemblyOwnerId||b.linkedToBoxId||!recipe.tiers.includes(b.type as any))continue;
   if(w.appliances.some(a=>a.boxId===b.id)||b.units?.some(u=>u.applianceIds.length||u.kind==='hood'||u.kind==='machine'))continue;
   const exp=getBoxSideExposure(b,w,project.walls,project.cornerOwners,zones);
   const sides:FrameSide[]=['top'];if(exp.leftExposed)sides.push('left');if(exp.rightExposed)sides.push('right');if(!b.plinth)sides.push('bottom');
   for(const side of sides){
    if(b.frames?.some(f=>f.side===side))continue;
    // Respect minimum leaf width after the surround consumes the outside margin.
    if((side==='left'||side==='right')&&b.doors.some(d=>d.widthCm*(b.width-recipe.width*2)/b.width<39.9))continue;
    const r=placeFrameOnBox(b,side,recipe.width,undefined,exp);if(r.ok&&r.frame){r.frame.finish=(['CM16','Fara','CM20','CM24','CM25','ArioFlat','Dgraygloss','Dgreywood'].includes(preset!.referenceId!)?'natural-oak':preset!.cabinetFinish) as CabinetFinishId;n++;}
   }
  }
 }
 return n;
}
