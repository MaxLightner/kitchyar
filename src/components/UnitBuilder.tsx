import React,{useMemo,useState,useEffect,useRef} from 'react';
import * as THREE from 'three';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {ArrowLeft,Eye,EyeOff} from 'lucide-react';
import {buildKitchen3DScene,disposeObject3D,CM,type Scene3DHitData} from '../cad/scene3dBuilder';
import {getUnitsInBox,getBoxCarpentryElements} from '../cad/doorRules';
import {getCornerBlockedZonesForWall} from '../cad/cornerLogic';
import {CABINET_BOARD_CM,CABINET_BACK_CM} from '../cad/constants';
import type {ProjectState,CabinetBox,Wall} from '../cad/types';
type Layer='base'|'upper'|'tall'|'all';
type Entry={key:string;wall:Wall;box:CabinetBox;start:number;end:number;label:string;gap:boolean;index:number};
type Props={project:ProjectState;onClose:()=>void;onEdit:(wallId:string,boxId:string,field:'width'|'height'|'depth'|'elevY'|'plinth'|'seam',cm:number,oldSeam?:number)=>void};
const btn='px-2 h-9 border rounded-lg border-slate-300 bg-white hover:bg-slate-100 text-sm inline-flex items-center gap-1 shrink-0';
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
function Preview({project,layer,entry,only,doors,open,onPick}:{project:ProjectState;layer:Layer;entry?:Entry;only:boolean;doors:boolean;open:boolean;onPick?:(wallId:string,boxId:string,x:number)=>void}){
 const host=useRef<HTMLDivElement>(null);
 const pickRef=useRef(onPick);pickRef.current=onPick;
 const [error,setError]=useState(false),[part,setPart]=useState('');
 useEffect(()=>{
  const el=host.current;if(!el)return;
  setError(false);setPart('');
  let renderer:THREE.WebGLRenderer;
  try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});}catch{setError(true);return;}
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.5));renderer.setClearColor(0xf1f5f9);
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  el.appendChild(renderer.domElement);
  const scene=new THREE.Scene();scene.add(new THREE.HemisphereLight(0xffffff,0x818b99,2.3));
  const sun=new THREE.DirectionalLight(0xffffff,2);sun.position.set(3,6,4);scene.add(sun);
  const camera=new THREE.PerspectiveCamera(40,1,.005,200);
  const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=false;
  let disposed=false;let built:ReturnType<typeof buildKitchen3DScene>|undefined;
  const render=()=>{if(!disposed)renderer.render(scene,camera);};
  try{
   // Preserve the full project and corner relations; filter visibility only AFTER the shared engine builds it.
   built=buildKitchen3DScene({...project,doorsHidden:!doors,activeBoxId:null,activeWallId:null,selectedDoorId:null,multiSelection:undefined,selectedUnit:null,selectedApplianceId:null},{hideFloor:true,deferOcclusion:true,doorOpenProgress:open?1:0,onTextureReady:render});
   const root=built.root;scene.add(root);root.updateMatrixWorld(true);
   const visible:THREE.Object3D[]=[];
   const allowed=(wallId:string,boxId:string)=>{const b=project.walls.find(w=>w.id===wallId)?.boxes.find(b=>b.id===boxId);return !!b&&matches(b,layer)&&(!only||(entry?.wall.id===wallId&&entry.box.id===boxId));};
   for(const group of root.children){
    let any=false;
    for(const ch of group.children){
     const hit=ch.userData as Scene3DHitData;
     let show=hit.kind==='box'&&!!hit.boxId&&allowed(hit.wallId,hit.boxId);
     const appHit=ch.children.find(n=>n.userData.kind==='appliance')?.userData as Scene3DHitData|undefined;
     if(appHit){const wall=project.walls.find(w=>w.id===appHit.wallId);const app=wall?.appliances.find(a=>a.id===appHit.appId);show=!!app&&!!wall&&wall.boxes.some(b=>allowed(wall.id,b.id)&&(app.boxId===b.id||(app.offsetX<b.offsetX+b.width&&app.offsetX+app.width>b.offsetX&&(b.type==='base'||(app.kind==='gas'&&(b.type==='wall'||b.type==='wall-deep'))))));}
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
     if(only){
      const start=t.origin.clone().addScaledVector(t.tangent,(entry.box.offsetX+entry.start)*CM);
      const end=t.origin.clone().addScaledVector(t.tangent,(entry.box.offsetX+entry.end)*CM);
      renderer.clippingPlanes=[new THREE.Plane().setFromNormalAndCoplanarPoint(t.tangent.clone(),start),new THREE.Plane().setFromNormalAndCoplanarPoint(t.tangent.clone().negate(),end)];
      const center=start.clone().lerp(end,.5).addScaledVector(normal,entry.box.depth*CM/2);center.y=(entry.box.elevY+entry.box.height/2)*CM;
      const half=new THREE.Vector3((entry.end-entry.start)*CM/2,entry.box.height*CM/2,entry.box.depth*CM/2);
      const radius=Math.max(.12,half.length());bounds.set(center.clone().addScalar(-radius),center.clone().addScalar(radius));
     }
    }
   }
   if(bounds.isEmpty())bounds.set(new THREE.Vector3(-.3,0,-.3),new THREE.Vector3(.3,.6,.3));
   const center=bounds.getCenter(new THREE.Vector3()),size=bounds.getSize(new THREE.Vector3());
   controls.target.copy(center);const dist=Math.max(.45,size.length()*1.25);camera.position.copy(center).addScaledVector(normal,dist).add(new THREE.Vector3(dist*.28,dist*.48,0));camera.lookAt(center);controls.update();
   const resize=()=>{const w=Math.max(1,el.clientWidth),h=Math.max(1,el.clientHeight);camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h);render();};
   const ro=new ResizeObserver(resize);ro.observe(el);resize();controls.addEventListener('change',render);
   let down={x:0,y:0};
   const pointerDown=(e:PointerEvent)=>{down={x:e.clientX,y:e.clientY};};
   const pointerUp=(e:PointerEvent)=>{
    if(Math.hypot(e.clientX-down.x,e.clientY-down.y)>6)return;
    const r=renderer.domElement.getBoundingClientRect();const ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1),camera);
    const hits=ray.intersectObjects(visible,true).filter(h=>{let o:THREE.Object3D|null=h.object;while(o){if(!o.visible)return false;o=o.parent;}return renderer.clippingPlanes.every(p=>p.distanceToPoint(h.point)>=-.00001);});
    for(const h of hits){let node:THREE.Object3D|null=h.object;while(node&&!node.userData.boxId)node=node.parent;const hit=node?.userData as Scene3DHitData|undefined;if(!hit?.boxId)continue;
     const t=built?.wallTransforms.get(hit.wallId);if(!t)continue;
     if(only){const mesh=h.object as THREE.Mesh;mesh.geometry?.computeBoundingBox();const bb=mesh.geometry?.boundingBox;const sc=mesh.getWorldScale(new THREE.Vector3());if(bb){const size=bb.getSize(new THREE.Vector3()).multiply(sc);setPart((hit.kind||'mesh')+' · '+[size.x,size.y,size.z].map(v=>Math.round(v*1000)).join(' × ')+' mm');}}
     else pickRef.current?.(hit.wallId,hit.boxId,h.point.clone().sub(t.origin).dot(t.tangent)/CM);break;
    }
   };
   renderer.domElement.addEventListener('pointerdown',pointerDown);renderer.domElement.addEventListener('pointerup',pointerUp);
   return()=>{disposed=true;ro.disconnect();controls.dispose();renderer.domElement.removeEventListener('pointerdown',pointerDown);renderer.domElement.removeEventListener('pointerup',pointerUp);if(built)disposeObject3D(built.root);renderer.dispose();renderer.domElement.remove();};
  }catch(err){console.error('Unit Builder preview',err);setError(true);disposed=true;controls.dispose();if(built)disposeObject3D(built.root);renderer.dispose();renderer.domElement.remove();}
 },[project,layer,entry?.key,entry?.start,entry?.end,only,doors,open]);
 return <div className="relative w-full h-full min-h-0"><div ref={host} className="absolute inset-0"/>{error&&<p className="absolute inset-0 grid place-items-center text-sm text-red-700">نمای سه‌بعدی در این دستگاه در دسترس نیست</p>}{part&&<span className="absolute bottom-1 left-1 bg-white rounded px-2 text-xs" dir="ltr">{part}</span>}</div>;
}
function Field({label,value,onChange,disabled=false}:{label:string;value:number;onChange:(v:number)=>void;disabled?:boolean}){
 return <label className="flex items-center justify-between gap-2 text-sm">{label}<span dir="ltr"><input key={value} disabled={disabled} className="border rounded w-24 px-2 py-1 text-center disabled:bg-slate-100" type="number" step="1" defaultValue={mm(value)} onBlur={e=>{const v=Number(e.target.value);if(e.target.value.trim()!==''&&Number.isFinite(v)&&v>=0&&v!==mm(value))onChange(v/10);}} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}/> mm</span></label>;
}
export function UnitBuilder({project,onClose,onEdit}:Props){
 const [layer,setLayer]=useState<Layer>('base'),[selected,setSelected]=useState(''),[doors,setDoors]=useState(true),[open,setOpen]=useState(false);
 const list=useMemo(()=>entries(project,layer),[project,layer]);
 const entry=list.find(e=>e.key===selected)||list.find(e=>!e.gap)||list[0];
 const edit=(field:Parameters<Props['onEdit']>[2],v:number,seam?:number)=>{if(entry)onEdit(entry.wall.id,entry.box.id,field,v,seam);};
 const choose=(wallId:string,boxId:string,x:number)=>{const es=list.filter(e=>e.wall.id===wallId&&e.box.id===boxId&&e.index!==-1);const e=es.find(e=>x>=e.box.offsetX+e.start-.05&&x<=e.box.offsetX+e.end+.05)||es[0];if(e)setSelected(e.key);};
 const blocked=entry?getCornerBlockedZonesForWall(entry.wall,project.walls,project.cornerOwners):[];
 const carpentry=entry?getBoxCarpentryElements(entry.box,entry.wall,blocked,project.columns||[]).filter(p=>p.startCm<entry.end&&p.startCm+p.widthCm>entry.start):[];
 const canRight=entry?.box.unitDividers.some(d=>Math.abs(d-entry.end)<.1),canLeft=entry?.box.unitDividers.some(d=>Math.abs(d-entry.start)<.1);
 return <section data-testid="unit-builder" className="absolute inset-0 z-[80] bg-slate-50 flex flex-col text-slate-800" dir="rtl">
 <header className="bg-white border-b flex items-center gap-1 p-1 overflow-x-auto"><button className={btn} onClick={onClose}><ArrowLeft size={16}/> بازگشت</button><b className="mx-2 whitespace-nowrap">Unit Builder</b>{(['base','upper','tall','all'] as Layer[]).map((v,i)=><button key={v} onClick={()=>{setLayer(v);setSelected('');}} className={btn+(layer===v?' !bg-indigo-600 !text-white':'')}>{['زمینی','هوایی','قدی','همه'][i]}</button>)}<button className={btn} onClick={()=>setDoors(v=>!v)}>{doors?<Eye size={16}/>:<EyeOff size={16}/>} درها</button><button className={btn} onClick={()=>{setDoors(true);setOpen(v=>!v);}}>{open?'بستن':'باز کردن'} درها</button></header>
 <div className="flex-1 min-h-0 grid grid-rows-2">
 <div className="grid grid-cols-[minmax(0,1fr)_minmax(140px,24%)] border-b border-slate-300 min-h-0" dir="rtl">
 <div className="min-h-0 min-w-0 relative"><Preview project={project} layer={layer} entry={entry} only={false} doors={doors} open={open} onPick={choose}/><span className="absolute top-2 right-2 text-xs bg-white rounded px-2 py-1">نمای واقعی ردیف‌ها · انتخاب با کلیک</span></div>
 <aside className="bg-white border-r overflow-y-auto p-1"><div className="text-xs font-bold p-2">یونیت‌های شناسایی‌شده ({list.filter(e=>!e.gap).length})</div>{list.map((e,i)=><button key={e.key} className={'w-full text-right p-2 rounded border mb-1 text-xs '+(entry?.key===e.key?'border-indigo-500 bg-indigo-50':e.gap?'border-amber-300 bg-amber-50':'border-slate-200')} onClick={()=>setSelected(e.key)}><b>{i+1}. {e.label}</b><div className="text-slate-600">{e.wall.name} · {mm(e.end-e.start)} mm</div></button>)}{!list.length&&<p className="p-2 text-xs">یونیتی در این دسته وجود ندارد.</p>}</aside>
 </div>
 <div className="min-h-0 grid grid-cols-[minmax(0,1fr)_minmax(180px,42%)]" dir="rtl">
 <div className="relative min-h-0 min-w-0">{entry&&!entry.gap?<Preview project={project} layer={layer} entry={entry} only doors={doors} open={open}/>:<div className="h-full grid place-items-center text-sm text-slate-500">بازه بدون یونیت قابل نمایش</div>}<span className="absolute top-2 right-2 text-xs bg-white rounded px-2 py-1">نمای جداشده از هندسه واقعی · کلیک روی قطعه برای ابعاد هندسی</span></div>
 <aside className="border-r bg-white overflow-y-auto p-3 space-y-2">{entry?<><h3 className="font-bold">{entry.label} · {entry.wall.name}</h3>{entry.gap?<p className="text-amber-700 text-sm">این فاصله {mm(entry.end-entry.start)} میلی‌متر است و موتور فعلی آن را به عنوان یونیت مستقل برنگردانده است.</p>:<>
 <Field label="عرض یونیت" value={entry.end-entry.start} disabled={entry.box.type==='fridge'||(!canLeft&&!canRight&&(entry.start!==0||Math.abs(entry.end-entry.box.width)>.1))} onChange={v=>canRight?edit('seam',entry.start+v,entry.end):canLeft?edit('seam',entry.end-v,entry.start):edit('width',v)}/>
 <p className="text-xs text-slate-500">ابعاد زیر مربوط به باکس مشترک یونیت‌هاست.</p>
 <Field label="ارتفاع باکس" value={entry.box.height} disabled={entry.box.type==='fridge'} onChange={v=>edit('height',v)}/>
 <Field label="عمق باکس" value={entry.box.depth} disabled={entry.box.type==='fridge'} onChange={v=>edit('depth',v)}/>
 <Field label="ارتفاع از کف" value={entry.box.elevY} disabled={entry.box.type==='fridge'} onChange={v=>edit('elevY',v)}/>
 {entry.box.type==='base'&&<Field label="ارتفاع پاخور" value={entry.box.plinth} onChange={v=>edit('plinth',v)}/>}
 <div className="text-xs border-t pt-2">ضخامت بدنه: {mm(CABINET_BOARD_CM)} mm · پشت: {mm(CABINET_BACK_CM)} mm</div>
 <div className="text-xs">درب‌ها: {entry.box.doors.filter(d=>d.startCm<entry.end&&d.startCm+d.widthCm>entry.start).length} · طبقات: {entry.box.shelves.filter(s=>s.startCm<entry.end&&s.endCm>entry.start).length}</div>
 {carpentry.map((p,i)=><div key={i} className="text-xs text-slate-600" dir="ltr">{p.kind}: {mm(p.widthCm)} × {mm(p.heightCm)} mm</div>)}
 </>}</>:<p className="text-sm">ابتدا یک یونیت انتخاب کنید.</p>}</aside>
 </div></div></section>;
}
