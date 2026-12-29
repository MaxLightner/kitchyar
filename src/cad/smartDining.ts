import type {DiningSeats,DiningSet,ProjectState} from './types';
import {diningFootprint} from './diningLayout';
import {deriveFloorPolygon} from './floorPolygon';
import {distance,inside,islandFootprint,overlap,polygon} from './islandLayout';
import {uid} from './doorRules';

export interface SmartDiningPlan {x:number;y:number;seats:DiningSeats;shape:'round'|'rect';rotation:number;id?:string}
export function diningItem(plan:SmartDiningPlan):DiningSet{return{id:plan.id??'smart-dining-preview',xCm:plan.x,yCm:plan.y,rotation:plan.rotation,seats:plan.seats,shape:plan.shape};}
export function existingDiningPlan(p:ProjectState):SmartDiningPlan|undefined{
 const d=p.diningSets?.find(s=>s.kind!=='tv');if(!d)return;
 return{x:d.xCm,y:d.yCm,seats:d.seats,shape:d.shape??(d.seats===2?'round':'rect'),rotation:d.rotation,id:d.id};
}
export function diningClearance(p:ProjectState,plan:SmartDiningPlan):{ok:boolean;clearance:number;message:string}{
 const shape=diningFootprint(diningItem(plan)),room=deriveFloorPolygon(p.walls);
 if(!Number.isFinite(plan.x+plan.y))return{ok:false,clearance:0,message:'موقعیت میز نامعتبر است'};
 if(room.length>=3)for(let i=0;i<shape.length;i++){const a=shape[i],b=shape[(i+1)%shape.length];for(let t=0;t<=1;t+=.1)if(!inside({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t},room))return{ok:false,clearance:0,message:'میز و صندلی‌ها بیرون محدوده کف قرار می‌گیرند'};}
 const obstacles=p.walls.flatMap(w=>w.island?[islandFootprint(w)]:w.boxes.filter(b=>b.type!=='wall'&&b.type!=='wall-deep').map(b=>polygon(w,b.offsetX,b.offsetX+b.width,0,b.depth)));
 for(const c of p.columns??[])obstacles.push([{x:c.xCm-c.widthCm/2,y:c.yCm-c.depthCm/2},{x:c.xCm+c.widthCm/2,y:c.yCm-c.depthCm/2},{x:c.xCm+c.widthCm/2,y:c.yCm+c.depthCm/2},{x:c.xCm-c.widthCm/2,y:c.yCm+c.depthCm/2}]);
 for(const d of p.diningSets??[])if(d.id!==plan.id)obstacles.push(diningFootprint(d));
 if(obstacles.some(q=>overlap(shape,q)))return{ok:false,clearance:0,message:'میز یا صندلی با کابینت، جزیره، ستون یا مبلمان تداخل دارد'};
 const clearance=Math.min(room.length>=3?distance(shape,room):Infinity,...obstacles.map(q=>distance(shape,q)));
 return{ok:true,clearance,message:clearance<60?'فضای عبور اطراف میز کمتر از ۶۰ سانت است':'موقعیت میز قابل استفاده است'};
}
export function defaultDiningPlan(p:ProjectState,settings?:Pick<SmartDiningPlan,'seats'|'shape'|'rotation'>):SmartDiningPlan{
 const existing=existingDiningPlan(p);if(existing)return{...existing,...settings};
 const pts=p.walls.filter(w=>!w.cabinetAxis).flatMap(w=>[{x:w.x1Cm,y:w.y1Cm},{x:w.x2Cm,y:w.y2Cm}]);
 const xs=pts.map(q=>q.x),ys=pts.map(q=>q.y),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
 const plan:SmartDiningPlan={x:pts.length?(x0+x1)/2:0,y:pts.length?(y0+y1)/2:0,seats:4,shape:'round',rotation:0,...settings};
 if(deriveFloorPolygon(p.walls).length<3)return plan;
 let best=plan,score=-1;
 const step=Math.max(25,Math.ceil(Math.max(x1-x0,y1-y0)/30));
 for(let x=x0+50;x<x1;x+=step)for(let y=y0+50;y<y1;y+=step){const c={...plan,x,y},r=diningClearance(p,c);if(r.ok&&r.clearance>score){score=r.clearance;best=c;}}
 return best;
}
export function placeSmartDining(p:ProjectState,plan:SmartDiningPlan){
 const fit=diningClearance(p,plan);if(!fit.ok||fit.clearance<15)return {ok:false,next:p,message:fit.ok?'برای باز شدن صندلی‌ها فضای کافی نیست':fit.message};
 const item={...diningItem(plan),id:plan.id??uid('dining')};
 const next={...p,diningSets:[...(p.diningSets??[]).filter(d=>d.id!==item.id),item]};
 return {ok:true,next,message:fit.clearance<60?fit.message:''};
}
