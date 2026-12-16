import React,{useState,useRef,useEffect} from 'react';
import {ArrowLeft,Copy,MousePointer2,Move,RotateCw,Trash2,Undo2,Redo2,Magnet,Download,Plus,Maximize2,ZoomIn,Scissors,Mic,MicOff,GripHorizontal,Pencil} from 'lucide-react';
import type {SelectionMode} from '../cad/types';
import {type CutLayout,type CutPiece,outside,legal,settle,snap,settleGroup,snapGroup,sheetClearances,validLayout,cutPdf,CUT_EDGES,CUT_OPERATIONS,type CutEdge,type CutOperation,operationTotals,operationLength,toggleCutOperation,rotateCutPiece,grooveFits,GROOVE_OFFSET_MM,GROOVE_WIDTH_MM} from '../cad/cutMaster';
const btn='h-11 px-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-35 inline-flex items-center justify-center gap-1.5 text-base font-semibold shrink-0 transition';
const rail=(on=false)=>'relative w-full h-11 rounded-lg border inline-flex items-center justify-center transition active:scale-95 shrink-0 disabled:opacity-35 '+(on?'bg-indigo-600 border-indigo-600 text-white shadow-sm':'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100');
const initial:CutLayout={width:3630,height:1810,kerf:8,pieces:[],grooveOffset:GROOVE_OFFSET_MM,grooveWidth:GROOVE_WIDTH_MM};
const latin=(v:string)=>v.replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/٫/g,'.').replace(/٬/g,'');
const num=(v:string,min=1)=>{const n=Number(latin(v));return Math.max(min,Math.min(100000,Math.round(Number.isFinite(n)?n:min)));};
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
type SpeechResultEvent={results:ArrayLike<ArrayLike<{transcript:string}>>};
type Recognition={lang:string;continuous:boolean;interimResults:boolean;onresult:((e:SpeechResultEvent)=>void)|null;onerror:((e:{error:string})=>void)|null;onend:(()=>void)|null;start:()=>void;stop:()=>void;abort:()=>void};
type RecognitionWindow=Window&{SpeechRecognition?:new()=>Recognition;webkitSpeechRecognition?:new()=>Recognition};
type VoiceTarget={id:number;field:'w'|'h'|'both'}|{field:'add'};

