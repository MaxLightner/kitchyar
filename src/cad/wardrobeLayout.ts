import {resolveUnitComposition,unitPanelArray} from './unitComposition';
import { wardrobeHeightSeams } from './wardrobeGeometry';
import { APPLIANCE_CONFIGS, DRAWER_MIN_CM, MAX_DOOR_CM, MIN_DOOR_CM, MIN_PANTRY_CM, CORNER_FILLER_CM } from './constants';
import { applyHandlesToBoxDoors, findParentBoxForAppliance, getBoxFrameInsets, getBoxUsableFrontSpan, getUnitsInBox, uid } from './doorRules';
import { getCornerBlockedZonesForWall } from './cornerLogic';
import { getWallColumnSpans } from './openingRules';
import { planFrontModules } from './unitPlanner';
import type { ApplianceItem, CabinetBox, ProjectState, Wall, WardrobeBay, WardrobeSettings } from './types';

export type BuiltIn = 'microwave' | 'builtin-oven';
export type LayoutEdit =
  | { kind:'layout'; settings: Partial<WardrobeSettings>; alternative?:boolean }
  | { kind:'bay'; index:number; patch: Partial<Pick<WardrobeBay,'mode'|'drawers'|'shelves'>> }
  | { kind:'appliance'; appliance:BuiltIn; elevY?:number; remove?:boolean; position?:'left'|'right'; id?:string }
  | { kind:'size'; field:'width'|'height'|'depth'|'elevY'; value:number };

const near=(a:number,b:number)=>Math.abs(a-b)<.08;
const round=(v:number)=>+v.toFixed(3);
const natural=(v:number,limit:number)=>Number.isInteger(v)&&v>=0&&v<=limit;
const equipment=(a:ApplianceItem)=>a.kind==='microwave'||a.kind==='builtin-oven';
export const installed=(wall:Wall,box:CabinetBox)=>wall.appliances.filter(a=>
  equipment(a)&&findParentBoxForAppliance(wall,a)?.id===box.id);
export function wardrobeDefaults(box:CabinetBox):WardrobeSettings {
  const saved=box.wardrobePlan?.settings;
  if(saved)return {...saved,drawerHeightCm:saved.drawerHeightMode?saved.drawerHeightCm:20,drawerHeightMode:saved.drawerHeightMode??'each'};
  return {
    modes:box.type==='tall'?['shelves']:['long','shelves','short'],
    shelfCount:5, drawerCount:box.type==='tall'||box.width<40?0:3,
    drawerHeightCm:20,drawerHeightMode:'each',drawerLayout:'equal',drawerPosition:'spread',
    inside:false,preferredDoorCm:50,split:'auto'
  };
}

// All positions are in box-local centimetres. Preserve the outer CAD box and its
// identity, including when a 60 cm appliance occupies part of a wider run.
function limits(project:ProjectState,wall:Wall,box:CabinetBox){
  const blocked=getCornerBlockedZonesForWall(wall,project.walls,project.cornerOwners);
  const {startCm:start,endCm:end}=box.wardrobeCorner?{startCm:0,endCm:box.width}:getBoxUsableFrontSpan(box,blocked);
  if(end-start<15)return null;
  return {start,end};
}

export function wardrobeBays(box:CabinetBox,wall:Wall):WardrobeBay[]{
  const units=getUnitsInBox(box,[]);
  const apps=installed(wall,box);
  return units.map(u=>{
    const start=u.startCm,end=near(u.endCm,box.width)?box.width:u.endCm;
    const hasApp=apps.some(a=>a.offsetX-box.offsetX<end-.1&&a.offsetX+a.width-box.offsetX>start+.1);
    const saved=box.wardrobePlan?.bays.find(b=>near(b.start,start)&&near(b.end,end)&&!!b.equipment===hasApp);
    if(saved)return {...saved};
    const inBay=(s:{startCm:number;endCm:number})=>s.startCm>=start-.1&&s.endCm<=end+.1;
    const rods=box.wardrobeRods?.filter(inBay).length??0;
    const drawers=u.doors.find(d=>d.lowerDrawers)?.lowerDrawers?.count??0;
    return {start,end,equipment:hasApp,leaves:u.doors.length===2?2:1,drawers,
      mode:rods>1?'short':rods?'long':'shelves',
      shelves:Math.max(0,box.shelves.filter(inBay).length-(drawers?1:0))};
  });
}

