import React,{useState,useRef,useEffect} from 'react';
import {ArrowLeft,Copy,MousePointer2,Move,RotateCw,Trash2,Undo2,Redo2,Magnet,Download,Plus,Maximize2,ZoomIn,Scissors} from 'lucide-react';
import {SelectionModeSwitch} from './SelectionModeSwitch';
import type {SelectionMode} from '../cad/types';
import {type CutLayout,type CutPiece,outside,legal,settle,snap,settleGroup,snapGroup,sheetClearances,validLayout,cutPdf} from '../cad/cutMaster';
const btn='h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-35 inline-flex items-center justify-center gap-1.5 text-[13px] font-semibold shrink-0 transition';
const rail=(on=false)=>'relative w-9 h-9 rounded-lg border inline-flex items-center justify-center transition active:scale-95 shrink-0 disabled:opacity-35 '+(on?'bg-indigo-600 border-indigo-600 text-white shadow-sm':'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100');
const initial:CutLayout={width:3630,height:1810,kerf:8,pieces:[]};
const num=(v:string,min=1)=>Math.max(min,Math.min(100000,Math.round(Number(v)||min)));
const read=(key:string):CutLayout=>{try{const l=JSON.parse(localStorage.getItem(key)||'null');if(l&&l.width>0&&l.height>0&&l.kerf>=0&&Array.isArray(l.pieces)&&l.pieces.every((p:CutPiece)=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.w>0&&p.h>0))return l;}catch{}return initial;};
type Dir='left'|'right'|'up'|'down';
type Edge='left'|'right'|'top'|'bottom'|'corner';
type Pt={x:number;y:number};
const round=(v:number)=>Math.round(v);
function resize(p:CutPiece,edge:Edge,dx:number,dy:number):CutPiece{
 const q={...p};
 if(edge==='left'){q.w=Math.max(1,round(p.w-dx));q.x=p.x+p.w-q.w;}
 if(edge==='right'||edge==='corner')q.w=Math.max(1,round(p.w+dx));
 if(edge==='top'){q.h=Math.max(1,round(p.h-dy));q.y=p.y+p.h-q.h;}
 if(edge==='bottom'||edge==='corner')q.h=Math.max(1,round(p.h+dy));
 return q;
}
function DraftPiece({w,h,onW,onH,onAdd}:{w:string;h:string;onW:(v:string)=>void;onH:(v:string)=>void;onAdd:()=>void}){
 const a=num(w),b=num(h),factor=Math.min(.1,174/a,74/b),rw=a*factor,rh=b*factor;
 const drag=useRef<{x:number;y:number;w:number;h:number;scale:number;edge:Edge}|null>(null);
 const begin=(e:React.PointerEvent<HTMLButtonElement>,edge:Edge)=>{e.currentTarget.setPointerCapture(e.pointerId);drag.current={x:e.clientX,y:e.clientY,w:a,h:b,scale:factor,edge};};
 const move=(e:React.PointerEvent<HTMLButtonElement>)=>{const d=drag.current;if(!d)return;const q=resize({id:0,x:0,y:0,w:d.w,h:d.h},d.edge,(e.clientX-d.x)/d.scale,(e.clientY-d.y)/d.scale);onW(String(q.w));onH(String(q.h));};
 const handle=(edge:Edge,style:React.CSSProperties)=> <button type="button" aria-label="تغییر تقریبی اندازه قطعه" title="برای تغییر اندازه بکشید" onPointerDown={e=>begin(e,edge)} onPointerMove={move} onPointerUp={()=>{drag.current=null;}} onPointerCancel={()=>{drag.current=null;}} className="absolute w-3 h-3 rounded-sm bg-white border-2 border-indigo-500 touch-none" style={style}/>;
 return <div className="flex items-center gap-3 shrink-0" dir="ltr">
 <div className="relative w-[242px] h-[112px] bg-slate-50 rounded-xl border border-slate-200">
 <div className="absolute left-[45px] top-[28px]" style={{width:rw,height:rh}}>
 <div className="absolute inset-0 border-2 border-indigo-500 bg-indigo-100/80 rounded-[2px]"/>
 <input aria-label="طول قطعه جدید" className="absolute left-1/2 -translate-x-1/2 -top-6 w-[76px] h-5 rounded border border-slate-300 bg-white text-center text-xs tabular-nums" type="number" min="1" value={w} onChange={e=>onW(e.target.value)}/>
 <input aria-label="عرض قطعه جدید" className="absolute -left-[44px] top-1/2 -translate-y-1/2 w-[40px] h-5 rounded border border-slate-300 bg-white text-center text-[11px] tabular-nums" type="number" min="1" value={h} onChange={e=>onH(e.target.value)}/>
 {handle('right',{right:-6,top:'calc(50% - 6px)',cursor:'ew-resize'})}{handle('bottom',{bottom:-6,left:'calc(50% - 6px)',cursor:'ns-resize'})}{handle('corner',{right:-6,bottom:-6,cursor:'nwse-resize'})}
 </div></div><button className={btn+' !bg-indigo-600 !border-indigo-600 !text-white'} onClick={onAdd}><Plus size={16}/> افزودن قطعه</button></div>;
}
export function CutMaster({onClose,projectId}:{onClose:()=>void;projectId:string}){
 const key='kitchyar-cut-v1:'+projectId;
 const [l,setL]=useState(()=>read(key)),[undo,setUndo]=useState<CutLayout[]>([]),[redo,setRedo]=useState<CutLayout[]>([]);
 const [ids,setIds]=useState<number[]>([]),[mode,setMode]=useState<SelectionMode>('single'),[tool,setTool]=useState<'select'|'move'|'copy'>('select'),[snapping,setSnapping]=useState(true);
 const [w,setW]=useState('600'),[h,setH]=useState('720'),[zoom,setZoom]=useState(1),[pan,setPan]=useState({x:0,y:0});
 const [ghost,setGhost]=useState<CutPiece[]|null>(null);
 const svg=useRef<SVGSVGElement>(null),[viewport,setViewport]=useState({w:800,h:500});
 useEffect(()=>{const el=svg.current;if(!el)return;const ro=new ResizeObserver(()=>setViewport({w:Math.max(1,el.clientWidth),h:Math.max(1,el.clientHeight)}));ro.observe(el);return()=>ro.disconnect();},[]);
 const drag=useRef<{id:number;start:Pt;pieces:CutPiece[];current:CutPiece[];edge?:Edge}|null>(null);
 const panning=useRef<{id:number;x:number;y:number;pan:Pt}|null>(null);
 const touches=useRef(new Map<number,Pt>()),pinch=useRef<{d:number;z:number}|null>(null);
 const picked=l.pieces.filter(p=>ids.includes(p.id)),selected=picked.length===1?picked[0]:undefined;
 const commit=(next:CutLayout)=>{setUndo(u=>[...u.slice(-79),l]);setRedo([]);setL(next);};
 const replace=(ps:CutPiece[])=>{const map=new Map(ps.map(p=>[p.id,p]));commit({...l,pieces:l.pieces.map(p=>map.get(p.id)||p)});};
 const undoOne=()=>{if(!undo.length)return;setRedo(r=>[l,...r]);setL(undo[undo.length-1]);setUndo(u=>u.slice(0,-1));};
 const redoOne=()=>{if(!redo.length)return;setUndo(u=>[...u,l]);setL(redo[0]);setRedo(r=>r.slice(1));};
 useEffect(()=>{try{localStorage.setItem(key,JSON.stringify(l));}catch{}},[l,key]);
 const nextId=()=>Math.max(0,...l.pieces.map(p=>p.id))+1;
 const add=()=>{const p=settle({id:nextId(),x:0,y:0,w:num(w),h:num(h)},l.pieces,l.kerf);commit({...l,pieces:[...l.pieces,p]});setIds([p.id]);};
 const duplicate=(dir:Dir)=>{if(!selected)return;const p={...selected,id:nextId(),x:selected.x+(dir==='left'?-selected.w-l.kerf:dir==='right'?selected.w+l.kerf:0),y:selected.y+(dir==='up'?-selected.h-l.kerf:dir==='down'?selected.h+l.kerf:0)};const q=settle(p,l.pieces,l.kerf,dir);commit({...l,pieces:[...l.pieces,q]});setIds([q.id]);};
 const rotate=()=>{if(selected)replace([settle({...selected,w:selected.h,h:selected.w},l.pieces,l.kerf)]);};
 const remove=()=>{if(picked.length){commit({...l,pieces:l.pieces.filter(p=>!ids.includes(p.id))});setIds([]);}};
 useEffect(()=>{const fn=(e:KeyboardEvent)=>{if(e.target instanceof HTMLInputElement||e.target instanceof HTMLTextAreaElement||e.target instanceof HTMLSelectElement)return;if(e.key==='Tab'&&selected){e.preventDefault();e.stopImmediatePropagation();rotate();}else if(e.key==='Delete'&&picked.length){e.preventDefault();e.stopImmediatePropagation();remove();}else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();e.stopImmediatePropagation();e.shiftKey?redoOne():undoOne();}else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='a'){e.preventDefault();setIds(l.pieces.map(p=>p.id));}};window.addEventListener('keydown',fn,true);return()=>window.removeEventListener('keydown',fn,true);});
 const fit=(parts=l.pieces,includeSheet=true)=>{const minX=Math.min(includeSheet?0:Infinity,...parts.map(p=>p.x)),minY=Math.min(includeSheet?0:Infinity,...parts.map(p=>p.y)),maxX=Math.max(includeSheet?l.width:-Infinity,...parts.map(p=>p.x+p.w)),maxY=Math.max(includeSheet?l.height:-Infinity,...parts.map(p=>p.y+p.h));if(!Number.isFinite(minX))return;const margin=includeSheet?500:Math.max(80,Math.max(maxX-minX,maxY-minY)*.2);setZoom(Math.max(.05,Math.min(12,(l.width+600)/(maxX-minX+margin),(l.height+600)/(maxY-minY+margin))));setPan({x:(minX+maxX-l.width)/2,y:(minY+maxY-l.height)/2});};
 const vw=(l.width+600)/zoom,vh=(l.height+600)/zoom,vb={x:(l.width-vw)/2+pan.x,y:(l.height-vh)/2+pan.y,w:vw,h:vh};
 const scale=()=>Math.max(vw/viewport.w,vh/viewport.h);
 const point=(x:number,y:number)=>{const m=svg.current?.getScreenCTM();if(!m)return{x:0,y:0};const p=new DOMPoint(x,y).matrixTransform(m.inverse());return{x:p.x,y:p.y};};
 const start=(e:React.PointerEvent,p?:CutPiece,edge?:Edge)=>{if(e.button!==0&&e.button!==1)return;e.stopPropagation();svg.current!.setPointerCapture(e.pointerId);touches.current.set(e.pointerId,{x:e.clientX,y:e.clientY});if(touches.current.size===2){const [a,b]=[...touches.current.values()];pinch.current={d:Math.hypot(a.x-b.x,a.y-b.y),z:zoom};drag.current=null;setGhost(null);panning.current=null;return;}
 if(p&&e.button===0){
  if(!edge&&tool!=='move'&&mode==='add'){setIds(v=>v.includes(p.id)?v:[...v,p.id]);return;}
  if(!edge&&tool!=='move'&&mode==='subtract'){setIds(v=>v.filter(id=>id!==p.id));return;}
  const keep=!edge&&ids.includes(p.id)&&picked.length>1;
  const ps=keep?picked:[p];if(!keep)setIds([p.id]);drag.current={id:e.pointerId,pieces:ps,start:point(e.clientX,e.clientY),current:ps,edge};
 }else{if(e.button===0&&mode==='single')setIds([]);panning.current={id:e.pointerId,x:e.clientX,y:e.clientY,pan};}};
 const move=(e:React.PointerEvent)=>{if(touches.current.has(e.pointerId))touches.current.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pinch.current&&touches.current.size===2){const [a,b]=[...touches.current.values()];setZoom(Math.max(.05,Math.min(12,pinch.current.z*Math.hypot(a.x-b.x,a.y-b.y)/Math.max(1,pinch.current.d))));return;}
 const d=drag.current;if(d&&d.id===e.pointerId){const pt=point(e.clientX,e.clientY),dx=round(pt.x-d.start.x),dy=round(pt.y-d.start.y);let ps=d.edge?[resize(d.pieces[0],d.edge,dx,dy)]:d.pieces.map(p=>({...p,x:p.x+dx,y:p.y+dy}));if(snapping&&!d.edge)ps=ps.length===1?[snap(ps[0],l,scale()*9)]:snapGroup(ps,l,scale()*9);d.current=ps;setGhost(ps);}
 else if(panning.current?.id===e.pointerId){const p=panning.current;setPan({x:p.pan.x-(e.clientX-p.x)*scale(),y:p.pan.y-(e.clientY-p.y)*scale()});}};
 const end=(e:React.PointerEvent,cancel=false)=>{touches.current.delete(e.pointerId);if(touches.current.size<2)pinch.current=null;const d=drag.current;if(d?.id===e.pointerId){if(!cancel&&d.current.some((p,i)=>p.x!==d.pieces[i].x||p.y!==d.pieces[i].y||p.w!==d.pieces[i].w||p.h!==d.pieces[i].h)){replace(d.current.length===1?[settle(d.current[0],l.pieces,l.kerf)]:settleGroup(d.current,l.pieces,l.kerf));}drag.current=null;setGhost(null);}if(panning.current?.id===e.pointerId)panning.current=null;};
 const changeSheet=(field:'width'|'height'|'kerf',v:number)=>{if(v===l[field])return;let next={...l,[field]:v};if(field==='kerf'){const pieces:CutPiece[]=[];for(const p of l.pieces)pieces.push(settle(p,pieces,v));next={...next,pieces};}commit(next);};
 const display=l.pieces.map(p=>ghost?.find(q=>q.id===p.id)||p),bad=display.some(p=>outside(p,l)||!legal(p,display,l.kerf)),focused=selected?display.find(p=>p.id===selected.id):undefined;
 const fs=scale()*13,radius=scale()*12;
 const gaps=sheetClearances({...l,pieces:display});
 const dimension=(x1:number,y1:number,x2:number,y2:number,value:number,vertical=false)=>{const color=value<0?'#dc2626':'#0f766e',cx=(x1+x2)/2,cy=(y1+y2)/2;return <g pointerEvents="none" stroke={color} fill={color} strokeWidth={scale()*1.3}><path d={'M'+x1+' '+y1+'L'+x2+' '+y2} strokeDasharray={scale()*5+' '+scale()*3}/><path d={vertical?'M'+(x1-fs*.35)+' '+y1+'h'+fs*.7+' M'+(x2-fs*.35)+' '+y2+'h'+fs*.7:'M'+x1+' '+(y1-fs*.35)+'v'+fs*.7+' M'+x2+' '+(y2-fs*.35)+'v'+fs*.7}/><text x={cx+(vertical?fs*.6:0)} y={cy-(vertical?0:fs*.5)} textAnchor={vertical?'start':'middle'} dominantBaseline={vertical?'middle':'auto'} fontSize={fs} fontWeight="600" stroke="#fff" strokeWidth={scale()*3.5} paintOrder="stroke">{round(value)} mm</text></g>;};
 const exportPdf=()=>{const u=URL.createObjectURL(cutPdf(l));const a=document.createElement('a');a.href=u;a.download='kitchyar-cut-master.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(u),10000);};
 const field=(name:'w'|'h')=>selected&&<input key={selected.id+':'+name+':'+selected[name]} className="w-[74px] h-8 border border-slate-300 rounded-md text-center tabular-nums" type="number" min="1" defaultValue={selected[name]} aria-label={name==='w'?'طول قطعه انتخاب‌شده':'عرض قطعه انتخاب‌شده'} onBlur={e=>{if(e.target.value.trim()&&num(e.target.value)!==selected[name])replace([settle({...selected,[name]:num(e.target.value)},l.pieces,l.kerf)]);}} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}/>;
 return <section className="absolute inset-0 z-[80] bg-slate-50 flex flex-col text-slate-800" data-testid="cut-master" dir="rtl">
 <header className="flex items-center gap-1.5 px-2 py-1 bg-white border-b border-slate-200 shrink-0 overflow-x-auto"><button className={btn} onClick={onClose}><ArrowLeft size={16}/> بازگشت</button><span className="inline-flex items-center gap-2 font-bold text-sm shrink-0 px-2"><Scissors size={17} className="text-indigo-600"/> Cut Master</span><button className={btn} onClick={undoOne} disabled={!undo.length} title="بازگشت"><Undo2 size={16}/></button><button className={btn} onClick={redoOne} disabled={!redo.length} title="تکرار"><Redo2 size={16}/></button><button className={btn+' ms-auto'} disabled={!!ghost||!validLayout(l)} onClick={exportPdf}><Download size={16}/> PDF</button></header>
 <div className="bg-white border-b border-slate-200 flex items-center justify-between gap-4 px-4 py-2 overflow-x-auto shrink-0" dir="ltr">
 <DraftPiece w={w} h={h} onW={setW} onH={setH} onAdd={add}/>
 <div className="flex flex-col gap-2 text-xs text-slate-600 shrink-0" dir="rtl"><span className="font-bold text-slate-800">ورق و برش</span><div className="flex items-center gap-2"><span>ابعاد (mm)</span>{(['width','height'] as const).map(f=><input aria-label={f==='width'?'طول ورق':'عرض ورق'} key={f+':'+l[f]} className="w-[76px] h-8 rounded-md border border-slate-300 text-center tabular-nums" type="number" min="1" defaultValue={l[f]} onBlur={e=>changeSheet(f,num(e.target.value))} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}/>)}</div><label className="flex items-center gap-2">فاصله تیغ <input key={l.kerf} className="w-[76px] h-8 rounded-md border border-slate-300 text-center tabular-nums" type="number" min="0" defaultValue={l.kerf} onBlur={e=>changeSheet('kerf',num(e.target.value,0))} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}/> mm</label></div></div>
 <div className="flex flex-1 min-h-0" dir="rtl"><aside className="flex w-12 shrink-0 flex-col items-center gap-2 overflow-y-auto bg-white py-2 border-l border-slate-200">
 <button className={rail()} disabled={!picked.length} title="زوم روی انتخاب" onClick={()=>fit(picked,false)}><ZoomIn size={17}/></button>
 <button className={rail(tool==='select')} title="انتخاب" onClick={()=>setTool('select')}><MousePointer2 size={17}/></button>
 <button className={rail(tool==='move')} title="جابه‌جایی و تغییر اندازه" onClick={()=>setTool('move')}><Move size={17}/></button>
 <button className={rail()+' text-red-600'} disabled={!picked.length} onClick={remove} title="حذف"><Trash2 size={17}/></button>
 <button className={rail(tool==='copy')} title="کپی جهت‌دار" aria-pressed={tool==='copy'} onClick={()=>setTool(v=>v==='copy'?'select':'copy')}><Copy size={17}/></button>
 <button className={rail()} disabled={!selected} onClick={rotate} title="چرخش ۹۰ درجه (Tab)"><RotateCw size={17}/></button>
 <button className={rail(snapping)} aria-pressed={snapping} title="اسنپ هوشمند" onClick={()=>setSnapping(v=>!v)}><Magnet size={17}/></button>
 <button className={rail()} title="نمایش همه" onClick={()=>fit()}><Maximize2 size={17}/></button>
 <SelectionModeSwitch selectionMode={mode} onChange={m=>{setMode(m);setTool('select');}}/>
 </aside><div className="relative flex-1 min-w-0 bg-slate-100" dir="ltr">
 <svg ref={svg} className="w-full h-full touch-none select-none" viewBox={vb.x+' '+vb.y+' '+vb.w+' '+vb.h} onPointerDown={e=>start(e)} onPointerMove={move} onPointerUp={e=>end(e)} onPointerCancel={e=>end(e,true)} onWheel={e=>setZoom(z=>Math.max(.05,Math.min(12,z*Math.exp(-e.deltaY*.0015))))}>
 <defs><pattern id="cutgrid" width="100" height="100" patternUnits="userSpaceOnUse"><path d="M100 0H0V100" stroke="#dbe3ed" strokeWidth="1.4" fill="none"/></pattern></defs>
 <rect x={vb.x} y={vb.y} width={vb.w} height={vb.h} fill="url(#cutgrid)"/>
 <rect width={l.width} height={l.height} fill="#fff" stroke={bad?'#dc2626':'#64748b'} strokeWidth={scale()*1.7} strokeDasharray={scale()*8+' '+scale()*5}/>
 <g fontSize={fs} fill="#475569" pointerEvents="none"><text x={l.width/2} y={-fs} textAnchor="middle">{l.width} mm</text><text x={-fs} y={l.height/2} textAnchor="end">{l.height} mm</text></g>
 {display.map(p=>{const invalid=outside(p,l)||!legal(p,display,l.kerf),active=ids.includes(p.id);return <g key={p.id} onPointerDown={e=>start(e,p)} style={{cursor:'move'}}><rect x={p.x} y={p.y} width={p.w} height={p.h} fill={invalid?'#fecaca':active?'#dbeafe':'#e5ebf2'} stroke={invalid?'#dc2626':active?'#4f46e5':'#8595aa'} strokeWidth={scale()*(active?2:1)}/><text x={p.x+p.w/2} y={p.y+p.h/2} textAnchor="middle" dominantBaseline="middle" fontSize={Math.min(fs,p.w/8,p.h*.68)} pointerEvents="none" fill="#243247">{p.w} × {p.h}</text></g>;})}
 {gaps.right&&dimension(gaps.right.x+gaps.right.w,gaps.right.y+gaps.right.h/2,l.width,gaps.right.y+gaps.right.h/2,l.width-gaps.right.x-gaps.right.w)}
 {gaps.top&&dimension(gaps.top.x+gaps.top.w/2,gaps.top.y,gaps.top.x+gaps.top.w/2,0,gaps.top.y,true)}
 {gaps.left&&Math.abs(gaps.left.x)>.01&&dimension(gaps.left.x,gaps.left.y+gaps.left.h/2,0,gaps.left.y+gaps.left.h/2,gaps.left.x)}
 {gaps.bottom&&Math.abs(l.height-gaps.bottom.y-gaps.bottom.h)>.01&&dimension(gaps.bottom.x+gaps.bottom.w/2,gaps.bottom.y+gaps.bottom.h,gaps.bottom.x+gaps.bottom.w/2,l.height,l.height-gaps.bottom.y-gaps.bottom.h,true)}
 {focused&&tool!=='copy'&&mode==='single'&&!ghost&&([['left',focused.x,focused.y+focused.h/2],['right',focused.x+focused.w,focused.y+focused.h/2],['top',focused.x+focused.w/2,focused.y],['bottom',focused.x+focused.w/2,focused.y+focused.h],['corner',focused.x+focused.w,focused.y+focused.h]] as [Edge,number,number][]).map(([edge,x,y])=><g key={edge} onPointerDown={e=>start(e,focused,edge)} style={{cursor:edge==='left'||edge==='right'?'ew-resize':edge==='corner'?'nwse-resize':'ns-resize'}}><rect x={x-scale()*12} y={y-scale()*12} width={scale()*24} height={scale()*24} fill="transparent"/><rect x={x-scale()*4} y={y-scale()*4} width={scale()*8} height={scale()*8} fill="white" stroke="#4f46e5" strokeWidth={scale()*1.5}/></g>)}
 {tool==='copy'&&focused&&!ghost&&([['left',focused.x,focused.y+focused.h/2],['right',focused.x+focused.w,focused.y+focused.h/2],['up',focused.x+focused.w/2,focused.y],['down',focused.x+focused.w/2,focused.y+focused.h]] as [Dir,number,number][]).map(([dir,x,y])=><g key={dir} role="button" aria-label={'Copy '+dir} style={{cursor:'pointer'}} onPointerDown={e=>{e.stopPropagation();duplicate(dir);}}><circle cx={x} cy={y} r={radius} fill="#4f46e5" stroke="white" strokeWidth={scale()*1.5}/><path d={'M'+(x-radius*.45)+' '+(y-radius*.35)+'h'+radius*.65+'v'+radius*.65+'h-'+radius*.65+'z M'+(x-radius*.15)+' '+(y-radius*.65)+'h'+radius*.65+'v'+radius*.65} stroke="white" strokeWidth={scale()*1.7} fill="none" pointerEvents="none"/></g>)}
 </svg><div dir="rtl" className={'absolute top-2 left-2 rounded-lg border border-slate-200 bg-white/95 px-3 py-2 text-xs shadow-sm '+(bad?'text-red-700':'text-slate-600')}>{bad?'قطعه خارج از ورق یا دارای تداخل است':l.pieces.length+' قطعه'} · {Math.round(l.pieces.reduce((s,p)=>s+(outside(p,l)?0:p.w*p.h),0)/l.width/l.height*100)}٪ {picked.length>1?' · '+picked.length+' انتخاب شده':''}</div>
 {selected&&<div className="absolute top-2 right-2 rounded-lg border border-slate-200 bg-white shadow-sm flex items-center gap-2 p-2 text-xs" dir="ltr">{field('w')} × {field('h')} mm</div>}
 </div></div></section>;
}
