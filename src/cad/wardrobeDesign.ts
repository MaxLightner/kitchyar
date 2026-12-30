import {editUnitComposition, type CompositionEdit} from './unitCompositionDesign';
import { editWardrobe, type LayoutEdit } from './wardrobeLayout';
import { applyHandlesToBoxDoors, createEmptyBox, uid } from './doorRules';
import { analyzeCornerJunction, detectCornerJunctions } from './cornerLogic';
import {resolveCabinetPlacement} from './cabinetPlacement';
import { getWallColumnSpans } from './openingRules';
import { planFrontModules, plannedFronts, setFacadeMount } from './unitPlanner';
import { validCornerAssembly } from './cornerAssembly';
import type { CabinetBox, FacadeMount, ProjectState } from './types';

type Target={wallId:string;boxId:string;startCm:number;endCm:number};
export type WorkshopBoxType = 'base' | 'wall' | 'closet';
export type UnitDesignAction={kind:'create-workshop-box';wallId:string;boxType:WorkshopBoxType;startCm:number;widthCm:number} | {kind:'corner-wardrobe';cornerKey:string;lengthA:number;lengthB:number;depthA:number;depthB:number;height:number;shelfCount:number;shape?:'blind'|'L'|'45';tier?:'base'|'wall'|'tall'|'closet';ownerBoxId?:string} | (Target & (
  {kind:'corner-shape';shape:'L'|'45'} |
  {kind:'facade';mount:FacadeMount;frameWidthCm?:number} |
  {kind:'depth';value:number} |
  {kind:'rail';value:number} |
  {kind:'composition';edit:CompositionEdit} |
  {kind:'construction';mode?:'shared'|'independent';maxHingedDoorCm?:number} |
  {kind:'wardrobe';mode:'mixed'|'shelves'|'long'|'short';shelfCount:number;drawerCount:number;drawerHeightCm:number;drawerLayout:'equal'|'stepped';alternative?:boolean} |
  LayoutEdit
));
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const wardrobe=(b:CabinetBox)=>b.type==='closet'||b.type==='tall';

/** Local edits are copy-on-write, including independent depths of real wardrobe bays.
 * Reject split through existing fronts or appliances rather than silently deleting them. */
