import type { DecorObject,ProjectState,Wall,CabinetBox } from './types';
import {uid} from './doorRules';
import {okDetail} from './detailUnits';
import {decorVariants,resolveDecorModel,type DecorKind,type DecorModel} from './decorCatalog';
import {getWallVectors} from './cornerLogic';
import {composedDisplayShelves} from './unitCompositionDesign';
import {deriveFloorPolygon} from './floorPolygon';
type Range=[number,number];
const intersects=(a:Range,b:Range)=>a[0]<b[1]-.01&&a[1]>b[0]+.01;
const cut=(spans:Range[],l:number,r:number):Range[]=>spans.flatMap(([x,y])=>l>=y||r<=x?[[x,y]]:[[x,Math.min(y,l)],[Math.max(x,r),y]].filter(([s,e])=>e-s>=10)) as Range[];
/** Object placement uses its actual catalog footprint and vertical clearance.
 * Gas and sink are protected with safety buffers; large electrical devices
 * belong to a dry preparation / coffee zone, not beside the hob or bowl. */
export function decorateKitchen(project:ProjectState,clear=false){
 const next=structuredClone(project);next.decorObjects=[];
 if(clear)return okDetail(next,'دکور تزئینی پاک شد');
 const palette=next.designStyle==='neoclassic'?['#e7e0d1','#a99076','#68836a']:['#ded8c9','#867364','#5c8069','#333b3c'];
 let coffee=false,plant=false,cooking=false;let index=0;const placed = new Set<string>();
 const add=(b:CabinetBox,m:DecorModel,xCm:number,zCm:number,surface:DecorObject['surface'],yCm=0,rotation=0)=>{placed.add(m.id);next.decorObjects!.push({id:uid('decor'),boxId:b.id,kind:m.kind,assetId:m.id,xCm,zCm,yCm,surface,color:palette[index++%palette.length],rotation});};
 const choices=(k:DecorKind,surface:DecorObject['surface'])=>decorVariants(k,surface).sort((a,b)=>Number(placed.has(a.id))-Number(placed.has(b.id))||Number(b.id.includes('scan'))-Number(a.id.includes('scan')));
 const room=deriveFloorPolygon(next.walls);
 const floorInside=(x:number,y:number)=>{let c=false;for(let i=0,j=room.length-1;i<room.length;j=i++){const a=room[i],b=room[j];if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)c=!c;}return c;};
 const floorFree=(w:Wall,b:CabinetBox,x:number,z:number,m:DecorModel)=>{
   const v=getWallVectors(w),p={x:w.x1Cm+v.tx*(b.offsetX+x)+v.nx*z,y:w.y1Cm+v.ty*(b.offsetX+x)+v.ny*z},r=Math.max(m.w,m.d)/2+4;
   return (!room.length||[[-r,-r],[-r,r],[r,-r],[r,r]].every(([dx,dy])=>floorInside(p.x+dx,p.y+dy)))&&
   !next.walls.some(w2=>{const v2=getWallVectors(w2),dx=p.x-w2.x1Cm,dy=p.y-w2.y1Cm,along=dx*v2.tx+dy*v2.ty,depth=dx*v2.nx+dy*v2.ny;return w2.boxes.some(q=>q.type!=='wall'&&q.type!=='wall-deep'&&along+r>q.offsetX&&along-r<q.offsetX+q.width&&depth+r>0&&depth-r<q.depth);})&&
   !(next.columns??[]).some(c=>Math.abs(c.xCm-p.x)<c.widthCm/2+r&&Math.abs(c.yCm-p.y)<c.depthCm/2+r)&&
   !(next.diningSets??[]).some(c=>Math.hypot(c.xCm-p.x,c.yCm-p.y)<80)&&
   !next.decorObjects!.filter(o=>o.surface==='floor').some(o=>{const host=next.walls.find(q=>q.boxes.some(b=>b.id===o.boxId)),box=host?.boxes.find(b=>b.id===o.boxId),other=resolveDecorModel(o.kind,o.assetId);if(!host||!box||!other)return false;const t=getWallVectors(host),ox=host.x1Cm+t.tx*(box.offsetX+o.xCm)+t.nx*o.zCm,oy=host.y1Cm+t.ty*(box.offsetX+o.xCm)+t.ny*o.zCm;return Math.hypot(ox-p.x,oy-p.y)<r+Math.max(other.w,other.d)/2+2;});
 };
 // First place objects on actual exposed shelves, never hidden inside ordinary
 // cabinet boxes. Shelves must clear the full model height.
 for(const w of next.walls)for(const b of w.boxes){
   if(!b.decor)continue;
   const h=b.height-b.plinth-b.countertopCm,bays=b.decor.shelves+1,vertical=h/bays;
   const available=b.decor.shape==='square'?b.width-8:b.width*.48;
   const x=b.decor.side==='left'&&b.decor.shape!=='square'?b.width*.72:b.decor.side==='right'&&b.decor.shape!=='square'?b.width*.28:b.width*.46;
   const openings=composedDisplayShelves(next,w,b)??Array.from({length:b.decor.shelves},(_,i)=>({
      left:x-available/2,right:x+available/2,bottom:vertical*(i+1)+1.6,top:vertical*(i+2)+1.6,back:0,front:b.depth,
   }));
   for(const [i,opening] of openings.slice(0,3).entries()){
     const list:DecorKind[]=i===0?['books','cup','bowl']:i===1?['succulent','vase','plant','bowl']:['jar','teapot','books'];
     const m=list.flatMap(k=>choices(k,'shelf')).find(m=>m.h+3<=opening.top-opening.bottom&&m.w+4<=opening.right-opening.left&&m.d+4<=opening.front-opening.back);
     if(m)add(b,m,(opening.left+opening.right)/2,(opening.back+opening.front)/2,'shelf',opening.bottom);
   }
 }
 // Countertop groups: sort dry spans for coffee zone, proximity to gas for
 // spice zone, and window/empty area for greenery. Leave a clear front strip.
 const zones:{w:Wall;b:CabinetBox;span:Range;gasDist:number;sinkDist:number;window:boolean;island:boolean}[]=[];
 for(const w of next.walls)for(const b of w.boxes){
   if(b.type!=='base'||!b.countertopCm||b.decor||b.cornerAssembly||b.cornerAssemblyOwnerId||b.width<45)continue;
   let spans:Range[]=[[b.offsetX+10,b.offsetX+b.width-10]];
   for(const a of w.appliances.filter(a=>a.kind==='sink'||a.kind==='gas'))spans=cut(spans,a.offsetX-(a.kind==='gas'?38:25),a.offsetX+a.width+(a.kind==='gas'?38:25));
   for(const [x,y] of spans.filter(([x,y])=>y-x>=30).flatMap(([x,y])=>{const n=Math.ceil((y-x)/110);return Array.from({length:n},(_,i)=>[x+(y-x)*i/n,x+(y-x)*(i+1)/n] as Range);})){
     const mid=(x+y)/2,distance=(kind:string)=>Math.min(Infinity,...w.appliances.filter(a=>a.kind===kind).map(a=>Math.max(0,a.offsetX-y,x-a.offsetX-a.width)));
     zones.push({w,b,span:[x,y],gasDist:distance('gas'),sinkDist:distance('sink'),window:(w.openings??[]).some(o=>o.kind==='window'&&mid>=o.offsetX-45&&mid<=o.offsetX+o.width+45),island:!!w.island});
   }
 }
 const used=new Set<typeof zones[number]>();
 function placeGroup(z:typeof zones[number],kinds:DecorKind[],minClearance=0){
   if(!kinds.length||next.decorObjects!.length>=16)return false;
   const {b,w,span}=z;
   const all=kinds.map(k=>choices(k,'countertop').filter(m=>m.d+10<=b.depth));
   if(all.some(a=>!a.length))return false;
   const combos:DecorModel[][]=all.reduce<DecorModel[][]>((a,models)=>a.flatMap(g=>models.map(m=>[...g,m])),[[]]);
   for(const items of combos){
     const width=items.reduce((a,b)=>a+b.w,0)+(items.length-1)*5;if(width>span[1]-span[0])continue;
     let x=(span[0]+span[1]-width)/2;
     const positions=items.map(m=>{const center=x+m.w/2;x+=m.w+5;return {m,center};});
     if(positions.some(({m,center})=>{
       const upper=w.boxes.filter(q=>q.elevY>=b.elevY+b.height&&intersects([center-m.w/2,center+m.w/2],[q.offsetX,q.offsetX+q.width]));
       return upper.some(q=>q.elevY-(b.elevY+b.height)<m.h+Math.max(3,minClearance));
     }))continue;
     for(const {m,center} of positions)add(b,m,center-b.offsetX,Math.min(b.depth-m.d/2-6,Math.max(m.d/2+5,b.depth*.34)),'countertop',0);
     used.add(z);return true;
   }
   return false;
 }
 // Coffee away from cooking and splashing, no second microwave if the room
 // already contains one. A cup is paired with the coffee machine.
 const dry=[...zones].sort((a,b)=>Number(a.island)-Number(b.island)||Math.min(b.gasDist,b.sinkDist,300)-Math.min(a.gasDist,a.sinkDist,300));
 for(const z of dry){if(z.gasDist<70||z.sinkDist<55)continue;if(placeGroup(z,['coffee','mug','moka'],4)||placeGroup(z,['coffee','mug'],4)||placeGroup(z,['coffee'],4)){coffee=true;break;}}
 for(const z of [...zones].sort((a,b)=>a.gasDist-b.gasDist)){
   if(used.has(z)||!Number.isFinite(z.gasDist)||z.gasDist>185)continue;
   if(placeGroup(z,['oil','salt','pepper'])||placeGroup(z,['spiceRack','jar'])||placeGroup(z,['pot','jar'])||placeGroup(z,['jar'])){cooking=true;break;}
 }
 for(const z of [...zones].sort((a,b)=>a.sinkDist-b.sinkDist)){
   if(used.has(z))continue;if(placeGroup(z,['board','knifeBlock'])||placeGroup(z,['board','bowl'])||placeGroup(z,['board']))break;
 }
 for(const z of [...zones].sort((a,b)=>Number(b.window)-Number(a.window))){
   if(used.has(z)||z.gasDist<65)continue;if(placeGroup(z,['herbs','bowl'])||placeGroup(z,['plant','bowl'])||placeGroup(z,['succulent'])||placeGroup(z,['plant'])){plant=true;break;}
 }
 for(const z of zones.filter(z=>z.island)){if(used.has(z))continue;if(placeGroup(z,['fruitBasket'])||placeGroup(z,['bowl']))break;}
 // Limited secondary visual accents; never blanket-fill every empty span.
 for(const z of zones.filter(z=>!used.has(z)).slice(0,2)){
   if(z.gasDist>=70&&z.sinkDist>=55&&(placeGroup(z,['kettle','cup'])||placeGroup(z,['toaster'])))continue;
   if(!cooking&&placeGroup(z,['jar','pepper'])){cooking=true;continue;}
   if(!plant&&z.gasDist>=65&&placeGroup(z,['succulent'])){plant=true;continue;}
   placeGroup(z,['bowl']);
 }
 for(const w of next.walls)for(const b of w.boxes){
   if(w.island?.overhangCm&&b.width>=100&&!w.island.secondary){
     const count=Math.floor(b.width/65),k=next.designStyle==='modern'?'stool':'squareStool',m=choices(k,'floor')[0];
     if(!m)continue;for(let i=0;i<count;i++){const x=b.width*(i+.5)/count,z=-w.island.overhangCm-m.d/2-4;if(floorFree(w,b,x,z,m))add(b,m,x,z,'floor',0,Math.PI);}
   }
 }
 return okDetail(next,next.decorObjects.length+' شیء تزئینی در محل مناسب اضافه شد');
}

