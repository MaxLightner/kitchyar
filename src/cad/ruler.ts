
import {getWallVectors,moveSmartWallNode} from './cornerLogic';
import {clampBoxInternalsAfterResize,moveBoxHierarchically,moveApplianceHierarchically,resizeDoorSeamCoupled} from './doorRules';
import type {ProjectState,Wall} from './types';
export interface MeasurePoint {x:number;y:number;z:number;wallId?:string;boxId?:string;doorId?:string;appId?:string;localX?:number;edge?:'left'|'right'|'top'|'bottom';}
export const measureDistance=(a:MeasurePoint,b:MeasurePoint)=>Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z);
export function rulerPoint(wall:Wall|undefined,p:MeasurePoint):MeasurePoint {
 if(!wall)return p;
 const v=getWallVectors(wall),u=(p.x-wall.x1Cm)*v.tx+(p.z-wall.y1Cm)*v.ty;
 const b=wall.boxes.find(b=>b.id===p.boxId),d=b?.doors.find(d=>d.id===p.doorId);
 const app=wall.appliances.find(a=>a.id===p.appId);
 const left=d&&b?b.offsetX+d.startCm:app?.offsetX??b?.offsetX??0;
 const right=d?left+d.widthCm:app?left+app.width:b?left+b.width:wall.length;
 const bottom=b?b.elevY:0,top=b?b.elevY+b.height:wall.height;
 let edge:MeasurePoint['edge'],localX=u,y=p.y;
 const candidates:Array<{edge:MeasurePoint['edge'];distance:number;u?:number;y?:number}>=[{edge:'left',distance:Math.abs(u-left),u:left},{edge:'right',distance:Math.abs(u-right),u:right},{edge:'bottom',distance:Math.abs(y-bottom),y:bottom},{edge:'top',distance:Math.abs(y-top),y:top}];
 const nearest=candidates.sort((a,b)=>a.distance-b.distance)[0];
 if(nearest.distance<=3){edge=nearest.edge;if(nearest.u!==undefined)localX=nearest.u;if(nearest.y!==undefined)y=nearest.y;}
 return {...p,wallId:wall.id,localX,edge,x:p.x+(localX-u)*v.tx,z:p.z+(localX-u)*v.ty,y};
}
export function rulerEditable(a:MeasurePoint,b:MeasurePoint){
 if(!a.wallId||a.wallId!==b.wallId||a.localX===undefined||b.localX===undefined)return false;
 if(Math.abs(a.y-b.y)<=2&&Math.abs(Math.abs(b.localX-a.localX)-measureDistance(a,b))<=2){
   return !!(b.boxId||b.appId||a.edge==='left'&&b.edge==='right'||a.edge==='right'&&b.edge==='left');
 }
 return !!(a.boxId&&a.boxId===b.boxId&&Math.abs(a.localX-b.localX)<2&&Math.abs(Math.abs(a.y-b.y)-measureDistance(a,b))<=2&&a.edge!==b.edge);
}
export function applyRulerDistance(base:ProjectState,a:MeasurePoint,b:MeasurePoint,value:number):ProjectState|null{
 if(!rulerEditable(a,b)||!Number.isFinite(value)||value<0)return null;
 const next:ProjectState=JSON.parse(JSON.stringify(base)),w=next.walls.find(w=>w.id===b.wallId);
 if(!w)return null;
 const u1=a.localX!,u2=b.localX!,horizontal=Math.abs(a.y-b.y)<=2;
 const box=w.boxes.find(item=>item.id===b.boxId),app=w.appliances.find(item=>item.id===b.appId);
 if(horizontal){
   const delta=(u2>=u1?1:-1)*value-(u2-u1);
   if(box&&a.boxId===b.boxId&&!a.appId&&!b.appId){
     if(a.doorId&&a.doorId===b.doorId){
       const door=box.doors.find(d=>d.id===b.doorId);if(!door||value<22)return null;
       const seam= b.edge==='right'?door:box.doors.find(d=>Math.abs(d.startCm+d.widthCm-door.startCm)<.5);
       if(seam){const applied=resizeDoorSeamCoupled(box,seam.id,delta);if(Math.abs(applied-delta)>.11)return null;}
       else return null;
     } else if(a.edge!==b.edge&&['left','right'].includes(a.edge||'')&&['left','right'].includes(b.edge||'')){
       const old=box.offsetX;box.width=value;if(b.edge==='left')box.offsetX+=delta;
       if(value<30||box.offsetX<0||box.offsetX+value>w.length||w.boxes.some(other=>other!==box&&other.offsetX<box.offsetX+box.width-.1&&other.offsetX+other.width>box.offsetX+.1&&other.elevY<box.elevY+box.height-.1&&other.elevY+other.height>box.elevY+.1))return null;
       if(w.appliances.some(a=>a.boxId===box.id))return null;
       if(Math.abs(old-box.offsetX)>.05&&box.doors.length)return null;
       clampBoxInternalsAfterResize(box);
     }else return null;
   }else if(app){const wanted=app.offsetX+delta;const r=moveApplianceHierarchically(w,next.walls,app.id,wanted,next.cornerOwners,{exact:true,refitAdjacentDoors:true});if(!r||Math.abs(r.offsetX-wanted)>.2)return null;}
   else if(box){const wanted=box.offsetX+delta;const r=moveBoxHierarchically(w,next.walls,box.id,wanted,next.cornerOwners,{exact:true});if(!r||Math.abs(r.offsetX-wanted)>.2)return null;}
   else {const end=b.edge==='right'?'end':'start',v=getWallVectors(w);if(value<.01||!moveSmartWallNode(next.walls,[{wallId:w.id,end}],b.x+delta*v.tx,b.z+delta*v.ty,true))return null;}
 }else{
   if(!box||a.boxId!==b.boxId||value<25)return null;
   if(b.edge==='bottom'){box.elevY=a.y-value;}box.height=value;
   if(box.elevY<0||box.elevY+box.height>w.height||w.boxes.some(other=>other!==box&&other.offsetX<box.offsetX+box.width-.1&&other.offsetX+other.width>box.offsetX+.1&&other.elevY<box.elevY+box.height-.1&&other.elevY+other.height>box.elevY+.1))return null;
   clampBoxInternalsAfterResize(box);
 }
 return next;
}
