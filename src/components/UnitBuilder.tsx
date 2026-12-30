import React,{useMemo,useState,useRef} from 'react';
import {ArrowLeft,Eye,EyeOff,DoorOpen,DoorClosed,GripHorizontal,Undo2,Redo2} from 'lucide-react';
import {Box3, BoxGeometry, BufferGeometry, DirectionalLight, EdgesGeometry, ExtrudeGeometry, Float32BufferAttribute, Group, HemisphereLight, LineBasicMaterial, LineSegments, Mesh, MeshLambertMaterial, PerspectiveCamera, Raycaster, Scene, Shape, Sphere, Vector2, Vector3} from 'three';
import {createUnitRenderer} from './unitRenderer';
import {UnitPreview} from './UnitPreview';
import {UnitWorkspace} from './UnitWorkspace';
import {applyUnitDesign} from '../cad/wardrobeDesign';
import {installed,wardrobeDefaults,wardrobeBays,type LayoutEdit} from '../cad/wardrobeLayout';
import type {WardrobeSettings,BayMode} from '../cad/types';
import './UnitBuilder.css';
import {getUnitsInBox,getBoxCarpentryElements} from '../cad/doorRules';
import {analyzeCornerJunction, detectCornerJunctions,getCornerBlockedZonesForWall} from '../cad/cornerLogic';
import {CABINET_BOARD_CM,CABINET_BACK_CM} from '../cad/constants';
import type {UnitDesignAction,WorkshopBoxType} from '../cad/wardrobeDesign';
import {buildUnitCarcasses} from '../cad/unitManufacturing';
import type {ProjectState,CabinetBox,Wall,FacadeMount} from '../cad/types';
export type Entry={key:string;wall:Wall;box:CabinetBox;start:number;end:number;label:string;gap:boolean;index:number};
type Props={initialCorner?:boolean;initialCornerTier?:'base'|'wall'|'tall';project:ProjectState;onClose:()=>void;onSave:()=>void;hasDraft:boolean;onEditCorner:(boxId:string)=>void;onCustomize:(action:UnitDesignAction,base?:ProjectState)=>{ok:boolean;message:string;boxId?:string};historyStep:(dir:-1|1)=>void;canUndo:boolean;canRedo:boolean;onEdit:(wallId:string,boxId:string,field:'width'|'height'|'depth'|'elevY'|'plinth'|'seam',cm:number,oldSeam?:number)=>void};
const workshopThree={Box3, BoxGeometry, BufferGeometry, DirectionalLight, EdgesGeometry, ExtrudeGeometry, Float32BufferAttribute, Group, HemisphereLight, LineBasicMaterial, LineSegments, Mesh, MeshLambertMaterial, PerspectiveCamera, Raycaster, Scene, Shape, Sphere, Vector2, Vector3, WebGLRenderer:createUnitRenderer};
const btn="ub-button";
const mm=(v:number)=>Math.round(v*10);
function entries(project:ProjectState):Entry[]{
 const result:Entry[]=[];
 for(const wall of project.walls){
  const blocked=getCornerBlockedZonesForWall(wall,project.walls,project.cornerOwners);
  const boxes=[...wall.boxes].sort((a,b)=>a.offsetX-b.offsetX||a.elevY-b.elevY);
  for(const box of boxes){
   const units=getUnitsInBox(box,blocked);
   const add=(start:number,end:number,gap:boolean,index:number)=>{
    if(end-start<.05)return;
    const devices=wall.appliances.filter(a=>a.offsetX<box.offsetX+end-.1&&a.offsetX+a.width>box.offsetX+start+.1&&(a.boxId===box.id||(!a.boxId&&box.type==='base')||(a.kind==='gas'&&(box.type==='wall'||box.type==='wall-deep'))));
    const u=units[index];
    const label=devices.some(a=>a.kind==='microwave')?'مایکروفر':devices.some(a=>a.kind==='builtin-oven')?'فر توکار':gap?'بازه شناسایی‌نشده / مسدود':box.type==='fridge'?'یخچال':devices.some(a=>a.kind==='sink')?'سینک':devices.some(a=>a.kind==='gas')?(box.type==='base'?'گاز':'هود'):u?.hasDrawer?'کشودار':u?.hasLift?'جکی':box.name||'یونیت';
    result.push({key:wall.id+'/'+box.id+'/'+(gap?'gap'+index:index),wall,box,start,end,label,gap,index});
   };
   if(box.cornerAssemblyOwnerId)continue;
   if(box.type==='fridge'||box.cornerAssembly){add(0,box.width,false,0);continue;}
   let cursor=0;
   units.forEach((u,i)=>{if(u.startCm>cursor+.05)add(cursor,u.startCm,true,i);add(u.startCm,u.endCm,false,i);cursor=u.endCm;});
   if(cursor<box.width-.05)add(cursor,box.width,true,units.length);
  }
  // Only measure actual spaces between boxes at matching vertical tiers, not room ends.
  for(const a of boxes){
   const b=boxes.filter(b=>b.offsetX>=a.offsetX+a.width-.05&&Math.abs(b.elevY-a.elevY)<1&&b.type===a.type).sort((x,y)=>x.offsetX-y.offsetX)[0];
   if(b&&b.offsetX-a.offsetX-a.width>.05)result.push({key:wall.id+'/'+a.id+'/intergap',wall,box:a,start:a.width,end:b.offsetX-a.offsetX,label:'فاصله بین باکس‌ها',gap:true,index:-1});
  }
 }
 return result.sort((a,b)=>project.walls.indexOf(a.wall)-project.walls.indexOf(b.wall)||a.box.elevY-b.box.elevY||(a.box.offsetX+a.start)-(b.box.offsetX+b.start));
}