/** Move a real placed accessory on its own supporting surface; reject unsafe footprints. */
export function transformDecor(project:ProjectState,id:string,action:'left'|'right'|'front'|'back'|'rotate'|'mirror'){
 const next=structuredClone(project),o=next.decorObjects?.find(q=>q.id===id);
 const wall=next.walls.find(w=>w.boxes.some(b=>b.id===o?.boxId)),b=wall?.boxes.find(b=>b.id===o?.boxId),m=o&&resolveDecorModel(o.kind,o.assetId);
 if(!o||!wall||!b||!m)return {ok:false,next:project,message:'دکور پیدا نشد'};
 if(action==='mirror'){o.mirrored=!o.mirrored;return okDetail(next,'دکور آینه شد');}
 if(action==='rotate')o.rotation=(o.rotation??0)+Math.PI/2;
 else if(action==='left')o.xCm-=5;else if(action==='right')o.xCm+=5;else if(action==='front')o.zCm+=5;else o.zCm-=5;
 if(o.surface==='countertop'){
   const rotated=Math.abs(Math.sin(o.rotation??0))>.5,hw=(rotated?m.d:m.w)/2,hd=(rotated?m.w:m.d)/2,x=b.offsetX+o.xCm;
   const host=wall.boxes.find(q=>q.type==='base'&&q.countertopCm>0&&q.elevY+q.height===b.elevY+b.height&&x-hw>=q.offsetX&&x+hw<=q.offsetX+q.width&&o.zCm-hd>=0&&o.zCm+hd<=q.depth);
   if(!host||wall.appliances.some(a=>(a.kind==='sink'||a.kind==='gas')&&x-hw<a.offsetX+a.width+5&&x+hw>a.offsetX-5))return {ok:false,next:project,message:'این محل روی صفحه آزاد نیست'};
   for(const q of next.decorObjects??[]){if(q.id===id||q.surface!=='countertop')continue;const qb=wall.boxes.find(k=>k.id===q.boxId),qm=resolveDecorModel(q.kind,q.assetId);if(!qb||!qm)continue;if(Math.abs(x-qb.offsetX-q.xCm)<hw+qm.w/2&&Math.abs(o.zCm-q.zCm)<hd+qm.d/2)return {ok:false,next:project,message:'با دکور دیگر تداخل دارد'};}
   o.boxId=host.id;o.xCm=x-host.offsetX;
 }else {const pos=decorWorld(next,id);if(!pos)return {ok:false,next:project,message:'دکور پیدا نشد'};const r=moveOtherDecor(next,id,pos.x,pos.y);return r.ok?r:{...r,next:project};}
 return okDetail(next,'دکور جابه‌جا شد');
}