function generateBays(box:CabinetBox,apps:ApplianceItem[],s:WardrobeSettings,variant:number,start:number,end:number){
  const bays:WardrobeBay[]=[];
  const add=(a:number,b:number,leaves:1|2,appliance=false)=>{
    const mode=s.modes[(bays.length+variant)%s.modes.length];
    bays.push({start:a,end:b,leaves,mode,drawers:0,shelves:s.shelfCount,equipment:appliance});
  };
  const fill=(a:number,b:number)=>{
    if(near(a,b))return true;
    const preferredDoorCm=Math.min(60,Math.max(35,s.preferredDoorCm+[0,8,-8][variant%3]));
    const plan=planFrontModules(a,b,{preferredDoorCm,variant:variant%2});
    if(!plan.length){
      const width=b-a;
      if(width>=MIN_PANTRY_CM-.05&&width<MIN_DOOR_CM){
        add(a,b,1);Object.assign(bays.at(-1)!,{pullout:true,mode:'shelves'});return true;
      }
      if(width>MAX_DOOR_CM&&width<2*MIN_DOOR_CM){
        const hinged=Math.min(MAX_DOOR_CM,width-MIN_PANTRY_CM),mid=round(a+hinged);
        add(a,mid,1);add(mid,b,1);Object.assign(bays.at(-1)!,{pullout:true,mode:'shelves'});return true;
      }
      return false;
    }
    if(variant%2===1)plan.reverse();
    let x=a;
    for(const [i,unit] of plan.entries()){
      const z=i===plan.length-1?b:round(x+unit.endCm-unit.startCm);
      const split=unit.leaves.length===2&&(s.split==='single'||
        (s.split==='auto'&&((variant+i)%2===1 || (variant%2===0&&z-x>83.2&&s.modes.length===1&&s.modes[0]==='shelves'))));
      if(split){const mid=round((x+z)/2);add(x,mid,1);add(mid,z,1);}
      else add(x,z,unit.leaves.length===1?1:2);
      x=z;
    }
    return true;
  };
  // A stacked oven and microwave share exactly one structural column.
  const slots=[...new Set(apps.map(a=>round(a.offsetX-box.offsetX)))].sort((a,b)=>a-b);
  let at=start;
  for(const x of slots){
    if(x<at-.05||x+60>end+.05||!fill(at,x))return null;
    add(x,x+60,1,true);
    at=x+60;
  }
  if(box.wardrobeCorner){
    if(apps.length)return null;
    const c=box.wardrobeCorner,blind=c.blindCm+(c.key?CORNER_FILLER_CM:0);
    const left=c.blindSide==='left',a=left?start+blind:start,b=left?end:end-blind;
    if(!fill(a,b)||!bays.length)return null;
    const i=left?0:bays.length-1,corner=bays[i];
    if(corner.pullout)return null;
    if(corner.leaves===2){
      const mid=round((corner.start+corner.end)/2);
      bays.splice(i,1,{...corner,end:mid,leaves:1},{...corner,start:mid,leaves:1});
    }
    const bay=bays[left?0:bays.length-1];
    if(left)bay.start=start;else bay.end=end;
    Object.assign(bay,{corner:c,mode:'shelves',drawers:0});
    return bays;
  }
  return fill(at,end)?bays:null;
}

function distribute(bays:WardrobeBay[],s:WardrobeSettings,variant:number){
  for(const b of bays)b.drawers=0;
  let eligible=bays.filter(b=>!b.equipment&&!b.pullout&&!b.corner&&(b.end-b.start)/b.leaves>=DRAWER_MIN_CM-.01);
  if(s.drawerPosition==='right')eligible.reverse();
  if(s.drawerPosition==='spread'&&eligible.length){
    const n=variant%eligible.length;
    eligible=eligible.slice(n).concat(eligible.slice(0,n));
  }
  let left=s.drawerCount;
  for(let round=0;round<6&&left;round++){
    for(const b of eligible){
      if(!left)break;
      const n=s.drawerPosition==='spread'?1:Math.min(left,6-b.drawers);
      b.drawers+=n;left-=n;
    }
  }
  // A drawer stack needs side runners on both sides. Split a two-door bay
  // before assigning it, so shelf/rod spans never pass through that support.
  for(let i=bays.length-1;i>=0;i--){
    const b=bays[i];
    if(!b.drawers||b.leaves===1)continue;
    const mid=round((b.start+b.end)/2);
    const right=s.drawerPosition==='right'||(s.drawerPosition==='spread'&&variant%2===1);
    bays.splice(i,1,{...b,end:mid,leaves:1,drawers:right?0:b.drawers},
      {...b,start:mid,leaves:1,drawers:right?b.drawers:0});
  }
  return left;
}

