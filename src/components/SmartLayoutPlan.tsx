import {useMemo,useRef,useState} from 'react';
import type {ProjectState,Wall,FridgeModel,SinkModel} from '../cad/types';
import {APPLIANCE_CONFIGS,FRIDGE_MODELS,FRIDGE_FRAME_CM,SINK_MODELS,COUNTERTOP_FINISHES,COUNTERTOP_FINISH_ORDER} from '../cad/constants';
import {generateKitchenShell,type SmartEquipment} from '../cad/smartKitchenShell';
import {defaultIslandPlan,islandAxis,referenceDetails,type SmartPins,type SmartDetails,type SmartEquipmentPin} from '../cad/smartDetailPlanning';
import {getWallVectors} from '../cad/cornerLogic';
import {diningLayout} from '../cad/diningLayout';
import {defaultDiningPlan,diningClearance} from '../cad/smartDining';
import {createIsland} from '../cad/islandLayout';
import type {KitchenStylePreset} from '../cad/stylePresets';
const colors:Record<SmartEquipment,string>={fridge:'#5691ba',sink:'#299eb2',gas:'#c2823c',washing:'#749bb7',dishwasher:'#889ca6','builtin-oven':'#a27598',microwave:'#9383ad'};
const labels:Record<SmartEquipment,string>={fridge:'یخچال',sink:'سینک',gas:'گاز',washing:'لباسشویی',dishwasher:'ظرفشویی','builtin-oven':'فر',microwave:'مایکرو'};
export function SmartLayoutPlan({project,equipment,preset,fridgeModel,fridgeHasFrame,sinkModel,gasWidth,pins,onPins,details,onDetails}:{project:ProjectState;equipment:SmartEquipment[];preset:KitchenStylePreset|null;fridgeModel:FridgeModel;fridgeHasFrame:boolean;sinkModel:SinkModel;gasWidth:number;pins:SmartPins;onPins:(p:SmartPins)=>void;details:SmartDetails;onDetails:(d:SmartDetails)=>void}){
 const walls=project.walls.filter(w=>!w.cabinetAxis),[selected,setSelected]=useState<SmartEquipment|'island'|'peninsula'|'dining'|null>(null);
 const svg=useRef<SVGSVGElement>(null),drag=useRef<SmartEquipment|'island'|'peninsula'|'dining'|null>(null);
 const suggested=useMemo(()=>{
   const next=structuredClone(project);generateKitchenShell(next,{equipment,stylePreset:preset??undefined,fridgeModel,fridgeHasFrame,sinkModel,gasWidth,compactFallback:true});return next;
 },[project,equipment,preset,fridgeModel,fridgeHasFrame,sinkModel,gasWidth]);
 const widths=(kind:SmartEquipment)=>kind==='fridge'?FRIDGE_MODELS[fridgeModel].width+(fridgeHasFrame?2*FRIDGE_FRAME_CM+2:0):kind==='sink'?SINK_MODELS[sinkModel].width:kind==='gas'?gasWidth:APPLIANCE_CONFIGS[kind].width;
 const anchor=(w:Wall,cm:number,depth:number)=>{const v=getWallVectors(w);return {x:w.x1Cm+v.tx*cm+v.nx*depth,y:w.y1Cm+v.ty*cm+v.ny*depth};};
 const markers=Object.keys(labels).flatMap(k=>{
   const kind=k as SmartEquipment;const actual=project.walls.find(w=>kind==='fridge'?w.boxes.some(b=>b.type==='fridge'):w.appliances.some(a=>a.kind===kind));
   if(!actual&&!equipment.includes(kind))return [];
   const wall=actual??suggested.walls.find(w=>kind==='fridge'?w.boxes.some(b=>b.type==='fridge'):w.appliances.some(a=>a.kind===kind));
   const ob=kind==='fridge'?wall?.boxes.find(b=>b.type==='fridge'):wall?.appliances.find(a=>a.kind===kind);
   const pin=!actual?pins[kind]:undefined;
   const pos=pin??(wall&&ob?{wallId:wall.id,centerCm:ob.offsetX+ob.width/2}:walls.length?{wallId:walls[0].id,centerCm:Math.min(walls[0].length/2,widths(kind)/2+30+equipment.indexOf(kind)*50)}:undefined);
   const w=walls.find(q=>q.id===pos?.wallId);
   return w&&pos?[{kind,w,pos,wcm:actual&&ob?ob.width:widths(kind),fixed:!!actual,pinned:!!pin}]:[];
 });
 const points=walls.flatMap(w=>[{x:w.x1Cm,y:w.y1Cm},{x:w.x2Cm,y:w.y2Cm}]),minX=Math.min(...points.map(p=>p.x))-85,maxX=Math.max(...points.map(p=>p.x))+85,minY=Math.min(...points.map(p=>p.y))-85,maxY=Math.max(...points.map(p=>p.y))+85;
 const displayMode=details.mode==='reference'?referenceDetails(preset??undefined).mode:details.mode;
 const island=details.island??defaultIslandPlan(project),pen=details.peninsula??{wallId:walls[0]?.id??'',side:'right' as const,length:120};
 const pwall=walls.find(w=>w.id===pen.wallId);
 const penRuns=suggested.walls.find(w=>w.id===pwall?.id)?.boxes.filter(b=>b.type==='base'&&!b.cornerAssembly&&!b.cornerAssemblyOwnerId&&!b.decor).sort((a,b)=>a.offsetX-b.offsetX)??[];
 const penHost=pen.side==='left'?penRuns[0]:penRuns.at(-1);
 const panchor=pwall&&anchor(pwall,penHost?(pen.side==='left'?penHost.offsetX:penHost.offsetX+penHost.width):(pen.side==='left'?0:pwall.length),0);
 const diningContext=useMemo(()=>{
   if(details.diningEnabled&&displayMode==='island'&&!suggested.walls.some(w=>w.island)){const [a,b]=islandAxis(island),r=createIsland(suggested,a,b);if(r.ok)return r.next;}return suggested;
 },[suggested,displayMode,details.diningEnabled,island.x,island.y,island.length,island.vertical]);
 const diningSuggestion=useMemo(()=>details.diningEnabled&&!details.dining?defaultDiningPlan(diningContext):{x:island.x,y:island.y,seats:4 as const,shape:'round' as const,rotation:0},[diningContext,details.diningEnabled,!!details.dining,island.x,island.y]);
 const dining=details.dining??diningSuggestion, diningFit=details.diningEnabled?diningClearance(diningContext,dining):null;
 const diningSymbol=diningLayout(dining.seats,dining.shape);
 function world(e:React.PointerEvent){const m=svg.current?.getScreenCTM();if(!m)return;const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse());return{x:p.x,y:p.y};}
 function place(kind:SmartEquipment|'island'|'peninsula'|'dining',x:number,y:number){
   if(kind==='dining'){onDetails({...details,dining:{...dining,x:Math.round(x/5)*5,y:Math.round(y/5)*5}});return;}
   if(kind==='island'){onDetails({...details,island:{...island,x:Math.round(x),y:Math.round(y)}});return;}
   const choices=walls.map(w=>{const v=getWallVectors(w),cm=Math.max(0,Math.min(w.length,(x-w.x1Cm)*v.tx+(y-w.y1Cm)*v.ty)),p=anchor(w,cm,0);return{w,cm,d:Math.hypot(x-p.x,y-p.y)};}).sort((a,b)=>a.d-b.d);
   if(!choices.length)return;const {w,cm}=choices[0];
   if(kind==='peninsula'){onDetails({...details,peninsula:{...pen,wallId:w.id,side:cm<w.length/2?'left':'right'}});return;}
   const width=widths(kind);if(w.length<width)return;
   onPins({...pins,[kind]:{wallId:w.id,centerCm:Math.round(Math.max(width/2,Math.min(w.length-width/2,cm)))}});
 }
 const marker=markers.find(m=>m.kind===selected);
 if(!walls.length)return <p className="text-sm text-amber-700">برای جانمایی اولیه حداقل یک دیوار واقعی لازم است.</p>;
 return <div className="space-y-2">
 <div className="flex items-center justify-between"><h3 className="font-bold text-sm">جانمایی کلی تجهیزات و فاصله‌ها</h3><span className="text-xs text-slate-500">پلان اولیه، بدون تقسیم یونیت</span></div>
 <svg ref={svg} data-testid="smart-layout-plan" viewBox={`${minX} ${minY} ${maxX-minX} ${maxY-minY}`} className="w-full h-56 rounded-lg bg-slate-100 border touch-none select-none" style={{touchAction:'none'}}
 onPointerDown={e=>{const k=(e.target as Element).closest('[data-plan-item]')?.getAttribute('data-plan-item') as typeof selected;const target=k??selected;if(!target||markers.some(m=>m.kind===target&&m.fixed))return;setSelected(target);drag.current=target;e.currentTarget.setPointerCapture(e.pointerId);if(!k){const p=world(e);if(p)place(target,p.x,p.y);}}}
 onPointerMove={e=>{if(!drag.current)return;const p=world(e);if(p)place(drag.current,p.x,p.y);}}
 onPointerUp={()=>{drag.current=null;}} onPointerCancel={()=>{drag.current=null;}}>
 {walls.map(w=><g key={w.id}><line x1={w.x1Cm} y1={w.y1Cm} x2={w.x2Cm} y2={w.y2Cm} stroke="#64748b" strokeWidth="7" strokeLinecap="square"/>
 {(w.openings??[]).map(o=>{const a=anchor(w,o.offsetX,0),b=anchor(w,o.offsetX+o.width,0);return <line key={o.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={o.kind==='window'?'#7dd3fc':'#f8fafc'} strokeWidth="9"/>;})}
 </g>)}
 {(project.columns??[]).map(c=><rect key={c.id} x={c.xCm-c.widthCm/2} y={c.yCm-c.depthCm/2} width={c.widthCm} height={c.depthCm} fill="#94a3b8"/>)}
 {markers.map(m=>{const p=anchor(m.w,m.pos.centerCm,32),a=anchor(m.w,m.pos.centerCm-m.wcm/2,0),b=anchor(m.w,0,0);
 return <g key={m.kind} data-plan-item={m.kind} style={{cursor:m.fixed?'default':'grab'}}><rect transform={`translate(${p.x} ${p.y}) rotate(${m.w.angle})`} x={-m.wcm/2} y={-27} width={m.wcm} height={54} rx={4} fill={colors[m.kind]} opacity={m.fixed?.8:.78} stroke={selected===m.kind?'#312e81':'white'} strokeWidth={selected===m.kind?3:1}/>
 <text x={p.x} y={p.y+4} textAnchor="middle" fontSize={12} fontWeight="bold" fill="white" pointerEvents="none">{labels[m.kind]}{m.pinned?' ●':''}</text>
 {selected===m.kind&&<g pointerEvents="none"><line x1={b.x} y1={b.y} x2={a.x} y2={a.y} stroke="#111827" strokeWidth="2" strokeDasharray="4 3"/><text x={(b.x+a.x)/2} y={(b.y+a.y)/2-12} fontSize="14" fontWeight="bold" fill="#111827" textAnchor="middle">{Math.round(m.pos.centerCm-m.wcm/2)} cm</text></g>}
 </g>;})}
 {displayMode==='island'&&<g data-plan-item="island" style={{cursor:'grab'}}><rect transform={`translate(${island.x} ${island.y}) rotate(${island.vertical?90:0})`} x={-island.length/2} y={-30} width={island.length} height={90} fill="#d6c3a1" stroke={selected==='island'?'#312e81':'#9b8262'} strokeDasharray="6 3" strokeWidth="3" rx="3"/><text x={island.x} y={island.y+3} textAnchor="middle" fontSize="14" fill="#493b2b">جزیره</text></g>}
 {displayMode==='peninsula'&&pwall&&panchor&&<g data-plan-item="peninsula" style={{cursor:'grab'}} transform={`translate(${panchor.x} ${panchor.y}) rotate(${pwall.angle})`}><rect x={pen.side==='right'?0:-62} y={(pwall.flipSide||1)>0?0:-(60+pen.length)} width="62" height={60+pen.length} fill="#d6c3a1" stroke="#9b8262" strokeDasharray="6 3" strokeWidth="3"/><text x={pen.side==='right'?31:-31} y={(pwall.flipSide||1)*(30+pen.length/2)} textAnchor="middle" fontSize="14">اپن</text></g>}
 {details.diningEnabled&&<g data-plan-item="dining" style={{cursor:'grab'}} transform={`translate(${dining.x} ${dining.y}) rotate(${dining.rotation})`}>
 {diningSymbol.round?<circle r={diningSymbol.width/2} fill="#d8b88e" stroke={diningFit?.ok?'#8b6b43':'#dc2626'} strokeWidth="3"/>:<rect x={-diningSymbol.width/2} y={-diningSymbol.depth/2} width={diningSymbol.width} height={diningSymbol.depth} rx="9" fill="#d8b88e" stroke={diningFit?.ok?'#8b6b43':'#dc2626'} strokeWidth="3"/>}
 {diningSymbol.chairs.map((c,i)=><rect key={i} transform={`translate(${c.x} ${c.z}) rotate(${-c.yaw*180/Math.PI})`} x="-23" y="-22" width="46" height="44" fill="#9ba99b" stroke="#536458" rx="5"/>)}
 <text textAnchor="middle" y="4" fontSize="13" fontWeight="bold" pointerEvents="none">میز {dining.seats} نفره</text>
 </g>}
 </svg>
 <p className="text-xs text-slate-600">تجهیزات را بکشید تا موقعیتشان قفل شود؛ علامت ● یعنی جانمایی دستی. تجهیزات موجود جابه‌جا نمی‌شوند.</p>
 {marker&&!marker.fixed&&<div className="flex flex-wrap gap-2 items-end text-xs"><label>فاصله لبه تجهیز از ابتدای دیوار (cm)<input className="block border rounded p-1.5 w-24" type="number" min={0} max={Math.max(0,marker.w.length-marker.wcm)} value={Math.round(marker.pos.centerCm-marker.wcm/2)} onChange={e=>onPins({...pins,[marker.kind]:{wallId:marker.w.id,centerCm:Math.max(marker.wcm/2,Math.min(marker.w.length-marker.wcm/2,Number(e.target.value)+marker.wcm/2))}})}/></label><button className="border rounded p-2" onClick={()=>{const next={...pins};delete next[marker.kind];onPins(next);}}>آزاد کردن موقعیت</button></div>}
 <div className="flex flex-wrap gap-1">{(['reference','none','island','peninsula'] as const).map((v,i)=><button key={v} type="button" className={'px-2 py-2 rounded border text-xs font-bold '+(details.mode===v?'bg-indigo-600 text-white':'bg-white')} onClick={()=>onDetails({...details,mode:v,island:undefined,peninsula:undefined})}>{['پیشنهاد رفرنس','بدون اپن/جزیره','جزیره','اپن'][i]}</button>)}</div>
 {displayMode==='island'&&<div className="flex gap-2 items-end text-xs"><label>طول جزیره (cm)<input type="number" min="60" max="400" value={island.length} className="block border rounded p-1.5 w-24" onChange={e=>onDetails({...details,island:{...island,length:Math.max(60,Math.min(400,Number(e.target.value)))}})}/></label><button className="border rounded p-2" onClick={()=>onDetails({...details,island:{...island,vertical:!island.vertical}})}>چرخش ۹۰°</button><button className="border rounded p-2" onClick={()=>onDetails({...details,island:undefined})}>موقعیت پیشنهادی</button></div>}
 {displayMode==='peninsula'&&<label className="text-xs">طول ادامه اپن (cm)<input type="number" min="60" max="350" value={pen.length} className="block border rounded p-1.5 w-24" onChange={e=>onDetails({...details,peninsula:{...pen,length:Math.max(60,Math.min(350,Number(e.target.value)))}})}/></label>}
 <label className="flex items-center gap-2 text-sm"><input data-testid="smart-dining-toggle" type="checkbox" checked={!!details.diningEnabled} onChange={e=>onDetails({...details,diningEnabled:e.target.checked,dining:undefined})}/> میز ناهارخوری</label>
 {details.diningEnabled&&<div className="flex flex-wrap gap-2 text-xs items-center">
 <select data-testid="smart-dining-shape" className="border p-2 rounded" value={dining.seats+'-'+dining.shape} onChange={e=>{const [n,shape]=e.target.value.split('-');onDetails({...details,dining:{...dining,seats:Number(n) as typeof dining.seats,shape:shape as typeof dining.shape}});}}>
 <option value="2-round">گرد ۲ نفره</option><option value="4-round">گرد ۴ نفره</option><option value="4-rect">مستطیل ۴ نفره</option><option value="6-rect">۶ نفره</option><option value="8-rect">۸ نفره</option>
 </select><button type="button" className="border p-2 rounded" onClick={()=>onDetails({...details,dining:{...dining,rotation:(dining.rotation+90)%360}})}>چرخش ۹۰°</button>
 <button type="button" className="border p-2 rounded" onClick={()=>onDetails({...details,dining:undefined})}>موقعیت پیشنهادی</button>
 <span className={diningFit?.ok&&diningFit.clearance>=60?'text-emerald-700':'text-amber-700'}>{diningFit?.message}</span></div>}
 <label className="block text-sm">نوع کنج در طراحی خودکار<select data-testid="smart-corner-mode" className="block w-full p-2 border rounded" value={details.cornerMode??'auto'} onChange={e=>onDetails({...details,cornerMode:e.target.value as SmartDetails['cornerMode']})}><option value="auto">خودکار (در صورت امکان)</option><option value="L">L</option><option value="45">۴۵ درجه</option><option value="blind">کور</option><option value="none">بدون یونیت کنج جدید</option></select></label>
 <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={details.decor} onChange={e=>onDetails({...details,decor:e.target.checked})}/> دکور ساختنی (قفسه/ویترین)</label>
 <label className="block text-sm">متریال صفحه و کانتر<select className="block w-full p-2 border rounded" value={details.countertop??''} onChange={e=>onDetails({...details,countertop:(e.target.value||undefined) as SmartDetails['countertop']})}><option value="">متناسب با استایل</option>{COUNTERTOP_FINISH_ORDER.map(id=><option key={id} value={id}>{COUNTERTOP_FINISHES[id].label}</option>)}</select></label>
 </div>;
}
