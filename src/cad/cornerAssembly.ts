import { CABINET_BOARD_CM as T } from './constants';
import type { CabinetBox } from './types';
import type { CarcassPart, StockCuboid } from './carcassParts';
import { maxHingedDoorCm } from './wardrobeGeometry';

type Point=[number,number];
export function cornerAssemblyPlan(box:CabinetBox){
  const c=box.cornerAssembly!;
  const a=box.width,b=c.returnLengthCm,da=box.depth,db=c.returnDepthCm;
  const p:Point[]=c.shape!=='45'?[[0,0],[a,0],[a,da],[db,da],[db,b],[0,b]]:
    [[0,0],[a,0],[a,da],[db,b],[0,b]];
  const mirror=(v:Point):Point=>[c.side==='left'?v[0]:a-v[0],v[1]];
  const fronts:[Point,Point][]=c.shape!=='45'?[[[a,da],[db,da]],[[db,da],[db,b]]]:[[[a,da],[db,b]]];
  return {polygon:p.map(mirror),fronts:fronts.map(([s,e])=>[mirror(s),mirror(e)] as [Point,Point]),mirror};
}
/**
 * Base counter follows the two straight worktop runs. Only 45 has a dedicated
 * polygon. Front overhang matches the neighboring straight slab (2 cm).
 */
export function cornerCountertopPolygons(box:CabinetBox):{polygon:Point[];run:'primary'|'return'|'diagonal'}[]{
 const c=box.cornerAssembly;if(!c||box.type!=='base'||box.countertopCm<=0)return [];
 const a=box.width,b=c.returnLengthCm,da=box.depth+2,db=c.returnDepthCm+2,{mirror}=cornerAssemblyPlan(box);
 const section=(p:Point[],run:'primary'|'return'|'diagonal')=>({polygon:p.map(mirror),run});
 if(c.shape==='45')return[section([[0,0],[a,0],[a,da],[db,b],[0,b]],'diagonal')];
 return[section([[0,0],[a,0],[a,da],[0,da]],'primary'),section([[0,da],[db,da],[db,b],[0,b]],'return')];
}
export function validCornerAssembly(box:CabinetBox){
  const c=box.cornerAssembly;if(!c)return false;
  const a=box.width-c.returnDepthCm,b=c.returnLengthCm-box.depth;
  return a>=35&&b>=35&&(c.shape!=='45'?a<=60&&b<=60:Math.abs(a-b)<.05&&Math.hypot(a,b)<=60);
}
export function buildCornerAssemblyParts(box:CabinetBox):CarcassPart[]{
  if(!validCornerAssembly(box))return [];
  const c=box.cornerAssembly!,w=box.width,b=c.returnLengthCm,d=box.depth,db=c.returnDepthCm;
  const h=box.height-box.plinth-box.countertopCm,p:CarcassPart[]=[];
  const {polygon,fronts,mirror}=cornerAssemblyPlan(box);
  const horizontal=(id:string,kind:CarcassPart['kind'],y:number,poly:Point[])=>{
    const xs=poly.map(v=>v[0]),zs=poly.map(v=>v[1]);
    const stock:StockCuboid=[Math.min(...xs),y,Math.min(...zs),Math.max(...xs),y+T,Math.max(...zs)];
    p.push({id,kind,stock,solids:[],grooves:[],planPolygonXZ:poly});
  };
  const segment=(id:string,kind:CarcassPart['kind'],s:Point,e:Point,y:number,Y:number,t=T)=>{
    const width=Math.hypot(e[0]-s[0],e[1]-s[1]);
    if(width<=.05||Y<=y)return;
    const stock:StockCuboid=[0,y,0,width,Y,t];
    p.push({id,kind,stock,solids:[],grooves:[],panelSegmentXZ:[s,e]});
  };
  horizontal('corner-floor','floor',0,polygon);
  if(box.type!=='base')horizontal('corner-roof','roof',h-T,polygon);
  else{
    // Wall-facing top braces, leaving the top open under the countertop.
    segment('corner-top-a','brace',mirror([T,T]),mirror([w-T,T]),h-8,h);
    segment('corner-top-b','brace',mirror([T,T*2]),mirror([T,b-T]),h-8,h);
  }
  segment('corner-side-a','trim-front',mirror([w-T/2,0]),mirror([w-T/2,d]),T,h-T);
  segment('corner-side-b','trim-front',mirror([0,b-T/2]),mirror([db,b-T/2]),T,h-T);
  // Two joined back panels, no double partition in the accessible corner.
  segment('corner-back-a','trim-front',mirror([0,T/2]),mirror([w-T,T/2]),T,h-T);
  segment('corner-back-b','trim-front',mirror([T/2,T]),mirror([T/2,b-T]),T,h-T);
  const cap=maxHingedDoorCm(box),bands=Math.ceil(h/cap);
  const inner:Point[]=(c.shape!=='45'?[[T,T],[w-T,T],[w-T,d-T],[db-T,d-T],[db-T,b-T],[T,b-T]]:
    [[T,T],[w-T,T],[w-T,d-T],[db-T,b-T],[T,b-T]]).map(v=>mirror(v as Point));
  const dividers=Array.from({length:bands-1},(_,i)=>h*(i+1)/bands-T/2);
  for(const [i,y] of dividers.entries())horizontal('corner-height-divider-'+i,'shelf',y,inner);
  for(let i=1;i<=c.shelfCount;i++){
    const y=(h-T)*i/(c.shelfCount+1);
    if(!dividers.some(v=>Math.abs(v-y)<T))horizontal('corner-shelf-'+i,'shelf',y,inner);
  }
  const inset=4+T/2;
 const kicks:[Point,Point][]=c.shape==='45'?[[mirror([w,d-inset]),mirror([db-inset,b])]]:[[mirror([w,d-inset]),mirror([db-inset,d-inset])],[mirror([db-inset,d-inset]),mirror([db-inset,b])]];
 for(const [i,[s,e]] of fronts.entries()){
    if(c.shape==='blind'&&i===1){segment('corner-blind-face','trim-front',s,e,0,h);if(box.plinth>0)segment('corner-plinth-'+i,'plinth',kicks[i][0],kicks[i][1],-box.plinth,0);continue;}
    const len=Math.hypot(e[0]-s[0],e[1]-s[1]),gap=.3/len;
    const a:Point=[s[0]+(e[0]-s[0])*gap,s[1]+(e[1]-s[1])*gap],z:Point=[e[0]+(s[0]-e[0])*gap,e[1]+(s[1]-e[1])*gap];
    for(let j=0;j<bands;j++)segment('corner-door-'+i+'-'+j,'corner-door',a,z,h*j/bands+.3,h*(j+1)/bands-.3);
    if(box.plinth>0)segment('corner-plinth-'+i,'plinth',kicks[i][0],kicks[i][1],-box.plinth,0);
  }
  return p;
}