function buildInteriors(box:CabinetBox,apps:ApplianceItem[],bays:WardrobeBay[],s:WardrobeSettings,variant:number,only?:number,wall?:Wall){
  const inset=getBoxFrameInsets(box);
  const fullHeight=box.height-box.plinth-box.countertopCm-inset.top-inset.bottom;
  const height=Math.min(fullHeight,(wardrobeHeightSeams(box,wall)[0]??(fullHeight+inset.bottom))-inset.bottom);
  if(height<35)return 'ارتفاع داخلی کافی نیست';
  const oldDoors=box.doors;
  const oldShelves=box.shelves;
  const edited=only===undefined?null:bays[only];
  const outside=(item:{startCm:number;endCm:number})=>edited&&
    (item.endCm<=edited.start+.08||item.startCm>=edited.end-.08);
  box.shelves=box.shelves.filter(outside);
  box.wardrobeRods=(box.wardrobeRods??[]).filter(outside);
  box.doors=[];
  const newDoors:string[]=[];
  for(const [i,b] of bays.entries()){
    const {start,end}=b;
    if(edited&&edited!==b){
      box.doors.push(...oldDoors.filter(d=>d.startCm>=start-.08&&d.startCm+d.widthCm<=end+.08));
      continue;
    }
    const blind=b.corner?b.corner.blindCm+(b.corner.key?CORNER_FILLER_CM:0):0;
    const frontStart=start+(b.corner?.blindSide==='left'?blind:0),frontEnd=end-(b.corner?.blindSide==='right'?blind:0);
    const w=(frontEnd-frontStart)/b.leaves;
    if(!b.equipment&&(w<(b.pullout?MIN_PANTRY_CM:MIN_DOOR_CM)-.05||w>MAX_DOOR_CM+.05))return 'عرض در ستون باید بین ۳۰۰ و ۶۰۰ میلی‌متر باشد';
    if(b.drawers&&(w<DRAWER_MIN_CM-.05||b.leaves!==1))return 'برای کشو یک ستون تک‌در با عرض حداقل ۴۰۰ میلی‌متر لازم است';
    const stack=b.drawers?Math.max(18,b.drawers*12,s.drawerHeightMode==='stack'?s.drawerHeightCm:b.drawers*s.drawerHeightCm):0;
    if(stack>height-30)return 'ارتفاع کشوها برای این ستون زیاد است';
    for(let j=0;j<b.leaves;j++){
      const startCm=round(frontStart+j*w);
      const prev=oldDoors.find(d=>near(d.startCm,startCm)&&near(d.widthCm,w)&&d.kind==='door');
      const id=prev?.id??uid('door');
      const hingeSide=b.corner?(b.corner.blindSide==='left'?'right':'left'):b.leaves===2?(j?'right':'left'):((i+variant)%2?'right':'left');
      if(!prev||prev.hingeSide!==hingeSide)newDoors.push(id);
      box.doors.push({id,startCm,widthCm:round(frontStart+(j+1)*w-startCm),kind:'door',drawerRatios:[],
        hingeSide,hardwareKind:b.pullout?'pantry-pullout':undefined,
        finish:prev?.finish,doorStyle:prev?.doorStyle??'flat',compartmentFronts:b.equipment?prev?.compartmentFronts:undefined,
        lowerDrawers:stack?{count:b.drawers,heightCm:stack,layout:s.drawerLayout,inside:s.inside}:undefined});
    }
    if(b.equipment){
      const first=apps.filter(a=>near(a.offsetX-box.offsetX,inset.left+start*(box.width-inset.left-inset.right)/box.width))
        .sort((a,b)=>(a.elevY??0)-(b.elevY??0))[0];
      // Restore the kitchen tower's lower compartment. Its key follows the
      // appliance ID used by getDoorFrontPanels in both 2D and 3D.
      if(first){
        const door=box.doors.at(-1)!;
        const key=JSON.stringify(['bottom',first.id]);
        const space=(first.elevY??82)-box.plinth-box.elevY-inset.bottom;
        if(!door.compartmentFronts?.[key]&&space>=36){
          const n=first.kind==='microwave'?3:2;
          door.compartmentFronts={...door.compartmentFronts,[key]:{
            kind:'drawer',drawerRatios:Array.from({length:n-1},(_,k)=>(k+1)/n)
          }};
        }
      }
      continue;
    }
    const item=()=>({startCm:start,endCm:end});
    const shelf=(y:number)=>box.shelves.push({...item(),id:uid('sh'),yRatio:1-y/fullHeight});
    const rod=(y:number)=>box.wardrobeRods!.push({...item(),id:uid('rod'),yRatio:y/fullHeight});
    if(stack)shelf(stack);
    if(b.mode==='shelves'||b.pullout||b.corner){
      if((height-stack)/(b.shelves+1)<5)return 'فاصله طبقات برای این تعداد کافی نیست';
      const opening = {left:frontStart,right:frontEnd,bottom:stack,top:height,back:0,front:box.depth};
      const layout = unitPanelArray(opening,'horizontal',b.shelves,'board',index=>'wardrobe-shelf-'+index);
      const fitted = resolveUnitComposition(layout,opening);
      if(!fitted.ok)return 'فاصله طبقات برای این تعداد کافی نیست';
      const previous = !stack && b.mode==='shelves' ? oldShelves.filter(sh=>sh.orient!=='vertical'&&
        near(sh.startCm,start)&&near(sh.endCm,end)).sort((a,b)=>b.yRatio-a.yRatio) : [];
      const manual = previous.filter(sh=>sh.wardrobeShelfHeightCm!==undefined);
      if(manual.length&&previous.length!==fitted.panels.length)return 'تعداد طبقات این ستون با ارتفاع‌های قفل‌شده سازگار نیست';
      const positions = fitted.panels.map((panel,index)=>previous[index]?.wardrobeShelfHeightCm??panel.position);
      if(manual.length&&positions.some((y,index)=>y<2.4||y>height-2.4||
        positions.some((other,j)=>j!==index&&Math.abs(y-other)<3.6)))return 'طبقهٔ ویرایش‌شده با بدنه یا طبقه‌های دیگر تداخل دارد';
      for(const [index,y] of positions.entries()){
        box.shelves.push({...item(),id:previous[index]?.id??uid('sh'),yRatio:1-y/fullHeight,wardrobeShelfHeightCm:previous[index]?.wardrobeShelfHeightCm});
      }
    }else{
      if(box.depth<35)return 'رگال حداقل ۳۵۰ میلی‌متر عمق لازم دارد';
      if(b.mode==='short'){
        const mid=(height+stack)/2;
        if(mid-stack<40)return 'فضای کافی برای دو رگال وجود ندارد';
        shelf(mid);rod(mid-10);rod(height-10);
      }else{
        const top=height-stack>190?height-35:height;
        if(top<height-.1)shelf(top);
        rod(top-10);
      }
    }
  }
  box.unitDividers=bays.slice(1).map(b=>b.start);
  box.handles=box.handles.filter(h=>box.doors.some(d=>d.id===h.doorId));
  if(newDoors.length)applyHandlesToBoxDoors(box,newDoors,'simple','vertical',undefined,[]);
  box.wardrobePlan={settings:s,bays};
  box.wardrobeVariant=variant;
  return null;
}