function Field({label,value,onChange,disabled=false,count=false,min=0,max=100000}:{
  label:string;value:number;onChange:(v:number)=>void;disabled?:boolean;count?:boolean;min?:number;max?:number
}){
  // Keep the edit buffer across model renders, including an empty input or
  // an intermediate digit that is still too small to be a valid dimension.
  const [draft,setDraft]=useState<string|null>(null);
  const shown=count?value:mm(value);
  return <label className="ub-field">{label}<span dir="ltr">
    <input aria-label={label} disabled={disabled} type="number" step="1" min={min} max={max}
      value={draft??shown} onChange={e=>{
        const raw=e.target.value,n=Number(raw);setDraft(raw);
        if(raw!==''&&Number.isFinite(n)&&n>=min&&n<=max&&(!count||Number.isInteger(n))&&n!==shown)
          onChange(count?n:n/10);
      }} onBlur={()=>setDraft(null)} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}/>
    {!count&&' mm'}
  </span></label>;
}

const modes:Record<BayMode,string>={shelves:'طبقه',long:'آویز بلند',short:'آویز دوطبقه'};
const isTall=(b:CabinetBox)=>b.type==='tall'||b.type==='closet';
type Target={wallId:string;boxId:string;startCm:number;endCm:number};
const full=(wall:Wall,box:CabinetBox):Target=>({wallId:wall.id,boxId:box.id,startCm:0,endCm:box.width});

function baysForEntry(entry: Entry, x: number) {
  const bays=entry.box.wardrobePlan?.bays??wardrobeBays(entry.box,entry.wall);
  const position=x>=entry.start&&x<entry.end ? x : (entry.start+entry.end)/2;
  return {bays,index:bays.findIndex(bay=>position>=bay.start&&position<bay.end)};
}

