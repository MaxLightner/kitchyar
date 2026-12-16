import { APPLIANCE_CONFIGS } from './constants';
import { applyHandlesToBoxDoors, createEmptyBox, placeApplianceWithCabinetRules, uid } from './doorRules';
import { analyzeCornerJunction, detectCornerJunctions } from './cornerLogic';
import { getWallColumnSpans } from './openingRules';
import { planFrontModules, plannedFronts, setFacadeMount } from './unitPlanner';
import type { CabinetBox, FacadeMount, ProjectState } from './types';

type Target={wallId:string;boxId:string;startCm:number;endCm:number};
export type UnitDesignAction={kind:'corner-wardrobe';cornerKey:string;lengthA:number;lengthB:number;depthA:number;depthB:number;height:number;shelfCount:number} | (Target & (
  {kind:'facade';mount:FacadeMount;frameWidthCm?:number} |
  {kind:'depth';value:number} |
  {kind:'rail';value:number} |
  {kind:'wardrobe';mode:'mixed'|'shelves'|'long'|'short';shelfCount:number;drawerCount:number;drawerHeightCm:number;drawerLayout:'equal'|'stepped';alternative?:boolean} |
  {kind:'appliance';appliance:'builtin-oven'|'microwave';elevY:number}
));
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const wardrobe=(b:CabinetBox)=>b.type==='closet'||b.type==='tall';

/** Local edits are copy-on-write, including independent depths of real wardrobe bays.
 * Reject split through existing fronts or appliances rather than silently deleting them. */