const faNumbers:Record<string,number>={صفر:0,یک:1,یه:1,دو:2,سه:3,چهار:4,پنج:5,شش:6,شیش:6,هفت:7,هشت:8,نه:9,ده:10,یازده:11,دوازده:12,سیزده:13,چهارده:14,پانزده:15,شانزده:16,هفده:17,هجده:18,نوزده:19,بیست:20,سی:30,چهل:40,پنجاه:50,شصت:60,هفتاد:70,هشتاد:80,نود:90,صد:100,یکصد:100,دویست:200,سیصد:300,چهارصد:400,پانصد:500,ششصد:600,شیشصد:600,هفتصد:700,هشتصد:800,نهصد:900};
function spokenNumbers(transcript:string):number[]{
 const tokens=latin(transcript).replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/‌/g,' ').match(/\d+(?:\.\d+)?|[\u0600-\u06ff]+/g)||[];
 const values:number[]=[];let total=0,part=0,has=false,joined=false;
 const flush=()=>{if(has)values.push(total+part);total=0;part=0;has=false;joined=false;};
 for(const token of tokens){
  if(/^\d/.test(token)){flush();values.push(Number(token));continue;}
  if(token==='و'){joined=true;continue;}
  if(token==='هزار'){total+=(part||1)*1000;part=0;has=true;joined=true;continue;}
  if(Object.prototype.hasOwnProperty.call(faNumbers,token)){
   if(token==='صد'&&has&&part>0&&part<10){part*=100;joined=false;continue;}
   if(has&&!joined)flush();
   part+=faNumbers[token];has=true;joined=false;continue;
  }
  flush();
 }
 flush();return values;
}
function voiceDimensions(text:string):number[]{
 const normalized=latin(text).replace(/میلی[‌ ]?متر/g,'mm').replace(/سانتی[‌ ]?متر/g,'cm').replace(/متر/g,'m');
 // The Cut Master table is always in millimetres. Explicit centimetres are converted.
 const units=[...new Set(normalized.match(/\b(?:mm|cm|m)\b/gi)||[])];
 if(units.length>1)return []; // Do not silently mix centimetres and millimetres.
 const factor=units[0]==='cm'?10:units[0]==='m'?1000:1;
 return spokenNumbers(normalized).map(v=>v*factor);
}
function placeNewPiece(p:CutPiece,l:CutLayout):CutPiece{
 const xs=[0,...l.pieces.map(q=>q.x+q.w+l.kerf)],ys=[0,...l.pieces.map(q=>q.y+q.h+l.kerf)];
 for(const y of [...new Set(ys)].sort((a,b)=>a-b))for(const x of [...new Set(xs)].sort((a,b)=>a-b)){
  const q={...p,x,y};if(!outside(q,l)&&legal(q,l.pieces,l.kerf))return q;
 }
 return settle(p,l.pieces,l.kerf);
}
const opLabels:Record<CutOperation,string>={band:'نوار',miter:'فارسی',groove:'شیار'};
const opColors:Record<CutOperation,string>={band:'#0284c7',miter:'#ea580c',groove:'#7c3aed'};
const edgeLabels:Record<CutEdge,string>={top:'بالا',right:'راست',bottom:'پایین',left:'چپ'};
type OperationTool=CutOperation|'resize';
function edgeLine(e:CutEdge,x:number,y:number,w:number,h:number,i=0){
 return e==='top'?{x1:x,y1:y+i,x2:x+w,y2:y+i}:e==='bottom'?{x1:x,y1:y+h-i,x2:x+w,y2:y+h-i}:e==='left'?{x1:x+i,y1:y,x2:x+i,y2:y+h}:{x1:x+w-i,y1:y,x2:x+w-i,y2:y+h};
}
function Marks({piece,x,y,w,h,scale=1,offset,blade,stroke=2}:{piece:CutPiece;x:number;y:number;w:number;h:number;scale?:number;offset:number;blade:number;stroke?:number}){
 return <g pointerEvents="none">{CUT_OPERATIONS.flatMap(op=>CUT_EDGES.filter(e=>piece.operations?.[op]?.[e]).map(e=><line key={op+e} {...edgeLine(e,x,y,w,h,op==='groove'?(offset+blade/2)*scale:op==='miter'?stroke*2:0)} stroke={opColors[op]} strokeWidth={op==='groove'?Math.max(stroke*.7,blade*scale):stroke} strokeDasharray={op==='miter'?stroke*2+' '+stroke:undefined}/>))}</g>;
}
function OperationCell({piece,op}:{piece:CutPiece;op:CutOperation}){
 const edges=CUT_EDGES.filter(e=>piece.operations?.[op]?.[e]),length=operationLength(piece,op);
 return <div className="flex items-center justify-center gap-1" title={edges.map(e=>edgeLabels[e]).join('، ')||'بدون '+opLabels[op]}>
 <svg width="28" height="24" viewBox="0 0 28 24"><rect x="4" y="4" width="20" height="16" fill="#f8fafc" stroke="#cbd5e1"/>{edges.map(e=><line key={e} {...edgeLine(e,4,4,20,16,op==='groove'?3:0)} stroke={opColors[op]} strokeWidth="2.5" strokeDasharray={op==='miter'?'3 2':undefined}/>)}</svg><span className="text-sm font-bold" style={{color:length?opColors[op]:'#94a3b8'}}>{length||'–'}</span></div>;
}
function PiecePreview({piece,onResize,operation,onOperation,offset,blade}:{piece?:CutPiece;onResize:(w:number,h:number)=>void;operation:OperationTool;onOperation:(edge:CutEdge)=>void;offset:number;blade:number}){
 const drag=useRef<{x:number;y:number;w:number;h:number;scale:number;id:number}|null>(null);
 const svg=useRef<SVGSVGElement>(null);
 const [draft,setDraft]=useState<{w:number;h:number}|null>(null);
 useEffect(()=>{drag.current=null;setDraft(null);},[piece?.id]);
 if(!piece)return <div className="flex h-full min-h-0 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 text-sm text-slate-500">یک ردیف را انتخاب کنید</div>;
 const w=draft?.w??piece.w,h=draft?.h??piece.h;
 const factor=Math.min(220/w,118/h),rw=w*factor,rh=h*factor,x=(300-rw)/2,y=(170-rh)/2+5;
 return <div className="h-full min-h-0 flex flex-col rounded-lg border border-slate-200 bg-slate-50 overflow-hidden">
   <div className="flex shrink-0 justify-between items-center px-3 pt-2 text-sm font-bold text-slate-700"><span>پیش‌نمایش قطعه {piece.id}</span><bdi>{w} × {h} mm</bdi></div>
   <svg ref={svg} className="flex-1 min-h-0 w-full touch-none select-none" viewBox="0 0 300 185">
     <rect x={x} y={y} width={rw} height={rh} fill="#dbeafe" stroke="#4f46e5" strokeWidth="2"/>
     <Marks piece={piece} x={x} y={y} w={rw} h={rh} scale={factor} offset={offset} blade={blade} stroke={2.5}/>
     <g fill="#334155" fontSize="12" fontWeight="bold" pointerEvents="none"><text x={150} y={Math.max(12,y-8)} textAnchor="middle">{w} mm</text><text x={x+rw+9} y={y+rh/2} transform={'rotate(90 '+(x+rw+9)+' '+(y+rh/2)+')'} textAnchor="middle">{h} mm</text></g>
     {operation!=='resize'&&CUT_EDGES.map(edge=><line key={edge} {...edgeLine(edge,x,y,rw,rh)} stroke="transparent" strokeWidth={Math.min(20,Math.max(6,Math.min(rw,rh)/2))} pointerEvents="stroke" role="button" tabIndex={0} aria-label={opLabels[operation]+' لبه '+edgeLabels[edge]} aria-pressed={!!piece.operations?.[operation]?.[edge]} style={{cursor:'crosshair'}} onClick={()=>onOperation(edge)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onOperation(edge);}}}/>)}
     {operation==='resize'&&<rect x={x+rw-6} y={y+rh-6} width="12" height="12" rx="2" fill="white" stroke="#4f46e5" strokeWidth="2" style={{cursor:'nwse-resize'}}
       onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);const scale=(svg.current?.getScreenCTM()?.a??1)*factor;drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,w:piece.w,h:piece.h,scale:Math.max(.001,scale)};}}
       onPointerMove={e=>{const d=drag.current;if(!d||d.id!==e.pointerId)return;setDraft({w:Math.max(1,round(d.w+(e.clientX-d.x)/d.scale)),h:Math.max(1,round(d.h+(e.clientY-d.y)/d.scale))});}}
       onPointerUp={e=>{const d=drag.current;if(d?.id===e.pointerId){onResize(Math.max(1,round(d.w+(e.clientX-d.x)/d.scale)),Math.max(1,round(d.h+(e.clientY-d.y)/d.scale)));drag.current=null;setDraft(null);}}}
       onPointerCancel={()=>{drag.current=null;setDraft(null);}}/>}
   </svg>
 </div>;
}
export function CutMaster({onClose,projectId}:{onClose:()=>void;projectId:string}){
 const key='kitchyar-cut-v1:'+projectId;
 const [l,setL]=useState(()=>read(key)),[undo,setUndo]=useState<CutLayout[]>([]),[redo,setRedo]=useState<CutLayout[]>([]);
 const [ids,setIds]=useState<number[]>([]),[mode,setMode]=useState<SelectionMode>('single'),[tool,setTool]=useState<'select'|'move'|'copy'>('select'),[snapping,setSnapping]=useState(true);
 const [zoom,setZoom]=useState(1),[pan,setPan]=useState({x:0,y:0});
 const [topPct,setTopPct]=useState(55);
 const [operation,setOperation]=useState<OperationTool>('resize');
 const [blank,setBlank]=useState({w:'',h:''});
 const blankRef=useRef<HTMLInputElement>(null);
 const [armedDelete,setArmedDelete]=useState<string|null>(null);
 const armed=useRef<string|null>(null);
 const arm=(key:string|null)=>{armed.current=key;setArmedDelete(key);};
 useEffect(()=>{const cancel=(e:PointerEvent)=>{if(!(e.target instanceof Element)||e.target.closest('[data-delete-key]')?.getAttribute('data-delete-key')!==armed.current)arm(null);};const esc=(e:KeyboardEvent)=>{if(e.key==='Escape')arm(null);};document.addEventListener('pointerdown',cancel,true);document.addEventListener('keydown',esc,true);return()=>{document.removeEventListener('pointerdown',cancel,true);document.removeEventListener('keydown',esc,true);};},[]);
 const confirmDelete=(key:string,action:()=>void)=>{if(armed.current===key){arm(null);action();}else arm(key);};
 const offset=l.grooveOffset??GROOVE_OFFSET_MM,blade=l.grooveWidth??GROOVE_WIDTH_MM;
 const [dictation,setDictation]=useState('');
 const [showDictation,setShowDictation]=useState(false);
 const workspace=useRef<HTMLDivElement>(null),split=useRef<{id:number;y:number;pct:number;height:number}|null>(null);
 const recognition=useRef<Recognition|null>(null);
 const [listening,setListening]=useState(false),[voiceMessage,setVoiceMessage]=useState('');
 const voiceHandler=useRef<(text:string,target:VoiceTarget)=>void>(()=>{});
 const dictationTarget=useRef<VoiceTarget>({field:'add'});
 const rowRefs=useRef(new Map<number,HTMLTableRowElement>());
 useEffect(()=>()=>{recognition.current?.abort();},[]);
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
 const add=(dimensions:Array<[number,number]>)=>{
   const pieces=[...l.pieces];let id=nextId(),last=id;
   for(const [w,h] of dimensions){
     const p=placeNewPiece({id:id++,x:0,y:0,w,h},{...l,pieces});
     pieces.push(p);last=p.id;
   }
   commit({...l,pieces});setIds([last]);
 };
 const commitBlank=(field:'w'|'h',value:string)=>{
   const next={...blank,[field]:value},w=Number(latin(next.w)),h=Number(latin(next.h));
   if(next.w.trim()&&next.h.trim()&&Number.isFinite(w)&&Number.isFinite(h)&&w>=1&&h>=1){add([[num(next.w),num(next.h)]]);setBlank({w:'',h:''});requestAnimationFrame(()=>blankRef.current?.focus());}
   else setBlank(next);
 };
 const editDimensions=(id:number,w:number,h:number)=>{
   const p=l.pieces.find(p=>p.id===id);if(!p||p.w===w&&p.h===h)return;
   replace([settle({...p,w,h},l.pieces,l.kerf)]);
 };
 useEffect(()=>{if(ids.length===1)rowRefs.current.get(ids[0])?.scrollIntoView({block:'nearest'});},[ids]);
 voiceHandler.current=(transcript,target)=>{
   const values=voiceDimensions(transcript);
   const valid=values.length>0&&values.length<=100&&values.every(v=>Number.isFinite(v)&&v>=1&&v<=100000);
   if(!valid){setVoiceMessage('ابعاد قابل تشخیص نبود: '+transcript);return;}
   if(target.field==='add'){
     if(values.length%2!==0){setVoiceMessage('برای هر ردیف طول و عرض را با «در» بگویید: '+transcript);return;}
     const dims:Array<[number,number]>=[];
     for(let i=0;i<values.length;i+=2)dims.push([Math.round(values[i]),Math.round(values[i+1])]);
     add(dims);setVoiceMessage(dims.length+' ردیف ثبت شد: '+transcript);
   }else{
     const p=l.pieces.find(p=>p.id===target.id);
     if(!p){setVoiceMessage('ردیف دیگر موجود نیست.');return;}
     if(values.length!==(target.field==='both'?2:1)){setVoiceMessage('تعداد اندازه‌ها درست نیست: '+transcript);return;}
     editDimensions(p.id,target.field==='h'?p.w:Math.round(values[0]),target.field==='w'?p.h:Math.round(values[target.field==='both'?1:0]));
     setIds([p.id]);setVoiceMessage('ابعاد ردیف ثبت شد: '+transcript);
   }
 };
 const startVoice=(target:VoiceTarget)=>{
   dictationTarget.current=target;
   if(recognition.current){recognition.current.stop();return;}
   const win=window as RecognitionWindow,Ctor=win.SpeechRecognition||win.webkitSpeechRecognition;
   if(!Ctor){setShowDictation(true);setVoiceMessage('مرورگر از تایپ صوتی پشتیبانی نمی‌کند؛ Chrome را امتحان کنید.');return;}
   const rec=new Ctor();recognition.current=rec;rec.lang='fa-IR';rec.continuous=false;rec.interimResults=false;
   rec.onresult=e=>{const transcript=Array.from(e.results).map(r=>r[0]?.transcript??'').join(' ');voiceHandler.current(transcript,target);};
   rec.onerror=e=>{setShowDictation(true);setVoiceMessage(e.error==='not-allowed'?'مجوز میکروفون را در مرورگر فعال کنید.':e.error==='network'?'سرویس تشخیص گفتار مرورگر در دسترس نیست. از کادر تایپ صوتی سیستم استفاده کنید.':'تایپ صوتی ناموفق بود: '+e.error);};
   rec.onend=()=>{if(recognition.current===rec)recognition.current=null;setListening(false);};
   try{rec.start();setListening(true);setVoiceMessage(target.field==='add'?'طول و عرض قطعه‌ها را بگویید؛ مثلاً ۶۰۰ در ۷۲۰.':'ابعاد ردیف را بگویید.');}
   catch{recognition.current=null;setListening(false);setShowDictation(true);setVoiceMessage('میکروفون در دسترس نیست.');}
 };
 const duplicate=(dir:Dir)=>{if(!selected)return;const p={...selected,id:nextId(),x:selected.x+(dir==='left'?-selected.w-l.kerf:dir==='right'?selected.w+l.kerf:0),y:selected.y+(dir==='up'?-selected.h-l.kerf:dir==='down'?selected.h+l.kerf:0)};const q=settle(p,l.pieces,l.kerf,dir);commit({...l,pieces:[...l.pieces,q]});setIds([q.id]);};
 const rotate=()=>{if(selected)replace([settle(rotateCutPiece(selected),l.pieces,l.kerf)]);};
 const remove=()=>{if(picked.length){commit({...l,pieces:l.pieces.filter(p=>!ids.includes(p.id))});setIds([]);}};
 useEffect(()=>{const fn=(e:KeyboardEvent)=>{if(e.target instanceof HTMLInputElement||e.target instanceof HTMLTextAreaElement||e.target instanceof HTMLSelectElement)return;if(e.key==='Tab'&&selected){e.preventDefault();e.stopImmediatePropagation();rotate();}else if(e.key==='Delete'&&picked.length){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)confirmDelete('keyboard:'+ids.slice().sort().join(','),remove);}else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();e.stopImmediatePropagation();e.shiftKey?redoOne():undoOne();}else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='a'){e.preventDefault();setIds(l.pieces.map(p=>p.id));}};window.addEventListener('keydown',fn,true);return()=>window.removeEventListener('keydown',fn,true);});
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
 const display=l.pieces.map(p=>ghost?.find(q=>q.id===p.id)||p),bad=display.some(p=>outside(p,l)||!legal(p,display,l.kerf)||!grooveFits(p,offset,blade)),focused=selected?display.find(p=>p.id===selected.id):undefined;
 const fs=scale()*16,radius=scale()*12;
 const gaps=sheetClearances({...l,pieces:display});
 const dimension=(x1:number,y1:number,x2:number,y2:number,value:number,vertical=false)=>{const color=value<0?'#dc2626':'#0f766e',cx=(x1+x2)/2,cy=(y1+y2)/2;return <g pointerEvents="none" stroke={color} fill={color} strokeWidth={scale()*1.3}><path d={'M'+x1+' '+y1+'L'+x2+' '+y2} strokeDasharray={scale()*5+' '+scale()*3}/><path d={vertical?'M'+(x1-fs*.35)+' '+y1+'h'+fs*.7+' M'+(x2-fs*.35)+' '+y2+'h'+fs*.7:'M'+x1+' '+(y1-fs*.35)+'v'+fs*.7+' M'+x2+' '+(y2-fs*.35)+'v'+fs*.7}/><text x={cx+(vertical?fs*.6:0)} y={cy-(vertical?0:fs*.5)} textAnchor={vertical?'start':'middle'} dominantBaseline={vertical?'middle':'auto'} fontSize={fs} fontWeight="600" stroke="#fff" strokeWidth={scale()*3.5} paintOrder="stroke">{round(value)} mm</text></g>;};
 const exportPdf=()=>{const u=URL.createObjectURL(cutPdf(l));const a=document.createElement('a');a.href=u;a.download='kitchyar-cut-master.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(u),10000);};
 const field=(p:CutPiece,name:'w'|'h')=><input key={p.id+':'+name+':'+p[name]} className="w-full min-w-[50px] h-10 rounded-md border border-slate-300 bg-white px-2 text-center text-base font-medium tabular-nums" inputMode="numeric" dir="ltr" defaultValue={p[name]} aria-label={(name==='w'?'طول':'عرض')+' قطعه '+p.id} onFocus={()=>setIds([p.id])} onBlur={e=>{const v=latin(e.target.value.trim());if(!v||!Number.isFinite(Number(v))||Number(v)<1){e.target.value=String(p[name]);return;}const n=num(v);if(n!==p[name])editDimensions(p.id,name==='w'?n:p.w,name==='h'?n:p.h);}} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}/>;
 const deleteButton=(key:string,label:string,action:()=>void)=> <button type="button" data-delete-key={key} aria-label={armedDelete===key?'تأیید '+label:label} title={armedDelete===key?'برای حذف دوباره کلیک کنید':label} className={'inline-flex h-10 w-10 items-center justify-center rounded transition '+(armedDelete===key?'bg-red-600 text-white':'text-red-600 hover:bg-red-100')} onClick={e=>{e.stopPropagation();confirmDelete(key,action);}}><Trash2 size={armedDelete===key?30:20}/></button>;
 const changeGroove=(field:'grooveOffset'|'grooveWidth',v:string)=>{const n=Number(latin(v));if(Number.isFinite(n)&&n>0&&n<=1000)commit({...l,[field]:n});};
 return <section className="absolute inset-0 z-[80] bg-slate-50 flex flex-col text-slate-800" data-testid="cut-master" dir="rtl">
 <header className="flex flex-wrap items-center gap-1 px-2 py-1 bg-white border-b border-slate-200 shrink-0"><button className={btn} onClick={onClose}><ArrowLeft size={22}/> بازگشت</button><span className="inline-flex items-center gap-2 font-bold text-sm shrink-0 px-2"><Scissors size={24} className="text-indigo-600"/> Cut Master</span><button className={btn} onClick={undoOne} disabled={!undo.length} title="بازگشت"><Undo2 size={22}/></button><button className={btn} onClick={redoOne} disabled={!redo.length} title="تکرار"><Redo2 size={22}/></button><button className={btn+' ms-auto'} disabled={!!ghost||!validLayout(l)} onClick={exportPdf}><Download size={22}/> PDF</button></header>
 <div ref={workspace} className="flex min-h-0 flex-1 flex-col overflow-hidden">
 <div className="flex min-h-0 shrink-0 flex-col overflow-hidden" style={{height:topPct+'%'}}>
 <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-1 bg-white border-b border-slate-200 px-3 py-1.5">
   <strong className="text-sm">ورق کامل</strong>
   <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
     <span>ابعاد ورق (mm)</span>
     {(['width','height'] as const).map(f=><input aria-label={f==='width'?'طول ورق':'عرض ورق'} key={f+':'+l[f]} className="w-[82px] h-8 rounded-md border border-slate-300 text-center tabular-nums" inputMode="numeric" dir="ltr" defaultValue={l[f]} onBlur={e=>changeSheet(f,num(e.target.value))} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}/>)}
     <label className="flex items-center gap-1">فاصله تیغ <input aria-label="فاصله تیغ" key={l.kerf} className="w-16 h-8 rounded-md border border-slate-300 text-center tabular-nums" inputMode="numeric" dir="ltr" defaultValue={l.kerf} onBlur={e=>changeSheet('kerf',num(e.target.value,0))} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}/> mm</label>
   </div>
 </div>
 <div className="flex flex-1 min-h-0 flex-col" dir="rtl"><aside className="grid grid-cols-6 grid-rows-2 shrink-0 gap-1 bg-white p-1 border-b border-slate-200">
 <button className={rail()} disabled={!picked.length} title="زوم روی انتخاب" onClick={()=>fit(picked,false)}><ZoomIn size={24}/></button>
 <button className={rail(tool==='select')} title="انتخاب" onClick={()=>setTool('select')}><MousePointer2 size={24}/></button>
 <button className={rail(tool==='move')} title="جابه‌جایی و تغییر اندازه" onClick={()=>setTool('move')}><Move size={24}/></button>
 <button data-delete-key="rail" className={rail()+' '+(armedDelete==='rail'?'!bg-red-600 !text-white':'text-red-600')} disabled={!picked.length} onClick={()=>confirmDelete('rail',remove)} title={armedDelete==='rail'?'دوباره برای حذف':'حذف'}><Trash2 size={armedDelete==='rail'?32:24}/></button>
 <button className={rail(tool==='copy')} title="کپی جهت‌دار" aria-pressed={tool==='copy'} onClick={()=>setTool(v=>v==='copy'?'select':'copy')}><Copy size={24}/></button>
 <button className={rail()} disabled={!selected} onClick={rotate} title="چرخش ۹۰ درجه (Tab)"><RotateCw size={24}/></button>
 <button className={rail(snapping)} aria-pressed={snapping} title="اسنپ هوشمند" onClick={()=>setSnapping(v=>!v)}><Magnet size={24}/></button>
 <button className={rail()} title="نمایش همه" onClick={()=>fit()}><Maximize2 size={24}/></button>
 {(['add','single','subtract'] as const).map(m=><button type="button" key={m} aria-label={m==='add'?'افزودن به انتخاب':m==='single'?'انتخاب تکی':'کاستن از انتخاب'} title={m==='add'?'افزودن به انتخاب':m==='single'?'انتخاب تکی':'کاستن از انتخاب'} className={rail(mode===m)+' text-xl font-black'} onClick={()=>{setMode(m);setTool('select');}}>{m==='add'?'+':m==='single'?'●':'−'}</button>)}
 </aside><div className="relative flex-1 min-w-0 bg-slate-100" dir="ltr">
 <svg ref={svg} className="w-full h-full touch-none select-none" viewBox={vb.x+' '+vb.y+' '+vb.w+' '+vb.h} onPointerDown={e=>start(e)} onPointerMove={move} onPointerUp={e=>end(e)} onPointerCancel={e=>end(e,true)} onWheel={e=>setZoom(z=>Math.max(.05,Math.min(12,z*Math.exp(-e.deltaY*.0015))))}>
 <defs><pattern id="cutgrid" width="100" height="100" patternUnits="userSpaceOnUse"><path d="M100 0H0V100" stroke="#dbe3ed" strokeWidth="1.4" fill="none"/></pattern></defs>
 <rect x={vb.x} y={vb.y} width={vb.w} height={vb.h} fill="url(#cutgrid)"/>
 <rect width={l.width} height={l.height} fill="#fff" stroke={bad?'#dc2626':'#64748b'} strokeWidth={scale()*1.7} strokeDasharray={scale()*8+' '+scale()*5}/>
 <g fontSize={fs} fill="#475569" pointerEvents="none"><text x={l.width/2} y={-fs} textAnchor="middle">{l.width} mm</text><text x={-fs} y={l.height/2} textAnchor="end">{l.height} mm</text></g>
 {display.map(p=>{const invalid=outside(p,l)||!legal(p,display,l.kerf)||!grooveFits(p,offset,blade),active=ids.includes(p.id);return <g key={p.id} onPointerDown={e=>start(e,p)} style={{cursor:'move'}}><rect x={p.x} y={p.y} width={p.w} height={p.h} fill={invalid?'#fecaca':active?'#c7d2fe':'#e5ebf2'} stroke={invalid?'#dc2626':active?'#4338ca':'#8595aa'} strokeWidth={scale()*(active?3:1)}/><Marks piece={p} x={p.x} y={p.y} w={p.w} h={p.h} offset={offset} blade={blade} stroke={scale()*2.5}/><text x={p.x+p.w/2} y={p.y+p.h/2} textAnchor="middle" dominantBaseline="middle" fontSize={Math.min(fs,p.w/8,p.h*.68)} pointerEvents="none" fill="#243247">{p.w} × {p.h}</text>{p.w>fs*5&&p.h>fs*2&&<text x={p.x+p.w/2} y={p.y+p.h/2-fs*1.2} textAnchor="middle" fontSize={fs*.85} fontWeight="700" pointerEvents="none" fill="#475569">#{p.id}</text>}</g>;})}
 {gaps.right&&dimension(gaps.right.x+gaps.right.w,gaps.right.y+gaps.right.h/2,l.width,gaps.right.y+gaps.right.h/2,l.width-gaps.right.x-gaps.right.w)}
 {gaps.top&&dimension(gaps.top.x+gaps.top.w/2,gaps.top.y,gaps.top.x+gaps.top.w/2,0,gaps.top.y,true)}
 {gaps.left&&Math.abs(gaps.left.x)>.01&&dimension(gaps.left.x,gaps.left.y+gaps.left.h/2,0,gaps.left.y+gaps.left.h/2,gaps.left.x)}
 {gaps.bottom&&Math.abs(l.height-gaps.bottom.y-gaps.bottom.h)>.01&&dimension(gaps.bottom.x+gaps.bottom.w/2,gaps.bottom.y+gaps.bottom.h,gaps.bottom.x+gaps.bottom.w/2,l.height,l.height-gaps.bottom.y-gaps.bottom.h,true)}
 {focused&&tool!=='copy'&&mode==='single'&&!ghost&&([['left',focused.x,focused.y+focused.h/2],['right',focused.x+focused.w,focused.y+focused.h/2],['top',focused.x+focused.w/2,focused.y],['bottom',focused.x+focused.w/2,focused.y+focused.h],['corner',focused.x+focused.w,focused.y+focused.h]] as [Edge,number,number][]).map(([edge,x,y])=><g key={edge} onPointerDown={e=>start(e,focused,edge)} style={{cursor:edge==='left'||edge==='right'?'ew-resize':edge==='corner'?'nwse-resize':'ns-resize'}}><rect x={x-scale()*12} y={y-scale()*12} width={scale()*24} height={scale()*24} fill="transparent"/><rect x={x-scale()*4} y={y-scale()*4} width={scale()*8} height={scale()*8} fill="white" stroke="#4f46e5" strokeWidth={scale()*1.5}/></g>)}
 {tool==='copy'&&focused&&!ghost&&([['left',focused.x,focused.y+focused.h/2],['right',focused.x+focused.w,focused.y+focused.h/2],['up',focused.x+focused.w/2,focused.y],['down',focused.x+focused.w/2,focused.y+focused.h]] as [Dir,number,number][]).map(([dir,x,y])=><g key={dir} role="button" aria-label={'Copy '+dir} style={{cursor:'pointer'}} onPointerDown={e=>{e.stopPropagation();duplicate(dir);}}><circle cx={x} cy={y} r={radius} fill="#4f46e5" stroke="white" strokeWidth={scale()*1.5}/><path d={'M'+(x-radius*.45)+' '+(y-radius*.35)+'h'+radius*.65+'v'+radius*.65+'h-'+radius*.65+'z M'+(x-radius*.15)+' '+(y-radius*.65)+'h'+radius*.65+'v'+radius*.65} stroke="white" strokeWidth={scale()*1.7} fill="none" pointerEvents="none"/></g>)}
 </svg><div dir="rtl" className={'absolute top-2 left-2 rounded-lg border border-slate-200 bg-white/95 px-3 py-2 text-xs shadow-sm '+(bad?'text-red-700':'text-slate-600')}>{bad?'قطعه خارج از ورق، دارای تداخل یا شیار نامعتبر است':l.pieces.length+' قطعه'} · {Math.round(l.pieces.reduce((s,p)=>s+(outside(p,l)?0:p.w*p.h),0)/l.width/l.height*100)}٪ {picked.length>1?' · '+picked.length+' انتخاب شده':''}</div>
 </div></div></div>
 <div role="separator" aria-label="تغییر اندازه بخش ورق و جدول" aria-orientation="horizontal" aria-valuemin={32} aria-valuemax={76} aria-valuenow={Math.round(topPct)} tabIndex={0}
   className="h-4 shrink-0 cursor-row-resize touch-none bg-slate-200 hover:bg-indigo-200 border-y border-slate-300 flex items-center justify-center"
   onPointerDown={e=>{const height=workspace.current?.clientHeight;if(!height||e.button!==0)return;e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);split.current={id:e.pointerId,y:e.clientY,pct:topPct,height};}}
   onPointerMove={e=>{const d=split.current;if(d?.id===e.pointerId)setTopPct(Math.max(32,Math.min(76,d.pct+(e.clientY-d.y)*100/d.height)));}}
   onPointerUp={()=>{split.current=null;}} onPointerCancel={()=>{split.current=null;}} onLostPointerCapture={()=>{split.current=null;}}
   onDoubleClick={()=>setTopPct(55)} onKeyDown={e=>{if(e.key==='ArrowUp'||e.key==='ArrowDown'||e.key==='Home'){e.preventDefault();setTopPct(v=>e.key==='Home'?55:Math.max(32,Math.min(76,v+(e.key==='ArrowUp'?-4:4))));}}}><GripHorizontal size={18} className="text-slate-600"/></div>
 <div className="flex flex-1 min-h-0 min-w-0 gap-3 bg-white p-2 overflow-hidden" dir="ltr">
   <div className="flex min-w-0 flex-[3] flex-col gap-1" dir="rtl">
     <div className="grid grid-cols-3 gap-1 shrink-0">
       <strong className="flex items-center text-base col-span-3">جدول قطعات (mm) · {l.pieces.length} قطعه</strong>
       <button type="button" className={btn+(listening?' !bg-red-600 !text-white':'')} onClick={()=>startVoice({field:'add'})}>{listening?<MicOff size={22}/>:<Mic size={22}/>} صوتی</button>
       <button type="button" className={btn} onClick={()=>{dictationTarget.current={field:'add'};setShowDictation(v=>!v);}}>متن صوتی</button>
       <button type="button" disabled={!selected||listening} className={btn+' !px-1 min-w-0'} onClick={()=>{if(selected)startVoice({id:selected.id,field:'both'});}}><Mic size={22}/> ابعاد</button>
     </div>
     {voiceMessage&&<div role="status" className="text-sm text-slate-600 shrink-0" title={voiceMessage}>{voiceMessage}</div>}
     {showDictation&&<div className="flex gap-1 shrink-0"><input className="min-w-0 flex-1 border rounded px-2 text-base" value={dictation} onChange={e=>setDictation(e.target.value)} placeholder="۶۰۰ در ۷۲۰ (تایپ یا گفتار سیستم)" onKeyDown={e=>{if(e.key==='Enter'){voiceHandler.current(dictation,dictationTarget.current);setDictation('');}}}/><button className={btn} onClick={()=>{voiceHandler.current(dictation,dictationTarget.current);setDictation('');}}>ثبت</button></div>}
     <div className="flex-1 min-h-0 overflow-auto rounded-lg border border-slate-200">
       <table className="w-full border-collapse text-sm">
         <thead className="sticky top-0 z-10 bg-slate-100 text-slate-700">
           <tr className="bg-white border-b border-slate-200"><th colSpan={4} className="p-1 text-right font-bold">متراژ کل (متر)</th>{CUT_OPERATIONS.map(op=><th key={op} className="p-1 text-center" style={{color:opColors[op]}}><div>{opLabels[op]}</div><div className="font-black text-base tabular-nums" dir="ltr">{(operationTotals(display)[op]/1000).toFixed(3)}</div></th>)}</tr>
           <tr><th className="px-1 py-2 text-center">ردیف</th><th className="px-1 py-2 text-center">طول</th><th className="px-1 py-2 text-center">عرض</th><th className="px-1 py-2 text-center">حذف</th>{CUT_OPERATIONS.map(op=><th key={op} className="px-1 py-2 text-center">{opLabels[op]}</th>)}</tr>
         </thead>
         <tbody>{display.map(p=><tr ref={el=>{if(el)rowRefs.current.set(p.id,el);else rowRefs.current.delete(p.id);}} key={p.id} aria-selected={ids.includes(p.id)} onClick={()=>setIds([p.id])} className={'border-t border-slate-200 cursor-pointer '+(ids.includes(p.id)?'bg-indigo-100':'hover:bg-slate-50')}>
           <td className="px-1 text-center font-bold">{p.id}</td>
           <td className="p-1">{field(p,'w')}</td><td className="p-1">{field(p,'h')}</td>
           <td className="p-1 text-center">{deleteButton('row:'+p.id,'حذف ردیف '+p.id,()=>{commit({...l,pieces:l.pieces.filter(q=>q.id!==p.id)});setIds(v=>v.filter(id=>id!==p.id));})}</td>
           {CUT_OPERATIONS.map(op=><td key={op} className="p-1"><OperationCell piece={p} op={op}/></td>)}
         </tr>)}
         <tr className="border-t border-indigo-200 bg-indigo-50"><td className="px-1 text-center text-indigo-700"><Plus size={24} className="mx-auto"/></td>
          {(['w','h'] as const).map(field=><td key={field} className="p-1"><input ref={field==='w'?blankRef:undefined} aria-label={field==='w'?'طول قطعه جدید':'عرض قطعه جدید'} placeholder="—" className="w-full min-w-[50px] h-10 rounded-md border border-indigo-300 bg-white px-1 text-center text-base" inputMode="numeric" dir="ltr" value={blank[field]} onChange={e=>setBlank(v=>({...v,[field]:e.target.value}))} onFocus={()=>setIds([])} onBlur={e=>commitBlank(field,e.target.value)} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}/></td>)}
          <td colSpan={4} className="text-center text-slate-500">قطعه جدید</td></tr>
         </tbody>
       </table>
     </div>
   </div>
   <div className="flex flex-[2] min-w-[120px] min-h-0 flex-col gap-1" dir="rtl">
     <div className="grid grid-cols-2 grid-rows-2 gap-1 shrink-0" role="group" aria-label="ابزار لبه‌های قطعه">
       <button type="button" className={btn+' !px-1 '+(operation==='resize'?'!bg-slate-800 !text-white':'')} aria-pressed={operation==='resize'} onClick={()=>setOperation('resize')}><Move size={22}/> اندازه</button>
       {CUT_OPERATIONS.map(op=><button key={op} type="button" disabled={!selected} className={btn+' !px-1'} style={{background:operation===op?opColors[op]:undefined,color:operation===op?'white':opColors[op],borderColor:opColors[op]}} aria-pressed={operation===op} onClick={()=>setOperation(v=>v===op?'resize':op)}><Pencil size={22}/> {opLabels[op]}</button>)}
     </div>
     {operation==='groove'&&<div className="flex flex-wrap items-center gap-1 shrink-0 text-sm text-violet-800"><label>فاصله <input key={'o'+offset} inputMode="decimal" defaultValue={offset} onBlur={e=>changeGroove('grooveOffset',e.target.value)} className="w-14 h-8 rounded border text-center" dir="ltr"/></label><label>عرض <input key={'b'+blade} inputMode="decimal" defaultValue={blade} onBlur={e=>changeGroove('grooveWidth',e.target.value)} className="w-14 h-8 rounded border text-center" dir="ltr"/></label><span>mm</span></div>}
     <div className="flex-1 min-h-0"><PiecePreview piece={focused} operation={operation} offset={offset} blade={blade} onOperation={edge=>{if(selected&&operation!=='resize')replace([toggleCutOperation(selected,operation,edge)]);}} onResize={(w,h)=>{if(selected)editDimensions(selected.id,w,h);}}/></div>
   </div>
 </div>
 </div></section>;
}
