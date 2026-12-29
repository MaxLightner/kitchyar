import {getCornerBlockedZonesForWall} from './cornerLogic';
import {findPhysicalFront,moveApplianceHierarchically,getBoxFrameInsets} from './doorRules';
import {resolveCabinetUnits,attachUnitContents,synchronizeLiveUnitLayouts} from './liveUnitLayout';
import {normalizeKitchenHandles} from './frontLeafModel';
import type {CabinetBox,CabinetUnit,DoorUnit,ProjectState,Wall} from './types';
type Slot={u:CabinetUnit;doors:DoorUnit[];selected:boolean;min:number;max:number;count:number};
type Group={box:CabinetBox;wall:Wall;slots:Slot[];total:number;min:number;max:number;targetCount:number;scale:number};
export type AlignResult={ok:boolean;next:ProjectState;message:string;width?:number;doors?:number;moved?:boolean};
const fail=(p:ProjectState,message:string):AlignResult=>({ok:false,next:p,message});
const round=(v:number)=>Math.round(v*100)/100;
const clip=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
function solve(p:ProjectState,ids:string[]):AlignResult{
 const next=structuredClone(p),groups:Group[]=[];const matched=new Set<string>();let count=0,original=0;
 for(const w of next.walls){
  const zones=getCornerBlockedZonesForWall(w,next.walls,next.cornerOwners);
  for(const b of w.boxes){
   const selected=new Set(ids.map(id=>findPhysicalFront(b,w,id)?.parent.id??(b.doors.some(d=>d.id===id)?id:null)).filter(Boolean));
   if(!selected.size)continue;for(const id of ids)if(findPhysicalFront(b,w,id)||b.doors.some(d=>d.id===id))matched.add(id);
   if(b.decor||b.cornerAssembly||b.cornerAssemblyOwnerId||b.type==='fridge'||b.wardrobePlan)return fail(p,'بخشی از انتخاب در محدوده یونیت‌های قابل هماهنگی نیست.');
   const frame=getBoxFrameInsets(b),scale=(b.width-frame.left-frame.right)/b.width;
   const units=resolveCabinetUnits(b,w,zones);b.units=units;
   let run:Slot[]=[];const flush=()=>{
    if(!run.some(v=>v.selected)){run=[];return;}
    // Use all contiguous solid bays as bounded adjustment room; never cross machinery.
    const total=run.reduce((n,v)=>n+v.u.widthCm,0),chosen=run.filter(v=>v.selected),other=run.filter(v=>!v.selected);
    const targetCount=chosen.reduce((n,s)=>n+s.count,0),minOther=other.reduce((n,s)=>n+s.min,0),maxOther=other.reduce((n,s)=>n+s.max,0);
    const min=Math.max(...chosen.map(s=>s.min/s.count*scale),(total-maxOther)/targetCount*scale);
    const max=Math.min(...chosen.map(s=>s.max/s.count*scale),(total-minOther)/targetCount*scale);
    groups.push({box:b,wall:w,slots:run,total,min,max,targetCount,scale});run=[];
   };
   for(const u of units){
    const doors=b.doors.filter(d=>d.unitId===u.id||d.startCm>=u.startCm-.05&&d.startCm+d.widthCm<=u.endCm+.05).sort((a,b)=>a.startCm-b.startCm);
    const sel=doors.some(d=>selected.has(d.id));
    const eligible=['cabinet','drawers','lift'].includes(u.kind)&&!u.applianceIds.length&&doors.length>0&&doors.every(d=>['door','drawer','lift'].includes(d.kind)&&d.hardwareKind!=='pantry-pullout')&&Math.abs(doors.reduce((n,d)=>n+d.widthCm,0)-u.widthCm)<.15;
    if(!eligible){flush();if(sel)return fail(p,'درب انتخاب‌شده متعلق به یونیت تجهیز، کنج یا بخش غیرقابل تغییر است.');continue;}
    if(run.length&&Math.abs(run.at(-1)!.u.endCm-u.startCm)>.05)flush();
    const leaves=doors.length,min=doors.reduce((n,d)=>n+(d.kind==='lift'?50:40)/scale,0),max=doors.reduce((n,d)=>n+(d.kind==='door'?60:110)/scale,0);
    run.push({u,doors,selected:sel,min,max,count:leaves});
    if(sel){count+=leaves;original+=u.widthCm*scale;}
   }
   flush();
  }
 }
 if(matched.size<new Set(ids).size||count<2||!groups.length)return fail(p,'حداقل دو در معتبر را انتخاب کنید؛ درهای یونیت دودرب با هم انتخاب می‌شوند.');
 const min=Math.max(...groups.map(g=>g.min)),max=Math.min(...groups.map(g=>g.max));
 if(min>max+.04)return fail(p,'بخشی از انتخاب جزو محدوده هماهنگی نیست؛ یونیت‌های مجاور فضای کافی برای عرض مشترک ندارند.');
 const target=clip(original/count,min,max);
 for(const g of groups){
  const {box:b,slots}=g;const widths=slots.map(s=>s.selected?s.count*target/g.scale:clip(s.u.widthCm,s.min,s.max));
  let delta=g.total-widths.reduce((a,c)=>a+c,0);
  // Closest unselected neighbors absorb only the necessary amount.
  const buffers=slots.map((s,i)=>({s,i,d:Math.min(...slots.map((q,j)=>q.selected?Math.abs(i-j):Infinity))})).filter(x=>!x.s.selected).sort((a,b)=>a.d-b.d);
  for(const {s,i} of buffers){const change=clip(delta,s.min-widths[i],s.max-widths[i]);widths[i]+=change;delta-=change;}
  if(Math.abs(delta)>.08)return fail(p,'مجموع طول یونیت‌ها حفظ نمی‌شود؛ انتخاب را اصلاح کنید.');
  let x=slots[0].u.startCm;const newSeams=new Map<number,number>();
  for(let i=0;i<slots.length;i++){
   const s=slots[i],oldStart=s.u.startCm,oldEnd=s.u.endCm,end=i===slots.length-1?slots.at(-1)!.u.endCm:round(x+widths[i]),width=end-x;
   if(width<s.min-.1||width>s.max+.1)return fail(p,'ابعاد یونیت خارج از محدوده مجاز است.');
   const move=(v:number)=>round(x+(v-oldStart)/(oldEnd-oldStart)*width);
   for(const d of s.doors){const ds=move(d.startCm),de=move(d.startCm+d.widthCm);d.startCm=ds;d.widthCm=round(de-ds);}
   if(s.selected){let dx=x;for(let j=0;j<s.doors.length;j++){const d=s.doors[j],de=j===s.doors.length-1?end:round(dx+width/s.count);d.startCm=dx;d.widthCm=round(de-dx);dx=de;}}
   for(const sh of b.shelves.filter(sh=>sh.unitId===s.u.id||sh.startCm>=oldStart-.05&&sh.endCm<=oldEnd+.05)){sh.startCm=move(sh.startCm);sh.endCm=move(sh.endCm);}
   newSeams.set(oldStart,x);newSeams.set(oldEnd,end);
   s.u.startCm=x;s.u.endCm=end;s.u.widthCm=round(width);x=end;
  }
  b.unitDividers=b.units!.flatMap(u=>[u.startCm,u.endCm]).filter(v=>v>.05&&v<b.width-.05).sort((a,b)=>a-b).filter((v,i,a)=>!i||Math.abs(v-a[i-1])>.05);
  for(const f of b.frames??[]){if(f.side==='seam'&&f.seamCm!==undefined){const s=[...newSeams.entries()].find(([old])=>Math.abs(old-f.seamCm!)<.05);if(s)f.seamCm=s[1];}}
  attachUnitContents(b);normalizeKitchenHandles(b,true);
 }
 // Verify the same synchronization engine as the editor does not alter the solution.
 const trial=structuredClone(next);synchronizeLiveUnitLayouts(next,trial,next);
 for(const g of groups){const b=trial.walls.find(w=>w.id===g.wall.id)?.boxes.find(b=>b.id===g.box.id);if(!b||b.units?.some(u=>u.widthCm<=0))return fail(p,'طرح قابل ساخت نیست.');}
 return{ok:true,next,width:round(target),doors:count,message:count+' در به عرض '+round(target)+' سانتی‌متر هماهنگ می‌شوند؛ طول ردیف‌ها ثابت می‌ماند.'};
}
export function alignSelectedUnits(p:ProjectState,ids:string[],allowMove=false):AlignResult{
 const direct=solve(p,ids);if(direct.ok||!allowMove)return direct;
 // A second transactional attempt may shift one laundry appliance on its own wall.
 for(const w of p.walls)for(const a of w.appliances.filter(a=>a.kind==='washing'||a.kind==='dishwasher')){
  const b=w.boxes.find(b=>b.id===a.boxId);if(!b||!ids.some(id=>findPhysicalFront(b,w,id)))continue;
  for(const dx of [10,-10,20,-20,30,-30,40,-40,50,-50]){
   const q=structuredClone(p),qw=q.walls.find(qw=>qw.id===w.id);if(!qw)continue;
   const moved=moveApplianceHierarchically(qw,q.walls,a.id,a.offsetX+dx,q.cornerOwners,{exact:true});
   if(!moved||Math.abs(moved.offsetX-a.offsetX-dx)>.1)continue;
   synchronizeLiveUnitLayouts(p,q);
   const fixed=p.walls.flatMap(w=>w.appliances.filter(a0=>a0.id!==a.id).map(a0=>({w:w.id,a:a0})));
   if(fixed.some(({w,a})=>{const n=q.walls.find(v=>v.id===w)?.appliances.find(v=>v.id===a.id);return !n||Math.abs(n.offsetX-a.offsetX)>.1||Math.abs(n.width-a.width)>.1;}))continue;
   const r=solve(q,ids);if(r.ok)return{...r,moved:true,message:r.message+' تجهیز '+Math.abs(dx)+' سانتی‌متر جابه‌جا می‌شود.'};
  }
 }
 return direct;
}
