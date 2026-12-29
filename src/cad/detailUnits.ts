import {decorPolygon} from './detailGeometry';
import { createEmptyBox,getWallTopAlignmentCm,uid } from './doorRules';
import { analyzeCornerJunction,detectCornerJunctions } from './cornerLogic';
import { replaceUnitRange,intersects } from './replaceUnitRange';
import { validCornerAssembly } from './cornerAssembly';
import { CABINET_BOARD_CM as T } from './constants';
import type { CarcassPart } from './carcassParts';
import type { CabinetBox, CabinetDecor, DecorShape, ProjectState, Wall } from './types';
type P=[number,number];
export type DetailResult={ok:boolean;message:string;next:ProjectState};
export const failDetail=(p:ProjectState,message:string):DetailResult=>({ok:false,message,next:p});
export const okDetail=(p:ProjectState,message:string):DetailResult=>({ok:true,message,next:p});
export const selectedBox=(p:ProjectState)=>{const wall=p.walls.find(w=>w.boxes.some(b=>b.id===p.activeBoxId));return {wall,box:wall?.boxes.find(b=>b.id===p.activeBoxId)};};
const upper=(b:CabinetBox)=>b.type==='wall'||b.type==='wall-deep';
const nearEnd=(w:Wall,b:CabinetBox,end:'start'|'end')=>end==='start'?b.offsetX<110:b.offsetX+b.width>w.length-110;
export function selectedCorner(p:ProjectState){
 const {wall,box}=selectedBox(p);if(!wall||!box||wall.cabinetAxis)return;
 return detectCornerJunctions(p.walls,p.cornerOwners).filter(j=>j.wallAId===wall.id||j.wallBId===wall.id).filter(j=>{const a=p.walls.find(w=>w.id===j.wallAId)!,b=p.walls.find(w=>w.id===j.wallBId)!;return analyzeCornerJunction(a,j.wallAEnd,b,j.wallBEnd).kind==='inside-90';}).filter(j=>nearEnd(wall,box,j.wallAId===wall.id?j.wallAEnd:j.wallBEnd)).sort((a,b)=>{
 const dist=(j:typeof a)=>{const end=j.wallAId===wall.id?j.wallAEnd:j.wallBEnd;const pos=p.selectedUnit?.boxId===box.id?box.offsetX+(p.selectedUnit.startCm+p.selectedUnit.endCm)/2:box.offsetX+box.width/2;return Math.abs(pos-(end==='start'?0:wall.length));};return dist(a)-dist(b);
 })[0];
}
/** Existing cabinet tier is the context. No removal until both sides pass. */
export function applyCornerDetail(project:ProjectState,shape:'L'|'45'|'blind',tall=false):DetailResult{
 const sel=selectedBox(project),j=selectedCorner(project);
 if(!j||!sel.box)return failDetail(project,'کابینت نزدیک کنج داخلی را انتخاب کنید');
 const next=structuredClone(project);
 const a=next.walls.find(w=>w.id===j.wallAId)!,b=next.walls.find(w=>w.id===j.wallBId)!;
 const sides=[{w:a,end:j.wallAEnd},{w:b,end:j.wallBEnd}] as const;
 const existing=next.walls.flatMap(w=>w.boxes).find(x=>x.id===sel.box!.cornerAssemblyOwnerId||x.id===sel.box!.id&&x.cornerAssembly);
 if(existing?.cornerAssembly&&!tall){existing.cornerAssembly.shape=shape;if(!validCornerAssembly(existing))return failDetail(project,'ابعاد کنج برای این شکل مناسب نیست');return okDetail(next,'شکل کنج عوض شد');}
 const tier=tall?'tall':upper(sel.box)?sel.box.type:'base';
 const get=(s:typeof sides[number])=>s.w.boxes.filter(q=>!q.linkedToBoxId&&nearEnd(s.w,q,s.end)&&(tier==='tall'?q.type==='base':q.type===tier)).sort((x,y)=>s.end==='start'?x.offsetX-y.offsetX:y.offsetX+y.width-x.offsetX-x.width)[0];
 const refs=sides.map(get);const sample=refs[0]??refs[1]??sel.box;
 if(tier==='base'&&refs[0]&&refs[1]&&(Math.abs(refs[0].elevY+refs[0].height-refs[1].elevY-refs[1].height)>.05||Math.abs(refs[0].countertopCm-refs[1].countertopCm)>.05||Math.abs(refs[0].plinth-refs[1].plinth)>.05))return failDetail(project,'ارتفاع صفحه یا پاخور دو ردیف کنج هماهنگ نیست');
 const depths=refs.map(q=>q?.depth??sample.depth);
 const widths=[depths[1]+40,depths[0]+40];
 const elev=tall?0:sample.elevY,top=tall?Math.min(a.height,b.height,Math.max(getWallTopAlignmentCm(a,next.walls,next.settings),getWallTopAlignmentCm(b,next.walls,next.settings))):sample.elevY+sample.height;
 if(tall){
   // A prior physical corner may be replaced as one object, never just its proxy.
   const remove=new Set<string>();for(const s of sides)for(const q of s.w.boxes)if(q.cornerAssembly&&nearEnd(s.w,q,s.end)){const other=sides.find(z=>z.w.id!==s.w.id)!;if(other.w.boxes.some(x=>x.id===q.cornerAssembly!.returnBoxId&&nearEnd(other.w,x,other.end))){remove.add(q.id);remove.add(q.cornerAssembly.returnBoxId);}}
   for(const w of next.walls)w.boxes=w.boxes.filter(q=>!remove.has(q.id));
 }
 const boxes=sides.map((s,i)=>{
   const q=createEmptyBox(tier,s.end==='start'?0:s.w.length-widths[i],widths[i],{settings:next.settings});
   q.height=top-elev;q.elevY=elev;q.depth=depths[i];if(tier==='base'){q.plinth=sample.plinth;q.countertopCm=sample.countertopCm;q.plinthStockLimitCm=(refs[i]??sample).plinthStockLimitCm;}q.finish=(refs[i]??sample).finish;q.preferredHandleStyle=sample.preferredHandleStyle;q.preferredDoorStyle=sample.preferredDoorStyle;q.name=shape==='blind'?'کنج کور':shape==='45'?'کنج ۴۵°':'کنج L';return q;
 });
 const [owner,proxy]=boxes;owner.cornerAssembly={shape,side:j.wallAEnd==='start'?'left':'right',returnLengthCm:proxy.width,returnDepthCm:proxy.depth,shelfCount:tall?4:1,returnBoxId:proxy.id};proxy.cornerAssemblyOwnerId=owner.id;
 if(!validCornerAssembly(owner))return failDetail(project,'ابعاد برای کنج کافی نیست');
 for(const [i,s] of sides.entries()){
   const q=boxes[i];const error=replaceUnitRange(next,s.w,{start:q.offsetX,end:q.offsetX+q.width,bottom:elev,top});if(error)return failDetail(project,error);
 }
 for(const [i,s] of sides.entries())s.w.boxes.push(boxes[i]);
 next.cornerOwners[j.key]=a.id;next.activeWallId=a.id;next.activeBoxId=owner.id;next.selectedUnit=null;next.selectedDoorId=null;
 return okDetail(next,'کنج ساخته شد؛ یونیت‌های مجاور دوباره محاسبه می‌شوند');
}
export {decorPolygon} from './detailGeometry';
export function buildDecorParts(b:CabinetBox):CarcassPart[]{
 const o=b.decor!,w=b.width,d=b.depth,h=b.height-b.plinth-b.countertopCm,p=decorPolygon(b);
 const flat=(id:string,kind:CarcassPart['kind'],y:number):CarcassPart=>({id,kind,stock:[0,y,0,w,y+T,d],solids:[],grooves:[],planPolygonXZ:p});
 const panel=(id:string,s:P,e:P):CarcassPart=>({id,kind:'trim-front',stock:[0,T,0,Math.hypot(e[0]-s[0],e[1]-s[1]),h-T,T],solids:[],grooves:[],panelSegmentXZ:[s,e]});
 const parts=[flat('decor-floor','floor',0),flat('decor-top','roof',h-T),...Array.from({length:o.shelves},(_,i)=>flat('decor-shelf-'+i,'shelf',(h-T)*(i+1)/(o.shelves+1))),panel('decor-back',[0,T/2],[w,T/2])];
 if(o.side!=='left'||o.shape==='square')parts.push(panel('decor-left',[T/2,T],[T/2,d]));
 if(o.side!=='right'||o.shape==='square')parts.push(panel('decor-right',[w-T/2,T],[w-T/2,d]));
 if(o.glass)for(const [i,door] of b.doors.entries()){
   const bands=Math.ceil(h/190),x=door.startCm+.3,z=door.startCm+door.widthCm-.3;
   for(let j=0;j<bands;j++){
     const low=h*j/bands+.3,high=h*(j+1)/bands-.3,k='decor-glass-frame-'+i+'-'+j;
     for(const [id,a,e,y,Y] of [[k+'-l',x,x+4,low,high],[k+'-r',z-4,z,low,high],[k+'-b',x+4,z-4,low,low+4],[k+'-t',x+4,z-4,high-4,high]] as [string,number,number,number,number][]){
       if(e>a&&Y>y)parts.push({id,kind:'trim-front',stock:[0,y,0,e-a,Y,T],solids:[],grooves:[],panelSegmentXZ:[[a,d],[e,d]]});
     }
   }
 }
 return parts;
}
function configure(b:CabinetBox,o:CabinetDecor){
 b.decor=o;b.liveUnitLayout=false;b.units=undefined;b.unitDividers=[];b.shelves=[];b.handles=[];b.doors=[];b.wardrobePlan=undefined;
 if(o.glass){const count=Math.ceil(b.width/60);for(let i=0;i<count;i++){const s=+(b.width*i/count).toFixed(2),e=+(b.width*(i+1)/count).toFixed(2);b.doors.push({id:uid('door'),startCm:s,widthCm:e-s,kind:'door',doorStyle:'glass',drawerRatios:[],hingeSide:i%2?'right':'left'});}}
}
export function applyDecorDetail(project:ProjectState,shape:DecorShape,options:Partial<Pick<CabinetDecor,'shelves'|'glass'|'light'>>={}):DetailResult{
 const next=structuredClone(project),{wall,box}=selectedBox(next);
 if(!wall||!box)return failDetail(project,'یک یونیت را انتخاب کنید');
 if(box.decor){const o={...box.decor,shape,...options};if(o.shape!=='square'&&o.side==='middle')return failDetail(project,'شکل منحنی فقط در انتهای ردیف');if(o.shape!=='square')o.glass=false;configure(box,o);return okDetail(next,'تنظیمات دکور اعمال شد');}
 if(box.type==='fridge'||box.cornerAssembly||box.cornerAssemblyOwnerId||box.linkedToBoxId||box.steppedGroupId)return failDetail(project,'این کابینت به ساختار دیگری متصل است');
 const selected=next.selectedUnit?.boxId===box.id?next.selectedUnit:undefined;
 const door=box.doors.find(d=>d.id===next.selectedDoorId);
 const owning=door?box.units?.find(u=>door.startCm>=u.startCm-.05&&door.startCm+door.widthCm<=u.endCm+.05):undefined;
 if(!selected&&!owning&&(box.units?.length??0)>1)return failDetail(project,'یک یونیت یا درِ آن را انتخاب کنید؛ نه کل ردیف');
 const unit=selected??owning??{startCm:0,endCm:box.width};
 if(unit.endCm-unit.startCm>120)return failDetail(project,'عرض دکور را ابتدا به یونیت حداکثر ۱۲۰ سانتی تقسیم کنید');
 const start=box.offsetX+unit.startCm,end=box.offsetX+unit.endCm;
 const peer=wall.boxes.filter(b=>b.id!==box.id&&intersects(b.elevY,b.elevY+b.height,box.elevY,box.elevY+box.height));
 const left=unit.startCm<.05&&!peer.some(b=>Math.abs(b.offsetX+b.width-start)<1),right=unit.endCm>=box.width-.05&&!peer.some(b=>Math.abs(b.offsetX-end)<1);
 const side=left&&!right?'left':right?'right':'middle';
 if(shape!=='square'&&side==='middle')return failDetail(project,'ربع‌دایره و پخ فقط برای انتهای آزاد ردیف هستند');
 const made=createEmptyBox(box.type,start,end-start,{settings:next.settings});
 Object.assign(made,{name:'یونیت دکور',height:box.height,depth:box.depth,elevY:box.elevY,plinth:box.plinth,countertopCm:box.countertopCm,finish:box.finish,preferredDoorStyle:box.preferredDoorStyle});
 const err=replaceUnitRange(next,wall,{start,end,bottom:box.elevY,top:box.elevY+box.height},box.id);if(err)return failDetail(project,err);
 configure(made,{shape,side,shelves:Math.max(0,Math.min(8,options.shelves??(box.type==='tall'?4:2))),glass:shape==='square'&&!!options.glass,light:!!options.light});
 wall.boxes.push(made);made.smartGenerated=false;next.activeBoxId=made.id;next.activeWallId=wall.id;next.selectedUnit=null;next.selectedDoorId=null;return okDetail(next,'یونیت دکور ساخته شد');
}
