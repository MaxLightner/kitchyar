import { MIN_DOOR_CM } from './constants';
import { uid } from './doorRules';
import { getWallColumnSpans } from './openingRules';
import type { CabinetBox, ProjectState, Wall } from './types';
const E=.05;
export const intersects=(a:number,b:number,c:number,d:number)=>a<d-E&&b>c+E;
const r=(x:number)=>+x.toFixed(2);
export type Range={start:number;end:number;bottom:number;top:number};
const hit=(b:CabinetBox,q:Range)=>intersects(b.offsetX,b.offsetX+b.width,q.start,q.end)&&intersects(b.elevY,b.elevY+b.height,q.bottom,q.top);
/** Slice a real run without dropping its untouched bays. IDs are independent
 * for a second fragment; coordinates remain local to its new origin. */
function slice(b:CabinetBox,start:number,end:number,keepId:boolean):CabinetBox{
 const c=structuredClone(b),shift=start-b.offsetX,w=r(end-start),localEnd=shift+w;
 c.id=keepId?b.id:uid('box');c.offsetX=start;c.width=w;c.smartGenerated=false;
 c.units=undefined;c.unitLayoutVersion=undefined;c.wardrobePlan=undefined;c.wardrobeCorner=undefined;c.manualCornerSide=undefined;
 const ids=new Map<string,string>();
 c.doors=c.doors.flatMap(d=>{
   const a=Math.max(shift,d.startCm),z=Math.min(localEnd,d.startCm+d.widthCm);
   if(z-a<MIN_DOOR_CM-E)return [];
   const id=keepId?d.id:uid('door');ids.set(d.id,id);
   return [{...d,id,unitId:undefined,startCm:r(a-shift),widthCm:r(z-a)}];
 });
 c.handles=c.handles.filter(h=>ids.has(h.doorId)).map(h=>({...h,id:keepId?h.id:uid('hnd'),doorId:ids.get(h.doorId)!}));
 c.shelves=c.shelves.flatMap(s=>{const a=Math.max(shift,s.startCm),z=Math.min(localEnd,s.endCm);return z-a>=15?[{...s,id:keepId?s.id:uid('shelf'),unitId:undefined,startCm:r(a-shift),endCm:r(z-shift)}]:[];});
 c.wardrobeRods=c.wardrobeRods?.flatMap(s=>{const a=Math.max(shift,s.startCm),z=Math.min(localEnd,s.endCm);return z-a>=15?[{...s,id:keepId?s.id:uid('rod'),unitId:undefined,startCm:r(a-shift),endCm:r(z-shift)}]:[];});
 c.unitDividers=c.unitDividers.map(n=>r(n-shift)).filter(n=>n>=MIN_DOOR_CM-E&&n<=w-MIN_DOOR_CM+E);
 c.frames=c.frames?.filter(f=>f.side==='left'?shift<E:f.side==='right'?localEnd>=b.width-E:f.side!=='seam'||(f.seamCm??-1)>shift+E&&(f.seamCm??0)<localEnd-E).map(f=>({...f,id:keepId?f.id:uid('fr'),seamCm:f.seamCm===undefined?undefined:r(f.seamCm-shift)}));
 c.equipmentUnitAllowances=undefined;
 return c;
}
/** Mutates only the caller's transaction draft. No appliance is implicitly
 * deleted, horizontal stubs are rejected, and linked structures are protected. */
export function replaceUnitRange(project:ProjectState,wall:Wall,q:Range,onlyId?:string):string|null{
 if(![q.start,q.end,q.bottom,q.top].every(Number.isFinite)||q.start< -E||q.end>wall.length+E||q.end-q.start<MIN_DOOR_CM-E||q.bottom< -E||q.top>wall.height+E)return 'ابعاد محدودهٔ جایگزینی کافی نیست';
 const hits=wall.boxes.filter(b=>hit(b,q)&&(!onlyId||b.id===onlyId));
 if(wall.openings?.some(o=>intersects(o.offsetX,o.offsetX+o.width,q.start,q.end)&&intersects(o.elevY,o.elevY+o.height,q.bottom,q.top))||getWallColumnSpans(wall,project.columns??[]).some(o=>intersects(o.startCm,o.endCm,q.start,q.end)&&intersects(o.elevY,o.elevY+o.height,q.bottom,q.top)))return 'بازشو یا ستون در محدوده قرار دارد';
 for(const b of hits){
   if(b.type==='fridge'||b.linkedToBoxId||b.cornerAssembly||b.cornerAssemblyOwnerId||b.steppedGroupId||b.decor)return 'ابتدا ساختار متصل یا دکور موجود را اصلاح کنید';
   // A horizontal replacement may consume a whole vertical body but cannot
   // accidentally cut its height in half.
   if(b.elevY<q.bottom-E||b.elevY+b.height>q.top+E)return 'ارتفاع کابینت‌های موجود با محدوده هماهنگ نیست';
   const left=q.start-b.offsetX,right=b.offsetX+b.width-q.end;
   if([left,right].some(x=>x>E&&x<MIN_DOOR_CM-E))return 'کنار محدوده تکهٔ باریک نامعتبر باقی می‌ماند';
   if(wall.appliances.some(a=>(a.boxId===b.id||!a.boxId&&a.offsetX>=b.offsetX-E&&a.offsetX+a.width<=b.offsetX+b.width+E)&&intersects(a.offsetX,a.offsetX+a.width,q.start,q.end)))return 'ابتدا تجهیز داخل محدوده را جابه‌جا کنید';
 }
 const parts=new Map<string,CabinetBox[]>();
 for(const b of hits){
   const rem:CabinetBox[]=[];
   if(q.start>b.offsetX+E)rem.push(slice(b,b.offsetX,q.start,true));
   if(q.end<b.offsetX+b.width-E)rem.push(slice(b,q.end,b.offsetX+b.width,!rem.length));
   parts.set(b.id,rem);
   for(const a of wall.appliances.filter(a=>a.boxId===b.id)){
     const owner=rem.find(x=>a.offsetX>=x.offsetX-E&&a.offsetX+a.width<=x.offsetX+x.width+E);
     if(owner)a.boxId=owner.id;
   }
   // Local decor anchors follow the surviving fragment or are removed.
   project.decorObjects=project.decorObjects?.flatMap(o=>{if(o.boxId!==b.id)return[o];const x=b.offsetX+o.xCm;const dest=rem.find(c=>x>=c.offsetX&&x<=c.offsetX+c.width);return dest?[{...o,boxId:dest.id,xCm:x-dest.offsetX}]:[];});
 }
 wall.boxes=wall.boxes.flatMap(b=>parts.get(b.id)??[b]);return null;
}