export function applyUnitDesign(project:ProjectState,action:UnitDesignAction):{next:ProjectState;ok:boolean;message:string}{
  const fail=(message:string)=>({next:project,ok:false,message});
  const next:ProjectState=typeof structuredClone==="function"?structuredClone(project):JSON.parse(JSON.stringify(project));
  if(action.kind==='create-workshop-box'){
    const wall=next.walls.find(w=>w.id===action.wallId && !w.cabinetAxis);
    const {startCm,widthCm,boxType}=action;
    if(!wall||!Number.isFinite(startCm+widthCm)||startCm<0||widthCm<30||startCm+widthCm>wall.length+.05)
      return fail('دیوار و بازه‌ای به عرض حداقل ۳۰۰ میلی‌متر تعیین کنید');
    const placement=resolveCabinetPlacement(next,[{wallId:wall.id,startCm,widthCm}],boxType);
    if(placement.segments.length!==1||Math.abs(placement.segments[0].widthCm-widthCm)>.05||
       Math.abs(placement.segments[0].startCm-startCm)>.05)return fail('بازهٔ انتخابی آزاد نیست');
    const box=createEmptyBox(boxType,startCm,widthCm,{settings:next.settings});
    const overlaps=(x:number,w:number,y:number,h:number)=> x+w>startCm+.05 && x<startCm+widthCm-.05 &&
      y+h>box.elevY+.05 && y<box.elevY+box.height-.05;
    if(box.elevY+box.height>wall.height+.05||
       wall.boxes.some(b=>overlaps(b.offsetX,b.width,b.elevY,b.height))||
       wall.openings?.some(o=>overlaps(o.offsetX,o.width,o.elevY,o.height))||
       getWallColumnSpans(wall,next.columns??[]).some(c=>overlaps(c.startCm,c.endCm-c.startCm,c.elevY,c.height)))
      return fail('باکس به یونیت، ستون، بازشو یا سقف برخورد می‌کند');
    next.cornerOwners=placement.owners;
    wall.boxes.push(box);
    if(boxType==='closet'){
      const error=editWardrobe(next,wall,box,{kind:'layout',settings:{}});
      if(error)return fail(error);
    }
    next.activeWallId=wall.id;
    next.activeBoxId=box.id;
    next.selectedUnit=null;
    next.selectedDoorId=null;
    return {next,ok:true,message:'باکس در پروژه ساخته شد'};
  }
  if(action.kind==='corner-wardrobe'){
    const j=detectCornerJunctions(next.walls,next.cornerOwners).find(j=>j.key===action.cornerKey);
    const a=next.walls.find(w=>w.id===j?.wallAId),b=next.walls.find(w=>w.id===j?.wallBId);
    if(!j||!a||!b||analyzeCornerJunction(a,j.wallAEnd,b,j.wallBEnd).kind!=='inside-90')return fail('یک کنج داخلی ۹۰ درجه انتخاب کنید');
    const {lengthA,lengthB,depthA,depthB,height}=action;
    if(![lengthA,lengthB,depthA,depthB,height].every(Number.isFinite)||lengthA>a.length||lengthB>b.length||depthA<30||depthB<30||depthA>120||depthB>120||height<(action.tier==='wall'?30:80)||height>Math.min(a.height,b.height)||lengthA<depthB+30||lengthB<depthA+30)return fail('ابعاد برای این کنج کافی نیست یا از دیوار بیشتر است');
    if(action.shape==='L'||action.shape==='45'){
      const tier=action.tier??'closet';
      const existing=action.ownerBoxId ? a.boxes.find(q=>q.id===action.ownerBoxId&&q.cornerAssembly?.shape===action.shape) : undefined;
      const returned=existing&&b.boxes.find(q=>q.id===existing.cornerAssembly?.returnBoxId&&q.cornerAssemblyOwnerId===existing.id);
      if(action.ownerBoxId&&(!existing||!returned))return fail('اتصال دو ضلع کنج پیدا نشد');
      const offsetA=j.wallAEnd==='start'?0:a.length-lengthA;
      const offsetB=j.wallBEnd==='start'?0:b.length-lengthB;
      const owner=existing??createEmptyBox(tier,offsetA,lengthA,{settings:next.settings});
      const proxy=returned??createEmptyBox(tier,offsetB,lengthB,{settings:next.settings});
      Object.assign(owner,{offsetX:offsetA,width:lengthA,height,depth:depthA});
      Object.assign(proxy,{offsetX:offsetB,width:lengthB,height,depth:depthB});
      owner.cornerAssembly={shape:action.shape,side:j.wallAEnd==='start'?'left':'right',returnLengthCm:lengthB,returnDepthCm:depthB,shelfCount:Math.round(clamp(action.shelfCount,0,15)),returnBoxId:proxy.id};
      proxy.cornerAssemblyOwnerId=owner.id;
      if(!validCornerAssembly(owner))return fail('برای کنج L طول دسترسی هر ضلع ۳۵ تا ۶۰ و برای ۴۵° دو ضلع مساوی با عرض در حداکثر ۶۰ لازم است.');
      for(const [w,part] of [[a,owner],[b,proxy]] as const){
        const overlap=(x:number,width:number,y:number,h:number)=>x<part.offsetX+part.width-.05&&x+width>part.offsetX+.05&&y<part.elevY+part.height-.05&&y+h>part.elevY+.05;
        if(w.boxes.some(q=>q.id!==part.id&&overlap(q.offsetX,q.width,q.elevY,q.height))||w.openings?.some(q=>overlap(q.offsetX,q.width,q.elevY,q.height))||getWallColumnSpans(w,next.columns??[]).some(q=>overlap(q.startCm,q.endCm-q.startCm,q.elevY,q.height)))return fail('فضای یونیت کنج باید خالی باشد.');
        if(!existing){
          part.name=action.shape==='L'?'یونیت کنج L':'یونیت کنج ۴۵°';
          w.boxes.push(part);
        }
      }
      next.cornerOwners[j.key]=a.id;next.activeWallId=a.id;next.activeBoxId=owner.id;
      next.selectedDoorId=null;next.selectedUnit=null;
      return {next,ok:true,message:existing?'اندازه‌های کنج به‌روز شد':'یونیت کنج با بدنه مشترک ساخته شد'};
    }
    // The owner fills the full corner; the return is shortened by the actual
    // owner depth. No overlapping volume or hard-coded 60cm setback.
    const specs=[{w:a,end:j.wallAEnd,len:lengthA,d:depthA,setback:0},{w:b,end:j.wallBEnd,len:lengthB,d:depthB,setback:depthA}];
    const added:CabinetBox[]=[];
    for(const sp of specs){
      const width=sp.len-sp.setback,offset=sp.end==='start'?sp.setback:sp.w.length-sp.len;
      const overlap=(x:number,w:number,y:number,h:number)=>x<offset+width-.05&&x+w>offset+.05&&y<height-.05&&y+h>.05;
      if(sp.w.boxes.some(b=>overlap(b.offsetX,b.width,b.elevY,b.height))||sp.w.openings?.some(o=>overlap(o.offsetX,o.width,o.elevY,o.height))||getWallColumnSpans(sp.w,next.columns??[]).some(c=>overlap(c.startCm,c.endCm-c.startCm,c.elevY,c.height)))return fail('کمد کنج با یونیت یا بازشوی موجود تداخل دارد');
      const box=createEmptyBox('closet',offset,width,{settings:next.settings});
      box.height=height;box.depth=sp.d;box.elevY=0;
      if(sp.setback===0)box.wardrobeCorner={blindCm:depthB,blindSide:sp.end==='start'?'left':'right',key:j.key};
      sp.w.boxes.push(box);added.push(box);
    }
    next.cornerOwners[j.key]=a.id;
    for(const [i,box] of added.entries()){
      const error=editWardrobe(next,specs[i].w,box,{kind:'layout',settings:{modes:['shelves'],drawerCount:0,shelfCount:Math.round(clamp(action.shelfCount,0,15)),split:'auto'}});
      if(error)return fail(error);
    }
    next.activeWallId=a.id;next.activeBoxId=added[0].id;
    return {next,ok:true,message:'کمد کنج کور با دو ضلع و طبقات ایجاد شد'};
  }
  const wall=next.walls.find(w=>w.id===action.wallId);
  let box=wall?.boxes.find(b=>b.id===action.boxId);
  if(!wall||!box||box.type==='fridge')return fail('این یونیت قابل ویرایش نیست');
  if(action.kind==='corner-shape'){
    if(!box.cornerAssembly)return fail('ابتدا یونیت کنج را انتخاب کنید');
    box.cornerAssembly.shape=action.shape;
    if(!validCornerAssembly(box))return fail('ابعاد فعلی برای این نوع کنج مناسب نیست');
    return {next,ok:true,message:'نوع کنج اصلاح شد'};
  }
  if(box.cornerAssembly||box.cornerAssemblyOwnerId)return fail('تنظیمات یونیت کنج مستقل است');
  if(action.kind==='composition'){
    const error = editUnitComposition(next,wall,box,(action.startCm+action.endCm)/2,action.edit);
    if(error)return fail(error);
    box.smartGenerated = false;
    return {next,ok:true,message:'قطعات یونیت در پروژه ثبت شدند'};
  }
  if(action.kind==='construction'){
    if(!wardrobe(box))return fail('این تنظیم برای کمد و کابینت قدی است');
    if(action.mode)box.constructionMode=action.mode;
    if(action.maxHingedDoorCm!==undefined){if(!Number.isFinite(action.maxHingedDoorCm)||action.maxHingedDoorCm<120||action.maxHingedDoorCm>220)return fail('ارتفاع مجاز ۱۲۰ تا ۲۲۰ سانت');box.maxHingedDoorCm=action.maxHingedDoorCm;}
    if(box.wardrobePlan){const error=editWardrobe(next,wall,box,{kind:'layout',settings:{}});if(error)return fail(error);}
    return {next,ok:true,message:'روش ساخت به‌روز شد'};
  }
  if(action.kind==='rail'){
    if(!Number.isFinite(action.value)||action.value<1||action.value>2)return fail('فاصله ریل هر طرف باید بین ۱۰ و ۲۰ میلی‌متر باشد');
    box.drawerRailClearanceCm=action.value;
    return {next,ok:true,message:'فاصله ریل هر طرف اعمال شد'};
  }
  if(action.kind!=='facade'&&action.kind!=='depth'){
    const edit:LayoutEdit=action.kind==='wardrobe'?{
      kind:'layout',alternative:action.alternative,
      settings:{modes:action.mode==='mixed'?['long','shelves','short']:[action.mode],
        shelfCount:action.shelfCount,drawerCount:action.drawerCount,
        drawerHeightCm:action.drawerHeightCm,drawerHeightMode:'stack',drawerLayout:action.drawerLayout}
    }:action;
    const error=editWardrobe(next,wall,box,edit);
    if(error)return fail(error);
    next.activeWallId=wall.id;next.activeBoxId=box.id;
    next.selectedUnit=null;next.selectedDoorId=null;next.selectedHandleId=null;
    next.selectedShelfId=null;next.selectedUnitDivider=null;next.multiSelection=undefined;
    if(action.kind==='appliance'&&action.remove)next.selectedApplianceId=null;
    return {next,ok:true,message:action.kind==='appliance'?
      (action.remove?'تجهیز حذف شد':action.appliance==='microwave'?'مایکروفر در ستون قدی نصب شد':'فر در ستون قدی نصب شد'):
      'طرح باکس به‌روز شد'};
  }
  const source=box;
  const s=clamp(action.startCm,0,source.width),e=clamp(action.endCm,s,source.width);
  if(!Number.isFinite(s+e)||e-s<20)return fail('عرض این بازه برای یونیت کافی نیست');
  if(wardrobe(source)&&!source.steppedGroupId&&(s>.1||e<source.width-.1)){
    const boundaries=[s,e].filter(x=>x>.1&&x<source.width-.1);
    if(boundaries.some(x=>source.doors.some(d=>d.startCm<x-.1&&d.startCm+d.widthCm>x+.1)||
      wall.appliances.some(a=>a.boxId===source.id&&a.offsetX<source.offsetX+x-.1&&a.offsetX+a.width>source.offsetX+x+.1)))
      return fail('مرز جدید از در یا تجهیزات عبور می‌کند؛ ابتدا مرز یونیت را اصلاح کنید');
    const points=[0,...boundaries,source.width];
    const parts=points.slice(0,-1).map((a,i)=>{
      const b=points[i+1],chosen=Math.abs(a-s)<.11&&Math.abs(b-e)<.11;
      const doors=source.doors.filter(d=>d.startCm>=a-.1&&d.startCm+d.widthCm<=b+.1).map(d=>({...d,startCm:Math.max(0,d.startCm-a)}));
      const span=<T extends {id:string;startCm:number;endCm:number}>(items:T[])=>items.filter(sh=>sh.endCm>a+.1&&sh.startCm<b-.1).map(sh=>({...sh,id:uid('interior'),startCm:Math.max(0,sh.startCm-a),endCm:Math.min(b-a,sh.endCm-a)}));
      const part:CabinetBox={...source,wardrobePlan:undefined,id:chosen?source.id:uid('box'),offsetX:source.offsetX+a,width:b-a,doors,
        unitDividers:source.unitDividers.filter(x=>x>a+.1&&x<b-.1).map(x=>x-a),
        handles:source.handles.filter(h=>doors.some(d=>d.id===h.doorId)),
        shelves:span(source.shelves),wardrobeRods:span(source.wardrobeRods??[]),
        frames:source.frames?.flatMap(f=>{
          if(f.facadePreset)return [];
          if(f.side==='left')return a<.1?[{...f}]:[];
          if(f.side==='right')return b>source.width-.1?[{...f}]:[];
          if(f.side==='seam')return f.seamCm!==undefined&&f.seamCm>a+.1&&f.seamCm<b-.1?[{...f,seamCm:f.seamCm-a}]:[];
          return [{...f,id:uid('fr')}];
        })};
      if(source.facadeMount)setFacadeMount(part,source.facadeMount,source.frames?.find(f=>f.facadePreset)?.widthCm??5);
      return part;
    });
    box=parts.find(b=>b.id===source.id)!;
    if(!box)return fail('مرز یونیت معتبر نیست');
    wall.boxes=wall.boxes.flatMap(b=>b.id===source.id?parts:[b]);
    for(const a of wall.appliances.filter(a=>a.boxId===source.id)){
      const p=parts.find(p=>a.offsetX>=p.offsetX-.1&&a.offsetX+a.width<=p.offsetX+p.width+.1);
      if(!p)return fail('تجهیز در مرز یونیت قرار گرفته است');
      a.boxId=p.id;
    }
  }
  if(action.kind==='facade'){
    if(!setFacadeMount(box,action.mount,action.frameWidthCm??5))return fail('عرض یا ارتفاع برای این قاب کافی نیست');
    if(box.wardrobePlan){
      const error=editWardrobe(next,wall,box,{kind:'layout',settings:{}});
      if(error)return fail(error);
    }
  }else if(action.kind==='depth'){
    if(!Number.isFinite(action.value)||action.value<15||action.value>120)return fail('عمق باید بین ۱۵۰ و ۱۲۰۰ میلی‌متر باشد');
    if(wall.appliances.some(a=>a.boxId===box!.id&&(a.kind==='builtin-oven'||a.kind==='microwave'))&&action.value<55)return fail('عمق برای تجهیزات توکار کافی نیست');
    box.depth=action.value;
  }
  next.activeWallId=wall.id;next.activeBoxId=box.id;
  return {next,ok:true,message:'تغییرات یونیت در پروژه ذخیره شد'};
}