type WardrobeEdit=LayoutEdit|{kind:'construction';mode?:'shared'|'independent';maxHingedDoorCm?:number};
function Wardrobe({entry,x,change,pick,draft}:{
  entry:Entry;x:number;change:(edit:WardrobeEdit)=>void;pick:(x:number)=>void;draft:boolean
}){
  const {wall,box}=entry;
  const s=wardrobeDefaults(box),apps=installed(wall,box);
  const {bays,index:selected}=baysForEntry(entry,x);
  const layout=(settings:Partial<WardrobeSettings>)=>change({kind:'layout',settings});
  const cols=(Object.keys(modes) as BayMode[]);
  const left=apps[0]?.offsetX??box.offsetX;
  const bay=bays[selected];
  const column='ستون '+(selected+1);
  return <>
    <div className="ub-group" data-testid="unit-bay-settings">
      <h3>ستون‌های باکس</h3>
      <div className="ub-row">
        {bays.map((b,i)=><button key={b.start} type="button" className={btn}
          aria-pressed={i===selected} onClick={()=>pick((b.start+b.end)/2)}>
          {i+1} · {mm(b.end-b.start)} mm {b.equipment?'· تجهیزات':b.corner?'· کنج':b.pullout?'· سوپری':''}
        </button>)}
      </div>
      {bay&&<div className="ub-bay" key={bay.start} data-active="true">
        <strong>{column} · {bay.leaves===2?'دو در':'یک در'}</strong>
        {bay.equipment ? <p>{apps.filter(a=>a.offsetX-box.offsetX>=bay.start-.1&&a.offsetX-box.offsetX<bay.end-.1)
          .map(a=>a.kind==='microwave'?'مایکروفر':'فر توکار').join(' و ')}</p> : <>
          <label className="ub-field">کاربری
            <select aria-label={'کاربری '+column} value={bay.mode}
              onChange={e=>change({kind:'bay',index:selected,patch:{mode:e.target.value as BayMode}})}>
              {cols.map(mode=><option key={mode} value={mode}>{modes[mode]}</option>)}
            </select>
          </label>
          {bay.mode==='shelves'&&<Field label={'طبقات '+column} value={bay.shelves} count max={15}
            onChange={shelves=>change({kind:'bay',index:selected,patch:{shelves}})}/>}
          <Field label={'کشوی '+column} value={bay.drawers} count max={6}
            onChange={drawers=>change({kind:'bay',index:selected,patch:{drawers}})}/>
        </>}
      </div>}
    </div>
    <div className="ub-group">
      <div className="ub-row">
        <h3>طراحی کل باکس</h3>
        {draft&&<button className={btn} onClick={()=>layout({})}>ثبت همین طرح</button>}
      </div>
      {draft&&<p className="ub-note">طرح پیشنهادی با اولین تغییر ثبت می‌شود.</p>}
      <details>
        <summary>چیدمان، تجهیزات و روش ساخت</summary>
        <div className="grid gap-2">
          <button type="button" className="ub-button ub-primary"
            onClick={()=>change({kind:'layout',settings:{},alternative:true})}>طراحی مجدد</button>
      {box.type==='tall'&&<div className="ub-equipment">
        <div className="ub-row">
          {(['microwave','builtin-oven'] as const).map(kind=>{
            const app=apps.find(a=>a.kind===kind);
            const name=kind==='microwave'?'مایکروفر':'فر توکار';
            return <label key={kind} className="ub-choice">
              <input type="checkbox" checked={!!app} onChange={e=>change({kind:'appliance',appliance:kind,remove:!e.target.checked,id:app?.id})}/>
              {name}
            </label>;
          })}
          {!!apps.length&&box.width>60&&<label className="ub-field">ستون تجهیزات
            <select value={Math.abs(left-box.offsetX)<.1?'left':Math.abs(left+60-box.offsetX-box.width)<.1?'right':'custom'}
              onChange={e=>change({kind:'appliance',appliance:apps[0].kind as 'microwave'|'builtin-oven',id:apps[0].id,position:e.target.value as 'left'|'right',elevY:apps[0].elevY})}>
              <option value="left">چپ</option><option value="right">راست</option><option disabled value="custom">محل فعلی</option>
            </select></label>}
        </div>
        {apps.map(app=><Field key={app.id} label={app.kind==='microwave'?'ارتفاع مایکروفر از کف':'ارتفاع فر از کف'}
          value={app.elevY??(app.kind==='microwave'?110:82)} min={100} max={mm(box.height+box.elevY)}
          onChange={elevY=>change({kind:'appliance',appliance:app.kind as 'microwave'|'builtin-oven',elevY,id:app.id})}/>)}
      </div>}
      <div className="ub-row">
        {cols.map(mode=><label className="ub-choice" key={mode}>
          <input type="checkbox" checked={s.modes.includes(mode)} onChange={e=>{
            const list=e.target.checked?[...s.modes,mode]:s.modes.filter(m=>m!==mode);
            layout({modes:list.length?list:['shelves']});
          }}/>{modes[mode]}</label>)}
      </div>
      <label className="ub-field">تقسیم ستون‌ها
        <select value={s.split} onChange={e=>layout({split:e.target.value as WardrobeSettings['split']})}>
          <option value="auto">خودکار</option><option value="single">تک‌در</option><option value="pair">ترجیحاً دو‌در</option>
        </select>
      </label>
      <label className="ub-field">روش ساخت<select value={box.constructionMode??(box.type==='closet'?'shared':'independent')} onChange={e=>change({kind:'construction',mode:e.target.value as 'shared'|'independent'})}><option value="shared">بدنه مشترک</option><option value="independent">بدنه مستقل</option></select></label>
      <Field label="حداکثر ارتفاع در" value={box.maxHingedDoorCm??210} min={1200} max={2200} onChange={maxHingedDoorCm=>change({kind:'construction',maxHingedDoorCm})}/>
      <Field label="عرض پیشنهادی هر در" value={s.preferredDoorCm} min={400} max={600} onChange={preferredDoorCm=>layout({preferredDoorCm})}/>
      <Field label="تعداد طبقات" value={s.shelfCount} count max={15} onChange={shelfCount=>layout({shelfCount,
        ...(!s.modes.includes('shelves')?{modes:['shelves'] as BayMode[]}:{})})}/>
      <Field label={apps.length?"کشوهای ستون‌های آزاد":"تعداد کل کشوها"} value={s.drawerCount} count max={60} onChange={drawerCount=>layout({drawerCount})}/>
      <label className="ub-field">محل کشوها<select value={s.drawerPosition} onChange={e=>layout({drawerPosition:e.target.value as WardrobeSettings['drawerPosition']})}>
        <option value="spread">پخش</option><option value="left">سمت چپ</option><option value="right">سمت راست</option>
      </select></label>
      <label className="ub-field">نوع کشو<select value={s.inside?'in':'out'} onChange={e=>layout({inside:e.target.value==='in'})}>
        <option value="out">روکار</option><option value="in">توکار، پشت در</option>
      </select></label>
      <label className="ub-field">ارتفاع کشوها<select value={s.drawerLayout} onChange={e=>layout({drawerLayout:e.target.value as WardrobeSettings['drawerLayout']})}>
        <option value="stepped">پلکانی</option><option value="equal">هم‌اندازه</option>
      </select></label>
      <Field label={s.drawerHeightMode==='stack'?'ارتفاع مجموع کشوهای قدیمی':'ارتفاع هر کشو'} value={s.drawerHeightCm} min={120} max={s.drawerHeightMode==='stack'?mm(box.height):400} onChange={drawerHeightCm=>layout({drawerHeightCm,drawerHeightMode:s.drawerHeightMode??'each'})}/>
        </div>
      </details>
    </div>
  </>;
}

