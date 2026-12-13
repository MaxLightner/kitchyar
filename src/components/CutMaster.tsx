import React,{useState,useRef,useEffect} from 'react';
import {ArrowLeft,Copy,MousePointer2,RotateCw,Trash2,Undo2,Redo2,Magnet,Download,Plus,Maximize2} from 'lucide-react';
import {type CutLayout,type CutPiece,outside,legal,settle,snap,validLayout,cutPdf} from '../cad/cutMaster';
const btn='h-9 px-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-35 inline-flex items-center justify-center gap-1 text-sm shrink-0';
const initial:CutLayout={width:3630,height:1810,kerf:8,pieces:[]};
const num=(v:string,min=1)=>Math.max(min,Math.min(100000,Math.round(Number(v)||min)));
const read=(key:string):CutLayout=>{try{const l=JSON.parse(localStorage.getItem(key)||'null');if(l&&l.width>0&&l.height>0&&l.kerf>=0&&Array.isArray(l.pieces)&&l.pieces.every((p:CutPiece)=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.w>0&&p.h>0))return l;}catch{}return initial;};
type Dir='left'|'right'|'up'|'down';
export function CutMaster({onClose,projectId}:{onClose:()=>void;projectId:string}){
 const key='kitchyar-cut-v1:'+projectId;
 const [l,setL]=useState(()=>read(key)),[undo,setUndo]=useState<CutLayout[]>([]),[redo,setRedo]=useState<CutLayout[]>([]);
 const [sel,setSel]=useState<number|null>(null),[copyMode,setCopyMode]=useState(false),[snapping,setSnapping]=useState(true);
 const [w,setW]=useState('600'),[h,setH]=useState('720'),[zoom,setZoom]=useState(1),[pan,setPan]=useState({x:0,y:0});
 const [ghost,setGhost]=useState<CutPiece|null>(null);
 const svg=useRef<SVGSVGElement>(null);
 const [viewport,setViewport]=useState({w:800,h:500});
 useEffect(()=>{const el=svg.current;if(!el)return;const ro=new ResizeObserver(()=>setViewport({w:Math.max(1,el.clientWidth),h:Math.max(1,el.clientHeight)}));ro.observe(el);return()=>ro.disconnect();},[]);
 const drag=useRef<{id:number;piece:CutPiece;start:{x:number;y:number};current:CutPiece}|null>(null);
 const panning=useRef<{id:number;x:number;y:number;pan:{x:number;y:number}}|null>(null);
 const touches=useRef(new Map<number,{x:number;y:number}>());const pinch=useRef<{d:number;z:number}|null>(null);
 const nextId=()=>Math.max(0,...l.pieces.map(p=>p.id))+1;
 const selected=l.pieces.find(p=>p.id===sel);
 const commit=(next:CutLayout)=>{setUndo(u=>[...u.slice(-79),l]);setRedo([]);setL(next);};
 const undoOne=()=>{if(!undo.length)return;setRedo(r=>[l,...r]);setL(undo[undo.length-1]);setUndo(u=>u.slice(0,-1));};
 const redoOne=()=>{if(!redo.length)return;setUndo(u=>[...u,l]);setL(redo[0]);setRedo(r=>r.slice(1));};
 useEffect(()=>{try{localStorage.setItem(key,JSON.stringify(l));}catch{}},[l,key]);
 const replace=(p:CutPiece)=>commit({...l,pieces:l.pieces.map(q=>q.id===p.id?p:q)});
 const add=()=>{const p=settle({id:nextId(),x:0,y:0,w:num(w),h:num(h)},l.pieces,l.kerf);commit({...l,pieces:[...l.pieces,p]});setSel(p.id);};
 const duplicate=(dir:Dir)=>{if(!selected)return;const p={...selected,id:nextId(),x:selected.x+(dir==='left'?-selected.w-l.kerf:dir==='right'?selected.w+l.kerf:0),y:selected.y+(dir==='up'?-selected.h-l.kerf:dir==='down'?selected.h+l.kerf:0)};const q=settle(p,l.pieces,l.kerf,dir);commit({...l,pieces:[...l.pieces,q]});setSel(q.id);};
 const rotate=()=>{if(selected)replace(settle({...selected,w:selected.h,h:selected.w},l.pieces,l.kerf));};
 const remove=()=>{if(selected){commit({...l,pieces:l.pieces.filter(p=>p.id!==sel)});setSel(null);}};
 useEffect(()=>{const fn=(e:KeyboardEvent)=>{if(e.target instanceof HTMLInputElement||e.target instanceof HTMLTextAreaElement||e.target instanceof HTMLSelectElement)return;if(e.key==='Tab'&&selected){e.preventDefault();e.stopImmediatePropagation();rotate();}else if(e.key==='Delete'&&selected){e.preventDefault();e.stopImmediatePropagation();remove();}else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();e.stopImmediatePropagation();e.shiftKey?redoOne():undoOne();}};window.addEventListener('keydown',fn,true);return()=>window.removeEventListener('keydown',fn,true);});
 const all=l.pieces;const minX=Math.min(0,...all.map(p=>p.x)),minY=Math.min(0,...all.map(p=>p.y)),maxX=Math.max(l.width,...all.map(p=>p.x+p.w)),maxY=Math.max(l.height,...all.map(p=>p.y+p.h));
 // Fixed fit based on sheet; overflow is included on explicit fit, not during dragging.
 const fit=()=>{const ww=maxX-minX+500,hh=maxY-minY+500;setZoom(Math.min((l.width+600)/ww,(l.height+600)/hh));setPan({x:(minX+maxX-l.width)/2,y:(minY+maxY-l.height)/2});};
 const vw=(l.width+600)/zoom,vh=(l.height+600)/zoom;
 const vb={x:(l.width-vw)/2+pan.x,y:(l.height-vh)/2+pan.y,w:vw,h:vh};
 const scale=()=>Math.max(vw/viewport.w,vh/viewport.h);
 const point=(x:number,y:number)=>{const s=svg.current;if(!s)return{x:0,y:0};const m=s.getScreenCTM();if(!m)return{x:0,y:0};const p=new DOMPoint(x,y).matrixTransform(m.inverse());return{x:p.x,y:p.y};};
 const start=(e:React.PointerEvent,p?:CutPiece)=>{if(e.button!==0&&e.button!==1)return;e.stopPropagation();const s=svg.current!;s.setPointerCapture(e.pointerId);touches.current.set(e.pointerId,{x:e.clientX,y:e.clientY});if(touches.current.size===2){const [a,b]=[...touches.current.values()];pinch.current={d:Math.hypot(a.x-b.x,a.y-b.y),z:zoom};drag.current=null;setGhost(null);panning.current=null;return;}if(p&&e.button===0){setSel(p.id);drag.current={id:e.pointerId,piece:p,start:point(e.clientX,e.clientY),current:p};}else{setSel(null);panning.current={id:e.pointerId,x:e.clientX,y:e.clientY,pan};}};
 const move=(e:React.PointerEvent)=>{if(touches.current.has(e.pointerId))touches.current.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pinch.current&&touches.current.size===2){const [a,b]=[...touches.current.values()];setZoom(Math.max(.1,Math.min(12,pinch.current.z*Math.hypot(a.x-b.x,a.y-b.y)/Math.max(1,pinch.current.d))));return;}const d=drag.current;if(d&&d.id===e.pointerId){const pt=point(e.clientX,e.clientY);let p={...d.piece,x:Math.round(d.piece.x+pt.x-d.start.x),y:Math.round(d.piece.y+pt.y-d.start.y)};if(snapping)p=snap(p,l,scale()*10);d.current=p;setGhost(p);}else if(panning.current?.id===e.pointerId){const p=panning.current;setPan({x:p.pan.x-(e.clientX-p.x)*scale(),y:p.pan.y-(e.clientY-p.y)*scale()});}};
 const end=(e:React.PointerEvent,cancel=false)=>{touches.current.delete(e.pointerId);if(touches.current.size<2)pinch.current=null;const d=drag.current;if(d?.id===e.pointerId){if(!cancel&&(d.current.x!==d.piece.x||d.current.y!==d.piece.y))replace(settle(d.current,l.pieces,l.kerf));drag.current=null;setGhost(null);}if(panning.current?.id===e.pointerId)panning.current=null;};
 const changeSheet=(field:'width'|'height'|'kerf',v:number)=>{if(v===l[field])return;let next={...l,[field]:v};if(field==='kerf'){const pieces:CutPiece[]=[];for(const p of l.pieces)pieces.push(settle(p,pieces,v));next={...next,pieces};}commit(next);};
 const display=l.pieces.map(p=>ghost?.id===p.id?ghost:p);
 const bad=display.some(p=>outside(p,l)||!legal(p,display,l.kerf));
 const focused=display.find(p=>p.id===sel);
 const fs=Math.max(8,scale()*13),radius=scale()*13;
 const exportPdf=()=>{const u=URL.createObjectURL(cutPdf(l));const a=document.createElement('a');a.href=u;a.download='kitchyar-cut-master.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(u),10000);};
 return <section className="absolute inset-0 z-[80] bg-slate-50 flex flex-col text-slate-800" data-testid="cut-master" dir="rtl">
 <header className="flex items-center gap-2 px-2 py-1 bg-white border-b border-slate-200"><button className={btn} onClick={onClose}><ArrowLeft size={16}/> بازگشت</button><b>Cut Master</b><button className={btn} onClick={undoOne} disabled={!undo.length} title="بازگشت"><Undo2 size={17}/></button><button className={btn} onClick={redoOne} disabled={!redo.length} title="تکرار"><Redo2 size={17}/></button><button className={btn+' ms-auto'} disabled={!!ghost||!validLayout(l)} onClick={exportPdf}><Download size={16}/> PDF</button></header>
 <div className="bg-white border-b flex flex-wrap items-center justify-center gap-3 py-2 px-2">
 <div className="grid grid-cols-[auto_100px] grid-rows-[auto_44px] items-center gap-1" dir="ltr"><input className="col-start-2 w-full text-center border rounded" aria-label="طول قطعه" type="number" min="1" value={w} onChange={e=>setW(e.target.value)}/><input className="w-20 text-center border rounded" aria-label="عرض قطعه" type="number" min="1" value={h} onChange={e=>setH(e.target.value)}/><div className="border-2 border-indigo-500 bg-indigo-50 h-full"/></div><button className={btn} onClick={add}><Plus size={17}/> افزودن قطعه</button>
 <div className="flex flex-wrap gap-2 items-center text-xs">{(['width','height','kerf'] as const).map((f,i)=><label key={f}>{['طول ورق','عرض ورق','فاصله تیغ'][i]} <input key={l[f]} className="w-20 rounded border p-1 text-center" type="number" min={f==='kerf'?0:1} defaultValue={l[f]} onBlur={e=>changeSheet(f,num(e.target.value,f==='kerf'?0:1))} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}/></label>)} mm</div></div>
 <div className="flex flex-1 min-h-0" dir="rtl"><aside className="flex flex-col gap-1 p-1 bg-white border-l border-slate-200 overflow-y-auto">
 <button className={btn+(!copyMode?' !bg-indigo-600 !text-white':'')} title="انتخاب" onClick={()=>setCopyMode(false)}><MousePointer2 size={18}/></button>
 <button className={btn+(copyMode?' !bg-indigo-600 !text-white':'')} title="کپی" aria-pressed={copyMode} onClick={()=>setCopyMode(v=>!v)}><Copy size={18}/></button>
 <button className={btn} disabled={!selected} onClick={rotate} title="چرخش ۹۰ درجه (Tab)"><RotateCw size={18}/></button><button className={btn} disabled={!selected} onClick={remove} title="حذف"><Trash2 size={18}/></button>
 <button className={btn+(snapping?' !bg-indigo-600 !text-white':'')} aria-pressed={snapping} title="اسنپ" onClick={()=>setSnapping(v=>!v)}><Magnet size={18}/></button><button className={btn} title="نمایش همه" onClick={fit}><Maximize2 size={18}/></button>
 </aside><div className="relative flex-1 min-w-0 bg-slate-100" dir="ltr">
 <svg ref={svg} className="w-full h-full touch-none select-none" viewBox={vb.x+' '+vb.y+' '+vb.w+' '+vb.h} onPointerDown={e=>start(e)} onPointerMove={move} onPointerUp={e=>end(e)} onPointerCancel={e=>end(e,true)} onWheel={e=>setZoom(z=>Math.max(.1,Math.min(12,z*Math.exp(-e.deltaY*.0015))))}>
 <defs><pattern id="cutgrid" width="100" height="100" patternUnits="userSpaceOnUse"><path d="M100 0H0V100" stroke="#dbe3ed" strokeWidth="2" fill="none"/></pattern></defs>
 <rect x={vb.x} y={vb.y} width={vb.w} height={vb.h} fill="url(#cutgrid)"/>
 <rect width={l.width} height={l.height} fill="#fff" stroke={bad?'#dc2626':'#64748b'} strokeWidth={scale()*2} strokeDasharray={scale()*8+' '+scale()*5}/>
 <g fontSize={fs} fill="#475569" pointerEvents="none"><text x={l.width/2} y={-fs} textAnchor="middle">{l.width} mm</text><text x={-fs} y={l.height/2} textAnchor="end">{l.height}</text></g>
 {display.map(p=>{const invalid=outside(p,l)||!legal(p,display,l.kerf);return <g key={p.id} onPointerDown={e=>start(e,p)} style={{cursor:'move'}}><rect x={p.x} y={p.y} width={p.w} height={p.h} fill={invalid?'#fecaca':p.id===sel?'#c7d2fe':'#e2e8f0'} stroke={invalid?'#dc2626':p.id===sel?'#4f46e5':'#64748b'} strokeWidth={scale()*(p.id===sel?2:1)}/><text x={p.x+p.w/2} y={p.y+p.h/2} textAnchor="middle" dominantBaseline="middle" fontSize={Math.min(fs,p.w/9,p.h/3)} pointerEvents="none" fill="#1e293b">{p.w} × {p.h}</text></g>;})}
 {focused&&<g pointerEvents="none" stroke="#0f766e" fill="#0f766e" fontSize={fs} strokeWidth={scale()}><path d={'M'+(focused.x+focused.w)+' '+(focused.y+focused.h/2)+'H'+l.width+' M'+(focused.x+focused.w/2)+' '+(focused.y+focused.h)+'V'+l.height} strokeDasharray={scale()*5+' '+scale()*3} fill="none"/><text stroke="none" x={(focused.x+focused.w+l.width)/2} y={focused.y+focused.h/2-fs*.4} textAnchor="middle">{Math.round(l.width-focused.x-focused.w)} mm</text><text stroke="none" x={focused.x+focused.w/2+fs*.5} y={(focused.y+focused.h+l.height)/2}>{Math.round(l.height-focused.y-focused.h)} mm</text></g>}
 {copyMode&&focused&&!ghost&&([['left',focused.x,focused.y+focused.h/2],['right',focused.x+focused.w,focused.y+focused.h/2],['up',focused.x+focused.w/2,focused.y],['down',focused.x+focused.w/2,focused.y+focused.h]] as [Dir,number,number][]).map(([dir,x,y])=><g key={dir} role="button" aria-label={'Copy '+dir} style={{cursor:'pointer'}} onPointerDown={e=>{e.stopPropagation();duplicate(dir);}}><circle cx={x} cy={y} r={radius} fill="#4f46e5" stroke="white" strokeWidth={scale()*1.5}/><path d={'M'+(x-radius*.45)+' '+(y-radius*.35)+'h'+radius*.65+'v'+radius*.65+'h-'+radius*.65+'z M'+(x-radius*.15)+' '+(y-radius*.65)+'h'+radius*.65+'v'+radius*.65} stroke="white" strokeWidth={scale()*1.7} fill="none" pointerEvents="none"/></g>)}
 </svg><div dir="rtl" className={'absolute top-2 left-2 rounded bg-white px-2 py-1 text-xs shadow '+(bad?'text-red-700':'text-slate-600')}>{bad?'قطعه خارج از ورق یا دارای تداخل است':l.pieces.length+' قطعه'} · {Math.round(l.pieces.reduce((s,p)=>s+(outside(p,l)?0:p.w*p.h),0)/l.width/l.height*100)}٪</div></div></div></section>;
}