export function applyUnitDesign(project:ProjectState,action:UnitDesignAction):{next:ProjectState;ok:boolean;message:string}{
  const fail=(message:string)=>({next:project,ok:false,message});
  const next:ProjectState=JSON.parse(JSON.stringify(project));
  if(action.kind==='corner-wardrobe'){
    const j=detectCornerJunctions(next.walls,next.cornerOwners).find(j=>j.key===action.cornerKey);
    const a=next.walls.find(w=>w.id===j?.wallAId),b=next.walls.find(w=>w.id===j?.wallBId);
    if(!j||!a||!b||analyzeCornerJunction(a,j.wallAEnd,b,j.wallBEnd).kind!=='inside-90')return fail('یک کنج داخلی ۹۰ درجه انتخاب کنید');
    const {lengthA,lengthB,depthA,depthB,height}=action;
    if(![lengthA,lengthB,depthA,depthB,height].every(Number.isFinite)||lengthA>a.length||lengthB>b.length||depthA<30||depthB<30||depthA>120||depthB>120||height<80||height>Math.min(a.height,b.height)||lengthA<depthB+30||lengthB<depthA+30)return fail('ابعاد برای این کنج کافی نیست یا از دیوار بیشتر است');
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
      // Leave the corner behind the return as an accessible blind bay.
      const start=sp.setback===0&&sp.end==='start'?depthB:0;
      const end=width-(sp.setback===0&&sp.end==='end'?depthB:0);
      const plan=planFrontModules(start,end);
      if(!plan.length)return fail('عرض مفید کمد پس از کنج کافی نیست');
      box.doors=plan.flatMap(p=>plannedFronts(p));
      box.unitDividers=plan.slice(0,-1).map(p=>p.endCm);
      box.shelves=plan.flatMap((p,i)=>Array.from({length:Math.round(clamp(action.shelfCount,0,15))},(_,k)=>({id:uid('sh'),startCm:i===0&&start>0?0:p.startCm,endCm:i===plan.length-1?width:p.endCm,yRatio:(k+1)/(Math.round(clamp(action.shelfCount,0,15))+1)})));
      applyHandlesToBoxDoors(box,box.doors.map(d=>d.id),'simple','vertical',undefined,[]);
      sp.w.boxes.push(box);added.push(box);
    }
    next.cornerOwners[j.key]=a.id;next.activeWallId=a.id;next.activeBoxId=added[0].id;
    return {next,ok:true,message:'کمد L با دو عمق مستقل و طبقات ایجاد شد'};
  }
  const wall=next.walls.find(w=>w.id===action.wallId);
  let box=wall?.boxes.find(b=>b.id===action.boxId);
  if(!wall||!box||box.type==='fridge')return fail('این یونیت قابل ویرایش نیست');
  if(action.kind==='rail'){
    if(!Number.isFinite(action.value)||action.value<1||action.value>2)return fail('فاصله ریل هر طرف باید بین ۱۰ و ۲۰ میلی‌متر باشد');
    box.drawerRailClearanceCm=action.value;
    return {next,ok:true,message:'فاصله ریل هر طرف اعمال شد'};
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
      const part:CabinetBox={...source,id:chosen?source.id:uid('box'),offsetX:source.offsetX+a,width:b-a,doors,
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
  }else if(action.kind==='depth'){
    if(!Number.isFinite(action.value)||action.value<15||action.value>120)return fail('عمق باید بین ۱۵۰ و ۱۲۰۰ میلی‌متر باشد');
    if(wall.appliances.some(a=>a.boxId===box!.id&&(a.kind==='builtin-oven'||a.kind==='microwave'))&&action.value<55)return fail('عمق برای تجهیزات توکار کافی نیست');
    box.depth=action.value;
  }else if(action.kind==='appliance'){
    if(box.type!=='tall')return fail('تجهیز توکار به یونیت قدی آشپزخانه نیاز دارد');
    const width=APPLIANCE_CONFIGS[action.appliance].width;
    if(box.depth<55||box.width<width)return fail('عرض یا عمق یونیت برای این تجهیز کافی نیست');
    const r=placeApplianceWithCabinetRules(wall,next.walls,action.appliance,box,box.offsetX+(box.width-width)/2,next.cornerOwners,'chimney',{desiredElevY:action.elevY});
    if(!r.ok)return fail(r.message);
    box.shelves=box.shelves.filter(sh=>{const y=box!.elevY+box!.plinth+(box!.height-box!.plinth)*(1-sh.yRatio);return !r.appliance||y<(r.appliance.elevY??0)-1||y>(r.appliance.elevY??0)+(APPLIANCE_CONFIGS[action.appliance].heightCm??60)+1;});
    box.wardrobeRods=[];
  }else{
    if(!wardrobe(box))return fail('طراحی داخلی برای کمد و یونیت قدی است');
    if(wall.appliances.some(a=>a.boxId===box!.id))return fail('ابتدا تجهیزات نصب‌شده را در طراحی فعلی حفظ یا جابه‌جا کنید؛ طرح جدید جای آنها را تغییر نمی‌دهد');
    const variant=action.alternative?(box.wardrobeVariant??0)+1:0;
    const planned=planFrontModules(0,box.width,{variant,preferredDoorCm:[45,50,40][variant%3]});
    if(!planned.length)return fail('عرض برای در استاندارد کافی نیست');
    const h=box.height-box.plinth-box.countertopCm-3.2;
    if(h<35)return fail('ارتفاع داخلی کافی نیست');
    box.wardrobeVariant=variant;
    box.doors=planned.flatMap(p=>plannedFronts(p,'flat',variant));
    box.handles=[];applyHandlesToBoxDoors(box,box.doors.map(d=>d.id),'simple','vertical',undefined,[]);box.shelves=[];box.wardrobeRods=[];
    box.unitDividers=planned.slice(0,-1).map(p=>p.endCm);
    const drawerCount=Math.round(clamp(action.drawerCount,0,6));
    const candidate=box.doors.filter(d=>d.widthCm>=40&&d.widthCm<=100).sort((a,b)=>Math.abs(a.startCm+a.widthCm/2-box!.width/2)-Math.abs(b.startCm+b.widthCm/2-box!.width/2));
    const drawer=drawerCount?candidate[variant%Math.max(1,candidate.length)]:undefined;
    if(drawerCount&&!drawer)return fail('عرض کافی برای کشو با ریل جانبی وجود ندارد');
    let stack=0;
    if(drawer){
      stack=clamp(action.drawerHeightCm,drawerCount*12,h-25);
      if(h-25<drawerCount*12)return fail('ارتفاع کافی برای این تعداد کشو نیست');
      drawer.lowerDrawers={count:drawerCount,heightCm:stack,layout:action.drawerLayout};
      box.unitDividers.push(drawer.startCm,drawer.startCm+drawer.widthCm);
      box.unitDividers=[...new Set(box.unitDividers.filter(x=>x>.1&&x<box!.width-.1))].sort((a,b)=>a-b);
    }
    const edges=[0,...box.unitDividers,box.width];
    edges.slice(0,-1).forEach((a,i)=>{
      const b=edges[i+1],low=drawer&&drawer.startCm>=a-.1&&drawer.startCm<b-.1?stack/h:0;
      const mode=action.mode==='mixed'?((i+variant)%3===0?'long':(i+variant)%3===1?'shelves':'short'):action.mode;
      const addShelf=(y:number)=>box!.shelves.push({id:uid('shelf'),startCm:a,endCm:b,yRatio:1-y});
      if(low>0)addShelf(low);
      if(mode==='shelves'){
        const n=Math.round(clamp(action.shelfCount,0,15));
        for(let j=1;j<=n;j++){const y=low+(1-low)*j/(n+1);if((1-low)*h/(n+1)>=5)addShelf(y);}
      }else if(b-a>=24&&box!.depth>=35){
        box!.wardrobeRods!.push({id:uid('rod'),startCm:a,endCm:b,yRatio:.88});
        if(mode==='short'&&h*(.47-low)>40){addShelf(.49);box!.wardrobeRods!.push({id:uid('rod'),startCm:a,endCm:b,yRatio:.43});}
      }
    });
  }
  next.activeWallId=wall.id;next.activeBoxId=box.id;
  return {next,ok:true,message:'تغییرات یونیت در پروژه ذخیره شد'};
}
