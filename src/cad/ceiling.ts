import type {CabinetFinishId,ProjectState} from './types';
import type {KitchenStylePreset} from './stylePresets';
import {deriveFloorPolygon} from './floorPolygon';
import {getWallVectors} from './cornerLogic';
import {regionContains,regionWallSpan,type KitchenRegion} from './kitchenRegion';
export interface KitchenCeiling {id:string;finish:CabinetFinishId;spots:boolean;linear:boolean;cove:boolean;hidden?:boolean;region?:KitchenRegion}
export function createKitchenCeiling(project:ProjectState,preset?:KitchenStylePreset,region?:KitchenRegion):KitchenCeiling{
 const old=project.ceiling;
 const modern=preset?.designStyle==='modern',integrated=preset?.smartLayout==='integrated';
 return {id:old?.id??'kitchen-ceiling',finish:preset?(preset.referenceId==='DarkSS'?'natural-oak':preset.cabinetFinish==='charcoal'?'greige':'warm-white'):old?.finish??'warm-white',spots: preset?!integrated:old?.spots??true,linear:preset?!!modern&&!!integrated:old?.linear??false,cove:preset?!!modern&&!!preset.twoTierWallCabinets:old?.cove??false,hidden:old?.hidden??false,region:region??old?.region};
}
type Point={x:number;y:number};
export function ceilingOutline(project:ProjectState):Point[]{
 const r=project.ceiling?.region;
 let poly=deriveFloorPolygon(project.walls);if(!r||poly.length<3)return poly;
 for(const [axis,limit,positive] of [['x',r.x,true],['x',r.x+r.width,false],['y',r.y,true],['y',r.y+r.height,false]] as const){
  const inside=(p:Point)=>positive?p[axis]>=limit:p[axis]<=limit;
  const next:Point[]=[];
  for(let i=0;i<poly.length;i++){
   const a=poly[i],b=poly[(i+1)%poly.length],ia=inside(a),ib=inside(b);
   if(ia)next.push(a);
   if(ia!==ib){const t=(limit-a[axis])/(b[axis]-a[axis]);next.push({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});}
  }
  poly=next;
 }
 return poly;
}
export function ceilingElevation(project:ProjectState){
 const r=project.ceiling?.region;
 const walls=project.walls.filter(w=>!w.cabinetAxis&&(!r||regionWallSpan(w,r,0)));
 return walls.length?Math.min(...walls.map(w=>w.height)):project.settings?.wallHeightCm??300;
}
export function ceilingVisualLayout(project:ProjectState){
 const poly=ceilingOutline(project),r=project.ceiling?.region,spots:Point[]=[],lines:{a:Point;b:Point}[]=[],coves:{a:Point;b:Point}[]=[];
 const fits=(p:Point)=>{
  if(r&&!regionContains(r,p,0))return false;
  if(poly.length<3)return false;
  let inside=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
   const a=poly[i],b=poly[j];
   if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)inside=!inside;
  }
  return inside;
 };
 // Merge contiguous physical runs rather than restarting a light at every unit.
 // All fixtures share a single axis per connected run, including stepped uppers.
 type Run={start:number;end:number;depth:number;upperDepth:number};
 const runs=(boxes:typeof project.walls[number]['boxes']):Run[]=>{
  const out:Run[]=[];
  for(const b of [...boxes].sort((a,b)=>a.offsetX-b.offsetX)){
   const last=out.at(-1),start=b.offsetX,end=start+b.width,high=b.type!=='base'?b.depth:0;
   if(last&&start<=last.end+3){last.end=Math.max(last.end,end);last.depth=Math.max(last.depth,b.depth);last.upperDepth=Math.max(last.upperDepth,high);}
   else out.push({start,end,depth:b.depth,upperDepth:high});
  }return out;
 };
 // Clip straight runs to the actual ceiling outline; do not lose an entire
 // strip merely because an endpoint crosses the room/selected region.
 const clipped=(a:Point,b:Point)=>{
  const length=Math.hypot(b.x-a.x,b.y-a.y),segments:{a:Point;b:Point}[]=[];
  if(length<2)return segments;
  const count=Math.max(2,Math.ceil(length/5));let first:Point|undefined,last:Point|undefined;
  for(let i=0;i<=count;i++){
   const p={x:a.x+(b.x-a.x)*i/count,y:a.y+(b.y-a.y)*i/count};
   if(fits(p)){first??=p;last=p;}
   else if(first&&last){if(Math.hypot(last.x-first.x,last.y-first.y)>=15)segments.push({a:first,b:last});first=last=undefined;}
  }
  if(first&&last&&Math.hypot(last.x-first.x,last.y-first.y)>=15)segments.push({a:first,b:last});
  return segments;
 };
 for(const w of project.walls){
  if(w.cabinetAxis&&(!w.island||w.island.sideDecor||w.island.edgeModule)||w.island?.secondary)continue;
  const v=getWallVectors(w),at=(x:number,depth:number)=>({x:w.x1Cm+x*v.tx+depth*v.nx,y:w.y1Cm+x*v.ty+depth*v.ny});
  const cabinets=w.boxes.filter(b=>!b.cornerAssemblyOwnerId&&!b.linkedToBoxId&&['base','wall','wall-deep','tall','fridge'].includes(b.type));
  if(!w.cabinetAxis){
   for(const run of runs(cabinets)){
    if(run.end-run.start<35)continue;
    // The hidden light is slightly in front of the cabinet crown, not on the wall.
    // A tall cabinet reaching the ceiling cannot hide the luminous line behind its own face.
    const offset=(run.upperDepth||run.depth)+9;
    coves.push(...clipped(at(run.start+8,offset),at(run.end-8,offset)));
   }
  }
  const base=cabinets.filter(b=>b.type==='base');
  for(const run of runs(base)){
   if(run.end-run.start<40)continue;
   const offset=w.island?run.depth/2:run.depth+20,margin=Math.min(32,(run.end-run.start)/4);
   const start=run.start+margin,end=run.end-margin;
   const count=Math.max(1,Math.round((end-start)/85)+1);
   for(let i=0;i<count;i++){
    const p=at(count===1?(start+end)/2:start+(end-start)*i/(count-1),offset);
    if(fits(p)&&!spots.some(q=>Math.hypot(p.x-q.x,p.y-q.y)<50))spots.push(p);
   }
   if(end-start>45)lines.push(...clipped(at(start,offset),at(end,offset)));
  }
 }
 if(!spots.length&&poly.length>=3){const p={x:poly.reduce((s,p)=>s+p.x,0)/poly.length,y:poly.reduce((s,p)=>s+p.y,0)/poly.length};if(fits(p))spots.push(p);}
 return {poly,spots,lines,coves};
}