function Split({value,set}:{value:number;set:(pct:number)=>void}){
  const drag=useRef<{id:number;y:number;start:number;h:number}|null>(null);
  const adjust=(n:number)=>set(Math.max(22,Math.min(78,n)));
  return <div className="ub-grip" role="separator" aria-orientation="horizontal" tabIndex={0}
    aria-label="تغییر ارتفاع پیش‌نمایش" aria-valuemin={22} aria-valuemax={78} aria-valuenow={Math.round(value)}
    onPointerDown={e=>{
      if(e.button!==0||drag.current)return;
      e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);
      drag.current={id:e.pointerId,y:e.clientY,start:value,h:e.currentTarget.parentElement!.clientHeight-e.currentTarget.offsetHeight};
    }} onPointerMove={e=>{
      const d=drag.current;if(d&&d.id===e.pointerId&&d.h>0)adjust(d.start+(e.clientY-d.y)*100/d.h);
    }} onLostPointerCapture={()=>drag.current=null} onDoubleClick={()=>set(50)}
    onKeyDown={e=>{
      if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();adjust(value+(e.key==='ArrowUp'?-4:4));}
      if(e.key==='Home')set(50);
    }}><GripHorizontal size={21}/></div>;
}

export function UnitBuilder({initialCorner=false,initialCornerTier='base',project,onClose,onEdit,onEditCorner,onCustomize,canUndo,canRedo,historyStep,onSave,hasDraft}:Props){
 const [cornerForm,setCornerForm]=useState(initialCorner),[cornerKey,setCornerKey]=useState(''),[la,setLa]=useState(100),[lb,setLb]=useState(100),[da,setDa]=useState(initialCornerTier==='wall'?45:60),[db,setDb]=useState(initialCornerTier==='wall'?45:60),[ch,setCh]=useState(initialCornerTier==='base'?86:initialCornerTier==='wall'?75:240);
 const [cornerShape,setCornerShape]=useState<'blind'|'L'|'45'>('L'),[cornerTier,setCornerTier]=useState<'base'|'wall'|'tall'|'closet'>(initialCornerTier);
 const corners=detectCornerJunctions(project.walls,project.cornerOwners).filter(j=>{const a=project.walls.find(w=>w.id===j.wallAId),b=project.walls.find(w=>w.id===j.wallBId);return a&&b&&analyzeCornerJunction(a,j.wallAEnd,b,j.wallBEnd).kind==='inside-90';});
 const [boxForm,setBoxForm]=useState<{wallId:string;type:WorkshopBoxType;start:number;width:number}|null>(null);
 const [preview,setPreview]=useState<'wardrobe'|'corner'|null>(null);
 const [shelves,setShelves]=useState(5);
 const [only,setOnly]=useState(false),[doors,setDoors]=useState(true),[open,setOpen]=useState(false);
 const [split,setSplit]=useState(74),[notice,setNotice]=useState<{ok:boolean;message:string}|null>(null);
 const [selection,select]=useState(()=>({wall:project.activeWallId,box:project.activeBoxId,
    x:project.selectedUnit&&project.selectedUnit.boxId===project.activeBoxId?project.selectedUnit.startCm+.1:0}));
 const wall=project.walls.find(w=>w.id===selection.wall&&w.boxes.length)??project.walls.find(w=>w.boxes.length);
 const box=wall?.boxes.find(b=>b.id===selection.box)??wall?.boxes[0];
 // Previews for newly drawn, empty blocks never write to project history.
 const draft=useMemo(()=>{
   if(!wall||!box||!isTall(box)||box.cornerAssembly||box.cornerAssemblyOwnerId||box.wardrobePlan||box.doors.length||box.shelves.length||
      box.unitDividers.length||box.wardrobeRods?.length||installed(wall,box).length)return null;
   const r=applyUnitDesign(project,{...full(wall,box),kind:'layout',settings:{}});
   return r.ok?r.next:null;
 },[project,wall,box]);
 const view=draft??project;
 const list=useMemo(()=>entries(view).filter(e=>e.wall.id===wall?.id),[view,wall?.id]);
 const local=list.filter(e=>e.box.id===box?.id);
 const entry=local.find(e=>!e.gap&&selection.x>=e.start-.04&&selection.x<e.end-.04)??
   local.find(e=>!e.gap)??list.find(e=>!e.gap)??list[0];
 const selectionX=entry?.box.id===selection.box ? selection.x : 0;
 const wardrobe=entry&&!entry.gap&&isTall(entry.box)&&!entry.box.cornerAssembly ? baysForEntry(entry,selectionX) : undefined;
 const highlightedBay=wardrobe?.bays[wardrobe.index];
 const choose=(wallId:string,boxId:string,x:number)=>{
   const b=project.walls.find(w=>w.id===wallId)?.boxes.find(b=>b.id===boxId);
   if(!b)return false;
   const localX=Math.max(0,Math.min(b.width-.05,x-b.offsetX));
   if(entry?.wall.id===wallId&&entry.box.id===boxId&&localX>=entry.start&&localX<entry.end&&
     (!highlightedBay||localX>=highlightedBay.start&&localX<highlightedBay.end))return false;
   select({wall:wallId,box:boxId,x:localX});setNotice(null);
   return true;
 };
 const switchWall=(id:string)=>{
   select({wall:id,box:project.walls.find(w=>w.id===id)?.boxes[0]?.id??null,x:0});setNotice(null);
 };
 const apply=(action:UnitDesignAction)=>{
   const result=onCustomize(action,action.kind!=='corner-wardrobe'?draft??undefined:undefined);
   setNotice(!result.ok||action.kind==='appliance'||action.kind==='corner-wardrobe'?result:null);
   return result.ok;
 };
 const change=(edit:WardrobeEdit)=>{
   if(!entry||!apply({...full(entry.wall,entry.box),...edit}))return;
   if(edit.kind==='bay'){
     const bays=entry.box.wardrobePlan?.bays??wardrobeBays(entry.box,entry.wall);
     const bay=bays[edit.index];
     if(bay)select({wall:entry.wall.id,box:entry.box.id,x:bay.start+.1});
     if(edit.patch.mode||edit.patch.shelves!==undefined)setDoors(false);
     if(edit.patch.drawers!==undefined)setDoors(true);
   }
   if(edit.kind==='layout'){
     if(edit.settings.modes||edit.settings.shelfCount!==undefined)setDoors(false);
     if(edit.settings.drawerCount!==undefined||edit.settings.inside!==undefined||edit.settings.drawerPosition)setDoors(true);
     if(edit.settings.inside)setOpen(true);
   }
   if(edit.kind==='appliance'&&!edit.remove){
     const pos=installed(entry.wall,entry.box)[0]?.offsetX;
     const x=edit.position==='right'?entry.box.width-30:edit.position==='left'||pos===undefined?30:pos-entry.box.offsetX+30;
     select({wall:entry.wall.id,box:entry.box.id,x});
   }
 };
 const detail=(e:Entry)=>{
   const b=e.box,tall=isTall(b),fixed=b.type==='fridge';
   const target=full(e.wall,b);
   if(b.cornerAssembly)return <div className="ub-settings"><div className="ub-group"><h3>تنظیم یونیت کنج</h3><label className="ub-field">نوع کنج<select value={b.cornerAssembly.shape} onChange={ev=>apply({...target,kind:'corner-shape',shape:ev.target.value as 'L'|'45'})}><option value="L">L دو در</option><option value="45">۴۵ درجه</option></select></label><p>قطعات مشترک · {mm(b.width)} × {mm(b.cornerAssembly.returnLengthCm)} mm</p>{b.cornerAssembly.shape==='L'&&<button className={btn} type="button" onClick={()=>onEditCorner(b.id)}>اندازه‌های کنج</button>}<details><summary>قطعات واقعی کنج</summary>{buildUnitCarcasses(b,e.wall).flatMap(c=>c.parts).map(p=><div key={p.id} dir="ltr">{p.id} · {p.stock.slice(3).map((v,i)=>mm(v-p.stock[i])).join(' × ')} mm</div>)}</details></div></div>;
   const edit=(field:Parameters<Props['onEdit']>[2],v:number,seam?:number)=>{
     setNotice(null);
     if(tall&&b.wardrobePlan&&field!=='seam'&&field!=='plinth')change({kind:'size',field,value:v});
     else onEdit(e.wall.id,b.id,field,v,seam);
   };
   const left=b.unitDividers.some(d=>Math.abs(d-e.start)<.1),right=b.unitDividers.some(d=>Math.abs(d-e.end)<.1);
   const blocked=getCornerBlockedZonesForWall(e.wall,project.walls,project.cornerOwners);
   const carpentry=getBoxCarpentryElements(b,e.wall,blocked,project.columns||[]).filter(p=>p.startCm<e.end&&p.startCm+p.widthCm>e.start&&p.kind!=='top-rail');
   return <div className="ub-settings" data-tall={tall} key={b.id}>
     {tall&&<Wardrobe entry={e} x={selectionX} change={change} pick={x=>choose(e.wall.id,b.id,b.offsetX+x)} draft={!!draft}/>}
     <div className="ub-group">
       <h3>{b.name} · {e.wall.name}</h3>
       {tall?<Field label="عرض کل باکس" value={b.width} min={300} max={mm(e.wall.length-b.offsetX)} onChange={v=>edit('width',v)}/>:
        <Field label="عرض یونیت" value={e.end-e.start} min={150} disabled={fixed||(!left&&!right&&(e.start!==0||Math.abs(e.end-b.width)>.1))}
         onChange={v=>right?edit('seam',e.start+v,e.end):left?edit('seam',e.end-v,e.start):edit('width',v)}/>}
       <Field label="ارتفاع باکس" value={b.height} min={250} max={mm(e.wall.height)} disabled={fixed} onChange={v=>edit('height',v)}/>
       <Field label="عمق باکس" value={b.depth} min={150} max={1200} disabled={fixed} onChange={v=>edit('depth',v)}/>
       <Field label="ارتفاع از کف" value={b.elevY} max={mm(e.wall.height-b.height)} disabled={fixed} onChange={v=>edit('elevY',v)}/>
       {b.type==='base'&&<Field label="ارتفاع پاخور" value={b.plinth} max={200} onChange={v=>edit('plinth',v)}/>}
       {tall&&only&&(left||right)&&<Field label="عمق مستقل این یونیت" value={b.depth} min={150} max={1200}
         onChange={value=>apply({...target,startCm:e.start,endCm:e.end,kind:'depth',value})}/>}
       {!fixed&&<details>
         <summary>نصب در، قاب و ریل</summary>
         <div className="grid gap-2">
         <label className="ub-field">نصب در و قاب<select value={b.facadeMount??'overlay'}
           onChange={ev=>apply({...target,kind:'facade',mount:ev.target.value as FacadeMount})}>
           <option value="overlay">روکار</option><option value="body-inset">توکار با لبهٔ بدنه</option><option value="framed-inset">توکار با قاب</option>
         </select></label>
         {b.facadeMount==='framed-inset'&&<Field label="عرض قاب" value={b.frames?.find(f=>f.facadePreset)?.widthCm??5}
           min={30} max={110} onChange={v=>apply({...target,kind:'facade',mount:'framed-inset',frameWidthCm:v})}/>}
         <Field label="فاصله ریل هر طرف" value={b.drawerRailClearanceCm??1.25} min={10} max={20}
           onChange={value=>apply({...target,kind:'rail',value})}/>
         </div>
       </details>}
       <details><summary>قطعات و اندازه‌های ساخت</summary>
         <p>بدنه {mm(CABINET_BOARD_CM)} و پشت {mm(CABINET_BACK_CM)} میلی‌متر</p>
         <p>{b.doors.filter(d=>d.startCm<e.end&&d.startCm+d.widthCm>e.start).length} در · {b.shelves.filter(s=>s.startCm<e.end&&s.endCm>e.start).length} طبقه</p>
         {!fixed&&buildUnitCarcasses(b,e.wall,blocked).filter(c=>c.unit.startCm<e.end-.05&&c.unit.endCm>e.start+.05).flatMap(c=>c.parts.map(p=>({...p,id:c.unit.id+'_'+p.id}))).map(p=>
           <div key={p.id} dir="ltr">{p.id} · {p.stock.slice(3).map((v,i)=>mm(v-p.stock[i])).join(' × ')} mm{p.grooves.length?' · شیار':''}</div>)}
         {carpentry.map((p,i)=><div key={i} dir="ltr">{p.kind} · {mm(p.widthCm)} × {mm(p.heightCm)} mm</div>)}
       </details>
     </div>
   </div>;
 };
 return <section data-testid="unit-builder" className="ub-root absolute inset-0 z-[80] flex flex-col" dir="rtl">
   <header className="ub-bar">
     <button className={btn} onClick={()=>preview?setPreview(null):onClose()}><ArrowLeft size={18}/> بازگشت</button>
     {!preview&&<>
       <button className={btn} disabled={!project.walls.some(w=>!w.cabinetAxis)} onClick={()=>{const target=project.walls.find(w=>w.id===wall?.id&&!w.cabinetAxis)??project.walls.find(w=>!w.cabinetAxis);if(target)setBoxForm({wallId:target.id,type:'base',start:0,width:60});}}>باکس جدید</button>
       <button className={btn+' ub-primary'} disabled={!hasDraft} onClick={onSave}>ثبت در پروژه</button>
       <select aria-label="دیوار" value={wall?.id??''} onChange={e=>switchWall(e.target.value)}>
         {!wall&&<option value="">بدون یونیت</option>}
         {project.walls.filter(w=>w.boxes.length).map(w=><option key={w.id} value={w.id}>{w.name}</option>)}
       </select>
       <label className="ub-choice"><input type="checkbox" checked={only} onChange={e=>setOnly(e.target.checked)}/>نمایش تکی</label>
       <button className={btn} aria-pressed={!doors} onClick={()=>setDoors(v=>!v)}>{doors?<Eye size={17}/>:<EyeOff size={17}/>}{doors?'مخفی کردن درها':'نمایش درها'}</button>
       <button className={btn} aria-pressed={open} onClick={()=>{setDoors(true);setOpen(v=>!v);}}>{open?<DoorClosed size={17}/>:<DoorOpen size={17}/>}{open?'بستن همه':'باز کردن همه'}</button>
       {([-1,1] as const).map(dir=><button key={dir} className={btn} aria-label={dir<0?'واگرد':'انجام مجدد'}
         disabled={dir<0?!canUndo:!canRedo} onClick={()=>{setNotice(null);historyStep(dir);}}>{dir<0?<Undo2 size={18}/>:<Redo2 size={18}/>}</button>)}
     </>}
     {preview&&<span>پیش‌نمایش مستقل · تغییرات این بخش در پروژه ثبت نمی‌شود.</span>}
   </header>
   {boxForm&&<form className="ub-new-box" onSubmit={event=>{
     event.preventDefault();
     const result=onCustomize({kind:'create-workshop-box',wallId:boxForm.wallId,boxType:boxForm.type,startCm:boxForm.start,widthCm:boxForm.width});
     setNotice(result);
     if(result.ok&&result.boxId){select({wall:boxForm.wallId,box:result.boxId,x:0});setBoxForm(null);}
   }}>
     <label>دیوار <select aria-label="دیوار باکس جدید" value={boxForm.wallId} onChange={event=>setBoxForm({...boxForm,wallId:event.target.value})}>
       {project.walls.filter(w=>!w.cabinetAxis).map(w=><option key={w.id} value={w.id}>{w.name}</option>)}
     </select></label>
     <label>نوع <select aria-label="نوع باکس جدید" value={boxForm.type} onChange={event=>setBoxForm({...boxForm,type:event.target.value as WorkshopBoxType})}>
       <option value="base">زمینی</option><option value="wall">هوایی</option><option value="closet">کمد قدی</option>
     </select></label>
     <Field label="شروع از ابتدای دیوار" value={boxForm.start} onChange={start=>setBoxForm({...boxForm,start})}/>
     <Field label="عرض باکس جدید" value={boxForm.width} min={300} onChange={width=>setBoxForm({...boxForm,width})}/>
     <button className={btn+' ub-primary'}>ساخت باکس</button>
     <button className={btn} type="button" onClick={()=>{setBoxForm(null);setNotice(null);}}>لغو</button>
     {notice&&!notice.ok&&<span role="alert" className="ub-assembly-error">{notice.message}</span>}
   </form>}
   {preview?<iframe ref={node=>{if(node)Object.assign(node,{workshopThree});}}
      data-type={box?.type} data-width={box&&mm(box.width)} data-height={box&&mm(box.height)} data-depth={box&&mm(box.depth)}
      className="flex-1 min-h-0 w-full border-0" title="طراح پارامتریک کنج"
      src={import.meta.env.BASE_URL+'workshops/'+(preview==='wardrobe'?'wardrobe-designer.html':'corner-designer.html')}/>:
   <div className="ub-content" style={{gridTemplateRows:split+'fr 32px '+(100-split)+'fr'}}>
     <div className="ub-top">
       <div className="ub-bar">
         <strong>{only?'یونیت انتخاب‌شده':'نمای دیوار'}</strong>
         {entry&&<select aria-label="انتخاب یونیت" value={entry.key}
           onChange={ev=>{const e=list.find(e=>e.key===ev.target.value);if(e)choose(e.wall.id,e.box.id,e.box.offsetX+(e.start+e.end)/2);}}>
           {list.map((e,i)=><option key={e.key} value={e.key} disabled={e.gap}>{i+1} · {e.box.name}{e.label!==e.box.name?' · '+e.label:''} · {mm(e.end-e.start)} mm</option>)}
         </select>}
         <span className="ub-note">کلیک روی فضای خالی برای چرخش ۹۰° · دو کلیک روی در برای باز و بسته کردن</span>
       </div>
       {entry&&!entry.gap?<UnitWorkspace key={entry.key} source={view} entry={entry} apply={edit=>{
         const ok=apply(edit);
         if(ok&&edit.kind==='composition')setDoors(edit.edit.kind==='front');
         return ok;
       }} render3D={(project,panelId,shelfId,showFront,onPiecePick)=><UnitPreview project={project} entry={entry} highlight={highlightedBay}
         panelId={panelId} shelfId={shelfId} only={only} doors={showFront||(panelId||shelfId?false:doors)} open={open} onPick={choose} onPiecePick={onPiecePick}/>} />:
         <div className="grid h-full place-items-center">ابتدا یک باکس روی دیوار رسم کنید.</div>}
     </div>
     <Split value={split} set={setSplit}/>
     <div className="ub-bottom">
       {notice&&<div className="ub-status" role={notice.ok?'status':'alert'} data-error={!notice.ok}>
         {notice.message}<button aria-label="بستن پیام" onClick={()=>setNotice(null)}>×</button>
       </div>}
 {cornerForm&&!preview&&<div className="shrink-0 bg-white border-b p-3 flex flex-wrap gap-3 items-center text-sm"><label>نوع <select className="border rounded p-1" value={cornerShape} onChange={e=>{const v=e.target.value as typeof cornerShape;setCornerShape(v);if(v==='45'){setLa(db+40);setLb(da+40);}if(v==='blind'){setCornerTier('tall');setCh(240);setLa(180);setLb(180);}}}><option value="L">L دو دسترسی</option><option value="45">۴۵ درجه</option>{cornerTier==='tall'&&<option value="blind">کنج کور قدی</option>}</select></label><label>رده <select className="border rounded p-1" value={cornerTier} onChange={e=>{const t=e.target.value as typeof cornerTier;setCornerTier(t);setCh(t==='base'?86:t==='wall'?75:240);if(t==='wall'){setDa(45);setDb(45);setLa(85);setLb(85);}}}><option value="base">زمینی</option><option value="wall">هوایی</option><option value="tall">قدی</option></select></label><label>کنج <select className="border rounded p-1" value={cornerKey||corners[0]?.key||''} onChange={e=>setCornerKey(e.target.value)}>{corners.map(j=><option key={j.key} value={j.key}>{project.walls.find(w=>w.id===j.wallAId)?.name} / {project.walls.find(w=>w.id===j.wallBId)?.name}</option>)}</select></label>{corners.length? <><Field label="طول ضلع اول" value={la} onChange={setLa}/><Field label="طول ضلع دوم" value={lb} onChange={setLb}/><Field label="عمق اول" value={da} onChange={setDa}/><Field label="عمق دوم" value={db} onChange={setDb}/><Field label="ارتفاع" value={ch} onChange={setCh}/><Field label="طبقات کنج" count value={shelves} max={15} onChange={setShelves}/><button className={btn+' !bg-indigo-600 !text-white'} onClick={()=>{if(apply({kind:'corner-wardrobe',cornerKey:cornerKey||corners[0].key,lengthA:la,lengthB:lb,depthA:da,depthB:db,height:ch,shelfCount:shelves,shape:cornerShape,tier:cornerTier})){setCornerForm(false);switchWall(corners.find(c=>c.key===(cornerKey||corners[0].key))!.wallAId);}}}>ساخت در پروژه</button></>:<span>ابتدا دو دیوار متصل با کنج داخلی رسم کنید.</span>}<button className={btn} onClick={()=>setCornerForm(false)}>بستن</button></div>}
       {entry&&!entry.gap&&detail(entry)}
     </div>
   </div>}
 </section>;
}
