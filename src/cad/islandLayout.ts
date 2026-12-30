import {createFreestandingRun,type FreeRunPoint} from './cabinetPlacement';
import {getWallVectors} from './cornerLogic';
import {deriveFloorPolygon} from './floorPolygon';
import {CABINET_BOARD_CM as T,DEFAULT_PROJECT_SETTINGS} from './constants';
import type {CarcassPart} from './carcassParts';
import type {CabinetBox,ProjectState,Wall,IslandEdge,IslandEdgeKind,IslandEdgeSpec} from './types';
import {failDetail,okDetail,selectedBox,type DetailResult} from './detailUnits';
import {uid,createWall,createEmptyBox} from './doorRules';
import {regionContains,type KitchenRegion} from './kitchenRegion';
import {liveBayFronts,unitToBay,resolveCabinetUnits} from './liveUnitLayout';
import {diningFootprint} from './diningLayout';
type P={x:number;y:number};
const world=(w:Wall,x:number,z:number):P=>{const v=getWallVectors(w);return{x:w.x1Cm+v.tx*x+v.nx*z,y:w.y1Cm+v.ty*x+v.ny*z};};
export const polygon=(w:Wall,x0:number,x1:number,z0:number,z1:number)=>[world(w,x0,z0),world(w,x1,z0),world(w,x1,z1),world(w,x0,z1)];
const cross=(a:P,b:P,c:P)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
export function inside(p:P,poly:P[]){let hit=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if(Math.abs(cross(a,b,p))<.01&&p.x>=Math.min(a.x,b.x)-.01&&p.x<=Math.max(a.x,b.x)+.01&&p.y>=Math.min(a.y,b.y)-.01&&p.y<=Math.max(a.y,b.y)+.01)return true;if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)hit=!hit;}return hit;}
const segDistance=(p:P,a:P,b:P)=>{const dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy,t=l?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/l)):0;return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy);};
export const distance=(a:P[],b:P[])=>Math.min(...a.flatMap(p=>b.map((q,i)=>segDistance(p,q,b[(i+1)%b.length]))),...b.flatMap(p=>a.map((q,i)=>segDistance(p,q,a[(i+1)%a.length]))));
export function overlap(a:P[],b:P[]){for(const p of [a,b])for(let i=0;i<p.length;i++){const x=p[(i+1)%p.length].x-p[i].x,y=p[(i+1)%p.length].y-p[i].y;const length=Math.hypot(x,y)||1;const dot=(q:P)=>(-y*q.x+x*q.y)/length;const u=a.map(dot),v=b.map(dot);if(Math.min(Math.max(...u),Math.max(...v))-Math.max(Math.min(...u),Math.min(...v))<=.05)return false;}return true;}
export const islandEdges: IslandEdge[]=['front','back','left','right'];
export function edgeOf(w:Wall,edge:IslandEdge):IslandEdgeSpec{
 const o=w.island;if(!o)return {kind:'open'};
 if(o.edges?.[edge])return o.edges[edge]!;
 return {kind:edge==='front'?'doors':edge==='back'?(o.overhangCm?'breakfast':o.finished?'panel':'open'):edge==='left'?(o.attached?'open':o.waterfallLeft?'waterfall':o.finished?'panel':'open'):(o.waterfallRight?'waterfall':o.finished?'panel':'open'),extensionCm:edge==='back'?o.overhangCm:undefined};
}
export function edgeExtension(w:Wall,edge:IslandEdge){const e=edgeOf(w,edge);return e.kind==='breakfast'?Math.max(20,Math.min(100,e.extensionCm??(edge==='left'||edge==='right'?65:30))):e.kind==='waterfall'?Math.max(2,w.boxes[0]?.countertopCm??2):0;}
export function islandFootprint(w:Wall){const d=Math.max(0,...w.boxes.map(b=>b.depth));if(w.island?.edgeModule||w.island?.sideDecor)return polygon(w,0,w.length,0,d);
 if(w.island?.secondary)return polygon(w,0,w.length,0,d+2);
 return polygon(w,-edgeExtension(w,'left'),w.length+edgeExtension(w,'right'),-edgeExtension(w,'back'),d+Math.max(2,edgeExtension(w,'front')));}
