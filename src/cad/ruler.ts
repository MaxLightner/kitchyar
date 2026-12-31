
import {getWallVectors,moveSmartWallNode} from './cornerLogic';
import {getBoxFrameInsets, getDoorFrontPanels, clampBoxInternalsAfterResize,moveBoxHierarchically,moveApplianceHierarchically,resizeDoorSeamCoupled,resizeSteppedUpper,editTallRunSpan} from './doorRules';
import type {ProjectState,Wall} from './types';
import { horizontalFrontSeams, resizeHorizontalFrontSeam } from './frontCut';
export type RulerAxis = 'horizontal' | 'vertical';
export interface MeasurePoint {
  x: number; y: number; z: number;
  wallId?: string; boxId?: string; doorId?: string; appId?: string; localX?: number;
  edge?: 'left' | 'right' | 'top' | 'bottom';
  plan?: boolean; wallSurface?: boolean; cornerKey?: string;
  heightSeam?: {doorId:string;y:number};
}
export const rulerTargetCoordinate=(fixed:number,moving:number,value:number)=>fixed+(moving>=fixed?1:-1)*value;
export const rulerDelta=(fixed:number,moving:number,value:number)=>rulerTargetCoordinate(fixed,moving,value)-moving;
export const measureDistance = (a: MeasurePoint, b: MeasurePoint) => Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z);

export function rulerPoint(wall: Wall | undefined, p: MeasurePoint, axis: RulerAxis): MeasurePoint {
  if (!wall || (!p.boxId && !p.appId && !p.wallSurface)) return p;
  const v = getWallVectors(wall);
  const dx = p.x - wall.x1Cm, dz = p.z - wall.y1Cm;
  const u = dx*v.tx + dz*v.ty, depth = dx*v.nx + dz*v.ny;
  const box = wall.boxes.find(b => b.id === p.boxId);
  const app = wall.appliances.find(a => a.id === p.appId);
  const door = box?.doors.find(d => d.id === p.doorId || getDoorFrontPanels(box,d,wall).some(panel=>panel.door.id===p.doorId));
  const frame = box ? getBoxFrameInsets(box) : {left:0,right:0,top:0,bottom:0};
  const scale = box ? (box.width-frame.left-frame.right)/box.width : 1;
  const boxLeft = (box?.offsetX ?? 0)+frame.left;
  const panel = box && door ? getDoorFrontPanels(box,door,wall).find(section =>
    u >= boxLeft+section.door.startCm*scale-1 &&
    u <= boxLeft+(section.door.startCm+section.door.widthCm)*scale+1 &&
    p.y >= box.elevY+box.plinth+frame.bottom+section.trimBottom-1 &&
    p.y <= box.elevY+box.height-box.countertopCm-frame.top-section.trimTop+1) : undefined;
  const left = app?.offsetX ?? (door ? boxLeft+(panel?.door.startCm ?? door.startCm)*scale : boxLeft);
  const right = app ? left+app.width : door ? left+(panel?.door.widthCm ?? door.widthCm)*scale
    : box ? box.offsetX+box.width-frame.right : wall.length;
  if (axis === 'horizontal') {
    const edge = Math.abs(u-left) <= Math.abs(u-right) ? 'left' : 'right';
    const localX = edge === 'left' ? left : right;
    return {...p, wallId:wall.id, edge, localX, x:p.x+(localX-u)*v.tx, z:p.z+(localX-u)*v.ty};
  }
  if (p.plan) {
    const back = box?.depth ?? (app ? 60 : 0);
    const edge = Math.abs(depth) <= Math.abs(depth-back) ? 'bottom' : 'top';
    const delta = (edge === 'bottom' ? 0 : back)-depth;
    return {...p, wallId:wall.id, edge, localX:u, x:p.x+delta*v.nx, z:p.z+delta*v.ny};
  }
  const bottom = app?.elevY ?? (box ? box.elevY+box.plinth+frame.bottom+(panel?.trimBottom ?? 0) : 0);
  const top = app?.elevY !== undefined ? bottom+(app.kind==='microwave'?38:60)
    : box ? box.elevY+box.height-box.countertopCm-frame.top-(panel?.trimTop ?? 0) : wall.height;
  const seams=box?horizontalFrontSeams(wall,box).filter(s=>u>=s.x1-.1&&u<=s.x2+.1&&(!door||s.doorId===door.id)):[];
  const choices=[{y:bottom,edge:'bottom' as const},{y:top,edge:'top' as const},...seams.map(s=>({y:s.y,edge:'top' as const}))];
  const closest=choices.sort((a,b)=>Math.abs(a.y-p.y)-Math.abs(b.y-p.y))[0];
  const seam=seams.find(s=>Math.abs(s.y-closest.y)<.05);
  return {...p, wallId:wall.id,doorId:door?.id??p.doorId, edge:closest.edge, localX:u, y:closest.y,heightSeam:seam?{doorId:seam.doorId,y:seam.y}:undefined};
}