/** Translate a countertop pointer to a supported, collision-free cabinet-local position. */
export function moveDecorToWorld(project:ProjectState,id:string,x:number,y:number){
 const o=project.decorObjects?.find(q=>q.id===id),oldBox=project.walls.flatMap(w=>w.boxes).find(b=>b.id===o?.boxId);
 if(!o||!oldBox)return {ok:false,next:project,message:'دکور پیدا نشد'};
 if(o.surface!=='countertop')return moveOtherDecor(project,id,x,y);
 const m=resolveDecorModel(o.kind,o.assetId);if(!m)return {ok:false,next:project,message:'مدل دکور پیدا نشد'};
 const rotated=Math.abs(Math.sin(o.rotation??0))>.5,hw=(rotated?m.d:m.w)/2,hd=(rotated?m.w:m.d)/2;
 for(const w of project.walls){
   const v=getWallVectors(w),dx=x-w.x1Cm,dy=y-w.y1Cm,along=dx*v.tx+dy*v.ty,z=dx*v.nx+dy*v.ny;
   for(const b of w.boxes.filter(q=>q.type==='base'&&q.countertopCm>0&&Math.abs(q.elevY+q.height-oldBox.elevY-oldBox.height)<.1&&!q.decor)){
     if(along-hw<b.offsetX||along+hw>b.offsetX+b.width||z-hd<0||z+hd>b.depth)continue;
     if(w.appliances.some(a=>(a.kind==='sink'||a.kind==='gas')&&along-hw<a.offsetX+a.width+10&&along+hw>a.offsetX-10))continue;
     if((project.decorObjects??[]).some(q=>{if(q.id===id||q.surface!=='countertop')return false;const qb=w.boxes.find(b=>b.id===q.boxId),qm=resolveDecorModel(q.kind,q.assetId);if(!qb||!qm)return false;const swap=Math.abs(Math.sin(q.rotation??0))>.5;return Math.abs(along-qb.offsetX-q.xCm)<hw+(swap?qm.d:qm.w)/2&&Math.abs(z-q.zCm)<hd+(swap?qm.w:qm.d)/2;}))continue;
     if(w.boxes.some(q=>q.elevY>=b.elevY+b.height&&q.elevY-(b.elevY+b.height)<m.h+3&&along-hw<q.offsetX+q.width&&along+hw>q.offsetX))continue;
     const next=structuredClone(project),target=next.decorObjects!.find(q=>q.id===id)!;target.boxId=b.id;target.xCm=along-b.offsetX;target.zCm=z;next.selectedDecorId=id;return okDetail(next,'دکور جابه‌جا شد');
   }
 }
 return {ok:false,next:project,message:'روی یک قسمت آزاد صفحه قرار دهید'};
}

