import type { DecorObject,ProjectState } from './types';
import {uid} from './doorRules';
import {okDetail} from './detailUnits';
/** Display-only objects. No manufacturing records; host coordinates resolve
 * at render time, so moving the cabinet moves its decoration. */
export function decorateKitchen(project:ProjectState,clear=false){
 const next=structuredClone(project);next.decorObjects=[];
 if(clear)return okDetail(next,'دکور تزئینی پاک شد');
 const palette=next.designStyle==='neoclassic'?['#e7e0d1','#a99076','#68836a']:['#ded8c9','#867364','#5c8069'];
 for(const w of next.walls)for(const b of w.boxes){
   if(b.cornerAssembly||b.cornerAssemblyOwnerId||b.type==='fridge')continue;
   const add=(kind:DecorObject['kind'],xCm:number,zCm:number,surface:DecorObject['surface'],yCm=0,index=0)=>next.decorObjects!.push({id:uid('decor'),boxId:b.id,kind,xCm,zCm,yCm,surface,color:palette[index%palette.length]});
   if(b.decor){
     // Keep glazed shelves usable and place light display objects within
     // the visible square portion of a shaped unit.
     if(b.width>=40&&b.depth>=25){const h=b.height-b.plinth-b.countertopCm;for(let i=1;i<=Math.min(2,b.decor.shelves);i++){const x=b.decor.side==='left'?b.width*.65:b.width*.35;add(i===1?'books':'vase',x,Math.min(16,b.depth*.4),'shelf',h*i/(b.decor.shelves+1)+1.6,i);}}
     continue;
   }
   if(b.type!=='base'||!b.countertopCm||b.width<60)continue;
   let spans=[[b.offsetX+8,b.offsetX+b.width-8]];
   for(const a of w.appliances.filter(a=>['sink','gas'].includes(a.kind))){
     const l=a.offsetX-20,r=a.offsetX+a.width+20;spans=spans.flatMap(([x,y])=>l>=y||r<=x?[[x,y]]:[[x,Math.min(y,l)],[Math.max(x,r),y]].filter(([s,e])=>e-s>=55));
   }
   for(const [x,y] of spans.filter(([x,y])=>y-x>=55).slice(0,2)){
     const start=(x+y)/2-b.offsetX-18;add('plant',start,17,'countertop',0,2);add('jar',start+18,16,'countertop',0,0);add('board',start+36,12,'countertop',0,1);
   }
   if(w.island?.overhangCm&&b.width>=100&&!w.island.secondary)for(let i=0;i<Math.floor(b.width/60);i++)add('stool',b.width*(i+.5)/Math.floor(b.width/60),-w.island.overhangCm-18,'floor',0,1);
 }
 return okDetail(next,next.decorObjects.length+' شیء تزئینی اضافه شد');
}
