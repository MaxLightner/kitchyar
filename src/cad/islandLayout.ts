import {createFreestandingRun,type FreeRunPoint} from './cabinetPlacement';
import {getWallVectors} from './cornerLogic';
import {deriveFloorPolygon} from './floorPolygon';
import {CABINET_BOARD_CM as T} from './constants';
import type {CarcassPart} from './carcassParts';
import type {CabinetBox,ProjectState,Wall} from './types';
import {failDetail,okDetail,selectedBox,type DetailResult} from './detailUnits';
import {uid} from './doorRules';
import {diningFootprint} from './diningLayout';
type P={x:number;y:number};
const world=(w:Wall,x:number,z:number):P=>{const v=getWallVectors(w);return{x:w.x1Cm+v.tx*x+v.nx*z,y:w.y1Cm+v.ty*x+v.ny*z};};
export const polygon=(w:Wall,x0:number,x1:number,z0:number,z1:number)=>[world(w,x0,z0),world(w,x1,z0),world(w,x1,z1),world(w,x0,z1)];
const cross=(a:P,b:P,c:P)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
export function inside(p:P,poly:P[]){let hit=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if(Math.abs(cross(a,b,p))<.01&&p.x>=Math.min(a.x,b.x)-.01&&p.x<=Math.max(a.x,b.x)+.01&&p.y>=Math.min(a.y,b.y)-.01&&p.y<=Math.max(a.y,b.y)+.01)return true;if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)hit=!hit;}return hit;}
const segDistance=(p:P,a:P,b:P)=>{const dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy,t=l?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/l)):0;return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy);};
export const distance=(a:P[],b:P[])=>Math.min(...a.flatMap(p=>b.map((q,i)=>segDistance(p,q,b[(i+1)%b.length]))),...b.flatMap(p=>a.map((q,i)=>segDistance(p,q,a[(i+1)%a.length]))));
export function overlap(a:P[],b:P[]){for(const p of [a,b])for(let i=0;i<p.length;i++){const x=p[(i+1)%p.length].x-p[i].x,y=p[(i+1)%p.length].y-p[i].y;const length=Math.hypot(x,y)||1;const dot=(q:P)=>(-y*q.x+x*q.y)/length;const u=a.map(dot),v=b.map(dot);if(Math.min(Math.max(...u),Math.max(...v))-Math.max(Math.min(...u),Math.min(...v))<=.05)return false;}return true;}
export function islandFootprint(w:Wall){const d=Math.max(0,...w.boxes.map(b=>b.depth));return polygon(w,0,w.length,-(w.island?.secondary?0:w.island?.overhangCm??0),d+2);}
export function validateIsland(project:ProjectState,groupId:string):{ok:boolean;clearance:number;message:string}{
 const group=project.walls.filter(w=>w.island?.groupId===groupId),room=deriveFloorPolygon(project.walls);
 let clearance=Infinity;
 for(const w of group){
   let footprint=islandFootprint(w);
   if(group.length>1){const d=Math.max(...w.boxes.map(b=>b.depth));footprint=polygon(w,0,w.length,0,d+2);}
   if(room.length>=3){
     for(let i=0;i<footprint.length;i++){const a=footprint[i],b=footprint[(i+1)%footprint.length];for(let t=0;t<=1;t+=.1)if(!inside({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t},room))return{ok:false,clearance:0,message:'جزیره از محدودهٔ کف خارج می‌شود'};}
     if(w.island?.attached){const host=project.walls.find(q=>q.id===w.island!.attached!.wallId);for(let i=0;i<room.length;i++){const a=room[i],b=room[(i+1)%room.length];if(host&&Math.abs(cross({x:host.x1Cm,y:host.y1Cm},{x:host.x2Cm,y:host.y2Cm},a))<.1&&Math.abs(cross({x:host.x1Cm,y:host.y1Cm},{x:host.x2Cm,y:host.y2Cm},b))<.1)continue;clearance=Math.min(clearance,distance(footprint,[a,b]));}}else clearance=Math.min(clearance,distance(footprint,room));
   }
   for(const other of project.walls.filter(q=>q.island?.groupId!==groupId))for(const b of other.boxes.filter(b=>b.type!=='wall'&&b.type!=='wall-deep')){
     if(w.island?.attached?.boxId===b.id)continue;
     const p=polygon(other,b.offsetX,b.offsetX+b.width,0,b.depth);
     if(overlap(footprint,p))return{ok:false,clearance:0,message:'جزیره یا اپن با کابینت موجود تداخل دارد'};
     clearance=Math.min(clearance,distance(footprint,p));
   }
   for(const item of project.diningSets??[]){const p=diningFootprint(item);if(overlap(footprint,p))return{ok:false,clearance:0,message:'جزیره یا اپن با میز یا صندلی تداخل دارد'};clearance=Math.min(clearance,distance(footprint,p));}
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
export function createPeninsula(project:ProjectState,side:'left'|'right',length=150):DetailResult{
 const {wall,box}=selectedBox(project);if(!wall||!box||box.type!=='base'||wall.cabinetAxis||box.decor)return failDetail(project,'ابتدا یونیت زمینی دیواری را انتخاب کنید');
 const next=structuredClone(project);const host=next.walls.find(w=>w.id===wall.id)!,b=host.boxes.find(q=>q.id===box.id)!;
 const edge=side==='left'?b.offsetX:b.offsetX+b.width;
 if(host.boxes.some(q=>q.id!==b.id&&q.type!=='wall'&&q.type!=='wall-deep'&&(side==='left'?q.offsetX+q.width<=edge+.05:q.offsetX>=edge-.05)))return failDetail(project,'اپن باید به انتهای آزاد ردیف زمینی متصل شود');
 // Start at the end face of the existing run, aligned with its depth. The
 // return projects into the room; its inner body remains outside the host.
 const v=getWallVectors(host),direction=side==='right'?1:-1;
 const start=world(host,edge,0),end=world(host,edge,b.depth+length);
 const axis=createFreestandingRun(next,'base',start,end);if(!axis)return failDetail(project,'محور اپن نامعتبر است');
 const n=getWallVectors(axis);if((n.nx*v.tx+n.ny*v.ty)*direction<0)axis.flipSide=-1;
 axis.name='اپن';axis.boxes[0].height=b.height;axis.boxes[0].plinth=b.plinth;axis.boxes[0].countertopCm=b.countertopCm;axis.boxes[0].finish=b.finish;
 axis.island={groupId:uid('island'),overhangCm:0,waterfallLeft:false,waterfallRight:false,finished:true,attached:{wallId:host.id,boxId:b.id,side}};
 next.walls.push(axis);select(next,axis);
 // The host is not carved. An independent connected run is anchored at its
 // endpoint and remains connected when the host moves.
 return outcome(project,next,axis,'اپن متصل ساخته شد');
}
export type IslandEdit='double'|'single'|'waterfallLeft'|'waterfallRight'|'overhang'|'finish'|'left'|'right'|'up'|'down';
export function editIsland(project:ProjectState,action:IslandEdit):DetailResult{
 const next=structuredClone(project),{wall}=selectedBox(next);if(!wall?.island)return failDetail(project,'ابتدا جزیره یا اپن را انتخاب کنید');
 const group=next.walls.filter(w=>w.island?.groupId===wall.island!.groupId),primary=group.find(w=>!w.island?.secondary)??wall,o=primary.island!;
 if(action==='double'){
   if(o.attached||group.length>1)return failDetail(project,'ردیف دوم فقط برای جزیره مستقل است');
   if(primary.appliances.length||primary.boxes.some(b=>b.decor))return failDetail(project,'قبل از اضافه کردن ردیف دوم تجهیزات یا انتهای منحنی را بردارید');
   const second=createFreestandingRun(next,'base',{x:primary.x2Cm,y:primary.y2Cm},{x:primary.x1Cm,y:primary.y1Cm})!;
   second.flipSide=primary.flipSide;second.name='جزیره — ردیف دوم';second.boxes[0].height=primary.boxes[0].height;second.boxes[0].countertopCm=primary.boxes[0].countertopCm;
   o.overhangCm=0;second.island={...o,secondary:true};next.walls.push(second);
 }else if(action==='single'){
   const second=group.find(w=>w.island?.secondary);if(!second)return failDetail(project,'جزیره تک‌ردیفه است');
   if(second.appliances.length||second.boxes.some(b=>b.doors.length||b.shelves.length||b.decor))return failDetail(project,'ابتدا محتویات ردیف دوم را پاک کنید');
   next.walls=next.walls.filter(w=>w.id!==second.id);select(next,primary);
 }else if(action==='overhang'||action==='finish'||action==='waterfallLeft'||action==='waterfallRight'){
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
   if(!host||!b){delete o.attached;continue;}
   const x=a.side==='left'?b.offsetX:b.offsetX+b.width,start=world(host,x,0),end=world(host,x,w.length);
   w.x1Cm=start.x;w.y1Cm=start.y;w.x2Cm=end.x;w.y2Cm=end.y;w.angle=Math.atan2(end.y-start.y,end.x-start.x)*180/Math.PI;
 }
 for(const w of p.walls.filter(w=>w.island?.secondary)){
   const first=p.walls.find(q=>q.island?.groupId===w.island!.groupId&&!q.island.secondary);if(!first){delete w.island!.secondary;continue;}
   w.x1Cm=first.x2Cm;w.y1Cm=first.y2Cm;const v=getWallVectors(first);w.x2Cm=w.x1Cm-v.tx*w.length;w.y2Cm=w.y1Cm-v.ty*w.length;w.angle=first.angle+180;w.flipSide=first.flipSide;
 }
}
export function islandBoardParts(b:CabinetBox,w:Wall,all:Wall[]=[w]):CarcassPart[]{
 const o=w.island;if(!o?.finished||b.decor)return [];
 const h=b.height-b.plinth-b.countertopCm,low=-b.plinth,d=b.depth;
 const result:CarcassPart[]=[];
 const panel=(id:string,s:[number,number],e:[number,number])=>result.push({id,kind:'trim-front',stock:[0,low,0,Math.hypot(e[0]-s[0],e[1]-s[1]),h,T],grooves:[],solids:[],panelSegmentXZ:[s,e]});
 if(!all.some(q=>q.id!==w.id&&q.island?.groupId===o.groupId))panel('island-back',[0,-T/2],[b.width,-T/2]);
 if(!o.attached&&b.offsetX<.05)panel('island-end-l',[-T/2,0],[-T/2,d]);
 if(b.offsetX+b.width>=w.length-.05)panel('island-end-r',[b.width+T/2,0],[b.width+T/2,d]);
 return result;
}
/** A continuous slab for an ordinary unbroken, equipment-free island group.
 * Shaped/punctured runs use their own existing exact countertop geometry. */
export function islandSlab(w:Wall,all:Wall[]){
 if(!w.island||w.island.secondary)return null;
 const peers=all.filter(q=>q.island?.groupId===w.island!.groupId);
 const b=w.boxes[0];if(!b||!b.countertopCm||peers.some(q=>q.appliances.some(a=>a.kind==='sink')||q.boxes.some(x=>x.decor||x.type!=='base'||Math.abs(x.height-b.height)>.05||Math.abs(x.countertopCm-b.countertopCm)>.05)||Math.abs(q.length-w.length)>.05||Math.abs(q.boxes.reduce((s,x)=>s+x.width,0)-q.length)>.05))return null;
 const other=peers.find(q=>q.id!==w.id);
 const host=w.island.attached&&all.find(q=>q.id===w.island!.attached!.wallId)?.boxes.find(x=>x.id===w.island!.attached!.boxId);
 return {attachInset:host?host.depth:0,width:w.length,depth:Math.max(...w.boxes.map(x=>x.depth))+2,back:other?Math.max(...other.boxes.map(x=>x.depth))+2:w.island.overhangCm,top:b.elevY+b.height,thickness:b.countertopCm};
}
