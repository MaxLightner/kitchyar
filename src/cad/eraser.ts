import {getCornerBlockedZonesForWall} from './cornerLogic';
import {deleteApplianceHierarchically,deleteBoxHierarchically,eraseDoorWithRule,findPhysicalFront,removeUnitDividerWithSync} from './doorRules';
import {nearestHorizontalFrontSeam,removeHorizontalFrontSeam,nearestVerticalFrontSeam,removeVerticalFrontSeam} from './frontCut';
import type {Wall} from './types';
export type EraseHit={boxId?:string;doorId?:string;appId?:string;openingId?:string;frameId?:string;shelfId?:string;handleId?:string;seamCm?:number;x?:number;y?:number};
export type EraseAction={id:string;label:string;icon:'door'|'box'|'detail'|'handle'|'opening'|'unit'|'surface';kind:'door'|'box'|'seam'|'vertical-seam'|'divider'|'frame'|'shelf'|'handle'|'appliance'|'opening';boxId?:string;target?:string;position?:number};
export function eraseOptions(w:Wall,hit:EraseHit):EraseAction[]{
 const options:EraseAction[]=[],box=w.boxes.find(b=>b.id===hit.boxId);
 const add=(kind:EraseAction['kind'],label:string,icon:EraseAction['icon'],target?:string,position?:number)=>options.push({id:kind+':'+(box?.id??'')+':'+(target??position??''),kind,label,icon,boxId:box?.id,target,position});
 if(hit.appId)add('appliance','حذف تجهیز','box',hit.appId);
 if(hit.openingId)add('opening','حذف بازشو','opening',hit.openingId);
 if(box){
  if(hit.x!==undefined&&hit.y!==undefined){const seam=nearestHorizontalFrontSeam(w,box,hit.x,hit.y,5);if(seam)add('seam','حذف خط افقی و ادغام','detail',seam.doorId,seam.y);const vertical=nearestVerticalFrontSeam(w,box,hit.x,hit.y,5);if(vertical)add('vertical-seam','حذف خط عمودی و ادغام','detail',vertical.leftId,vertical.at);}
  if(hit.seamCm!==undefined)add('divider','حذف جداکننده یونیت','unit',undefined,hit.seamCm);
  if(hit.handleId)add('handle','حذف دستگیره','handle',hit.handleId);
  if(hit.frameId)add('frame','حذف فریم','detail',hit.frameId);
  if(hit.shelfId)add('shelf','حذف طبقه','detail',hit.shelfId);
  const parent=hit.doorId&&(findPhysicalFront(box,w,hit.doorId)?.parent??box.doors.find(d=>d.id===hit.doorId));
  if(parent)add('door',parent.drawerRatios.length?'حذف کل پیشانی تقسیم‌شده':'حذف درب','door',parent.id);
  add('box','حذف کل باکس','box',box.id);
 }
 return options;
}
export function applyEraseAction(w:Wall,action:EraseAction,allWalls:Wall[],cornerOwners:Record<string,string>):{ok:boolean;message:string}{
 const box=w.boxes.find(b=>b.id===action.boxId),id=action.target;
 if(action.kind==='appliance'&&id){if(!w.appliances.some(a=>a.id===id))return {ok:false,message:'تجهیز پیدا نشد'};deleteApplianceHierarchically(w,id);return {ok:true,message:'تجهیز حذف شد'};}
 if(action.kind==='opening'&&id){w.openings=(w.openings??[]).filter(o=>o.id!==id);return {ok:true,message:'بازشو حذف شد'};}
 if(!box)return {ok:false,message:'یونیت پیدا نشد'};
 if(action.kind==='seam'&&id&&action.position!==undefined)return removeHorizontalFrontSeam(w,box,id,action.position);
 if(action.kind==='vertical-seam'&&id&&action.position!==undefined)return removeVerticalFrontSeam(w,box,id,action.position);
 if(action.kind==='divider'&&action.position!==undefined){
  const x=action.position;if(box.units?.some(u=>u.applianceIds.length&&(Math.abs(u.startCm-x)<.1||Math.abs(u.endCm-x)<.1)))return {ok:false,message:'دیواره نگهدارنده تجهیز قابل حذف نیست'};
  return removeUnitDividerWithSync(box,x,getCornerBlockedZonesForWall(w,allWalls,cornerOwners));
 }
 if(action.kind==='door'&&id){const msg=eraseDoorWithRule(box,id);return {ok:!!msg,message:msg||'درب پیدا نشد'};}
 if(action.kind==='box'&&id){deleteBoxHierarchically(w,id);return{ok:true,message:'باکس و متعلقات حذف شدند'};}
 if(action.kind==='frame'){box.frames=box.frames?.filter(f=>f.id!==id);return{ok:true,message:'فریم حذف شد'};}
 if(action.kind==='shelf'){box.shelves=box.shelves.filter(s=>s.id!==id);return{ok:true,message:'طبقه حذف شد'};}
 if(action.kind==='handle'){box.handles=box.handles.filter(h=>h.id!==id);return{ok:true,message:'دستگیره حذف شد'};}
 return {ok:false,message:'عملیات حذف معتبر نیست'};
}
