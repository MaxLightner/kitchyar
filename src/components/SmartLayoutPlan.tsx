import {defaultKitchenRegion,regionWallSpan,type KitchenRegion} from '../cad/kitchenRegion';
import {planSmartDetails} from '../cad/smartDetailPlanning';
import {islandFootprint} from '../cad/islandLayout';
import {useMemo,useRef,useState,useEffect} from 'react';
import type {ProjectState,Wall,FridgeModel,SinkModel} from '../cad/types';
import {APPLIANCE_CONFIGS,FRIDGE_MODELS,FRIDGE_FRAME_CM,SINK_MODELS,COUNTERTOP_FINISHES,COUNTERTOP_FINISH_ORDER} from '../cad/constants';
import {generateKitchenShell,type SmartEquipment,type SmartShellOptions} from '../cad/smartKitchenShell';
import {defaultIslandPlan,referenceDetails,type SmartPins,type SmartDetails,type SmartEquipmentPin} from '../cad/smartDetailPlanning';
import {getWallVectors} from '../cad/cornerLogic';
import {diningLayout} from '../cad/diningLayout';
import {defaultDiningPlan,diningClearance} from '../cad/smartDining';

import type {KitchenStylePreset} from '../cad/stylePresets';
const colors:Record<SmartEquipment,string>={fridge:'#5691ba',sink:'#299eb2',gas:'#c2823c',washing:'#749bb7',dishwasher:'#889ca6','builtin-oven':'#a27598',microwave:'#9383ad'};
const labels:Record<SmartEquipment,string>={fridge:'یخچال',sink:'سینک',gas:'گاز',washing:'لباسشویی',dishwasher:'ظرفشویی','builtin-oven':'فر',microwave:'مایکرو'};
export function SmartLayoutPlan({upperToCeiling,upperHeightCm,project,equipment,preset,fridgeModel,fridgeHasFrame,sinkModel,gasWidth,cooktopModel,requireSinkModel,pins,onPins,details,onDetails}:{upperToCeiling?:boolean;upperHeightCm?:number;project:ProjectState;equipment:SmartEquipment[];preset:KitchenStylePreset|null;fridgeModel:FridgeModel;fridgeHasFrame:boolean;sinkModel:SinkModel;gasWidth:number;cooktopModel?:SmartShellOptions["cooktopModel"];requireSinkModel?:boolean;pins:SmartPins;onPins:(p:SmartPins)=>void;details:SmartDetails;onDetails:(d:SmartDetails)=>void}){
 const walls=project.walls.filter(w=>!w.cabinetAxis),[selected,setSelected]=useState<SmartEquipment|'island'|'peninsula'|'dining'|null>(null);
 const region=details.region??defaultKitchenRegion(project);
 const [size,setSize]=useState({w:600,h:340});
 const areaDrag=useRef<{kind:'move'|'resize';start:{x:number;y:number};region:KitchenRegion;scale:number}|null>(null);
 const [dragPoint,setDragPoint]=useState<{x:number;y:number;label:string}|null>(null);
 const [regionPreview,setRegionPreview]=useState<KitchenRegion|null>(null);
 const gestureId=useRef<number|null>(null);
 const placeOnTap=useRef(false);
 const svg=useRef<SVGSVGElement>(null),drag=useRef<SmartEquipment|'island'|'peninsula'|'dining'|null>(null);
 useEffect(()=>{if(!svg.current)return;const obs=new ResizeObserver(([e])=>setSize({w:Math.max(240,e.contentRect.width),h:Math.max(280,e.contentRect.height)}));obs.observe(svg.current);return()=>obs.disconnect();},[walls.length>0]);
 const suggested=useMemo(()=>{
   const next=structuredClone(project);generateKitchenShell(next,{upperToCeiling,upperHeightCm,equipment,stylePreset:preset??undefined,fridgeModel,fridgeHasFrame,sinkModel,gasWidth,cooktopModel,requireSinkModel,compactFallback:true,details:{...details,region},pins});return next;
 },[project,equipment,preset,fridgeModel,fridgeHasFrame,sinkModel,gasWidth,cooktopModel,requireSinkModel,region.x,region.y,region.width,region.height,pins,details,upperToCeiling,upperHeightCm]);
 const widths=(kind:SmartEquipment)=>kind==='fridge'?FRIDGE_MODELS[fridgeModel].width+(fridgeHasFrame?2*FRIDGE_FRAME_CM+2:0):kind==='sink'?SINK_MODELS[sinkModel].width:kind==='gas'?gasWidth:APPLIANCE_CONFIGS[kind].width;
 const anchor=(w:Wall,cm:number,depth:number)=>{const v=getWallVectors(w);return {x:w.x1Cm+v.tx*cm+v.nx*depth,y:w.y1Cm+v.ty*cm+v.ny*depth};};
 const missing:SmartEquipment[]=[];
 const markers=Object.keys(labels).flatMap(k=>{
   const kind=k as SmartEquipment;const actual=project.walls.find(w=>kind==='fridge'?w.boxes.some(b=>b.type==='fridge'):w.appliances.some(a=>a.kind===kind));
   if(!actual&&!equipment.includes(kind))return [];
   const wall=actual??suggested.walls.find(w=>kind==='fridge'?w.boxes.some(b=>b.type==='fridge'):w.appliances.some(a=>a.kind===kind));
   const ob=kind==='fridge'?wall?.boxes.find(b=>b.type==='fridge'):wall?.appliances.find(a=>a.kind===kind);
   const pin=!actual?pins[kind]:undefined;
   if(!wall||!ob){missing.push(kind);return [];}
   const pos={wallId:wall.id,centerCm:ob.offsetX+ob.width/2};
   const w=walls.find(q=>q.id===pos?.wallId);
   return w&&pos?[{kind,w,pos,wcm:ob.width,fixed:!!actual,pinned:!!pin}]:[];
 });
 const points=[...walls.flatMap(w=>[{x:w.x1Cm,y:w.y1Cm},{x:w.x2Cm,y:w.y2Cm}]),{x:region.x,y:region.y},{x:region.x+region.width,y:region.y+region.height}],minX=Math.min(...points.map(p=>p.x))-12,maxX=Math.max(...points.map(p=>p.x))+12,minY=Math.min(...points.map(p=>p.y))-12,maxY=Math.max(...points.map(p=>p.y))+12;
 const rail=Math.min(102,size.w*.28),scale=Math.max(.05,Math.min((size.w-2*rail)/(maxX-minX),(size.h-42)/(maxY-minY))),ox=(size.w-(maxX-minX)*scale)/2-minX*scale,oy=(size.h-(maxY-minY)*scale)/2-minY*scale;
 const px=(p:{x:number;y:number})=>({x:p.x*scale+ox,y:p.y*scale+oy});
 const sorted=markers.map(m=>({...m,p:anchor(m.w,m.pos.centerCm,32)})).sort((a,b)=>a.p.x-b.p.x);
 const callouts=[sorted.slice(0,Math.ceil(sorted.length/2)),sorted.slice(Math.ceil(sorted.length/2))].flatMap((group,side)=>group.sort((a,b)=>a.p.y-b.p.y).map((m,i)=>({...m,side,tx:side?size.w-rail/2:rail/2,ty:(i+1)*size.h/(group.length+1)})));

 const displayMode=details.mode==='reference'?referenceDetails(preset??undefined).mode:details.mode;
 const island=details.island??defaultIslandPlan(project,region),pen=details.peninsula??{wallId:walls[0]?.id??'',side:'right' as const,length:120};
 const pwall=walls.find(w=>w.id===pen.wallId);
 const penRuns=suggested.walls.find(w=>w.id===pwall?.id)?.boxes.filter(b=>['base','tall'].includes(b.type)&&!b.cornerAssembly&&!b.cornerAssemblyOwnerId&&!b.decor).sort((a,b)=>a.offsetX-b.offsetX)??[];
 const penHost=pen.side==='left'?penRuns[0]:penRuns.at(-1);
 const panchor=pwall&&anchor(pwall,penHost?(pen.side==='left'?penHost.offsetX:penHost.offsetX+penHost.width):(pen.side==='left'?0:pwall.length),0);
 const preview=useMemo(()=>planSmartDetails(suggested,{...details,region,diningEnabled:false},preset??undefined),
   [suggested,details,preset,region.x,region.y,region.width,region.height]);
 const runs=preview.next.walls.filter(w=>w.island&&!w.island.secondary&&!w.island.edgeModule&&!w.island.sideDecor);
 const previewPen=runs.find(w=>w.island?.attached);
 const previewIsland=runs.find(w=>!w.island?.attached);
 const diningContext=preview.next;
 const diningSuggestion=useMemo(()=>details.diningEnabled&&!details.dining?defaultDiningPlan(diningContext):{x:island.x,y:island.y,seats:4 as const,shape:'round' as const,rotation:0},[diningContext,details.diningEnabled,!!details.dining,island.x,island.y]);
 const dining=details.dining??diningSuggestion, diningFit=details.diningEnabled?diningClearance(diningContext,dining):null;
 const diningSymbol=diningLayout(dining.seats,dining.shape);
 function world(e:React.PointerEvent){const m=svg.current?.getScreenCTM();if(!m)return;const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse());return{x:(p.x-ox)/scale,y:(p.y-oy)/scale};}
 function place(kind:SmartEquipment|'island'|'peninsula'|'dining',x:number,y:number){
   if(kind==='dining'){onDetails({...details,dining:{...dining,x:Math.round(x/5)*5,y:Math.round(y/5)*5}});return;}
   if(kind==='island'){onDetails({...details,island:{...island,x:Math.round(x),y:Math.round(y)}});return;}
   const choices=walls.filter(w=>regionWallSpan(w,region,62)).map(w=>{const v=getWallVectors(w),span=regionWallSpan(w,region,62)!,cm=Math.max(span.start,Math.min(span.end,(x-w.x1Cm)*v.tx+(y-w.y1Cm)*v.ty)),p=anchor(w,cm,0);return{w,cm,d:Math.hypot(x-p.x,y-p.y)};}).sort((a,b)=>a.d-b.d);
   if(!choices.length)return;const {w,cm}=choices[0];
   if(kind==='peninsula'){onDetails({...details,peninsula:{...pen,wallId:w.id,side:cm<w.length/2?'left':'right'}});return;}
   const width=widths(kind);if(w.length<width)return;
   const span=regionWallSpan(w,region,62)!;if(span.end-span.start<width)return;onPins({...pins,[kind]:{wallId:w.id,centerCm:Math.round(Math.max(span.start+width/2,Math.min(span.end-width/2,cm)))}});
 }
 const marker=markers.find(m=>m.kind===selected);
 if(!walls.length)return <p className="text-sm text-amber-700">برای جانمایی اولیه حداقل یک دیوار واقعی لازم است.</p>;
 return <div className="space-y-2">
 <div className="flex items-center justify-between"><h3 className="font-bold text-sm">جانمایی کلی تجهیزات و فاصله‌ها</h3><span className="text-xs text-slate-500">پلان اولیه، بدون تقسیم یونیت</span></div>
 <div className="flex flex-wrap gap-1">{(['reference','none','island','peninsula'] as const).map((v,i)=><button key={v} type="button" className={'px-2 py-2 rounded border text-xs font-bold '+(details.mode===v?'bg-indigo-600 text-white':'bg-white')} onClick={()=>onDetails({...details,mode:v,island:undefined,peninsula:undefined})}>{['از استایل','بدون اپن/جزیره','جزیره','اپن'][i]}</button>)}</div>
 <svg ref={svg} data-testid="smart-layout-plan" viewBox={`0 0 ${size.w} ${size.h}`} className="w-full h-[340px] rounded-lg bg-slate-100 border touch-none select-none" style={{touchAction:'none'}}
 onPointerDown={e=>{
   if(gestureId.current!==null)return;
   const target=e.target as Element;
   const item=target.closest('[data-plan-item]')?.getAttribute('data-plan-item') as typeof selected;
   const area=target.closest('[data-region]')?.getAttribute('data-region');
   if(area&&!item&&!missing.some(k=>k===selected)){
     areaDrag.current={kind:area==='resize'?'resize':'move',start:{x:e.clientX,y:e.clientY},region:{...region},scale};
   }else{
     const next=item??selected;
     if(!next||markers.some(m=>m.kind===next&&m.fixed))return;
     setSelected(next);
     drag.current=next;
     placeOnTap.current=!item;
   }
   gestureId.current=e.pointerId;
   e.currentTarget.setPointerCapture(e.pointerId);
 }}
 onPointerMove={e=>{
   if(gestureId.current!==e.pointerId)return;
   const a=areaDrag.current;
   if(a){
     const dx=(e.clientX-a.start.x)/a.scale,dy=(e.clientY-a.start.y)/a.scale,r=a.region;
     setRegionPreview(a.kind==='move'?{...r,x:Math.round(r.x+dx),y:Math.round(r.y+dy)}:
       {...r,width:Math.max(100,Math.round(r.width+dx)),height:Math.max(100,Math.round(r.height+dy))});
   }else if(drag.current){
     const point=world(e);
     if(point)setDragPoint({...point,label:drag.current==='island'?'جزیره':drag.current==='peninsula'?'اپن':drag.current==='dining'?'میز':labels[drag.current]});
   }
 }}
 onPointerUp={e=>{
   if(gestureId.current!==e.pointerId)return;
   if(areaDrag.current&&regionPreview)onDetails({...details,region:regionPreview});
   else if(drag.current&&dragPoint)place(drag.current,dragPoint.x,dragPoint.y);
   else if(drag.current&&placeOnTap.current){
     const pt=world(e);
     if(pt)place(drag.current,pt.x,pt.y);
   }
   gestureId.current=null;drag.current=null;areaDrag.current=null;setDragPoint(null);setRegionPreview(null);
 }}
 onPointerCancel={e=>{
   if(gestureId.current!==e.pointerId)return;
   gestureId.current=null;drag.current=null;areaDrag.current=null;setDragPoint(null);setRegionPreview(null);
 }}>

 <g transform={`translate(${ox} ${oy}) scale(${scale})`}>
 <rect x={region.x} y={region.y} width={region.width} height={region.height} fill="#10b981" fillOpacity=".065" stroke="#059669" strokeDasharray={`${7/scale} ${4/scale}`} strokeWidth={2/scale} data-region="move" style={{cursor:'move'}}/>
 {walls.map(w=><g key={w.id}><line x1={w.x1Cm} y1={w.y1Cm} x2={w.x2Cm} y2={w.y2Cm} stroke="#64748b" strokeWidth="7" strokeLinecap="square"/>
 {(w.openings??[]).map(o=>{const a=anchor(w,o.offsetX,0),b=anchor(w,o.offsetX+o.width,0);return <line key={o.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={o.kind==='window'?'#7dd3fc':'#f8fafc'} strokeWidth="9"/>;})}
 </g>)}
 {regionPreview&&<rect data-testid="smart-region-preview" x={regionPreview.x} y={regionPreview.y} width={regionPreview.width} height={regionPreview.height} fill="#059669" fillOpacity=".12" stroke="#047857" strokeWidth={2/scale} pointerEvents="none"/>}
 {dragPoint&&<g data-testid="smart-item-preview" transform={`translate(${dragPoint.x} ${dragPoint.y}) scale(${1/scale})`} pointerEvents="none">
   <circle r="10" fill="#4f46e5"/><text y="-15" textAnchor="middle" fontSize="13" fill="#312e81">{dragPoint.label}</text>
 </g>}
 {(project.columns??[]).map(c=><rect key={c.id} x={c.xCm-c.widthCm/2} y={c.yCm-c.depthCm/2} width={c.widthCm} height={c.depthCm} fill="#94a3b8"/>)}
 {markers.map(m=>{const p=anchor(m.w,m.pos.centerCm,32),a=anchor(m.w,m.pos.centerCm-m.wcm/2,0),b=anchor(m.w,0,0);
 return <g key={m.kind} data-plan-item={m.kind} style={{cursor:m.fixed?'default':'grab'}}><rect transform={`translate(${p.x} ${p.y}) rotate(${m.w.angle})`} x={-m.wcm/2} y={-27} width={m.wcm} height={54} rx={4} fill={colors[m.kind]} opacity={m.fixed?.8:.78} stroke={selected===m.kind?'#312e81':'white'} strokeWidth={selected===m.kind?3:1}/>
 

 </g>;})}
 {((displayMode==='island'&&previewIsland)||(displayMode==='peninsula'&&previewPen))&&(()=>{
   const poly=islandFootprint((displayMode==='island'?previewIsland:previewPen)!);
   const x=poly.reduce((n,p)=>n+p.x,0)/poly.length,y=poly.reduce((n,p)=>n+p.y,0)/poly.length;
   return <g data-plan-item={displayMode} style={{cursor:'grab'}}>
     <polygon points={poly.map(p=>p.x+','+p.y).join(' ')} fill="#d6c3a1" stroke="#9b8262" strokeDasharray="6 3" strokeWidth="3"/>
     <text x={x} y={y} textAnchor="middle" fontSize={15/scale} fill="#493b2b" fontWeight="bold">{displayMode==='island'?'جزیره':'اپن'}</text>
   </g>
 })()}
 {displayMode==='island'&&!previewIsland&&<g data-plan-item="island" style={{cursor:'grab'}}>
    <circle cx={island.x} cy={island.y} r={12/scale} fill="#dc2626"/>
    <text x={island.x} y={island.y+5/scale} textAnchor="middle" fontSize={15/scale} fill="white">×</text>
 </g>}
 {displayMode==='peninsula'&&!previewPen&&pwall&&panchor&&<g data-plan-item="peninsula" style={{cursor:'grab'}} transform={`translate(${panchor.x} ${panchor.y}) rotate(${pwall.angle})`}><rect x={pen.side==='right'?0:-62} y={(pwall.flipSide||1)>0?0:-(60+pen.length)} width="62" height={60+pen.length} fill="#d6c3a1" stroke="#dc2626" strokeDasharray="6 3" strokeWidth="3"/><text x={pen.side==='right'?31:-31} y={(pwall.flipSide||1)*(30+pen.length/2)} textAnchor="middle" fontSize={15/scale} fontWeight="bold">اپن</text></g>}
 {details.diningEnabled&&<g data-plan-item="dining" style={{cursor:'grab'}} transform={`translate(${dining.x} ${dining.y}) rotate(${dining.rotation})`}>
 {diningSymbol.round?<circle r={diningSymbol.width/2} fill="#d8b88e" stroke={diningFit?.ok?'#8b6b43':'#dc2626'} strokeWidth="3"/>:<rect x={-diningSymbol.width/2} y={-diningSymbol.depth/2} width={diningSymbol.width} height={diningSymbol.depth} rx="9" fill="#d8b88e" stroke={diningFit?.ok?'#8b6b43':'#dc2626'} strokeWidth="3"/>}
 {diningSymbol.chairs.map((c,i)=><rect key={i} transform={`translate(${c.x} ${c.z}) rotate(${-c.yaw*180/Math.PI})`} x="-23" y="-22" width="46" height="44" fill="#9ba99b" stroke="#536458" rx="5"/>)}
 <text textAnchor="middle" y="4" fontSize={15/scale} fontWeight="bold" pointerEvents="none">میز {dining.seats} نفره</text>
 </g>}
 <rect data-region="resize" x={region.x+region.width-7/scale} y={region.y+region.height-7/scale} width={14/scale} height={14/scale} rx={2/scale} fill="#059669" stroke="white" strokeWidth={2/scale} style={{cursor:'nwse-resize'}}/>
 </g>
 {callouts.map(m=>{const p=px(m.p);return <g key={'label-'+m.kind} data-plan-item={m.kind} style={{cursor:m.fixed?'default':'grab'}}><path d={`M ${m.side?m.tx-rail/2+5:m.tx+rail/2-5} ${m.ty} L ${p.x} ${p.y}`} stroke={colors[m.kind]} strokeWidth="1.6" fill="none" pointerEvents="none"/><rect x={m.tx-rail/2+3} y={m.ty-13} width={rail-6} height="26" rx="5" fill="white" stroke={selected===m.kind?'#312e81':colors[m.kind]}/><text x={m.tx} y={m.ty+5} fontSize="15" textAnchor="middle" fontWeight="bold" fill="#1e293b">{labels[m.kind]}</text></g>;})}
 </svg>
 {missing.length>0&&<div className="flex items-center gap-1.5 flex-wrap text-xs text-amber-900">
   <span>محل معتبر پیدا نشد</span>
   {missing.map(kind=><button key={kind} type="button" aria-pressed={selected===kind} onClick={()=>setSelected(kind)}
     className={'min-h-9 rounded border border-amber-300 px-2 '+(selected===kind?'bg-amber-200':'bg-amber-50')}>{labels[kind]}</button>)}
   {missing.some(k=>k===selected)&&<span>روی دیوار مورد نظر در پلان بزنید</span>}
 </div>}
 <div className="flex items-center gap-2 flex-wrap text-sm"><span className="font-bold text-emerald-700">محدوده طراحی</span>{(['width','height'] as const).map((k,i)=><label key={k}>{i?'عمق':'عرض'} <input aria-label={i?'عمق محدوده':'عرض محدوده'} type="number" min="100" step="10" className="w-20 border rounded p-1" value={Math.round(region[k])} onChange={e=>onDetails({...details,region:{...region,[k]:Math.max(100,Number(e.target.value))}})}/></label>)}<button className="border rounded px-2 py-1" onClick={()=>onDetails({...details,region:defaultKitchenRegion(project)})}>بازنشانی</button></div>
 <p className="text-sm text-slate-600">مستطیل سبز را جابه‌جا یا از گوشه تغییر اندازه دهید. محل تجهیزات تقریبی است؛ ابعاد یونیت‌ها جای نهایی را تعیین می‌کنند.</p>
 {marker&&!marker.fixed&&<div className="flex flex-wrap gap-2 items-end text-xs"><label>فاصله تقریبی تجهیز از ابتدای دیوار (cm)<input className="block border rounded p-1.5 w-24" type="number" min={0} max={Math.max(0,marker.w.length-marker.wcm)} value={Math.round(marker.pos.centerCm-marker.wcm/2)} onChange={e=>onPins({...pins,[marker.kind]:{wallId:marker.w.id,centerCm:Math.max(marker.wcm/2,Math.min(marker.w.length-marker.wcm/2,Number(e.target.value)+marker.wcm/2))}})}/></label><button className="border rounded p-2" onClick={()=>{const next={...pins};delete next[marker.kind];onPins(next);}}>موقعیت پیشنهادی</button></div>}

 {displayMode==='island'&&<div className="flex gap-2 items-end text-xs"><label>طول جزیره (cm)<input type="number" min="60" max="400" value={island.length} className="block border rounded p-1.5 w-24" onChange={e=>onDetails({...details,island:{...island,length:Math.max(60,Math.min(400,Number(e.target.value)))}})}/></label><button className="border rounded p-2" onClick={()=>onDetails({...details,island:{...island,vertical:!island.vertical}})}>چرخش ۹۰°</button><button className="border rounded p-2" onClick={()=>onDetails({...details,island:undefined})}>موقعیت پیشنهادی</button></div>}
 {((displayMode==='peninsula'&&!previewPen)||(displayMode==='island'&&!previewIsland))&&<p className="text-xs text-red-700">{preview.warnings.join('؛ ')}</p>}
 {displayMode==='peninsula'&&<label className="text-xs">طول ادامه اپن (cm)<input type="number" min="60" max="350" value={pen.length} className="block border rounded p-1.5 w-24" onChange={e=>onDetails({...details,peninsula:{...pen,length:Math.max(60,Math.min(350,Number(e.target.value)))}})}/></label>}
 <label className="flex items-center gap-2 text-sm"><input data-testid="smart-dining-toggle" type="checkbox" checked={!!details.diningEnabled} onChange={e=>onDetails({...details,diningEnabled:e.target.checked,dining:undefined})}/> میز ناهارخوری</label>
 {details.diningEnabled&&<div className="flex flex-wrap gap-2 text-xs items-center">
 <select data-testid="smart-dining-shape" className="border p-2 rounded" value={dining.seats+'-'+dining.shape} onChange={e=>{const [n,shape]=e.target.value.split('-');onDetails({...details,dining:{...dining,seats:Number(n) as typeof dining.seats,shape:shape as typeof dining.shape}});}}>
 <option value="2-round">گرد ۲ نفره</option><option value="4-round">گرد ۴ نفره</option><option value="4-rect">مستطیل ۴ نفره</option><option value="6-rect">۶ نفره</option><option value="8-rect">۸ نفره</option>
 </select><button type="button" className="border p-2 rounded" onClick={()=>onDetails({...details,dining:{...dining,rotation:(dining.rotation+90)%360}})}>چرخش ۹۰°</button>
 <button type="button" className="border p-2 rounded" onClick={()=>onDetails({...details,dining:undefined})}>موقعیت پیشنهادی</button>
 <span className={diningFit?.ok&&diningFit.clearance>=60?'text-emerald-700':'text-amber-700'}>{diningFit?.message}</span></div>}
 <details className="rounded-lg border p-2">
 <summary className="min-h-8 cursor-pointer font-semibold text-sm">کنج، دکور و صفحه</summary>
 <div className="space-y-2">
 <label className="block text-sm">نوع کنج در طراحی خودکار<select data-testid="smart-corner-mode" className="block w-full p-2 border rounded" value={details.cornerMode??'auto'} onChange={e=>onDetails({...details,cornerMode:e.target.value as SmartDetails['cornerMode']})}><option value="auto">خودکار (در صورت امکان)</option><option value="L">L</option><option value="45">۴۵ درجه</option><option value="blind">کور</option><option value="none">بدون یونیت کنج جدید</option></select></label>
 <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={details.decor} onChange={e=>onDetails({...details,decor:e.target.checked})}/> دکور ساختنی (قفسه/ویترین)</label>
 <label className="block text-sm">متریال صفحه و کانتر<select className="block w-full p-2 border rounded" value={details.countertop??''} onChange={e=>onDetails({...details,countertop:(e.target.value||undefined) as SmartDetails['countertop']})}><option value="">متناسب با استایل</option>{COUNTERTOP_FINISH_ORDER.map(id=><option key={id} value={id}>{COUNTERTOP_FINISHES[id].label}</option>)}</select></label>
 </div></details>
 </div>;
}
