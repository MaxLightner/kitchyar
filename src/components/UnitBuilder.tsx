import React,{useMemo,useState,useEffect,useRef} from 'react';
import * as THREE from 'three';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {ArrowLeft,Eye,EyeOff,DoorOpen,DoorClosed,Box,Layers,RotateCcw} from 'lucide-react';
import {buildKitchen3DScene,disposeObject3D,applyAnimatedDoorProgress,CM,type Scene3DHitData} from '../cad/scene3dBuilder';
import {getUnitsInBox,getBoxCarpentryElements} from '../cad/doorRules';
import {analyzeCornerJunction, detectCornerJunctions,getCornerBlockedZonesForWall} from '../cad/cornerLogic';
import {CABINET_BOARD_CM,CABINET_BACK_CM} from '../cad/constants';
import type {UnitDesignAction} from '../cad/wardrobeDesign';
import {buildCarcassParts} from '../cad/carcassParts';
import type {ProjectState,CabinetBox,Wall,FacadeMount} from '../cad/types';
type Layer='base'|'upper'|'tall'|'all';
type Entry={key:string;wall:Wall;box:CabinetBox;start:number;end:number;label:string;gap:boolean;index:number};
type Props={project:ProjectState;onClose:()=>void;onCustomize:(action:UnitDesignAction)=>void;onEdit:(wallId:string,boxId:string,field:'width'|'height'|'depth'|'elevY'|'plinth'|'seam',cm:number,oldSeam?:number)=>void};
const btn='px-3 h-9 border rounded-lg border-slate-200 bg-white hover:bg-slate-100 text-[13px] font-semibold inline-flex items-center gap-1.5 shrink-0 transition';
const matches=(b:CabinetBox,l:Layer)=>l==='all'||(l==='base'?b.type==='base':l==='upper'?b.type==='wall'||b.type==='wall-deep':b.type==='tall'||b.type==='closet'||b.type==='fridge');
const mm=(v:number)=>Math.round(v*10);
function entries(project:ProjectState,layer:Layer):Entry[]{
 const result:Entry[]=[];
 for(const wall of project.walls){
  const blocked=getCornerBlockedZonesForWall(wall,project.walls,project.cornerOwners);
  const boxes=wall.boxes.filter(b=>matches(b,layer)).sort((a,b)=>a.offsetX-b.offsetX||a.elevY-b.elevY);
  for(const box of boxes){
   const units=getUnitsInBox(box,blocked);
   const add=(start:number,end:number,gap:boolean,index:number)=>{
    if(end-start<.05)return;
    const devices=wall.appliances.filter(a=>a.offsetX<box.offsetX+end-.1&&a.offsetX+a.width>box.offsetX+start+.1&&(a.boxId===box.id||(!a.boxId&&box.type==='base')||(a.kind==='gas'&&(box.type==='wall'||box.type==='wall-deep'))));
    const u=units[index];
    const label=gap?'بازه شناسایی‌نشده / مسدود':box.type==='fridge'?'یخچال':devices.some(a=>a.kind==='sink')?'سینک':devices.some(a=>a.kind==='gas')?(box.type==='base'?'گاز':'هود'):u?.hasDrawer?'کشودار':u?.hasLift?'جکی':box.name||'یونیت';
    result.push({key:wall.id+'/'+box.id+'/'+(gap?'gap'+index:index),wall,box,start,end,label,gap,index});
   };
   if(box.type==='fridge'){add(0,box.width,false,0);continue;}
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

/** The row remains the untouched original. For the detail view, feed the
 * recognized bay back to the same production geometry engine as a standalone
 * box. This produces complete side panels and lets doors swing outside the
 * bay without being cut off by global clipping planes. Never save this view. */
function standalonePreview(project:ProjectState,entry:Entry):ProjectState{
 const source=entry.box,s=entry.start,e=entry.end;
 if(source.type==='fridge'||(s<.001&&Math.abs(e-source.width)<.001))return project;
 const doors=source.doors.filter(d=>d.startCm>=s-.1&&d.startCm+d.widthCm<=e+.1).map(d=>({...d,startCm:Math.max(0,d.startCm-s)}));
 const doorIds=new Set(doors.map(d=>d.id));
 const frames=(source.frames||[]).flatMap(f=>{
  if(f.side==='left')return s<.1?[{...f}]:[];
  if(f.side==='right')return Math.abs(e-source.width)<.1?[{...f}]:[];
  if(f.side==='seam'){
   if(f.seamCm===undefined||f.seamCm<s-.1||f.seamCm>e+.1)return [];
   if(Math.abs(f.seamCm-s)<.1)return [{...f,side:'left' as const,seamCm:undefined}];
   if(Math.abs(f.seamCm-e)<.1)return [{...f,side:'right' as const,seamCm:undefined}];
   return [{...f,seamCm:f.seamCm-s}];
  }
  return [{...f}];
 });
 const box:CabinetBox={...source,offsetX:source.offsetX+s,width:e-s,doors,frames,unitDividers:source.unitDividers.filter(d=>d>s+.1&&d<e-.1).map(d=>d-s),
 shelves:source.shelves.filter(sh=>sh.endCm>s+.1&&sh.startCm<e-.1).map(sh=>({...sh,startCm:Math.max(0,sh.startCm-s),endCm:Math.min(e-s,sh.endCm-s)})),
 wardrobeRods:source.wardrobeRods?.filter(sh=>sh.endCm>s+.1&&sh.startCm<e-.1).map(sh=>({...sh,startCm:Math.max(0,sh.startCm-s),endCm:Math.min(e-s,sh.endCm-s)})),
 handles:source.handles.filter(h=>doorIds.has(h.doorId))};
 return {...project,walls:project.walls.map(w=>w.id!==entry.wall.id?w:{...w,boxes:w.boxes.map(b=>b.id===source.id?box:b)})};
}
function Preview({project,layer,entry,only,doors,open,onPick}:{project:ProjectState;layer:Layer;entry?:Entry;only:boolean;doors:boolean;open:boolean;onPick?:(wallId:string,boxId:string,x:number)=>void}){
 const host=useRef<HTMLDivElement>(null);
 const pickRef=useRef(onPick);pickRef.current=onPick;
 const [error,setError]=useState(false),[part,setPart]=useState('');
 const [reset,setReset]=useState(0);
 useEffect(()=>{
  const el=host.current;if(!el)return;
  setError(false);setPart('');
  let renderer:THREE.WebGLRenderer;
  try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});}catch{setError(true);return;}
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.5));renderer.setClearColor(0xeef2f6);
  renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.domElement.style.display='block';renderer.domElement.style.touchAction='none';
  el.appendChild(renderer.domElement);
  const scene=new THREE.Scene();scene.add(new THREE.HemisphereLight(0xffffff,0x818b99,2.3));
  const sun=new THREE.DirectionalLight(0xffffff,2);sun.position.set(3,6,4);scene.add(sun);
  const camera=new THREE.PerspectiveCamera(38,1,.005,200);
  const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=false;controls.screenSpacePanning=true;
  let disposed=false;let built:ReturnType<typeof buildKitchen3DScene>|undefined;let frame=0;const doorStates=new Map<string,number>();
  const render=()=>{if(!disposed)renderer.render(scene,camera);};
  try{
   const viewProject=only&&entry?standalonePreview(project,entry):project;
   built=buildKitchen3DScene({...viewProject,doorsHidden:!doors,activeBoxId:null,activeWallId:null,selectedDoorId:null,multiSelection:undefined,selectedUnit:null,selectedApplianceId:null},{hideFloor:true,deferOcclusion:true,doorOpenProgress:open?1:0,onTextureReady:render});
   const root=built.root;scene.add(root);root.updateMatrixWorld(true);
   const visible:THREE.Object3D[]=[];
   const allowed=(wallId:string,boxId:string)=>{const b=viewProject.walls.find(w=>w.id===wallId)?.boxes.find(b=>b.id===boxId);return !!b&&matches(b,layer)&&(!only||(entry?.wall.id===wallId&&entry.box.id===boxId));};
   for(const group of root.children){
    let any=false;
    for(const ch of group.children){
     const hit=ch.userData as Scene3DHitData;
     let show=hit.kind==='box'&&!!hit.boxId&&allowed(hit.wallId,hit.boxId);
     const appHit=ch.children.find(n=>n.userData.kind==='appliance')?.userData as Scene3DHitData|undefined;
     if(appHit){const wall=viewProject.walls.find(w=>w.id===appHit.wallId);const app=wall?.appliances.find(a=>a.id===appHit.appId);show=!!app&&!!wall&&wall.boxes.some(b=>allowed(wall.id,b.id)&&app.offsetX<b.offsetX+b.width-.1&&app.offsetX+app.width>b.offsetX+.1&&(app.boxId===b.id||b.type==='base'||(app.kind==='gas'&&(b.type==='wall'||b.type==='wall-deep'))));}
     ch.visible=show;if(show){any=true;visible.push(ch);}
    }
    group.visible=any;
   }
   const bounds=new THREE.Box3();for(const o of visible)bounds.expandByObject(o);
   let normal=new THREE.Vector3(0,0,1);
   if(entry){
    const t=built.wallTransforms.get(entry.wall.id);
    if(t){normal=t.normal.clone();
     if(!only&&!entry.gap){
      const marker=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry((entry.end-entry.start)*CM,entry.box.height*CM,entry.box.depth*CM)),new THREE.LineBasicMaterial({color:0x4f46e5}));
      marker.position.copy(t.origin).addScaledVector(t.tangent,(entry.box.offsetX+(entry.start+entry.end)/2)*CM).addScaledVector(t.normal,entry.box.depth*CM/2);marker.position.y=(entry.box.elevY+entry.box.height/2)*CM;marker.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(t.tangent,new THREE.Vector3(0,1,0),t.rightVec));root.add(marker);
     }

    }
   }
   if(bounds.isEmpty())bounds.set(new THREE.Vector3(-.3,0,-.3),new THREE.Vector3(.3,.6,.3));
   const center=bounds.getCenter(new THREE.Vector3()),size=bounds.getSize(new THREE.Vector3());
   const targetDist=(aspect:number)=>Math.max(.4,size.length()*.65/Math.tan(THREE.MathUtils.degToRad(camera.fov/2))/Math.min(1,aspect));
   const dir=normal.clone().add(new THREE.Vector3(0,.33,0));
   if(entry){const t=built.wallTransforms.get(entry.wall.id);if(t)dir.addScaledVector(t.tangent,only ? .48 : .18);}
   dir.normalize();
   controls.target.copy(center);camera.position.copy(center).addScaledVector(dir,targetDist(Math.max(.2,el.clientWidth/el.clientHeight)));camera.lookAt(center);controls.update();
   const resize=()=>{const w=Math.max(1,el.clientWidth),h=Math.max(1,el.clientHeight);camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h);render();};
   const ro=new ResizeObserver(resize);ro.observe(el);resize();controls.addEventListener('change',render);
   let down={x:0,y:0};let lastTap={key:'',time:0};
   const toggleDoor=(handle:NonNullable<typeof built>['animatedDoors'][number])=>{cancelAnimationFrame(frame);const from=doorStates.get(handle.doorId)??(open?1:0),to=from>.5?0:1,start=performance.now();const tick=(now:number)=>{if(disposed)return;const f=Math.min(1,(now-start)/300),value=from+(to-from)*f;doorStates.set(handle.doorId,value);applyAnimatedDoorProgress(handle,value);render();if(f<1)frame=requestAnimationFrame(tick);};frame=requestAnimationFrame(tick);};
   const pointerDown=(e:PointerEvent)=>{down={x:e.clientX,y:e.clientY};};
   const pointerUp=(e:PointerEvent)=>{
    if(Math.hypot(e.clientX-down.x,e.clientY-down.y)>6)return;
    const r=renderer.domElement.getBoundingClientRect();const ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1),camera);
    const hits=ray.intersectObjects(visible,true).filter(h=>{let o:THREE.Object3D|null=h.object;while(o){if(!o.visible)return false;o=o.parent;}return true;});
    for(const h of hits){let node:THREE.Object3D|null=h.object;while(node&&!node.userData.boxId)node=node.parent;const hit=node?.userData as Scene3DHitData|undefined;if(!hit?.boxId)continue;
     const t=built?.wallTransforms.get(hit.wallId);if(!t)continue;
     const direct=h.object.userData as Scene3DHitData;const anim=built?.animatedDoors.find(a=>{let n:THREE.Object3D|null=h.object;while(n){if(n===a.group)return true;n=n.parent;}return !!direct.animationId&&a.doorId===direct.animationId;});
     const now=performance.now();if(anim){if(lastTap.key===anim.doorId&&now-lastTap.time<420){toggleDoor(anim);lastTap={key:'',time:0};return;}lastTap={key:anim.doorId,time:now};if(!only)return;}else lastTap={key:'',time:0};
     if(only){const mesh=h.object as THREE.Mesh;mesh.geometry?.computeBoundingBox();const bb=mesh.geometry?.boundingBox;const sc=mesh.getWorldScale(new THREE.Vector3());if(Array.isArray(h.object.userData.stockSizeMm)){setPart(h.object.userData.stockPartId+' · '+h.object.userData.stockSizeMm.join(' × ')+' mm');}else if(bb){const size=bb.getSize(new THREE.Vector3()).multiply(sc);setPart((hit.kind||'mesh')+' · '+[size.x,size.y,size.z].map(v=>Math.round(v*1000)).join(' × ')+' mm');}}
     else pickRef.current?.(hit.wallId,hit.boxId,h.point.clone().sub(t.origin).dot(t.tangent)/CM);break;
    }
   };
   renderer.domElement.addEventListener('pointerdown',pointerDown);renderer.domElement.addEventListener('pointerup',pointerUp);
   return()=>{disposed=true;cancelAnimationFrame(frame);ro.disconnect();controls.dispose();renderer.domElement.removeEventListener('pointerdown',pointerDown);renderer.domElement.removeEventListener('pointerup',pointerUp);if(built)disposeObject3D(built.root);renderer.dispose();renderer.domElement.remove();};
  }catch(err){console.error('Unit Builder preview',err);setError(true);disposed=true;controls.dispose();if(built)disposeObject3D(built.root);renderer.dispose();renderer.domElement.remove();}
 },[project,layer,entry?.key,entry?.start,entry?.end,only,doors,open,reset]);
 return <div className="relative w-full h-full min-h-0"><div ref={host} className="absolute inset-0"/><button type="button" title="بازنشانی دوربین" aria-label="بازنشانی دوربین" onClick={()=>setReset(v=>v+1)} className="absolute bottom-2 right-2 w-8 h-8 rounded-lg bg-white border border-slate-200 text-slate-600 grid place-items-center shadow-sm"><RotateCcw size={15}/></button>{error&&<p className="absolute inset-0 grid place-items-center text-sm text-red-700">نمای سه‌بعدی در این دستگاه در دسترس نیست</p>}{part&&<span className="absolute bottom-1 left-1 bg-white rounded px-2 text-xs" dir="ltr">{part}</span>}</div>;
}
function Field({label,value,onChange,disabled=false}:{label:string;value:number;onChange:(v:number)=>void;disabled?:boolean}){
 return <label className="flex items-center justify-between gap-2 text-sm">{label}<span dir="ltr"><input key={value} disabled={disabled} className="border border-slate-300 rounded-md w-24 px-2 py-1.5 text-center tabular-nums disabled:bg-slate-100" type="number" step="1" defaultValue={mm(value)} onBlur={e=>{const v=Number(e.target.value);if(e.target.value.trim()!==''&&Number.isFinite(v)&&v>=0&&v!==mm(value))onChange(v/10);}} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}/> mm</span></label>;
}
export function UnitBuilder({project,onClose,onEdit,onCustomize}:Props){
 const [cornerForm,setCornerForm]=useState(false),[cornerKey,setCornerKey]=useState(''),[la,setLa]=useState(180),[lb,setLb]=useState(180),[da,setDa]=useState(60),[db,setDb]=useState(55),[ch,setCh]=useState(240);
 const corners=detectCornerJunctions(project.walls,project.cornerOwners).filter(j=>{const a=project.walls.find(w=>w.id===j.wallAId),b=project.walls.find(w=>w.id===j.wallBId);return a&&b&&analyzeCornerJunction(a,j.wallAEnd,b,j.wallBEnd).kind==='inside-90';});
 const [preview,setPreview]=useState<'wardrobe'|'corner'|null>(null);
 const [mode,setMode]=useState<'mixed'|'shelves'|'long'|'short'>('mixed'),[shelves,setShelves]=useState(5),[drawers,setDrawers]=useState(3),[drawerHeight,setDrawerHeight]=useState(65),[drawerLayout,setDrawerLayout]=useState<'equal'|'stepped'>('stepped'),[elev,setElev]=useState(130);
 const [layer,setLayer]=useState<Layer>(project.walls.some(w=>w.boxes.some(b=>b.type==='closet'||b.type==='tall'))?'tall':'base'),[selected,setSelected]=useState(''),[doors,setDoors]=useState(true),[open,setOpen]=useState(false);
 const list=useMemo(()=>entries(project,layer),[project,layer]);
 const entry=list.find(e=>e.key===selected)||list.find(e=>!e.gap)||list[0];
 const edit=(field:Parameters<Props['onEdit']>[2],v:number,seam?:number)=>{if(entry)onEdit(entry.wall.id,entry.box.id,field,v,seam);};
 const choose=(wallId:string,boxId:string,x:number)=>{const es=list.filter(e=>e.wall.id===wallId&&e.box.id===boxId&&e.index!==-1);const e=es.find(e=>x>=e.box.offsetX+e.start-.05&&x<=e.box.offsetX+e.end+.05)||es[0];if(e)setSelected(e.key);};
 const target=entry?{wallId:entry.wall.id,boxId:entry.box.id,startCm:entry.start,endCm:entry.end}:null;
 const tall=entry?.box.type==='tall'||entry?.box.type==='closet';
 const design=(alternative:boolean)=>{if(target)onCustomize({...target,kind:'wardrobe',mode,shelfCount:shelves,drawerCount:drawers,drawerHeightCm:drawerHeight,drawerLayout,alternative});};
 const mount=(m:FacadeMount)=>{if(target)onCustomize({...target,kind:'facade',mount:m});};
 const blocked=entry?getCornerBlockedZonesForWall(entry.wall,project.walls,project.cornerOwners):[];
 const carpentry=entry?getBoxCarpentryElements(entry.box,entry.wall,blocked,project.columns||[]).filter(p=>p.startCm<entry.end&&p.startCm+p.widthCm>entry.start):[];
 const canRight=entry?.box.unitDividers.some(d=>Math.abs(d-entry.end)<.1),canLeft=entry?.box.unitDividers.some(d=>Math.abs(d-entry.start)<.1);
 return <section data-testid="unit-builder" className="absolute inset-0 z-[80] bg-slate-100 flex flex-col text-slate-800" dir="rtl">
 <header className="bg-white border-b border-slate-200 flex items-center gap-1.5 px-2 py-1 overflow-x-auto shrink-0"><button className={btn} onClick={onClose}><ArrowLeft size={16}/> بازگشت</button><span className="inline-flex items-center gap-2 font-bold text-sm shrink-0 px-2"><Box size={17} className="text-indigo-600"/> Unit Builder</span>
 <div className="inline-flex rounded-lg bg-slate-100 border border-slate-200 p-0.5 gap-0.5 shrink-0">{(['base','upper','tall','all'] as Layer[]).map((v,i)=><button key={v} onClick={()=>{setLayer(v);setSelected('');}} className={'h-8 px-3 rounded-md text-[13px] font-bold '+(layer===v?'bg-indigo-600 text-white shadow-sm':'text-slate-600 hover:bg-white')}>{['زمینی','هوایی','قدی','همه'][i]}</button>)}</div>
 <button className={btn} onClick={()=>{setPreview(null);setCornerForm(v=>!v);}}>ساخت کمد L</button><button className={btn} onClick={()=>setPreview(v=>v==='wardrobe'?null:'wardrobe')}>پیش‌نمایش ۴۵°</button><button className={btn} onClick={()=>setPreview(v=>v==='corner'?null:'corner')}>کنج قدی</button>
 <button className={btn+(!doors?' !bg-indigo-50 !text-indigo-700':'')} title="نمایش یا پنهان کردن درها" aria-pressed={!doors} onClick={()=>setDoors(v=>!v)}>{doors?<Eye size={16}/>:<EyeOff size={16}/>} {doors?'مخفی کردن درها':'نمایش درها'}</button>
 <button className={btn+(open?' !bg-indigo-50 !text-indigo-700':'')} title="باز و بسته کردن همه درهای قابل بازشو" aria-pressed={open} onClick={()=>{setDoors(true);setOpen(v=>!v);}}>{open?<DoorClosed size={16}/>:<DoorOpen size={16}/>} {open?'بستن همه':'باز کردن همه'}</button></header>
 {cornerForm&&!preview&&<div className="shrink-0 bg-white border-b p-3 flex flex-wrap gap-3 items-center text-sm"><label>کنج <select className="border rounded p-1" value={cornerKey||corners[0]?.key||''} onChange={e=>setCornerKey(e.target.value)}>{corners.map(j=><option key={j.key} value={j.key}>{project.walls.find(w=>w.id===j.wallAId)?.name} / {project.walls.find(w=>w.id===j.wallBId)?.name}</option>)}</select></label>{corners.length? <><Field label="طول ضلع اول" value={la} onChange={setLa}/><Field label="طول ضلع دوم" value={lb} onChange={setLb}/><Field label="عمق اول" value={da} onChange={setDa}/><Field label="عمق دوم" value={db} onChange={setDb}/><Field label="ارتفاع" value={ch} onChange={setCh}/><button className={btn+' !bg-indigo-600 !text-white'} onClick={()=>{onCustomize({kind:'corner-wardrobe',cornerKey:cornerKey||corners[0].key,lengthA:la,lengthB:lb,depthA:da,depthB:db,height:ch,shelfCount:shelves});setLayer('tall');}}>ساخت در پروژه</button></>:<span>ابتدا دو دیوار متصل با کنج داخلی رسم کنید.</span>}<button className={btn} onClick={()=>setCornerForm(false)}>بستن</button></div>}
 {preview?<div className="flex-1 min-h-0 flex flex-col"><div className="p-2 bg-amber-50 text-[13px] flex justify-between items-center">پیش‌نمایش مستقل کنج؛ مدل هنوز به پروژه منتقل نمی‌شود.<button className={btn} onClick={()=>setPreview(null)}>بازگشت به یونیت‌های پروژه</button></div><iframe title="طراح پارامتریک کنج" className="flex-1 min-h-0 w-full border-0" src={import.meta.env.BASE_URL+'workshops/'+(preview==='wardrobe'?'wardrobe-designer.html':'corner-designer.html')}/></div>:<div className="flex-1 min-h-0 grid grid-rows-2 gap-2 p-2">
 <div className="grid grid-cols-[minmax(0,1fr)_minmax(150px,25%)] min-h-0 bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm" dir="rtl">
 <div className="flex flex-col min-h-0 min-w-0"><div className="h-9 px-3 shrink-0 border-b border-slate-200 flex items-center gap-2 text-[13px] font-bold"><Layers size={16} className="text-indigo-600"/> نمای کلی کابینت‌ها <span className="ms-auto text-xs font-normal text-slate-500">انتخاب یونیت با کلیک</span></div><div className="flex-1 min-h-0 relative"><Preview project={project} layer={layer} entry={entry} only={false} doors={doors} open={open} onPick={choose}/></div></div>
 <aside className="bg-white border-r border-slate-200 flex flex-col min-h-0"><div className="h-9 px-3 shrink-0 border-b border-slate-200 flex items-center justify-between text-[13px] font-bold">یونیت‌ها <span className="rounded-md bg-slate-100 text-slate-600 px-2 py-0.5">{list.filter(e=>!e.gap).length}</span></div><div className="overflow-y-auto p-2 space-y-1">{list.map((e,i)=><button key={e.key} className={'w-full text-right p-2 rounded-lg border flex gap-2 items-center text-xs transition '+(entry?.key===e.key?'border-indigo-400 bg-indigo-50 text-indigo-900':e.gap?'border-amber-200 bg-amber-50':'border-transparent hover:bg-slate-50')} onClick={()=>setSelected(e.key)}><span className={'w-7 h-7 shrink-0 rounded-md grid place-items-center font-bold '+(entry?.key===e.key?'bg-indigo-600 text-white':'bg-slate-100 text-slate-500')}>{i+1}</span><span className="min-w-0"><b className="block truncate">{e.label}</b><span className="block text-slate-500 mt-1">{e.wall.name} · {mm(e.end-e.start)} mm</span></span></button>)}{!list.length&&<p className="p-2 text-xs text-slate-500">یونیتی در این دسته وجود ندارد.</p>}</div></aside>
 </div>
 <div className="min-h-0 grid grid-cols-[minmax(0,1fr)_minmax(180px,42%)] bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm" dir="rtl">
 <div className="flex flex-col min-h-0 min-w-0"><div className="h-9 px-3 shrink-0 border-b border-slate-200 flex items-center gap-2 text-[13px] font-bold"><Box size={16} className="text-indigo-600"/> یونیت انتخاب‌شده <span className="ms-auto text-xs text-slate-500 font-normal">دابل‌کلیک روی در برای بازشو</span></div><div className="relative flex-1 min-h-0">{entry&&!entry.gap?<Preview project={project} layer={layer} entry={entry} only doors={doors} open={open}/>:<div className="h-full grid place-items-center text-sm text-slate-500">بازه بدون یونیت قابل نمایش</div>}</div></div>
 <aside className="border-r border-slate-200 bg-white flex flex-col min-h-0"><div className="h-9 px-3 shrink-0 border-b border-slate-200 flex items-center text-[13px] font-bold">تنظیمات و ابعاد</div><div className="overflow-y-auto p-3 space-y-2">{entry?<><h3 className="text-sm font-bold">{entry.label} · {entry.wall.name}</h3>{entry.gap?<p className="text-amber-700 text-sm">این فاصله {mm(entry.end-entry.start)} میلی‌متر است و موتور فعلی آن را به عنوان یونیت مستقل برنگردانده است.</p>:<>
 <Field label="عرض یونیت" value={entry.end-entry.start} disabled={entry.box.type==='fridge'||(!canLeft&&!canRight&&(entry.start!==0||Math.abs(entry.end-entry.box.width)>.1))} onChange={v=>canRight?edit('seam',entry.start+v,entry.end):canLeft?edit('seam',entry.end-v,entry.start):edit('width',v)}/>
 <div className="text-xs text-slate-500 border-t border-slate-100 pt-2">ابعاد باکس مشترک</div>
 <Field label="ارتفاع" value={entry.box.height} disabled={entry.box.type==='fridge'} onChange={v=>edit('height',v)}/>
 <Field label="عمق" value={entry.box.depth} disabled={entry.box.type==='fridge'} onChange={v=>tall&&target?onCustomize({...target,kind:'depth',value:v}):edit('depth',v)}/>
 <Field label="ارتفاع از کف" value={entry.box.elevY} disabled={entry.box.type==='fridge'} onChange={v=>edit('elevY',v)}/>
 {entry.box.type==='base'&&<Field label="ارتفاع پاخور" value={entry.box.plinth} onChange={v=>edit('plinth',v)}/>}
 {entry.box.type!=='fridge'&&<div className="space-y-2 border-t border-slate-200 pt-2">
 <label className="flex flex-col gap-1 text-sm font-bold">نصب در و قاب<select className="border rounded-lg p-2 text-sm font-normal" value={entry.box.facadeMount??'overlay'} onChange={e=>mount(e.target.value as FacadeMount)}><option value="overlay">روکار؛ بدنه پنهان</option><option value="body-inset">توکار؛ لبه بدنه ۱۶ میلی‌متر</option><option value="framed-inset">توکار؛ قاب ۵۰ میلی‌متر</option></select></label>
 {entry.box.facadeMount==='framed-inset'&&<Field label="عرض قاب" value={entry.box.frames?.find(f=>f.facadePreset)?.widthCm??5} onChange={v=>target&&onCustomize({...target,kind:'facade',mount:'framed-inset',frameWidthCm:v})}/>}
 <Field label="فاصله ریل هر طرف" value={entry.box.drawerRailClearanceCm??1.25} onChange={v=>target&&onCustomize({...target,kind:'rail',value:v})}/>
 {tall&&<div className="space-y-2 pt-2 border-t border-slate-200"><h4 className="font-bold text-sm">طراحی داخلی کمد</h4><label className="flex gap-2 items-center justify-between text-sm">نوع داخل<select className="border rounded p-1" value={mode} onChange={e=>setMode(e.target.value as typeof mode)}><option value="mixed">ترکیبی</option><option value="shelves">طبقه‌بندی</option><option value="long">رگال بلند</option><option value="short">رگال دوطبقه</option></select></label>
 <label className="flex justify-between items-center gap-2 text-sm">تعداد طبقات<input className="border rounded p-1 w-16 text-center" type="number" min={0} max={15} value={shelves} onChange={e=>setShelves(+e.target.value)}/></label>
 <label className="flex justify-between items-center gap-2 text-sm">تعداد کشو<input className="border rounded p-1 w-16 text-center" type="number" min={0} max={6} value={drawers} onChange={e=>setDrawers(+e.target.value)}/></label>
 <Field label="ارتفاع مجموع کشوها" value={drawerHeight} onChange={setDrawerHeight}/>
 <label className="flex justify-between items-center text-sm">نوع کشو<select className="border rounded p-1" value={drawerLayout} onChange={e=>setDrawerLayout(e.target.value as typeof drawerLayout)}><option value="stepped">پلکانی</option><option value="equal">هم‌اندازه</option></select></label>
 <div className="flex flex-wrap gap-1"><button className={btn+' !bg-indigo-600 !text-white'} onClick={()=>design(false)}>طراحی یونیت</button><button className={btn} onClick={()=>design(true)}>طرح دیگر</button></div>
 {entry.box.type==='tall'&&<><Field label="ارتفاع نصب تجهیز از کف" value={elev} onChange={setElev}/><div className="flex flex-wrap gap-1">{(['builtin-oven','microwave'] as const).map(a=><button key={a} className={btn} onClick={()=>target&&onCustomize({...target,kind:'appliance',appliance:a,elevY:elev})}>{a==='microwave'?'افزودن ماکروفر':'افزودن فر'}</button>)}</div></>}
 </div>}
 </div>}
 <div className="text-xs border-t border-slate-100 pt-2 text-slate-600">ضخامت بدنه: {mm(CABINET_BOARD_CM)} mm · پشت: {mm(CABINET_BACK_CM)} mm</div>
 <div className="text-xs text-slate-600">درب‌ها: {entry.box.doors.filter(d=>d.startCm<entry.end&&d.startCm+d.widthCm>entry.start).length} · طبقات: {entry.box.shelves.filter(s=>s.startCm<entry.end&&s.endCm>entry.start).length}</div>
 {entry.box.doors.some(d=>d.startCm<entry.end-.1&&d.startCm+d.widthCm>entry.start+.1&&(d.startCm<entry.start-.1||d.startCm+d.widthCm>entry.end+.1))&&<p className="text-xs text-amber-700">درِ عبوری از مرز یونیت در نمای کلی قابل بررسی است.</p>}
 {entry.box.type!=='fridge'&&buildCarcassParts(entry.box.type,entry.end-entry.start,entry.box.height-entry.box.plinth-entry.box.countertopCm,entry.box.depth).map(p=><div key={p.id} className="text-xs text-slate-500" dir="ltr">{p.id}: {p.stock.slice(3).map((v,i)=>mm(v-p.stock[i])).join(' × ')} mm{p.grooves.length?' · groove':''}</div>)}
 {carpentry.filter(p=>p.kind!=='top-rail').map((p,i)=><div key={i} className="text-xs text-slate-500" dir="ltr">{p.kind}: {mm(p.widthCm)} × {mm(p.heightCm)} mm</div>)}
 {entry.start>.1||entry.end<entry.box.width-.1?<p className="text-xs text-slate-500">نمای پایین: بازسازی مستقل بازه شناسایی‌شده با موتور اصلی؛ نمای بالا: مدل واقعی پروژه.</p>:null}
 </>}</>:<p className="text-sm text-slate-500">ابتدا یک یونیت انتخاب کنید.</p>}</div></aside>
 </div></div>}</section>;
}
