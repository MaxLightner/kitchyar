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
 for(const w of project.walls){
  if(w.cabinetAxis&&!w.island||w.island?.secondary)continue;
  const v=getWallVectors(w);
  if(!w.cabinetAxis){
   const cabinets=w.boxes.filter(b=>!b.cornerAssemblyOwnerId&&!b.cornerAssembly&&!b.linkedToBoxId&&['base','wall','wall-deep','tall','fridge'].includes(b.type));
   const seams=[...new Set(cabinets.flatMap(b=>[b.offsetX,b.offsetX+b.width]))].sort((a,b)=>a-b);
   let run:{start:number;end:number;depth:number}|undefined;const runs:typeof run[]=[];
   for(let i=0;i<seams.length-1;i++){const start=seams[i],end=seams[i+1],mid=(start+end)/2;
    const covering=cabinets.filter(b=>mid>=b.offsetX&&mid<=b.offsetX+b.width);if(!covering.length){if(run)runs.push(run);run=undefined;continue;}
    const high=covering.filter(b=>b.type!=='base');const depth=Math.max(...(high.length?high:covering).map(b=>b.depth))+12;
    if(run&&Math.abs(run.depth-depth)<1&&Math.abs(run.end-start)<.1)run.end=end;else{if(run)runs.push(run);run={start,end,depth};}
   }if(run)runs.push(run);
   for(const s of runs){if(!s||s.end-s.start<30)continue;const pos=(x:number)=>({x:w.x1Cm+x*v.tx+s.depth*v.nx,y:w.y1Cm+x*v.ty+s.depth*v.ny});
    const a=pos(s.start+8),b=pos(s.end-8);if(fits(a)&&fits(b)&&fits(pos((s.start+s.end)/2)))coves.push({a,b});
   }
  }
  for(const b of w.boxes.filter(b=>b.type==='base'&&!b.cornerAssemblyOwnerId&&!b.cornerAssembly)){
   const pos=(x:number)=>({x:w.x1Cm+x*v.tx+(w.island?b.depth/2:b.depth+22)*v.nx,y:w.y1Cm+x*v.ty+(w.island?b.depth/2:b.depth+22)*v.ny});
   const start=b.offsetX+25,end=b.offsetX+b.width-25;if(end<=start)continue;
   const count=Math.max(1,Math.round((end-start)/85));
   for(let i=0;i<count;i++){const p=pos(start+(end-start)*(i+.5)/count);if(fits(p)&&!spots.some(q=>Math.hypot(p.x-q.x,p.y-q.y)<45))spots.push(p);}
   const a=pos(start),z=pos(end);if(fits(a)&&fits(z)&&fits(pos((start+end)/2))&&end-start>55)lines.push({a,b:z});
  }
 }
 if(!spots.length&&poly.length>=3){const p={x:poly.reduce((s,p)=>s+p.x,0)/poly.length,y:poly.reduce((s,p)=>s+p.y,0)/poly.length};if(fits(p))spots.push(p);}
 return {poly,spots,lines,coves};
}
