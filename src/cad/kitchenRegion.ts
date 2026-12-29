import type {CabinetBox,ProjectState,Wall} from './types';
import {deriveFloorPolygon} from './floorPolygon';
import {getWallVectors} from './cornerLogic';
export type KitchenRegion={x:number;y:number;width:number;height:number};
export function defaultKitchenRegion(project:Pick<ProjectState,'walls'>):KitchenRegion{
 const p=deriveFloorPolygon(project.walls);if(!p.length)return{x:0,y:0,width:300,height:300};
 const x=Math.min(...p.map(v=>v.x)),y=Math.min(...p.map(v=>v.y));
 return{x,y,width:Math.max(100,Math.max(...p.map(v=>v.x))-x),height:Math.max(100,Math.max(...p.map(v=>v.y))-y)};
}
export function regionContains(r:KitchenRegion,p:{x:number;y:number},tol=2){return p.x>=r.x-tol&&p.x<=r.x+r.width+tol&&p.y>=r.y-tol&&p.y<=r.y+r.height+tol;}
/** Intersect the usable wall axis AND cabinet front with the rectangle. */
export function regionWallSpan(w:Wall,r?:KitchenRegion,depth=60):{start:number;end:number}|null{
 if(!r)return{start:0,end:w.length};
 const v=getWallVectors(w);let lo=0,hi=w.length;
 for(const d of [0,depth]){
  for(const [origin,t,min,max] of [[w.x1Cm+d*v.nx,v.tx,r.x,r.x+r.width],[w.y1Cm+d*v.ny,v.ty,r.y,r.y+r.height]]){
   if(Math.abs(t)<1e-6){if(origin<min-2||origin>max+2)return null;continue;}
   const a=(min-origin)/t,b=(max-origin)/t;lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));
  }
 }
 return hi-lo>=.1?{start:Math.max(0,Math.ceil(lo*100)/100),end:Math.min(w.length,Math.floor(hi*100)/100)}:null;
}
export function boxInKitchenRegion(w:Wall,b:CabinetBox,r?:KitchenRegion){
 if(!r)return true;const s=regionWallSpan(w,r,b.depth);
 return !!s&&b.offsetX>=s.start-.1&&b.offsetX+b.width<=s.end+.1;
}
