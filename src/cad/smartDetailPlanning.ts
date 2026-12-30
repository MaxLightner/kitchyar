import {boxInKitchenRegion,regionContains,type KitchenRegion} from './kitchenRegion';
import type { ProjectState,CountertopFinishId,Wall } from './types';
import type { SmartEquipment } from './smartKitchenShell';
import type { KitchenStylePreset } from './stylePresets';
import { STYLE_RESEARCH_REFERENCES } from './styleGalleryCatalog';
import { editUnitComposition } from './unitCompositionDesign';
import { createIsland,createPeninsula,editIsland,editIslandEdge,edgeOf,validateIsland,islandFootprint } from './islandLayout';
import { applyCornerDetail,applyDecorDetail } from './detailUnits';
import { getWallVectors,getCornerBlockedZonesForWall,detectCornerJunctions,analyzeCornerJunction } from './cornerLogic';
import { resolveCabinetUnits } from './liveUnitLayout';
import { deriveFloorPolygon } from './floorPolygon';
import {defaultDiningPlan,placeSmartDining,type SmartDiningPlan} from './smartDining';

export type SmartEquipmentPin={wallId:string;centerCm:number};
export type SmartPins=Partial<Record<SmartEquipment,SmartEquipmentPin>>;
export type SmartDetailMode='none'|'island'|'peninsula'|'reference';
export type SmartIslandPlan={x:number;y:number;length:number;vertical:boolean};
export type SmartPeninsulaPlan={wallId:string;side:'left'|'right';length:number};
export interface SmartDetails {mode:SmartDetailMode;island?:SmartIslandPlan;peninsula?:SmartPeninsulaPlan;decor:boolean;region?:KitchenRegion;cornerMode?:'auto'|'none'|'L'|'45'|'blind';diningEnabled?:boolean;dining?:SmartDiningPlan;countertop?:CountertopFinishId}
export function referenceDetails(p?:KitchenStylePreset){
 const ref=STYLE_RESEARCH_REFERENCES.find(r=>r.id===p?.referenceId),s=ref?.layoutAndDisplay??'';
 const mode:Exclude<SmartDetailMode,'reference'>=/اپن/.test(s)?'peninsula':/جزیره/.test(s)&&!/بدون|فاقد|بدون الزام/.test(s)?'island':'none';
 return {mode,decor:/شلف|قفسه|ویترین|نیش قهوه|نیش چوبی|نیش شیشه/.test(s),glass:/ویترین|نیش شیشه/.test(s),waterfall:/آبشاری/.test(s)||/آبشاری/.test(ref?.readiness??'')};
}
export function defaultIslandPlan(p:ProjectState,region?:KitchenRegion):SmartIslandPlan{
 if(region){return{x:region.x+region.width/2,y:region.y+region.height/2,length:Math.max(90,Math.min(180,Math.floor(Math.max(region.width,region.height)/3/10)*10)),vertical:region.height>region.width};}
 const xy=p.walls.filter(w=>!w.cabinetAxis).flatMap(w=>[{x:w.x1Cm,y:w.y1Cm},{x:w.x2Cm,y:w.y2Cm}]);
 const minX=Math.min(...xy.map(p=>p.x)),maxX=Math.max(...xy.map(p=>p.x)),minY=Math.min(...xy.map(p=>p.y)),maxY=Math.max(...xy.map(p=>p.y));
 return{x:(minX+maxX)/2,y:(minY+maxY)/2,length:Math.max(90,Math.min(180,Math.floor(Math.max(maxX-minX,maxY-minY)/3/10)*10)),vertical:maxY-minY>maxX-minX};
}
export function islandAxis(p:SmartIslandPlan){return p.vertical?[{x:p.x,y:p.y-p.length/2},{x:p.x,y:p.y+p.length/2}] as const:[{x:p.x-p.length/2,y:p.y},{x:p.x+p.length/2,y:p.y}] as const;}
export function planSmartDetails(project:ProjectState,options:SmartDetails|undefined,preset:KitchenStylePreset|undefined){
 let next=project;const warnings:string[]=[];let added=0;
 if(!options)return {next,added,warnings};
 const recipe=referenceDetails(preset),mode=options.mode==='reference'?recipe.mode:options.mode;
 // Explicit corner assemblies, never a blind replacement of manual cabinets.
 // Two freshly generated near-corner runs must exist, and the same physical
 // replacement engine used by manual placement must accept both sides.
 if(options.cornerMode!=='none'){
   const shape=options.cornerMode&&options.cornerMode!=='auto'?options.cornerMode:'L';
   const junctions=detectCornerJunctions(next.walls,next.cornerOwners);
   for(const j of junctions){
     for(const tier of ['base','wall'] as const){
       const a=next.walls.find(w=>w.id===j.wallAId),b=next.walls.find(w=>w.id===j.wallBId);
       if(!a||!b||a.cabinetAxis||b.cabinetAxis||analyzeCornerJunction(a,j.wallAEnd,b,j.wallBEnd).kind!=='inside-90')continue;
       const pick=(w:Wall,end:'start'|'end')=>w.boxes.filter(q=>q.type===tier&&boxInKitchenRegion(w,q,options.region)&&q.smartGenerated&&!q.cornerAssembly&&!q.cornerAssemblyOwnerId&&!q.steppedGroupId&&!q.linkedToBoxId&&!q.decor&&(end==='start'?q.offsetX<110:q.offsetX+q.width>w.length-110)).sort((x,y)=>end==='start'?x.offsetX-y.offsetX:y.offsetX+y.width-x.offsetX-x.width)[0];
       const x=pick(a,j.wallAEnd),y=pick(b,j.wallBEnd);
       if(!x||!y)continue;
       // Do not let replacement consume a neighboring authored cabinet.
       const spanA=j.wallAEnd==='start'?[0,y.depth+40]:[a.length-y.depth-40,a.length];
       const spanB=j.wallBEnd==='start'?[0,x.depth+40]:[b.length-x.depth-40,b.length];
       const manual=(w:Wall,span:number[],q:typeof x)=>w.boxes.some(c=>!c.smartGenerated&&c.elevY+c.height>q.elevY+.01&&c.elevY<q.elevY+q.height-.01&&c.offsetX+c.width>span[0]+.01&&c.offsetX<span[1]-.01);
       if(manual(a,spanA,x)||manual(b,spanB,y))continue;
       const allBefore=new Set(next.walls.flatMap(w=>w.boxes.map(q=>q.id)));const before=new Set(next.walls.flatMap(w=>w.boxes.filter(q=>q.smartGenerated).map(q=>q.id)));
       const at=j.wallAEnd==='start'?0:x.width,start=Math.max(0,at-1),end=Math.min(x.width,at+1);
       const r=applyCornerDetail({...next,activeWallId:a.id,activeBoxId:x.id,selectedUnit:{boxId:x.id,startCm:start,endCm:end}},shape);
       if(r.ok&&(!options.region||r.next.walls.every(w=>w.boxes.filter(q=>!allBefore.has(q.id)).every(q=>boxInKitchenRegion(w,q,options.region))))){
         // Preserve derived-status on remnant runs whose original shell was generated.
         for(const w of r.next.walls)for(const q of w.boxes)if(before.has(q.id)||!allBefore.has(q.id)&&(q.cornerAssembly||q.cornerAssemblyOwnerId))q.smartGenerated=true;
         next=r.next;added++;
       }else if(options.cornerMode&&options.cornerMode!=='auto')warnings.push('کنج '+tier+': '+r.message);
     }
   }
 }

 if(mode!=='none'&&!next.walls.some(w=>w.island&&!w.island.secondary&&!w.island.edgeModule&&!w.island.sideDecor&&(mode==='peninsula'?!!w.island.attached:!w.island.attached))){
   let result:ReturnType<typeof createIsland>|undefined;
   if(mode==='island'){
     const plan=options.island??defaultIslandPlan(next,options.region);
     // In automatic mode only a proven room polygon can justify an island.
     if(!options.island&&deriveFloorPolygon(next.walls).length<3)warnings.push('برای پیشنهاد جزیره، محدوده بسته کف لازم است');
     else {
       const candidates=options.island?[plan]:[plan,...[30,-30,60,-60].flatMap(d=>[{...plan,x:plan.x+d},{...plan,y:plan.y+d}]),{...plan,vertical:!plan.vertical}];
       for(const c of candidates){const [a,b]=islandAxis(c);const r=createIsland(next,a,b);if(!r.ok){result??=r;continue;}
         const g=r.next.walls.find(w=>w.id===r.next.activeWallId)?.island?.groupId;
         if(g&&validateIsland(r.next,g).clearance>=90&&(!options.region||r.next.walls.filter(w=>w.island?.groupId===g).every(w=>islandFootprint(w).every(p=>regionContains(options.region!,p))))){result=r;break;}
         result??={ok:false,next,message:'فاصله عبور اطراف جزیره کمتر از ۹۰ سانت است'};
       }
     }
   } else {
     const choices=next.walls.filter(w=>!w.cabinetAxis&&(!options.peninsula||w.id===options.peninsula.wallId)).flatMap(w=>{
       const runs=w.boxes.filter(b=>['base','tall'].includes(b.type)&&boxInKitchenRegion(w,b,options.region)&&!b.decor&&!b.cornerAssembly&&!b.cornerAssemblyOwnerId).sort((a,b)=>a.offsetX-b.offsetX);
       return runs.flatMap(b=>[{w,b,side:'left' as const},{w,b,side:'right' as const}]).filter(c=>!options.peninsula||c.side===options.peninsula.side).sort((a,b)=>{const score=(c:typeof a)=>c.side==='left'?c.b.offsetX:w.length-c.b.offsetX-c.b.width;return score(a)-score(b)||Number(b.b.type==='base')-Number(a.b.type==='base');});
     });
     let best:typeof result,clearance=-1;
     for(const c of choices){const r=createPeninsula({...next,activeWallId:c.w.id,activeBoxId:c.b.id},c.side,options.peninsula?.length??120,options.region);if(!r.ok){result??=r;continue;}
       const g=r.next.walls.find(w=>w.id===r.next.activeWallId)?.island?.groupId;
       if(g){const v=validateIsland(r.next,g);if(v.ok&&v.clearance>clearance){best=r;clearance=v.clearance;}if(v.ok&&v.clearance>=90){best=r;break;}}
     }
     if(best){result=best;if(clearance<90)warnings.push('اپن ساخته شد؛ مسیر عبور باریک‌تر از ۹۰ سانت است');}
   }
   if(result?.ok){
     next=result.next;added++;
     if(recipe.waterfall&&!next.walls.find(w=>w.id===next.activeWallId)?.island?.waterfallRight){const r=editIsland(next,'waterfallRight');if(r.ok)next=r.next;}
     const host=next.walls.find(w=>w.id===next.activeWallId);
     if(host?.island && (recipe.decor || options.decor || mode==='peninsula')) {
       const edges = mode==='peninsula' ? ['right'] as const : ['left','right'] as const;
       for(const edge of edges){
         if(edgeOf(host,edge).kind==='waterfall')continue;
         const candidate=editIslandEdge(next,edge,'decor');
         if(!candidate.ok)continue;
         const module=candidate.next.walls.find(w=>w.island?.edgeModule?.parentWallId===host.id&&w.island.edgeModule.edge===edge);
         const box=module?.boxes[0];
         if(!module||!box||!boxInKitchenRegion(module,box,options.region))continue;
         if(!editUnitComposition(candidate.next,module,box,box.width/2,{kind:'recipe',profile:mode})){
           next=candidate.next;
           break;
         }
       }
     }
   }else warnings.push(result?.message??'برای اپن یا جزیره فضای مناسب پیدا نشد');
 }
 // Use reference construction details only when the user has enabled them.
 if(options.decor){
   const candidates=next.walls.filter(w=>!w.cabinetAxis).flatMap(w=>w.boxes.filter(b=>b.smartGenerated&&boxInKitchenRegion(w,b,options.region)&&!b.decor&&!b.steppedGroupId&&!b.cornerAssembly&&!b.cornerAssemblyOwnerId&&!b.linkedToBoxId&&['wall','tall'].includes(b.type)).flatMap(b=>{
      const units=resolveCabinetUnits(b,w,getCornerBlockedZonesForWall(w,next.walls,next.cornerOwners));
      return units.filter(u=>u.widthCm>=40&&u.widthCm<=90&&!u.applianceIds.length&&u.kind==='cabinet'&&(u.startCm<.1||u.endCm>b.width-.1)).map(u=>({w,b,u}));
   })).sort((a,b)=>Number(b.b.type==='tall')-Number(a.b.type==='tall'));
   for(const c of candidates){
     const r=applyDecorDetail({...next,activeWallId:c.w.id,activeBoxId:c.b.id,selectedUnit:{boxId:c.b.id,startCm:c.u.startCm,endCm:c.u.endCm}},'square',{glass:recipe.glass,light:true});
     if(r.ok){
       const wall=r.next.walls.find(w=>w.id===r.next.activeWallId);
       const box=wall?.boxes.find(b=>b.id===r.next.activeBoxId);
       if(wall&&box)editUnitComposition(r.next,wall,box,box.width/2,{kind:'recipe',profile:'display'});
       next=r.next;added++;break;
     }
   }
   if(!next.walls.some(w=>w.boxes.some(b=>b.decor)))warnings.push('یونیت آزاد مناسب برای دکور ساختنی پیدا نشد');
 }
 if(options.diningEnabled){
   if(!options.dining&&deriveFloorPolygon(next.walls).length<3)warnings.push('برای پیشنهاد خودکار میز ناهارخوری محدوده کف بسته لازم است؛ محل میز را دستی تعیین کنید.');
   else{
     const plan=options.dining??defaultDiningPlan(next),r=placeSmartDining(next,plan);
     if(r.ok){next=r.next;added++;if(r.message)warnings.push(r.message);}else warnings.push(r.message);
   }
 }
 return {next,added,warnings};
}