export function islandBodyFootprint(w:Wall){return polygon(w,0,w.length,0,Math.max(0,...w.boxes.map(b=>b.depth)));}
const moduleGeometry=(w:Wall,edge:IslandEdge)=>{
 const d=Math.max(...w.boxes.map(b=>b.depth)),len=w.length;
 // Axis with positive normal facing OUT. Each module has its own ordinary physical cabinet bays.
 const [a,b]=edge==='front'?[world(w,0,d),world(w,len,d)]:edge==='back'?[world(w,len,0),world(w,0,0)]:edge==='left'?[world(w,0,0),world(w,0,d)]:[world(w,len,d),world(w,len,0)];
 const flip=w.flipSide||1;return {a,b,flip};
};
function putAxis(w:Wall,a:P,b:P,flip:1|-1){w.x1Cm=a.x;w.y1Cm=a.y;w.x2Cm=b.x;w.y2Cm=b.y;w.angle=Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI;w.flipSide=flip;}

export function validateIsland(project:ProjectState,groupId:string):{ok:boolean;clearance:number;message:string}{
 const group=project.walls.filter(w=>w.island?.groupId===groupId),room=deriveFloorPolygon(project.walls);
 let clearance=Infinity;
 for(const w of group){
   let footprint=islandFootprint(w);
   if(group.some(q=>q.island?.secondary)&&!w.island?.edgeModule){const d=Math.max(...w.boxes.map(b=>b.depth));footprint=polygon(w,0,w.length,0,d+2);}
   if(room.length>=3){
     for(let i=0;i<footprint.length;i++){const a=footprint[i],b=footprint[(i+1)%footprint.length];for(let t=0;t<=1;t+=.1)if(!inside({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t},room))return{ok:false,clearance:0,message:'جزیره از محدودهٔ کف خارج می‌شود'};}
     if(w.island?.attached){const host=project.walls.find(q=>q.id===w.island!.attached!.wallId);for(let i=0;i<room.length;i++){const a=room[i],b=room[(i+1)%room.length];if(host&&Math.abs(cross({x:host.x1Cm,y:host.y1Cm},{x:host.x2Cm,y:host.y2Cm},a))<.1&&Math.abs(cross({x:host.x1Cm,y:host.y1Cm},{x:host.x2Cm,y:host.y2Cm},b))<.1)continue;const gap=distance(footprint,[a,b]);if(gap>.1)clearance=Math.min(clearance,gap);}}else clearance=Math.min(clearance,distance(footprint,room));
   }
   for(const other of project.walls.filter(q=>q.island?.groupId!==groupId))for(const b of other.boxes.filter(b=>w.boxes.some(q=>q.elevY+q.height>b.elevY+.05&&b.elevY+b.height>q.elevY+.05))){
     const attached=w.island?.attached,primary=w.island?.edgeModule?group.find(q=>q.id===w.island!.edgeModule!.parentWallId):undefined;const anchor=attached??primary?.island?.attached;
     const p=polygon(other,b.offsetX,b.offsetX+b.width,0,b.depth);
     if(overlap(islandBodyFootprint(w),p)||overlap(footprint,p)&&!anchor)return{ok:false,clearance:0,message:'جزیره یا اپن با کابینت موجود تداخل دارد'};
     // Contact against the actual host face is necessary. An unrelated solid may
     // never overlap the countertop either, even though the cabinet is free.
     if(anchor?.boxId===b.id)continue;
     if(overlap(footprint,p))return{ok:false,clearance:0,message:'پیش‌آمدگی اپن با کابینت موجود تداخل دارد'};
     const gap=distance(footprint,p);if(!anchor||gap>0.1)clearance=Math.min(clearance,gap);
   }
   for(const other of group.filter(q=>q.id!==w.id)){if(overlap(islandBodyFootprint(w),islandBodyFootprint(other)))return{ok:false,clearance:0,message:'اجزای جزیره با هم تداخل دارند'};}
   for(const item of w.island?.sideDecor?[]:project.diningSets??[]){const p=diningFootprint(item);if(overlap(footprint,p))return{ok:false,clearance:0,message:'جزیره یا اپن با میز یا صندلی تداخل دارد'};clearance=Math.min(clearance,distance(footprint,p));}
   for(const c of project.columns??[]){const p=[{x:c.xCm-c.widthCm/2,y:c.yCm-c.depthCm/2},{x:c.xCm+c.widthCm/2,y:c.yCm-c.depthCm/2},{x:c.xCm+c.widthCm/2,y:c.yCm+c.depthCm/2},{x:c.xCm-c.widthCm/2,y:c.yCm+c.depthCm/2}];if(overlap(footprint,p))return{ok:false,clearance:0,message:'جزیره با ستون تداخل دارد'};clearance=Math.min(clearance,distance(footprint,p));}
 }
 return {ok:true,clearance,message:clearance<90?'هشدار: فضای عبور کمتر از ۹۰ سانت است':clearance<100?'فضای عبور کمتر از ۱۰۰ سانت است':'فضای عبور مناسب است'};
}
function outcome(project:ProjectState,next:ProjectState,w:Wall,label:string):DetailResult{
 const v=validateIsland(next,w.island!.groupId);if(!v.ok)return failDetail(project,v.message);
 return okDetail(next,label+(v.clearance<100?' — '+v.message:''));
}
function select(p:ProjectState,w:Wall){p.activeWallId=w.id;p.activeBoxId=w.boxes[0].id;p.selectedDoorId=null;p.selectedUnit=null;}
export function faceIslandIntoKitchen(w:Wall,project:ProjectState){
 const v=getWallVectors(w),center={x:(w.x1Cm+w.x2Cm)/2,y:(w.y1Cm+w.y2Cm)/2};
 const candidates=project.walls.filter(q=>!q.cabinetAxis).flatMap(q=>{
  const u=getWallVectors(q);return q.boxes.filter(b=>b.type==='base').map(b=>{
   const p=world(q,b.offsetX+b.width/2,b.depth),dx=p.x-center.x,dy=p.y-center.y;
   return {dot:dx*v.nx+dy*v.ny,score:Math.hypot(dx,dy)+(1-Math.abs(u.tx*v.tx+u.ty*v.ty))*150};
  });
 }).filter(q=>Math.abs(q.dot)>5).sort((a,b)=>a.score-b.score);
 if(candidates[0]&&candidates[0].dot<0)w.flipSide=w.flipSide===1?-1:1;
}
export function createIsland(project:ProjectState,a:FreeRunPoint,b:FreeRunPoint):DetailResult{
 const next=structuredClone(project),w=createFreestandingRun(next,'base',a,b);if(!w||w.length<60)return failDetail(project,'طول جزیره حداقل ۶۰ سانت');
 faceIslandIntoKitchen(w,next);w.name='جزیره';w.island={groupId:uid('island'),overhangCm:30,waterfallLeft:false,waterfallRight:true,finished:true};
 next.walls.push(w);select(next,w);return outcome(project,next,w,'جزیره ساخته شد');
}
function layoutAttached(w:Wall,host:Wall,b:CabinetBox){
 const a=w.island!.attached!,v=getWallVectors(host),edge=a.side==='left'?b.offsetX:b.offsetX+b.width;
 const startDepth=a.mode==='return'?b.depth:0,sign=(a.side==='right'?1:-1)*(a.mode==='return'?-1:1);
 const start=world(host,edge,startDepth),end=world(host,edge,startDepth+w.length);
 const angle=Math.atan2(end.y-start.y,end.x-start.x)*180/Math.PI,rad=angle*Math.PI/180;
 const flip=(-Math.sin(rad)*v.tx+Math.cos(rad)*v.ty)*sign>=0?1:-1;
 putAxis(w,start,end,flip);
}
export function createPeninsula(project:ProjectState,side:'left'|'right',length=150,region?:KitchenRegion):DetailResult{
 const {wall,box}=selectedBox(project);if(!wall||!box||!['base','tall'].includes(box.type)||box.cornerAssembly||box.cornerAssemblyOwnerId||box.decor)return failDetail(project,'ابتدا لبه یونیت زمینی یا قدیِ بدون تداخل را انتخاب کنید');
 if(length<60||length>350||!Number.isFinite(length))return failDetail(project,'طول ادامه اپن باید ۶۰ تا ۳۵۰ سانت باشد');
 // A run may be connected on an exposed side or turned inward at the
 // front of a base at the room edge. Never occupy the tall oven frontage.
 const modes:('side'|'return')[]=box.type==='base'?['side','return']:['side'];
 let message='فضای مناسب برای اتصال اپن وجود ندارد';
 for(const mode of modes){
  const next=structuredClone(project),host=next.walls.find(w=>w.id===wall.id)!,b=host.boxes.find(q=>q.id===box.id)!;
  const runLength=length+(mode==='side'?b.depth:0),axis=createWall('اپن',0,0,runLength,0,1,host.height);axis.cabinetAxis=true;
  const base=createEmptyBox('base',0,runLength,{settings:next.settings});base.liveUnitLayout=true;
  if(b.type==='base'){base.height=b.height;base.plinth=b.plinth;base.countertopCm=b.countertopCm;}
  base.finish=b.finish;axis.boxes=[base];
  axis.island={groupId:uid('island'),overhangCm:0,waterfallLeft:false,waterfallRight:false,finished:true,attached:{wallId:host.id,boxId:b.id,side,mode}};
  layoutAttached(axis,host,b);
  // Prefer the free side. At a closed end, a perpendicular return begins
  // exactly at the cabinet's front; no carcass is silently carved.
  if(region&&!islandFootprint(axis).every(p=>regionContains(region,p,.1))){message='اپن از محدوده طراحی انتخاب‌شده خارج می‌شود';continue;}
  next.walls.push(axis);select(next,axis);
  const out=outcome(project,next,axis,'اپن متصل ساخته شد');if(out.ok)return out;message=out.message;
 }
 return failDetail(project,message);
}
/** A shallow, buildable side-facing shelf, anchored above a peninsula or counter. */
export function createTallSideDecor(project:ProjectState,side:'left'|'right'):DetailResult{
 const {wall,box}=selectedBox(project);if(!wall||!box||box.type!=='tall'||box.cornerAssembly||box.decor)return failDetail(project,'ابتدا کمد قدی را انتخاب کنید');
 if(project.walls.some(w=>w.island?.sideDecor&&w.island.attached?.boxId===box.id&&w.island.attached.side===side))return failDetail(project,'دکور این سمت وجود دارد');
 const next=structuredClone(project),host=next.walls.find(w=>w.id===wall.id)!,b=host.boxes.find(q=>q.id===box.id)!;
 const bottom=Math.max(b.elevY,(next.settings??DEFAULT_PROJECT_SETTINGS).baseHeightCm),height=b.elevY+b.height-bottom;
 if(height<40)return failDetail(project,'ارتفاع آزاد کنار کمد کافی نیست');
 const axis=createWall('دکور پهلوی کمد',0,0,b.depth,0,1,host.height);axis.cabinetAxis=true;
 axis.island={groupId:uid('side-decor'),overhangCm:0,waterfallLeft:false,waterfallRight:false,finished:false,sideDecor:true,attached:{wallId:host.id,boxId:b.id,side,mode:'side'}};
 const d=createEmptyBox('wall',0,b.depth,{settings:next.settings});Object.assign(d,{name:'دکور پهلوی کمد',depth:24,height,elevY:bottom,plinth:0,countertopCm:0,finish:b.finish,decor:{shape:'square',side:'middle',shelves:3,glass:false,light:false},liveUnitLayout:false});
 axis.boxes=[d];layoutAttached(axis,host,b);next.walls.push(axis);select(next,axis);
 const v=validateIsland(next,axis.island.groupId);return v.ok?okDetail(next,'دکور پهلو ساخته شد'):failDetail(project,v.message);
}
export function islandPrimary(project:ProjectState,w:Wall){return project.walls.find(q=>q.island?.groupId===w.island?.groupId&&!q.island?.secondary&&!q.island?.edgeModule)??w;}
/** Set a perimeter role. Door/decor modules are normal, editable physical boxes. */
export function editIslandEdge(project:ProjectState,edge:IslandEdge,kind:IslandEdgeKind,extensionCm?:number):DetailResult{
 const next=structuredClone(project),selected=selectedBox(next).wall;if(!selected?.island||selected.island.sideDecor)return failDetail(project,'ابتدا اپن یا جزیره را انتخاب کنید');
 const w=islandPrimary(next,selected),o=w.island!;
 if(o.attached&&edge==='left'&&o.attached.mode!=='return'&&kind!=='open')return failDetail(project,'لبه اتصال به میزبان آزاد نیست');
 if(next.walls.some(q=>q.island?.groupId===o.groupId&&q.island.secondary))return failDetail(project,'برای ویرایش مستقل لبه‌ها ابتدا ردیف پشت‌به‌پشت را به تک‌ردیفه تبدیل کنید');
 const old=next.walls.find(q=>q.island?.edgeModule?.parentWallId===w.id&&q.island.edgeModule.edge===edge);
 const prior=edgeOf(w,edge);
 if(old&&old.appliances.length)return failDetail(project,'ابتدا تجهیزات یونیت این لبه را منتقل کنید');
 if(old&&prior.kind===kind){select(next,w);return okDetail(next,'ویژگی لبه حفظ شد');}
 if(old)next.walls=next.walls.filter(q=>q.id!==old.id);
 if(edge==='front'){
  if(kind!=='doors'&&w.appliances.length)return failDetail(project,'لبه دارای تجهیز است؛ ابتدا تجهیزات را منتقل کنید');
  if(kind!=='doors'&&!o.frontBackup)o.frontBackup=w.boxes.map(b=>({boxId:b.id,doors:structuredClone(b.doors),handles:structuredClone(b.handles),shelves:structuredClone(b.shelves),unitDividers:[...b.unitDividers],units:structuredClone(b.units),liveUnitLayout:b.liveUnitLayout,decor:structuredClone(b.decor)}));
  if(kind==='doors'&&o.frontBackup){for(const b of w.boxes){const backup=o.frontBackup.find(q=>q.boxId===b.id);if(!backup)continue;const {boxId,...state}=backup;Object.assign(b,state);}delete o.frontBackup;}
  if(kind==='doors')for(const b of w.boxes)if(!b.doors.length){b.decor=undefined;b.liveUnitLayout=true;b.units=resolveCabinetUnits(b,w,[]);b.doors=b.units.flatMap(u=>liveBayFronts(unitToBay(u),'flat',b).map(d=>({...d,unitId:u.id})));}
  if(kind!=='doors')for(const b of w.boxes){b.doors=[];b.handles=[];b.shelves=[];b.liveUnitLayout=false;b.units=undefined;b.unitDividers=[];b.decor=kind==='decor'?{shape:'square',side:'middle',shelves:2,glass:false,light:false}:undefined;}
 }else if(kind==='doors'||kind==='decor'){
  const {a,b,flip}=moduleGeometry(w,edge),len=Math.hypot(b.x-a.x,b.y-a.y);
  if(len<40)return failDetail(project,'عرض آزاد لبه برای یونیت کمتر از ۴۰ سانت است');
  const axis=createWall(kind==='decor'?'دکور لبه':'یونیت لبه',a.x,a.y,b.x,b.y,flip,w.height);axis.cabinetAxis=true;
  axis.island={groupId:o.groupId,overhangCm:0,waterfallLeft:false,waterfallRight:false,finished:false,edgeModule:{parentWallId:w.id,edge}};
  const parent=w.boxes[0],box=createEmptyBox('base',0,len,{settings:next.settings});box.height=parent.height;box.plinth=parent.plinth;box.countertopCm=parent.countertopCm;box.depth=kind==='decor'?30:35;box.finish=parent.finish;
  box.liveUnitLayout=kind==='doors';if(kind==='decor')box.decor={shape:'square',side:'middle',shelves:2,glass:false,light:false};
  axis.boxes=[box];if(kind==='doors'){box.units=resolveCabinetUnits(box,axis,[]);box.doors=box.units.flatMap(u=>liveBayFronts(unitToBay(u),'flat',box).map(d=>({...d,unitId:u.id})));}
  next.walls.push(axis);
 }
 o.edges={...o.edges,[edge]:{kind,extensionCm:kind==='breakfast'?Math.max(20,Math.min(100,extensionCm??(edge==='left'||edge==='right'?65:30))):undefined}};
 if(edge==='back')o.overhangCm=kind==='breakfast'?o.edges[edge]!.extensionCm!:0;
 if(edge==='left')o.waterfallLeft=kind==='waterfall';if(edge==='right')o.waterfallRight=kind==='waterfall';
 select(next,w);return outcome(project,next,w,'ویژگی لبه اعمال شد');
}
export type IslandEdit='double'|'single'|'waterfallLeft'|'waterfallRight'|'overhang'|'finish'|'left'|'right'|'up'|'down';
export function editIsland(project:ProjectState,action:IslandEdit):DetailResult{
 const next=structuredClone(project),{wall}=selectedBox(next);if(!wall?.island||wall.island.sideDecor)return failDetail(project,'ابتدا جزیره یا اپن را انتخاب کنید');
 const group=next.walls.filter(w=>w.island?.groupId===wall.island!.groupId),primary=islandPrimary(next,wall),o=primary.island!;
 if(action==='double'){
   if(group.length>1||o.edges)return failDetail(project,'ابتدا لبه‌های آزاد را تک‌ردیفه نگه دارید');
   if(primary.appliances.length||primary.boxes.some(b=>b.decor))return failDetail(project,'قبل از اضافه کردن ردیف دوم تجهیزات یا انتهای منحنی را بردارید');
   const second=createFreestandingRun(next,'base',{x:primary.x2Cm,y:primary.y2Cm},{x:primary.x1Cm,y:primary.y1Cm})!;
   second.flipSide=primary.flipSide;second.name='جزیره — ردیف دوم';second.boxes[0].height=primary.boxes[0].height;second.boxes[0].countertopCm=primary.boxes[0].countertopCm;
   o.overhangCm=0;second.island={...o,attached:undefined,secondary:true};next.walls.push(second);
 }else if(action==='single'){
   const second=group.find(w=>w.island?.secondary);if(!second)return failDetail(project,'جزیره تک‌ردیفه است');
   if(second.appliances.length||second.boxes.some(b=>b.doors.length||b.shelves.length||b.decor))return failDetail(project,'ابتدا محتویات ردیف دوم را پاک کنید');
   next.walls=next.walls.filter(w=>w.id!==second.id);select(next,primary);
 }else if(action==='overhang'||action==='finish'||action==='waterfallLeft'||action==='waterfallRight'){
   if(o.edges&&action!=='finish'){const edge=action==='overhang'?'back':action==='waterfallLeft'?'left':'right',kind=action==='overhang'?'breakfast':'waterfall';return editIslandEdge(project,edge,edgeOf(primary,edge).kind===kind?'open':kind);}
   if(action==='overhang'&&group.length>1)return failDetail(project,'پیش‌آمدگی پشت در جزیره دوطرفه آزاد نیست');
   const key=action==='finish'?'finished':action;
   const value=action==='overhang'?(o.overhangCm?0:30):!o[key as 'finished'|'waterfallLeft'|'waterfallRight'];
   for(const q of group){if(action==='overhang')q.island!.overhangCm=value as number;else q.island![key as 'finished'|'waterfallLeft'|'waterfallRight']=value as boolean;}
 }else{
   if(o.attached)return failDetail(project,'اپن به کابینت متصل است؛ موقعیت میزبان را تغییر دهید');
   const [dx,dy]={left:[-10,0],right:[10,0],up:[0,-10],down:[0,10]}[action];
   for(const q of group){q.x1Cm+=dx;q.x2Cm+=dx;q.y1Cm+=dy;q.y2Cm+=dy;}
 }
 return outcome(project,next,primary,'تنظیمات جزیره اعمال شد');
}
/** Keep attached axes and both rows together on every normal editor commit. */
export function synchronizeIslandGroups(p:ProjectState){
 for(const w of p.walls.filter(w=>w.island?.attached)){
   const o=w.island!,a=o.attached!,host=p.walls.find(q=>q.id===a.wallId),b=host?.boxes.find(q=>q.id===a.boxId);
   if(!host||!b){if(!o.sideDecor)delete o.attached;continue;}
   if(o.sideDecor){const d=w.boxes[0];if(d){w.length=b.depth;d.width=b.depth;d.elevY=Math.max(b.elevY,(p.settings??DEFAULT_PROJECT_SETTINGS).baseHeightCm);d.height=Math.max(40,b.elevY+b.height-d.elevY);}}
   layoutAttached(w,host,b);
 }
 for(const w of p.walls.filter(w=>w.island?.secondary)){
   const first=p.walls.find(q=>q.island?.groupId===w.island!.groupId&&!q.island.secondary&&!q.island.edgeModule);if(!first){delete w.island!.secondary;continue;}
   w.x1Cm=first.x2Cm;w.y1Cm=first.y2Cm;const v=getWallVectors(first);w.x2Cm=w.x1Cm-v.tx*w.length;w.y2Cm=w.y1Cm-v.ty*w.length;w.angle=first.angle+180;w.flipSide=first.flipSide;
 }
 for(const w of p.walls.filter(w=>w.island?.edgeModule)){
  const m=w.island!.edgeModule!,host=p.walls.find(q=>q.id===m.parentWallId);if(!host)continue;const {a,b,flip}=moduleGeometry(host,m.edge),length=Math.hypot(b.x-a.x,b.y-a.y);
  const oldLength=w.length;putAxis(w,a,b,flip);w.length=length;
  if(w.boxes.length===1&&Math.abs(oldLength-length)>.05)w.boxes[0].width=length;
 }
 p.walls=p.walls.filter(w=>(!w.island?.edgeModule||p.walls.some(q=>q.id===w.island!.edgeModule!.parentWallId))&&(!w.island?.sideDecor||p.walls.some(q=>q.id===w.island!.attached?.wallId&&q.boxes.some(b=>b.id===w.island!.attached?.boxId))));
}
export function invalidIslandChange(before:ProjectState,after:ProjectState){
 const signature=(p:ProjectState)=>JSON.stringify([p.walls.map(w=>[w.id,w.x1Cm,w.y1Cm,w.x2Cm,w.y2Cm,w.flipSide,w.island&&[w.island.groupId,w.island.attached,w.island.edges,w.island.overhangCm,w.island.waterfallLeft,w.island.waterfallRight],w.boxes.map(b=>[b.id,b.offsetX,b.width,b.depth,b.elevY,b.height])]),p.columns,p.diningSets]);
 if(signature(before)===signature(after))return undefined;
 const ids=[...new Set(after.walls.flatMap(w=>w.island?[w.island.groupId]:[]))];
 for(const id of ids){const result=validateIsland(after,id);if(!result.ok){const old=before.walls.some(w=>w.island?.groupId===id)?validateIsland(before,id):undefined;if(!old||old.ok)return result.message;}}
 return undefined;
}
export function islandBoardParts(b:CabinetBox,w:Wall,all:Wall[]=[w]):CarcassPart[]{
 const o=w.island;if(!o||o.edgeModule||b.decor)return [];
 const h=b.height-b.plinth-b.countertopCm,low=-b.plinth,d=b.depth;
 const result:CarcassPart[]=[];
 const panel=(id:string,s:[number,number],e:[number,number])=>result.push({id,kind:'trim-front',stock:[0,low,0,Math.hypot(e[0]-s[0],e[1]-s[1]),h,T],grooves:[],solids:[],panelSegmentXZ:[s,e]});
 const back=edgeOf(w,'back').kind,front=edgeOf(w,'front').kind;
 if(!all.some(q=>q.id!==w.id&&q.island?.groupId===o.groupId&&!q.island.edgeModule)&&(back==='panel'||back==='breakfast'&&o.finished))panel('island-back',[0,-T/2],[b.width,-T/2]);
 if(front==='panel'||front==='breakfast')panel('island-front',[0,d+T/2],[b.width,d+T/2]);
 if(b.offsetX<.05&&edgeOf(w,'left').kind==='panel')panel('island-end-l',[-T/2,0],[-T/2,d]);
 if(b.offsetX+b.width>=w.length-.05&&edgeOf(w,'right').kind==='panel')panel('island-end-r',[b.width+T/2,0],[b.width+T/2,d]);
 return result;
}
/** A continuous slab for an ordinary unbroken, equipment-free island group.
 * Shaped/punctured runs use their own existing exact countertop geometry. */