export function alignRulerPoint(wall: Wall, a: MeasurePoint, b: MeasurePoint, axis: RulerAxis) {
  const v = getWallVectors(wall);
  if (axis === 'horizontal') {
    const delta = b.localX!-a.localX!;
    return {...b, x:a.x+delta*v.tx, y:a.y, z:a.z+delta*v.ty};
  }
  if (!a.plan) return {...b, x:a.x, z:a.z, localX:a.localX};
  const delta = (b.x-a.x)*v.nx+(b.z-a.z)*v.ny;
  return {...b, x:a.x+delta*v.nx, z:a.z+delta*v.ny, localX:a.localX};
}

/** Test a fixed -> moving direction. A front seam moves only when it is
 * the target, never by stretching the whole tall cabinet. */
function rulerDirectionEditable(a:MeasurePoint,b:MeasurePoint){
  if(!a.wallId||a.wallId!==b.wallId||!a.edge||!b.edge||measureDistance(a,b)<.05||!!a.plan!==!!b.plan)return false;
  const vertical=a.edge==='top'||a.edge==='bottom';
  if(vertical!== (b.edge==='top'||b.edge==='bottom'))return false;
  if(vertical&&(a.heightSeam||b.heightSeam))return !!b.heightSeam;
  if(vertical)return !!a.boxId&&a.boxId===b.boxId&&!a.appId&&!b.appId&&!a.doorId&&!b.doorId&&a.edge!==b.edge&&(!a.plan||a.edge==='bottom');
  if(a.boxId&&a.boxId===b.boxId&&!a.appId&&!b.appId)return ((!a.doorId&&!b.doorId)||(!!a.doorId&&a.doorId===b.doorId))&&a.edge!==b.edge;
  return !!(b.boxId||b.appId||(!a.boxId&&!a.appId&&a.edge!==b.edge));
}
export function rulerMovingIndex(a:MeasurePoint,b:MeasurePoint,preferred:0|1=1):0|1{
  const points=[a,b];if(rulerDirectionEditable(points[1-preferred],points[preferred]))return preferred;
  const other=preferred===0?1:0;
  return rulerDirectionEditable(points[1-other],points[other])?other:preferred;
}
export function rulerEditable(a:MeasurePoint,b:MeasurePoint,preferred:0|1=1){
  const moving=rulerMovingIndex(a,b,preferred);return moving===0?rulerDirectionEditable(b,a):rulerDirectionEditable(a,b);
}
export function rulerCanReverse(a:MeasurePoint,b:MeasurePoint,preferred:0|1=1){
  const moving=rulerMovingIndex(a,b,preferred);return moving===0?rulerDirectionEditable(a,b):rulerDirectionEditable(b,a);
}
export function applyRulerDistance(base:ProjectState,a:MeasurePoint,b:MeasurePoint,value:number,preferred:0|1=1):ProjectState|null{
 if(!rulerEditable(a,b,preferred)||!Number.isFinite(value)||value<0)return null;
 if(rulerMovingIndex(a,b,preferred)===0)[a,b]=[b,a];
 const next:ProjectState=JSON.parse(JSON.stringify(base)),w=next.walls.find(w=>w.id===b.wallId);
 if(!w)return null;
 const u1=a.localX!,u2=b.localX!,horizontal=b.edge==='left'||b.edge==='right';
 const box=w.boxes.find(item=>item.id===b.boxId),app=w.appliances.find(item=>item.id===b.appId);
 if(horizontal){
   const delta=rulerDelta(u1,u2,value);
   if(box&&a.boxId===b.boxId&&!a.appId&&!b.appId){
     if(a.doorId&&a.doorId===b.doorId){
       const door=box.doors.find(d=>d.id===b.doorId);if(!door||value<22)return null;
       const seam= b.edge==='right'?door:box.doors.find(d=>Math.abs(d.startCm+d.widthCm-door.startCm)<.5);
       if(seam){const applied=resizeDoorSeamCoupled(box,seam.id,delta);if(Math.abs(applied-delta)>.11)return null;}
       else if(b.edge==='right' && value>=30 && value<=60 &&
         door.startCm+value<=box.width && !box.unitDividers.some(x=>x>door.startCm+.1 && x<door.startCm+value-.1) &&
         !box.doors.some(d=>d!==door && d.startCm>=door.startCm && d.startCm<door.startCm+value-.1)) door.widthCm=value;
       else return null;
     } else if(a.edge!==b.edge&&['left','right'].includes(a.edge||'')&&['left','right'].includes(b.edge||'')){
       if(box.steppedGroupId)return resizeSteppedUpper(w,box,'width',value+getBoxFrameInsets(box).left+getBoxFrameInsets(box).right,false,b.edge==='left')?next:null;
       if(box.type==='tall'){
         const width=value+getBoxFrameInsets(box).left+getBoxFrameInsets(box).right;
         return editTallRunSpan(w,next.walls,box,b.edge==='left'?box.offsetX+box.width-width:box.offsetX,width,next.cornerOwners,false,next.columns)?next:null;
       }
       const old=box.offsetX;box.width=value+getBoxFrameInsets(box).left+getBoxFrameInsets(box).right;if(b.edge==='left')box.offsetX+=delta;
       if(value<30||box.offsetX<0||box.offsetX+box.width>w.length||w.boxes.some(other=>other!==box&&other.offsetX<box.offsetX+box.width-.1&&other.offsetX+other.width>box.offsetX+.1&&other.elevY<box.elevY+box.height-.1&&other.elevY+other.height>box.elevY+.1))return null;
       const shift=box.offsetX-old;
       const linked=w.appliances.filter(a=>a.boxId===box.id);
       if(linked.some(a=>a.offsetX+shift<box.offsetX-.1||a.offsetX+shift+a.width>box.offsetX+box.width+.1))return null;
       for(const item of linked)item.offsetX+=shift;
       clampBoxInternalsAfterResize(box);
     }else return null;
   }else if(app){const wanted=app.offsetX+delta;const r=moveApplianceHierarchically(w,next.walls,app.id,wanted,next.cornerOwners,{exact:true,refitAdjacentDoors:true});if(!r||Math.abs(r.offsetX-wanted)>.2)return null;}
   else if(box){const wanted=box.offsetX+delta;const r=moveBoxHierarchically(w,next.walls,box.id,wanted,next.cornerOwners,{exact:true,columns:next.columns});if(!r||Math.abs(r.offsetX-wanted)>.2)return null;}
   else {const end=b.edge==='right'?'end':'start',v=getWallVectors(w);const x=end==='end'?w.x2Cm:w.x1Cm,y=end==='end'?w.y2Cm:w.y1Cm;if(value<.01||!moveSmartWallNode(next.walls,[{wallId:w.id,end}],x+delta*v.tx,y+delta*v.ty,true))return null;}
 }else{
   const point=b.heightSeam?b:undefined;
    if(point?.heightSeam){const other=point===b?a:b;const owner=w.boxes.find(b=>b.id===point.boxId);const y=rulerTargetCoordinate(other.y,point.y,value);return owner&&resizeHorizontalFrontSeam(w,owner,point.heightSeam.doorId,point.heightSeam.y,y)?next:null;}
    if(!box||a.boxId!==b.boxId||value<25)return null;
   if(a.plan){box.depth=value;return next;}
   const frame=getBoxFrameInsets(box);
   if(box.steppedGroupId){
     const field=b.edge==='bottom'?'elevY':'height';
     const target=field==='elevY'?a.y-value-box.plinth-frame.bottom:value+box.plinth+box.countertopCm+frame.top+frame.bottom;
     return resizeSteppedUpper(w,box,field,target,field==='elevY')?next:null;
   }
   if(b.edge==='bottom')box.elevY=a.y-value-box.plinth-frame.bottom;
   box.height=value+box.plinth+box.countertopCm+frame.top+frame.bottom;
   if(box.elevY<0||box.elevY+box.height>w.height||w.boxes.some(other=>other!==box&&other.offsetX<box.offsetX+box.width-.1&&other.offsetX+other.width>box.offsetX+.1&&other.elevY<box.elevY+box.height-.1&&other.elevY+other.height>box.elevY+.1))return null;
   clampBoxInternalsAfterResize(box);
 }
 return next;
}

/** Transient editor measurements. Each ruler owns its endpoints and axis. */
export interface MeasureRuler {
  id: string;
  axis: RulerAxis;
  points: [MeasurePoint, MeasurePoint];
  /** Endpoint under the last drag; old saved rulers default to endpoint B. */
  moving?:0|1;
}
export type RulerHit = {id: string; node?: 0 | 1};
export type RulerGesture = (point: MeasurePoint | null, phase: 'start'|'move'|'end'|'cancel', hit?: RulerHit) => void;