/** Validate all supporting surfaces for direct drag and keyboard transform. */
function moveOtherDecor(project:ProjectState,id:string,x:number,y:number){
 const o=project.decorObjects?.find(q=>q.id===id),host=project.walls.find(w=>w.boxes.some(b=>b.id===o?.boxId)),b=host?.boxes.find(q=>q.id===o?.boxId),m=o&&resolveDecorModel(o.kind,o.assetId);
 if(!o||!host||!b||!m)return {ok:false,next:project,message:'دکور پیدا نشد'};
 const v=getWallVectors(host),dx=x-host.x1Cm,dy=y-host.y1Cm,along=dx*v.tx+dy*v.ty,depth=dx*v.nx+dy*v.ny;
 const swapped=Math.abs(Math.sin(o.rotation??0))>.5,hw=(swapped?m.d:m.w)/2,hd=(swapped?m.w:m.d)/2;
 if(o.surface==='shelf'){
   const openings=composedDisplayShelves(project,host,b)??Array.from({length:b.decor?.shelves??0},(_,i)=>{const h=(b.height-b.plinth-b.countertopCm)/((b.decor?.shelves??0)+1);return {left:4,right:b.width-4,bottom:h*(i+1)+1.6,top:h*(i+2)+1.6,back:0,front:b.depth};});
   const local=along-b.offsetX;
   if(!openings.some(s=>Math.abs(o.yCm-s.bottom)<2&&local-hw>=s.left&&local+hw<=s.right&&depth-hd>=s.back&&depth+hd<=s.front&&o.yCm+m.h<=s.top))return {ok:false,next:project,message:'داخل محدوده طبقه قرار دهید'};
   if((project.decorObjects??[]).some(q=>{if(q.id===id||q.boxId!==b.id||q.surface!=='shelf'||Math.abs(q.yCm-o.yCm)>2)return false;const qm=resolveDecorModel(q.kind,q.assetId);return !!qm&&Math.abs(local-q.xCm)<hw+qm.w/2&&Math.abs(depth-q.zCm)<hd+qm.d/2;}))return {ok:false,next:project,message:'با دکور دیگر تداخل دارد'};
 }else{
   const poly=deriveFloorPolygon(project.walls),inside=(px:number,py:number)=>{let c=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a.y>py)!==(b.y>py)&&px<(b.x-a.x)*(py-a.y)/(b.y-a.y)+a.x)c=!c;}return c;};
   const r=Math.max(hw,hd);
   if(poly.length>=3&&[[-r,-r],[r,-r],[-r,r],[r,r]].some(([X,Y])=>!inside(x+X,y+Y)))return {ok:false,next:project,message:'دکور باید داخل فضای کف باشد'};
   if(project.walls.some(w=>{const t=getWallVectors(w),dx=x-w.x1Cm,dy=y-w.y1Cm,a=dx*t.tx+dy*t.ty,z=dx*t.nx+dy*t.ny;return w.boxes.some(q=>!['wall','wall-deep'].includes(q.type)&&a+r>q.offsetX&&a-r<q.offsetX+q.width&&z+r>0&&z-r<q.depth);}))return {ok:false,next:project,message:'با کابینت تداخل دارد'};
   if((project.columns??[]).some(c=>Math.abs(c.xCm-x)<c.widthCm/2+r&&Math.abs(c.yCm-y)<c.depthCm/2+r)||(project.diningSets??[]).some(c=>Math.hypot(c.xCm-x,c.yCm-y)<r+40))return {ok:false,next:project,message:'با المان کف تداخل دارد'};
   if((project.decorObjects??[]).some(q=>{if(q.id===id||q.surface!=='floor')return false;const w=project.walls.find(w=>w.boxes.some(b=>b.id===q.boxId)),b=w?.boxes.find(b=>b.id===q.boxId),qm=resolveDecorModel(q.kind,q.assetId);if(!w||!b||!qm)return false;const v=getWallVectors(w),X=w.x1Cm+v.tx*(b.offsetX+q.xCm)+v.nx*q.zCm,Y=w.y1Cm+v.ty*(b.offsetX+q.xCm)+v.ny*q.zCm;return Math.hypot(X-x,Y-y)<r+Math.max(qm.w,qm.d)/2;}))return {ok:false,next:project,message:'با دکور کف تداخل دارد'};
 }
 const next=structuredClone(project),target=next.decorObjects!.find(q=>q.id===id)!;target.xCm=along-b.offsetX;target.zCm=depth;next.selectedDecorId=id;return okDetail(next,'دکور جابه‌جا شد');
}
function decorWorld(project:ProjectState,id:string){
 const o=project.decorObjects?.find(q=>q.id===id),w=project.walls.find(w=>w.boxes.some(b=>b.id===o?.boxId)),b=w?.boxes.find(b=>b.id===o?.boxId);if(!o||!w||!b)return null;
 const v=getWallVectors(w);return {x:w.x1Cm+v.tx*(b.offsetX+o.xCm)+v.nx*o.zCm,y:w.y1Cm+v.ty*(b.offsetX+o.xCm)+v.ny*o.zCm,v};
}
export function copyDecor(project:ProjectState,id:string){
 const o=project.decorObjects?.find(q=>q.id===id),p=decorWorld(project,id);if(!o||!p)return {ok:false,next:project,message:'دکور پیدا نشد'};
 const m=resolveDecorModel(o.kind,o.assetId);if(!m)return {ok:false,next:project,message:'مدل دکور پیدا نشد'};
 const next=structuredClone(project),copy={...o,id:uid('decor')};next.decorObjects!.push(copy);
 for(const [x,z] of [[m.w+5,0],[-m.w-5,0],[0,m.d+5],[0,-m.d-5]]){const r=moveDecorToWorld(next,copy.id,p.x+p.v.tx*x+p.v.nx*z,p.y+p.v.ty*x+p.v.ny*z);if(r.ok)return r;}
 return {ok:false,next:project,message:'فضای کافی برای کپی دکور وجود ندارد'};
}
export function replaceDecor(project:ProjectState,id:string,assetId:string){
 const o=project.decorObjects?.find(q=>q.id===id),p=decorWorld(project,id);if(!o||!p)return {ok:false,next:project,message:'دکور پیدا نشد'};
 const m=decorVariants(o.kind,o.surface).find(m=>m.id===assetId);if(!m)return {ok:false,next:project,message:'این مدل مناسب سطح انتخاب‌شده نیست'};
 const next=structuredClone(project),target=next.decorObjects!.find(q=>q.id===id)!;target.assetId=assetId;
 const r=moveDecorToWorld(next,id,p.x,p.y);return r.ok?r:{...r,next:project};
}