export function islandSlab(w:Wall,all:Wall[]){
 if(!w.island||w.island.secondary||w.island.edgeModule)return null;
 const peers=all.filter(q=>q.island?.groupId===w.island!.groupId&&!q.island.edgeModule);
 const b=w.boxes[0];if(!b||!b.countertopCm||peers.some(q=>q.appliances.some(a=>a.kind==='sink')||q.boxes.some(x=>x.decor||x.type!=='base'||Math.abs(x.height-b.height)>.05||Math.abs(x.countertopCm-b.countertopCm)>.05)||Math.abs(q.length-w.length)>.05||Math.abs(q.boxes.reduce((s,x)=>s+x.width,0)-q.length)>.05))return null;
 const other=peers.find(q=>q.id!==w.id);
 const host=w.island.attached&&all.find(q=>q.id===w.island!.attached!.wallId)?.boxes.find(x=>x.id===w.island!.attached!.boxId);
 return {attachInset:host&&w.island.attached?.mode!=='return'?host.depth:0,width:w.length,depth:Math.max(...w.boxes.map(x=>x.depth))+2,back:other?Math.max(...other.boxes.map(x=>x.depth))+2:w.island.overhangCm,top:b.elevY+b.height,thickness:b.countertopCm};
}

/** Transform the whole free island, not independent cabinet meshes. */
export function transformIsland(project:ProjectState,action:'rotate'|'mirror'):DetailResult{
 const next=structuredClone(project),{wall}=selectedBox(next);
 if(!wall?.island||wall.island.attached||wall.island.sideDecor)return failDetail(project,'ابتدا جزیره آزاد را انتخاب کنید');
 const w=islandPrimary(next,wall),o=w.island!;
 if(o.attached)return failDetail(project,'اپن متصل قابل چرخش آزاد نیست');
 if(action==='rotate'){
   const footprint=islandFootprint(w),cx=footprint.reduce((n,p)=>n+p.x,0)/footprint.length,cy=footprint.reduce((n,p)=>n+p.y,0)/footprint.length;
   const rotate=(x:number,y:number)=>({x:cx-y+cy,y:cy+x-cx});
   const a=rotate(w.x1Cm,w.y1Cm),b=rotate(w.x2Cm,w.y2Cm);w.x1Cm=a.x;w.y1Cm=a.y;w.x2Cm=b.x;w.y2Cm=b.y;w.angle=(w.angle+90)%360;
 }else{w.flipSide=w.flipSide===-1?1:-1;}
 synchronizeIslandGroups(next);select(next,w);return outcome(project,next,w,'تبدیل جزیره اعمال شد');
}