// Operate on the caller's draft only. A validation failure discards all changes.
export function editWardrobe(project:ProjectState,wall:Wall,box:CabinetBox,action:LayoutEdit){
  if(box.type!=='tall'&&box.type!=='closet')return 'ابتدا یک باکس قدی یا کمد انتخاب کنید';
  const s={...wardrobeDefaults(box),...(action.kind==='layout'?action.settings:{})};
  if(action.kind==='layout'&&action.settings.modes?.length&&s.modes.length>1&&
     !action.settings.modes.every(m=>wardrobeDefaults(box).modes.includes(m))){
    s.modes=[...s.modes].sort((a,b)=>Number(wardrobeDefaults(box).modes.includes(a))-Number(wardrobeDefaults(box).modes.includes(b)));
  }
  if(!s.modes.length||!natural(s.shelfCount,15)||!natural(s.drawerCount,60)||
    !Number.isFinite(s.drawerHeightCm)||s.drawerHeightCm<12||(s.drawerHeightMode!=='stack'&&s.drawerHeightCm>40)||
    !(s.preferredDoorCm>=30&&s.preferredDoorCm<=60))return 'مقادیر چیدمان را بررسی کنید';
  const alternative=action.kind==='layout'&&action.alternative;
  const variant=(box.wardrobeVariant??0)+(alternative?1:0);
  if(action.kind==='size'){
    const {field,value}=action;
    if(!Number.isFinite(value))return 'اندازه معتبر نیست';
    box[field]=value;
    if(box.width<30||box.offsetX+box.width>wall.length+.05||box.height<60||box.elevY<0||
       box.elevY+box.height>wall.height+.05||box.depth<15||box.depth>120)return 'اندازه خارج از محدودهٔ مجاز است';
    const overlap=(o:{offsetX:number;width:number;elevY:number;height:number})=>
      box.offsetX+box.width>o.offsetX+.05&&box.offsetX<o.offsetX+o.width-.05&&
      box.elevY+box.height>o.elevY+.05&&box.elevY<o.elevY+o.height-.05;
    if(wall.boxes.some(b=>b!==box&&overlap(b))||wall.openings?.some(overlap))return 'اندازهٔ جدید با یونیت یا بازشوی دیگری تداخل دارد';
  }
  const span=limits(project,wall,box);
  if(!span)return 'فضای پیوسته برای چیدمان ستون‌ها وجود ندارد';
  const {start,end}=span;
  const apps=installed(wall,box);
  const initialAppCount=apps.length;
  if(action.kind==='appliance'){
    if(box.type!=='tall')return 'تجهیز توکار به کابینت قدی نیاز دارد';
    const kind=action.appliance;
    const app=apps.find(a=>a.kind===kind&&(!action.id||a.id===action.id));
    if(action.remove){
      if(!app)return 'این تجهیز در باکس نیست';
      wall.appliances=wall.appliances.filter(a=>a.id!==app.id);
      apps.splice(apps.indexOf(app),1);
    }else{
      const width=APPLIANCE_CONFIGS[kind].width;
      if(end-start<width-.05)return 'برای فر و مایکروفر ستون ۶۰۰ میلی‌متری لازم است';
      const x=action.position?box.offsetX+(action.position==='right'?end-width:start):
        app?.offsetX??apps[0]?.offsetX??box.offsetX+start;
      const other=apps.find(a=>a!==app&&near(a.offsetX,x));
      const y=action.elevY??(kind==='microwave'?
        (other?(other.elevY??82)+64:Math.min(box.elevY+110,box.elevY+box.height-50)):
        (other?Math.min(box.elevY+82,(other.elevY??146)-64):box.elevY+82));
      if(app){
        if(action.position){
          const from=app.offsetX;
          for(const stacked of apps)if(near(stacked.offsetX,from))stacked.offsetX=x;
        }
        app.offsetX=x;app.elevY=y;
      }
      else{
        const added:ApplianceItem={id:uid('app'),kind,width,offsetX:x,elevY:y,boxId:box.id};
        wall.appliances.push(added);apps.push(added);
      }
    }
  }
  const insets=getBoxFrameInsets(box);
  const scale=(box.width-insets.left-insets.right)/box.width;
  const bottom=(a:ApplianceItem)=>a.elevY??(a.kind==='microwave'?146:82);
  const top=(a:ApplianceItem)=>bottom(a)+(APPLIANCE_CONFIGS[a.kind].heightCm??60);
  for(const a of apps){
    const left=a.offsetX-box.offsetX;
    if(box.depth<55)return 'عمق باکس برای نصب توکار باید حداقل ۵۵۰ میلی‌متر باشد';
    if(!Number.isFinite(bottom(a))||bottom(a)<box.elevY+box.plinth+insets.bottom+10||
      top(a)>box.elevY+box.height-insets.top-8)return 'ارتفاع نصب با فضای داخل باکس سازگار نیست';
    if(left<start-.05||left+a.width>end+.05||!near(a.width,60))return 'ستون تجهیز باید کاملاً داخل باکس و به عرض ۶۰۰ میلی‌متر باشد';
    if(left<insets.left-.05||left+a.width>box.width-insets.right+.05)return 'قاب روی تجهیز قرار می‌گیرد. نصب در را روکار کنید یا ستون دیگری برگزینید';
    if(apps.some(o=>o!==a&&a.offsetX<o.offsetX+o.width-.05&&a.offsetX+a.width>o.offsetX+.05&&
      bottom(a)<top(o)+3.6&&top(a)>bottom(o)-3.6))return 'فر و مایکروفر باید حداقل ۳۶ میلی‌متر فاصله داشته باشند';
    if(getWallColumnSpans(wall,project.columns??[]).some(c=>c.startCm<a.offsetX+a.width&&c.endCm>a.offsetX&&
      c.elevY<top(a)&&c.elevY+c.height>bottom(a)))return 'تجهیز با ستون دیوار تداخل دارد';
  }
  const prior=box.wardrobePlan?.bays.length?box.wardrobePlan.bays:undefined;
  const slotsMatch=prior&&apps.every(a=>prior.some(b=>b.equipment&&near(b.start*scale+insets.left,a.offsetX-box.offsetX)))&&
    prior.every(b=>!b.equipment||apps.some(a=>near(b.start*scale+insets.left,a.offsetX-box.offsetX)));
  const regenerate=alternative||!prior||!slotsMatch||!near(prior[0].start,start)||!near(prior.at(-1)!.end,end)||
    (action.kind==='layout'&&('split' in action.settings||'preferredDoorCm' in action.settings))||
    (action.kind==='size'&&action.field==='width');
  let bays:WardrobeBay[]|null;
  if(action.kind==='bay' && !prior && box.doors.length){
    bays=wardrobeBays(box,wall);
  }else if(regenerate){
    bays=generateBays(box,apps,s,variant,start,end);
    if(bays&&apps.length&&scale!==1){
      for(const b of bays){
        b.start=round((b.start-insets.left)/scale);
        b.end=round((b.end-insets.left)/scale);
      }
      bays[0].start=start;bays.at(-1)!.end=end;
    }
  }else bays=prior!.map(b=>({...b}));
  if(!bays?.length)return 'فضای کافی برای یونیت استاندارد یا سوپری وجود ندارد';
  if(action.kind==='bay'){
    const bay=bays[action.index];
    if(!bay||bay.equipment||((bay.corner||bay.pullout)&&((action.patch.drawers??0)>0||action.patch.mode&&action.patch.mode!=='shelves')))return 'ستون عادی را انتخاب کنید';
    Object.assign(bay,action.patch);
    if(!natural(bay.shelves,15)||!natural(bay.drawers,6))return 'تعداد طبقه یا کشو معتبر نیست';
    if(action.patch.shelves!==undefined)bay.mode='shelves';
    s.drawerCount=bays.reduce((n,b)=>n+b.drawers,0);
    if(bay.leaves===2&&bay.drawers){
      const mid=round((bay.start+bay.end)/2);
      bays.splice(action.index,1,{...bay,end:mid,leaves:1},{...bay,start:mid,leaves:1,drawers:0});
    }
  }else{
    if(action.kind==='layout'){
      const patch=action.settings;
      bays.forEach((b,i)=>{
        if(patch.modes)b.mode=s.modes[(i+variant)%s.modes.length];
        if(patch.shelfCount!==undefined)b.shelves=s.shelfCount;
      });
    }
    if(regenerate||(action.kind==='layout'&&('drawerCount' in action.settings||'drawerPosition' in action.settings))){
      const left=distribute(bays,s,variant);
      if(left&&!prior&&action.kind==='layout'&&action.settings.drawerCount===undefined)s.drawerCount-=left;
      else if(left)return 'برای این تعداد کشو ستون تک‌در با عرض دست‌کم ۴۰۰ میلی‌متر لازم است';
    }
  }
  const columns=getWallColumnSpans(wall,project.columns??[]);
  if(bays.some(b=>!b.equipment&&columns.some(c=>
    c.startCm<box.offsetX+b.end-.1&&c.endCm>box.offsetX+b.start+.1&&
    c.elevY<box.elevY+box.height&&c.elevY+c.height>box.elevY)))return 'محدودهٔ طراحی با ستون ساختمان تداخل دارد';
  // Do not reset custom neighboring interiors when changing the height of an appliance.
  if(action.kind==='appliance'&&prior&&slotsMatch&&!regenerate&&initialAppCount===apps.length)return null;
  const keepOthers=action.kind==='bay'&&box.doors.length>0&&
    bays.length===getUnitsInBox(box,[]).length;
  return buildInteriors(box,apps,bays,s,variant,keepOthers&&action.kind==='bay'?action.index:undefined,wall);
}
