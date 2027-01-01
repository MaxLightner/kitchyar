import React,{useState,useRef,useEffect} from 'react';
import {ArrowLeft,Copy,MousePointer2,Move,RotateCw,Trash2,Undo2,Redo2,Magnet,Download,Plus,Maximize2,ZoomIn,Scissors,Mic,MicOff,GripHorizontal,Pencil,Calculator,Lock,ArrowLeftRight,ChevronLeft,ChevronRight,LayoutGrid} from 'lucide-react';
import {collectCutMasterParts} from '../cad/cutMasterIds';
import {cutFingerprint,cutGroupId,cutStorageBase,cutLayoutStamp} from '../cad/projectCutReport';
import type {ProjectState,SelectionMode} from '../cad/types';
import {type CutLayout,type CutPiece,outside,legal,settle,snap,settleGroup,snapGroup,sheetClearances,validLayout,cutPdf,CUT_EDGES,CUT_OPERATIONS,type CutEdge,type CutOperation,operationTotals,cutRowId,cutRows,canonicalCutPiece,orientCutPiece,normalizeCutOperations,toggleCutOperation,rotateCutPiece,grooveFits,GROOVE_OFFSET_MM,GROOVE_WIDTH_MM,sheetOf,sheetCount,smartCutRows,alignGrain,stockGrain} from '../cad/cutMaster';
import {solveWithPackingSolver} from '../cad/packingSolver';
import {findProductionAdjustment} from '../cad/productionOptimization';
const btn='h-9 px-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-35 inline-flex items-center justify-center gap-1.5 text-base font-semibold shrink-0 transition';
const rail=(on=false)=>'relative w-8 h-8 rounded-lg border inline-flex items-center justify-center transition active:scale-95 shrink-0 disabled:opacity-35 '+(on?'bg-indigo-600 border-indigo-600 text-white shadow-sm':'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100');
const initial:CutLayout={width:3630,height:1810,kerf:8,pieces:[],grooveOffset:GROOVE_OFFSET_MM,grooveWidth:GROOVE_WIDTH_MM};
const latin=(v:string)=>v.replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/٫/g,'.').replace(/٬/g,'');
const num=(v:string,min=1)=>{const n=Number(latin(v));return Math.max(min,Math.min(100000,Math.round(Number.isFinite(n)?n:min)));};
const read=(key:string):CutLayout=>{try{const l=JSON.parse(localStorage.getItem(key)||'null');if(l&&l.width>0&&l.height>0&&l.kerf>=0&&Array.isArray(l.pieces)&&l.pieces.every((p:CutPiece)=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.w>0&&p.h>0))return {...l,pieces:l.pieces.map(normalizeCutOperations)};}catch{}return initial;};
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
type RowField='quantity'|'w'|'h';
type VoiceTarget={id:number|'blank';field:RowField}|{field:'calculator'};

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
function voiceNumber(text:string):number|null{
 const clean=latin(text).replace(/ي/g,'ی').replace(/ك/g,'ک').trim().replace(/[.!؟،]+$/,'');
 if(!clean||!(/^[\d.\s]+$/.test(clean)||clean.split(/[\s‌]+/).every(t=>Object.prototype.hasOwnProperty.call(faNumbers,t)||t==='و'||t==='هزار')))return null;
 const values=spokenNumbers(clean);
 return values.length===1&&Number.isFinite(values[0])?values[0]:null;
}
function calculateSpoken(text:string):{expression:string;result:number}|null{
 const raw=latin(text).replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/(?:مساوی|برابر است با|چند می شود|چند میشه|چقدر میشود|چقدر می‌شود)[\s؟?]*$/,'').trim()
 .replace(/تقسیم\s*بر|تقسیم/g,' / ').replace(/ضرب\s*در|ضربدر|ضرب|در/g,' * ').replace(/به\s*علاوه|بعلاوه|به\s*اضافه|جمع/g,' + ').replace(/منهای|منها|منفی/g,' - ').replace(/×/g,' * ').replace(/÷/g,' / ').replace(/−/g,' - ').replace(/=/g,'').trim();
 const parts=raw.split(/([+*/-])/).map(t=>t.trim());
 if(!parts.length||parts.length>41)return null;
 let pos=0;
 const factor=():number=>{let sign=1;while(parts[pos]==='-'||parts[pos]==='+'){if(parts[pos++]==='-')sign=-sign;if(parts[pos]==='')pos++;}const value=voiceNumber(parts[pos++]||'');if(value===null)throw Error('number');return sign*value;};
 const term=():number=>{let v=factor();while(parts[pos]==='*'||parts[pos]==='/'){const op=parts[pos++],b=factor();v=op==='*'?v*b:v/b;}return v;};
 try{let result=term();while(parts[pos]==='+'||parts[pos]==='-'){const op=parts[pos++],b=term();result=op==='+'?result+b:result-b;}if(pos!==parts.length||!Number.isFinite(result))return null;const expression=parts.map(t=>/^[+*/-]$/.test(t)?t:String(voiceNumber(t)??'')).join(' ');return{expression,result:Math.round(result*1e9)/1e9};}catch{return null;}
}
function placeNewPiece(p:CutPiece,l:CutLayout,preferred=0):CutPiece{
 const n=sheetCount(l),trim=l.trim??0,oriented=alignGrain(p,stockGrain(l));
 const pages=[Math.max(0,Math.min(n-1,preferred)),...Array.from({length:n+1},(_,i)=>i).filter(i=>i!==Math.max(0,Math.min(n-1,preferred)))];
 for(const sheet of pages){
  const parts=l.pieces.filter(q=>sheetOf(q)===sheet),xs=[trim,...parts.map(q=>q.x+q.w+l.kerf)],ys=[trim,...parts.map(q=>q.y+q.h+l.kerf)];
  for(const y of [...new Set(ys)].sort((a,b)=>a-b))for(const x of [...new Set(xs)].sort((a,b)=>a-b)){
   const q={...oriented,x,y,sheet};if(x+q.w<=l.width-trim&&y+q.h<=l.height-trim&&legal(q,parts,l.kerf))return q;
  }
 }
 return {...oriented,sheet:l.pieces.length?n:0,x:trim,y:trim};
}
function GrainArrow({piece,x,y,w,h,stroke=2}:{piece:CutPiece;x:number;y:number;w:number;h:number;stroke?:number}){
 if(!piece.grain)return null;
 const horizontal=piece.grain==='horizontal',cx=x+w/2,cy=y+h*.23,len=Math.min(horizontal?w:h,Math.max(stroke*9,Math.min(w,h)*.45)),a=len*.5,b=Math.min(len*.22,stroke*3);
 const path=horizontal?`M ${cx-a} ${cy} H ${cx+a} m ${-b} ${-b} l ${b} ${b} l ${-b} ${b}`:`M ${cx} ${y+h/2-a} V ${y+h/2+a} m ${-b} ${-b} l ${b} ${b} l ${b} ${-b}`;
 return <path d={path} fill="none" stroke="#92400e" strokeWidth={stroke} strokeLinecap="round" pointerEvents="none"/>;
}
const opLabels:Record<CutOperation,string>={band:'نوار',miter:'فارسی',groove:'شیار'};
const opColors:Record<CutOperation,string>={band:'#0284c7',miter:'#ea580c',groove:'#7c3aed'};
const edgeLabels:Record<CutEdge,string>={top:'بالا',right:'راست',bottom:'پایین',left:'چپ'};
type OperationTool=CutOperation|'resize'|'grain';
function edgeLine(e:CutEdge,x:number,y:number,w:number,h:number,i=0){
 return e==='top'?{x1:x,y1:y+i,x2:x+w,y2:y+i}:e==='bottom'?{x1:x,y1:y+h-i,x2:x+w,y2:y+h-i}:e==='left'?{x1:x+i,y1:y,x2:x+i,y2:y+h}:{x1:x+w-i,y1:y,x2:x+w-i,y2:y+h};
}
function Marks({piece,x,y,w,h,scale=1,offset,blade,stroke=2}:{piece:CutPiece;x:number;y:number;w:number;h:number;scale?:number;offset:number;blade:number;stroke?:number}){
 return <g pointerEvents="none">{CUT_OPERATIONS.flatMap(op=>CUT_EDGES.filter(e=>piece.operations?.[op]?.[e]).map(e=><line key={op+e} {...edgeLine(e,x,y,w,h,op==='groove'?((piece.grooves?.find(g=>g.edge===e)?.offsetMm??offset)+(piece.grooves?.find(g=>g.edge===e)?.widthMm??blade)/2)*scale:0)} stroke={opColors[op]} strokeWidth={op==='groove'?Math.max(stroke*.7,(piece.grooves?.find(g=>g.edge===e)?.widthMm??blade)*scale):op==='band'?stroke*2:stroke*1.5} strokeDasharray={op==='miter'?stroke*2+' '+stroke:undefined}/>))}</g>;
}
function RowMarks({piece}:{piece:CutPiece}){
 return <svg className="absolute inset-0 h-full w-full pointer-events-none" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
 <rect x="1" y="1" width="98" height="38" rx="1" fill="none" stroke="#cbd5e1" strokeWidth="1" vectorEffect="non-scaling-stroke"/>
 {CUT_OPERATIONS.flatMap(op=>CUT_EDGES.filter(edge=>piece.operations?.[op]?.[edge]).map(edge=><line key={op+edge} {...edgeLine(edge,1,1,98,38,op==='groove'?4:0)} stroke={opColors[op]} strokeWidth={op==='band'?4:op==='miter'?3:2} vectorEffect="non-scaling-stroke" strokeDasharray={op==='miter'?'5 3':undefined}/>))}
 </svg>;
}
function PiecePreview({piece,onResize,operation,onOperation,onGrain,offset,blade}:{piece?:CutPiece;onResize:(w:number,h:number)=>void;operation:OperationTool;onOperation:(edge:CutEdge)=>void;onGrain:()=>void;offset:number;blade:number}){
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
     <Marks piece={piece} x={x} y={y} w={rw} h={rh} scale={factor} offset={offset} blade={blade} stroke={2.5}/><GrainArrow piece={piece} x={x} y={y} w={rw} h={rh}/>
     {operation==='grain'&&<rect x={x} y={y} width={rw} height={rh} fill="transparent" role="button" tabIndex={0} aria-label="تغییر جهت راه چوب" style={{cursor:'crosshair'}} onClick={onGrain} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onGrain();}}}/>}
     <g fill="#334155" fontSize="12" fontWeight="bold" pointerEvents="none"><text x={150} y={Math.max(12,y-8)} textAnchor="middle">{w} mm</text><text x={x+rw+9} y={y+rh/2} transform={'rotate(90 '+(x+rw+9)+' '+(y+rh/2)+')'} textAnchor="middle">{h} mm</text></g>
     {operation!=='resize'&&operation!=='grain'&&CUT_EDGES.map(edge=><line key={edge} {...edgeLine(edge,x,y,rw,rh)} stroke="transparent" strokeWidth={Math.min(20,Math.max(6,Math.min(rw,rh)/2))} pointerEvents="stroke" role="button" tabIndex={0} aria-label={opLabels[operation]+' لبه '+edgeLabels[edge]} aria-pressed={!!piece.operations?.[operation]?.[edge]} style={{cursor:'crosshair'}} onClick={()=>onOperation(edge)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onOperation(edge);}}}/>)}
     {operation==='resize'&&<rect x={x+rw-6} y={y+rh-6} width="12" height="12" rx="2" fill="white" stroke="#4f46e5" strokeWidth="2" style={{cursor:'nwse-resize'}}
       onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);const scale=(svg.current?.getScreenCTM()?.a??1)*factor;drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,w:piece.w,h:piece.h,scale:Math.max(.001,scale)};}}
       onPointerMove={e=>{const d=drag.current;if(!d||d.id!==e.pointerId)return;setDraft({w:Math.max(1,round(d.w+(e.clientX-d.x)/d.scale)),h:Math.max(1,round(d.h+(e.clientY-d.y)/d.scale))});}}
       onPointerUp={e=>{const d=drag.current;if(d?.id===e.pointerId){onResize(Math.max(1,round(d.w+(e.clientX-d.x)/d.scale)),Math.max(1,round(d.h+(e.clientY-d.y)/d.scale)));drag.current=null;setDraft(null);}}}
       onPointerCancel={()=>{drag.current=null;setDraft(null);}}/>}
   </svg>
   {!!piece.grooves?.length&&<div className="px-2 pb-1 text-xs text-violet-800" dir="rtl">{piece.grooves.map((g,i)=><div key={i}>{edgeLabels[g.edge]} {g.face?(g.face==='near'?'روی قطعه':'پشت قطعه'):''} · {g.offsetMm}/{g.widthMm}/{g.depthMm} mm · طول {g.lengthMm}</div>)}</div>}
 </div>;
}
type Material={id:string;name:string};
const defaultMaterials:Material[]=[{id:'default',name:'ورق MDF'},{id:'wood',name:'MDF طرح چوب'},{id:'gloss',name:'هایگلاس'},{id:'back',name:'فیبر پشتی'}];
export function CutMaster({onClose,projectId,project,onProductionAdjustment}:{onClose:()=>void;projectId:string;project:ProjectState;onProductionAdjustment?:(next:ProjectState)=>void}){
 const base=cutStorageBase(projectId),materialKey=base+':materials';
 const [materials,setMaterials]=useState<Material[]>(()=>{try{const v=JSON.parse(localStorage.getItem(materialKey)||'null');if(Array.isArray(v)&&v.length&&v.every(m=>typeof m.id==='string'&&typeof m.name==='string'))return v;}catch{}return defaultMaterials;});
 const [active,setActive]=useState(()=>{try{return localStorage.getItem(base+':active-material')||'default';}catch{return 'default';}});
 const [importVersion,setImportVersion]=useState(0);
 const [refreshRequest,setRefreshRequest]=useState(0);
 const lastRefresh=useRef(0);
 useEffect(()=>{
   const parts=collectCutMasterParts(project);
   const fingerprint=cutFingerprint(parts);
   const signatureKey=base+':project-parts-v4';
   const forced=lastRefresh.current!==refreshRequest;lastRefresh.current=refreshRequest;
   try{if(!forced&&localStorage.getItem(signatureKey)===fingerprint)return;}catch{}
   const groups=new Map<string,typeof parts>();
   for(const p of parts){const id=cutGroupId(p);const items=groups.get(id)||[];items.push(p);groups.set(id,items);}
   const generated:Material[]=[];let saved=true;
   for(const [id,items] of groups){
     generated.push({id,name:items[0].materialSig+' / '+items[0].thicknessMm+' mm'});
     const old=read(base+':'+id),sourceFingerprint=cutFingerprint(items);
     // Preserve optimized/manual layouts of unchanged material groups when another group changes.
     if(!forced&&old.sourceFingerprint===sourceFingerprint&&old.pieces.length===items.length)continue;
     const layout:CutLayout={...old,sourceFingerprint,pieces:[],hasGrain:items.some(p=>p.grain!=='none'),packingCertificate:undefined,smartLayoutStamp:undefined};
     const rowIds=new Map<string,number>();
     for(const [i,p] of items.entries()){
       const key=[p.widthMm,p.heightMm,p.grain,p.category,JSON.stringify(p.operations),JSON.stringify(p.grooves),p.miterAngle,JSON.stringify(p.profileMm)].join(':');
       const rowId=rowIds.get(key)??i+1;rowIds.set(key,rowId);
       const piece:CutPiece={id:i+1,rowId,x:0,y:0,w:p.widthMm,h:p.heightMm,grain:p.grain==='none'?undefined:p.grain,sourcePartId:p.id,label:p.label,operations:p.operations,grooves:p.grooves,miterAngle:p.miterAngle,materialSig:p.materialSig,thicknessMm:p.thicknessMm,profileMm:p.profileMm};
       layout.pieces.push(placeNewPiece(piece,layout));
     }
     try{localStorage.setItem(base+':'+id,JSON.stringify(layout));}catch{saved=false;}
   }
   setMaterials(prev=>[...generated,...prev.filter(m=>!m.id.startsWith('cad-'))]);
   if(generated.length)setActive(generated[0].id);
   setImportVersion(v=>v+1);
   try{if(saved)localStorage.setItem(signatureKey,fingerprint);}catch{}
 },[project,base,refreshRequest]);
  const selected=materials.find(m=>m.id===active)||materials[0];
 useEffect(()=>{try{localStorage.setItem(materialKey,JSON.stringify(materials));localStorage.setItem(base+':active-material',selected.id);}catch{}},[materials,selected.id,materialKey,base]);
 const addMaterial=()=>{const name=window.prompt('نام جنس ورق جدید')?.trim();if(!name)return;const id='m-'+crypto.randomUUID();setMaterials(v=>[...v,{id,name}]);setActive(id);};
 const renameMaterial=()=>{const name=window.prompt('نام جنس ورق',selected.name)?.trim();if(name)setMaterials(v=>v.map(m=>m.id===selected.id?{...m,name}:m));};
 return <CutMaterialEditor key={selected.id+":"+importVersion} storageKey={selected.id==='default'?base:base+':'+selected.id} onClose={onClose} onRefreshParts={()=>{if(window.confirm('محاسبه مجدد، چیدمان گروه‌های متریال پروژه را بازسازی می‌کند. ادامه می‌دهید؟')){localStorage.removeItem(base+':project-parts-v4');setRefreshRequest(v=>v+1);}}} material={selected} materials={materials} onMaterial={setActive} onAddMaterial={addMaterial} onRenameMaterial={renameMaterial} onOptimize={onProductionAdjustment&&selected.id.startsWith('cad-')?(layout)=>{
   const result=findProductionAdjustment(project,layout,selected.id);
   if(!result)return 'در محدودهٔ مجاز، کاهش تعداد ورق پیدا نشد.';
   const explanation=result.description+'؛ '+(Number.isFinite(result.before)?result.before+' ← '+result.after+' ورق':'قابل برش در '+result.after+' ورق')+'؛ تغییر فقط در قطعات تولیدی است. استحکام و اتصالات را قبل از تأیید بررسی کنید.';
   if(window.confirm(explanation+' اعمال در طرح؟')){onProductionAdjustment(result.next);return 'ابعاد تولیدی در طرح اصلاح شد؛ چیدمان هوشمند را اجرا کنید.';}
   return 'تغییر اعمال نشد.';
 }:undefined}/>;
}
function CutMaterialEditor({onClose,storageKey,material,materials,onMaterial,onAddMaterial,onRenameMaterial,onOptimize,onRefreshParts}:{onClose:()=>void;onRefreshParts:()=>void;storageKey:string;material:Material;materials:Material[];onMaterial:(id:string)=>void;onAddMaterial:()=>void;onRenameMaterial:()=>void;onOptimize?:(layout:CutLayout)=>string}){
 const key=storageKey;
 const [l,setL]=useState(()=>read(key)),[undo,setUndo]=useState<CutLayout[]>([]),[redo,setRedo]=useState<CutLayout[]>([]);
 const [ids,setIds]=useState<number[]>([]),[mode,setMode]=useState<SelectionMode>('single'),[tool,setTool]=useState<'select'|'move'|'copy'>('select'),[snapping,setSnapping]=useState(true);
 const [zoom,setZoom]=useState(1),[pan,setPan]=useState({x:0,y:0});
 const [topPct,setTopPct]=useState(55);
 const [page,setPage]=useState(0),[smart,setSmart]=useState(false);
 const [arrangeMessage,setArrangeMessage]=useState('');
 const [arranging,setArranging]=useState(false),arrangeAbort=useRef<AbortController|null>(null),latestLayout=useRef(l);latestLayout.current=l;
 useEffect(()=>()=>{arrangeAbort.current?.abort();},[]);
 const count=sheetCount(l),currentPage=Math.min(page,count-1);
 const [pageMotion,setPageMotion]=useState(0);
 const pageSwipe=useRef<number|null>(null);
 const goPage=(n:number)=>{const target=Math.max(0,Math.min(count-1,n));if(target!==currentPage){setPageMotion(target>currentPage?1:-1);setPage(target);setZoom(1);setPan({x:0,y:0});}};
 const [operation,setOperation]=useState<OperationTool>('resize');
 const [blank,setBlank]=useState({quantity:'1',w:'',h:''});
 const blankRef=useRef({quantity:'1',w:'',h:''});
 const [armedDelete,setArmedDelete]=useState<string|null>(null);
 const armed=useRef<string|null>(null);
 const arm=(key:string|null)=>{armed.current=key;setArmedDelete(key);};
 useEffect(()=>{const cancel=(e:PointerEvent)=>{if(!(e.target instanceof Element)||e.target.closest('[data-delete-key]')?.getAttribute('data-delete-key')!==armed.current)arm(null);};const esc=(e:KeyboardEvent)=>{if(e.key==='Escape')arm(null);};document.addEventListener('pointerdown',cancel,true);document.addEventListener('keydown',esc,true);return()=>{document.removeEventListener('pointerdown',cancel,true);document.removeEventListener('keydown',esc,true);};},[]);
 const confirmDelete=(key:string,action:()=>void)=>{if(armed.current===key){arm(null);action();}else arm(key);};
 const offset=l.grooveOffset??GROOVE_OFFSET_MM,blade=l.grooveWidth??GROOVE_WIDTH_MM;
 const [voiceMode,setVoiceMode]=useState(false);
 const [voiceCell,setVoiceCell]=useState<string|null>(null);
 const [calcOpen,setCalcOpen]=useState(false);
 const [calcResult,setCalcResult]=useState<{expression:string;result:number}|null>(null);
 const calcBox=useRef<HTMLDivElement>(null);
 const workspace=useRef<HTMLDivElement>(null),split=useRef<{id:number;y:number;pct:number;height:number}|null>(null);
 const recognition=useRef<Recognition|null>(null);
 const [listening,setListening]=useState(false),[voiceMessage,setVoiceMessage]=useState('');
 const voiceHandler=useRef<(text:string,target:VoiceTarget)=>void>(()=>{});
 const voiceEpoch=useRef(0);
 const rowRefs=useRef(new Map<number,HTMLDivElement>());
 useEffect(()=>()=>{recognition.current?.abort();},[]);
 const [ghost,setGhost]=useState<CutPiece[]|null>(null);
 const svg=useRef<SVGSVGElement>(null),[viewport,setViewport]=useState({w:800,h:500});
 useEffect(()=>{const el=svg.current;if(!el)return;const ro=new ResizeObserver(()=>setViewport({w:Math.max(1,el.clientWidth),h:Math.max(1,el.clientHeight)}));ro.observe(el);return()=>ro.disconnect();},[]);
 const drag=useRef<{id:number;start:Pt;pieces:CutPiece[];current:CutPiece[];edge?:Edge}|null>(null);
 const panning=useRef<{id:number;x:number;y:number;pan:Pt}|null>(null);
 const touches=useRef(new Map<number,Pt>()),pinch=useRef<{d:number;z:number}|null>(null);
 const picked=l.pieces.filter(p=>ids.includes(p.id)),selected=picked.length===1?picked[0]:picked.length&&picked.every(p=>cutRowId(p)===cutRowId(picked[0]))?picked[0]:undefined;
 const selectRow=(id:number)=>{const parts=l.pieces.filter(p=>cutRowId(p)===id);setIds(parts.map(p=>p.id));if(parts.length&&!parts.some(p=>sheetOf(p)===currentPage))goPage(sheetOf(parts[0]));};
 const commit=(next:CutLayout,keepCertificate=false)=>{setUndo(u=>[...u.slice(-79),l]);setRedo([]);setL(keepCertificate?{...next,smartLayoutStamp:cutLayoutStamp(next)}:{...next,packingCertificate:undefined,smartLayoutStamp:undefined});};
 const replace=(ps:CutPiece[])=>{
   const map=new Map(ps.map(p=>[p.id,p])),changed=new Map<number,CutPiece>();
   for(const p of ps){const old=l.pieces.find(q=>q.id===p.id);if(old&&(p.w!==old.w||p.h!==old.h||JSON.stringify(p.operations)!==JSON.stringify(old.operations)||p.grain!==old.grain))changed.set(cutRowId(p),canonicalCutPiece(p));}
   const fixed=l.pieces.map(p=>map.get(p.id)||p).filter(p=>!changed.has(cutRowId(p)));
   const updated=[...fixed];
   for(const p of l.pieces.filter(p=>changed.has(cutRowId(p)))){
     const source=changed.get(cutRowId(p))!,q=map.get(p.id)||p;
     const oriented=alignGrain(orientCutPiece(source,q.rowRotation??0),stockGrain(l));
     updated.push(settle({...q,w:oriented.w,h:oriented.h,operations:oriented.operations,grooves:oriented.grooves,grain:oriented.grain,rowRotation:oriented.rowRotation},updated,l.kerf));
   }
   const order=new Map(l.pieces.map((p,i)=>[p.id,i]));updated.sort((a,b)=>(order.get(a.id)??0)-(order.get(b.id)??0));
   commit({...l,pieces:updated});
 };
 const undoOne=()=>{if(!undo.length)return;setRedo(r=>[l,...r]);setL(undo[undo.length-1]);setUndo(u=>u.slice(0,-1));};
 const redoOne=()=>{if(!redo.length)return;setUndo(u=>[...u,l]);setL(redo[0]);setRedo(r=>r.slice(1));};
 useEffect(()=>{try{localStorage.setItem(key,JSON.stringify(l));}catch{}},[l,key]);
 const nextId=()=>Math.max(0,...l.pieces.map(p=>Math.max(p.id,cutRowId(p))))+1;
 const add=(w:number,h:number,quantity=1)=>{
   const pieces=[...l.pieces];let id=nextId();const rowId=id,newIds:number[]=[];
   for(let i=0;i<quantity;i++){
     const p=placeNewPiece({id:id++,rowId,x:0,y:0,w,h},{...l,pieces},currentPage);
     pieces.push(p);newIds.push(p.id);
   }
   commit({...l,pieces});setIds(newIds);if(newIds.length)setPage(sheetOf(pieces.find(p=>p.id===newIds[0])!));
 };
 const commitBlank=(field:RowField,value:string)=>{
   const next={...blankRef.current,[field]:value},w=Number(latin(next.w)),h=Number(latin(next.h)),q=Number(latin(next.quantity));
   if(next.w.trim()&&next.h.trim()&&Number.isFinite(w)&&Number.isFinite(h)&&w>=1&&h>=1&&Number.isInteger(q)&&q>=1&&q<=200){
     add(num(next.w),num(next.h),q);const empty={quantity:'1',w:'',h:''};blankRef.current=empty;setBlank(empty);
   }else{blankRef.current=next;setBlank(next);}
 };
 const editDimensions=(id:number,w:number,h:number)=>{
   const p=l.pieces.find(p=>cutRowId(p)===id);if(!p)return;
   const base=canonicalCutPiece(p);if(base.w===w&&base.h===h)return;
   replace([settle(orientCutPiece({...base,w,h},p.rowRotation??0),l.pieces,l.kerf)]);
 };
 const editQuantity=(rowId:number,quantity:number)=>{
   const group=l.pieces.filter(p=>cutRowId(p)===rowId);
   if(!group.length||quantity===group.length||quantity<1||quantity>200)return;
   const keep=group.slice(0,quantity),retained=new Set(keep.map(p=>p.id));
   const pieces=l.pieces.filter(p=>cutRowId(p)!==rowId||retained.has(p.id));
   let id=nextId();
   for(let n=group.length;n<quantity;n++){
     const p=placeNewPiece({...canonicalCutPiece(group[0]),id:id++,rowId,x:0,y:0},{...l,pieces},currentPage);pieces.push(p);keep.push(p);
   }
   commit({...l,pieces});setIds(keep.map(p=>p.id));
 };
 useEffect(()=>{const p=l.pieces.find(p=>ids.includes(p.id));if(p)rowRefs.current.get(cutRowId(p))?.scrollIntoView({block:'nearest'});},[ids]);
 const voiceKey=(target:VoiceTarget)=>target.field==='calculator'?'calculator':target.id+':'+target.field;
 const stopVoice=()=>{voiceEpoch.current++;recognition.current?.abort();recognition.current=null;setListening(false);setVoiceCell(null);};
 voiceHandler.current=(transcript,target)=>{
   if(target.field==='calculator'){
     const result=calculateSpoken(transcript);
     if(result){setCalcResult(result);setVoiceMessage('');}else setVoiceMessage('محاسبه قابل تشخیص نبود.');
     return;
   }
   const value=voiceNumber(transcript);
   if(value===null||!Number.isInteger(value)||value<1||value>(target.field==='quantity'?200:100000)){setVoiceMessage('فقط یک عدد معتبر بگویید.');return;}
   setVoiceMessage('');
   if(target.id==='blank'){commitBlank(target.field,String(value));return;}
   const p=l.pieces.find(p=>cutRowId(p)===target.id);if(!p)return;
   if(target.field==='quantity')editQuantity(target.id,value);
   else {const base=canonicalCutPiece(p);editDimensions(target.id,target.field==='w'?value:base.w,target.field==='h'?value:base.h);}
 };
 const startVoice=(target:VoiceTarget)=>{
   stopVoice();setVoiceMessage('');
   const epoch=voiceEpoch.current;
   const win=window as RecognitionWindow,Ctor=win.SpeechRecognition||win.webkitSpeechRecognition;
   if(!Ctor){setVoiceMessage('مرورگر از تشخیص گفتار پشتیبانی نمی‌کند.');return;}
   const rec=new Ctor();recognition.current=rec;rec.lang='fa-IR';rec.continuous=false;rec.interimResults=false;
   rec.onresult=e=>{if(epoch!==voiceEpoch.current)return;const transcript=Array.from(e.results).map(r=>r[0]?.transcript??'').join(' ');voiceHandler.current(transcript,target);};
   rec.onerror=e=>{if(epoch!==voiceEpoch.current)return;setVoiceMessage(e.error==='not-allowed'?'مجوز میکروفون را فعال کنید.':e.error==='network'?'سرویس تشخیص گفتار مرورگر در دسترس نیست.':'تشخیص گفتار: '+e.error);};
   rec.onend=()=>{if(epoch!==voiceEpoch.current)return;if(recognition.current===rec)recognition.current=null;setListening(false);setVoiceCell(null);};
   try{rec.start();setListening(true);setVoiceCell(voiceKey(target));}catch{recognition.current=null;setListening(false);setVoiceMessage('میکروفون در دسترس نیست.');}
 };
 useEffect(()=>{
   if(!calcOpen)return;
   const close=(e:PointerEvent)=>{if(e.target instanceof Node&&!calcBox.current?.contains(e.target)){stopVoice();setCalcOpen(false);setVoiceMessage('');}};
   document.addEventListener('pointerdown',close,true);return()=>document.removeEventListener('pointerdown',close,true);
 },[calcOpen]);
 const copyRow=(rowId:number)=>{const group=l.pieces.filter(p=>cutRowId(p)===rowId);if(!group.length)return;const parts=[...l.pieces];let id=nextId(),newRow=id;const added:number[]=[];for(const p of group){const copy=placeNewPiece({...canonicalCutPiece(p),id:id++,rowId:newRow,x:0,y:0},{...l,pieces:parts},currentPage);parts.push(copy);added.push(copy.id);}commit({...l,pieces:parts});setIds(added);setPage(sheetOf(parts.find(p=>p.id===added[0])!));};
 const duplicate=(dir:Dir)=>{if(!selected)return;const p={...selected,id:nextId(),rowId:cutRowId(selected),x:selected.x+(dir==='left'?-selected.w-l.kerf:dir==='right'?selected.w+l.kerf:0),y:selected.y+(dir==='up'?-selected.h-l.kerf:dir==='down'?selected.h+l.kerf:0)};const q=settle(p,l.pieces,l.kerf,dir);commit({...l,pieces:[...l.pieces,q]});setIds([q.id]);};
 const rotate=()=>{
   if(!selected||picked.some(p=>p.grain))return;
   const pickedIds=new Set(picked.map(p=>p.id)),parts=l.pieces.filter(p=>!pickedIds.has(p.id));
   for(const p of picked)parts.push(settle(rotateCutPiece(p),parts,l.kerf));
   const map=new Map(parts.map(p=>[p.id,p]));commit({...l,pieces:l.pieces.map(p=>map.get(p.id)!)});
 };
 const remove=()=>{if(picked.length){commit({...l,pieces:l.pieces.filter(p=>!ids.includes(p.id))});setIds([]);}};
 useEffect(()=>{const fn=(e:KeyboardEvent)=>{if(e.target instanceof HTMLInputElement||e.target instanceof HTMLTextAreaElement||e.target instanceof HTMLSelectElement)return;if(e.key==='Tab'&&selected){e.preventDefault();e.stopImmediatePropagation();rotate();}else if(e.key==='Delete'&&picked.length){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)confirmDelete('keyboard:'+ids.slice().sort().join(','),remove);}else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();e.stopImmediatePropagation();e.shiftKey?redoOne():undoOne();}else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='a'){e.preventDefault();setIds(l.pieces.map(p=>p.id));}};window.addEventListener('keydown',fn,true);return()=>window.removeEventListener('keydown',fn,true);});
 const fit=(parts=l.pieces.filter(p=>sheetOf(p)===currentPage),includeSheet=true)=>{const minX=Math.min(includeSheet?0:Infinity,...parts.map(p=>p.x)),minY=Math.min(includeSheet?0:Infinity,...parts.map(p=>p.y)),maxX=Math.max(includeSheet?l.width:-Infinity,...parts.map(p=>p.x+p.w)),maxY=Math.max(includeSheet?l.height:-Infinity,...parts.map(p=>p.y+p.h));if(!Number.isFinite(minX))return;const margin=includeSheet?500:Math.max(80,Math.max(maxX-minX,maxY-minY)*.2);setZoom(Math.max(.05,Math.min(12,(l.width+600)/(maxX-minX+margin),(l.height+600)/(maxY-minY+margin))));setPan({x:(minX+maxX-l.width)/2,y:(minY+maxY-l.height)/2});};
 const vw=(l.width+600)/zoom,vh=(l.height+600)/zoom,vb={x:(l.width-vw)/2+pan.x,y:(l.height-vh)/2+pan.y,w:vw,h:vh};
 const scale=()=>Math.max(vw/viewport.w,vh/viewport.h);
 const point=(x:number,y:number)=>{const m=svg.current?.getScreenCTM();if(!m)return{x:0,y:0};const p=new DOMPoint(x,y).matrixTransform(m.inverse());return{x:p.x,y:p.y};};
 const start=(e:React.PointerEvent,p?:CutPiece,edge?:Edge)=>{if(e.button!==0&&e.button!==1)return;e.stopPropagation();svg.current!.setPointerCapture(e.pointerId);touches.current.set(e.pointerId,{x:e.clientX,y:e.clientY});if(touches.current.size===2){const [a,b]=[...touches.current.values()];pinch.current={d:Math.hypot(a.x-b.x,a.y-b.y),z:zoom};drag.current=null;setGhost(null);panning.current=null;return;}
 if(p&&e.button===0){
  if(!edge&&tool!=='move'&&mode==='add'){setIds(v=>v.includes(p.id)?v:[...v,p.id]);return;}
  if(!edge&&tool!=='move'&&mode==='subtract'){setIds(v=>v.filter(id=>id!==p.id));return;}
  const keep=!edge&&ids.includes(p.id)&&picked.length>1&&(!selected||mode!=='single');
  const ps=keep?picked.filter(q=>sheetOf(q)===currentPage):[p];if(!keep)setIds([p.id]);drag.current={id:e.pointerId,pieces:ps,start:point(e.clientX,e.clientY),current:ps,edge};
 }else{if(e.button===0&&mode==='single')setIds([]);panning.current={id:e.pointerId,x:e.clientX,y:e.clientY,pan};}};
 const move=(e:React.PointerEvent)=>{if(touches.current.has(e.pointerId))touches.current.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pinch.current&&touches.current.size===2){const [a,b]=[...touches.current.values()];setZoom(Math.max(.05,Math.min(12,pinch.current.z*Math.hypot(a.x-b.x,a.y-b.y)/Math.max(1,pinch.current.d))));return;}
 const d=drag.current;if(d&&d.id===e.pointerId){const pt=point(e.clientX,e.clientY),dx=round(pt.x-d.start.x),dy=round(pt.y-d.start.y);let ps=d.edge?[resize(d.pieces[0],d.edge,dx,dy)]:d.pieces.map(p=>({...p,x:p.x+dx,y:p.y+dy}));if(snapping&&!d.edge)ps=ps.length===1?[snap(ps[0],l,scale()*9)]:snapGroup(ps,l,scale()*9);d.current=ps;setGhost(ps);}
 else if(panning.current?.id===e.pointerId){const p=panning.current;setPan({x:p.pan.x-(e.clientX-p.x)*scale(),y:p.pan.y-(e.clientY-p.y)*scale()});}};
 const end=(e:React.PointerEvent,cancel=false)=>{touches.current.delete(e.pointerId);if(touches.current.size<2)pinch.current=null;const d=drag.current;if(d?.id===e.pointerId){if(!cancel&&d.current.some((p,i)=>p.x!==d.pieces[i].x||p.y!==d.pieces[i].y||p.w!==d.pieces[i].w||p.h!==d.pieces[i].h)){replace(d.current.length===1?[settle(d.current[0],l.pieces,l.kerf)]:settleGroup(d.current,l.pieces,l.kerf));}drag.current=null;setGhost(null);}if(panning.current?.id===e.pointerId)panning.current=null;};
 const changeSheet=(field:'width'|'height'|'kerf',v:number)=>{if(v===l[field])return;let next={...l,[field]:v};if(field==='kerf'||stockGrain(l)!==stockGrain(next)){const pieces:CutPiece[]=[];for(const p of l.pieces)pieces.push(settle(alignGrain(p,stockGrain(next)),pieces,next.kerf));next={...next,pieces};}commit(next);};
 const ghostRows=new Map((ghost||[]).filter(p=>{const old=l.pieces.find(q=>q.id===p.id);return old&&(old.w!==p.w||old.h!==p.h);}).map(p=>[cutRowId(p),canonicalCutPiece(p)]));
 const display=l.pieces.map(p=>{const g=ghost?.find(q=>q.id===p.id)||p,row=ghostRows.get(cutRowId(p));if(!row)return g;const oriented=orientCutPiece(row,g.rowRotation??0);return {...g,w:oriented.w,h:oriented.h};}),bad=display.some(p=>outside(p,l)||!legal(p,display,l.kerf)||!grooveFits(p,offset,blade)),focused=selected?display.find(p=>p.id===selected.id):undefined;
 const visible=display.filter(p=>sheetOf(p)===currentPage);
 const rows=smart?smartCutRows(display):cutRows(display);
 const shownFocused=focused&&sheetOf(focused)===currentPage?focused:visible.find(p=>ids.includes(p.id));
 const runArrange=async()=>{if(arrangeAbort.current||!l.pieces.length)return;const controller=new AbortController();arrangeAbort.current=controller;setArranging(true);
   try{const next=await solveWithPackingSolver(l,controller.signal,setArrangeMessage);if(controller.signal.aborted)return;if(latestLayout.current!==l)throw Error('قطعات هنگام محاسبه تغییر کردند؛ دوباره اجرا کنید.');commit(next,true);setIds([]);setPage(0);setZoom(1);setPan({x:0,y:0});setArrangeMessage('PackingSolver · چیدمان '+sheetCount(next)+' ورق انجام شد');}
   catch(e){if(!controller.signal.aborted)setArrangeMessage(e instanceof Error?e.message:'خطای اجرای PackingSolver');else setArrangeMessage('چیدمان لغو شد');}
   finally{if(arrangeAbort.current===controller){arrangeAbort.current=null;setArranging(false);}}
 };
 const cycleGrain=()=>{if(!selected||selected.sourcePartId)return;const p=canonicalCutPiece(selected);const grain=p.grain===undefined?'horizontal':p.grain==='horizontal'?'vertical':undefined;replace([orientCutPiece({...p,grain},selected.rowRotation??0)]);};
 const utilization=l.pieces.reduce((a,p)=>a+(outside(p,l)?0:p.w*p.h),0)/(count*l.width*l.height);
 const pageUtilization=visible.reduce((a,p)=>a+(outside(p,l)?0:p.w*p.h),0)/(l.width*l.height);
 const pageBad=visible.some(p=>outside(p,l)||!legal(p,visible,l.kerf)||!grooveFits(p,offset,blade)||!!p.grain&&!!stockGrain(l)&&p.grain!==stockGrain(l));
 const fs=scale()*16,radius=scale()*12;
 const gaps=sheetClearances({...l,pieces:visible});
 const dimension=(x1:number,y1:number,x2:number,y2:number,value:number,vertical=false)=>{const color=value<0?'#dc2626':'#0f766e',cx=(x1+x2)/2,cy=(y1+y2)/2;return <g pointerEvents="none" stroke={color} fill={color} strokeWidth={scale()*1.3}><path d={'M'+x1+' '+y1+'L'+x2+' '+y2} strokeDasharray={scale()*5+' '+scale()*3}/><path d={vertical?'M'+(x1-fs*.35)+' '+y1+'h'+fs*.7+' M'+(x2-fs*.35)+' '+y2+'h'+fs*.7:'M'+x1+' '+(y1-fs*.35)+'v'+fs*.7+' M'+x2+' '+(y2-fs*.35)+'v'+fs*.7}/><text x={cx+(vertical?fs*.6:0)} y={cy-(vertical?0:fs*.5)} textAnchor={vertical?'start':'middle'} dominantBaseline={vertical?'middle':'auto'} fontSize={fs} fontWeight="600" stroke="#fff" strokeWidth={scale()*3.5} paintOrder="stroke">{round(value)} mm</text></g>;};
 const exportPdf=()=>{const u=URL.createObjectURL(cutPdf(l));const a=document.createElement('a');a.href=u;a.download='kitchyar-cut-master.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(u),10000);};
 const field=(p:CutPiece,name:RowField,quantity:number)=>{
  const rowId=cutRowId(p),value=name==='quantity'?quantity:p[name],key=rowId+':'+name;
  return <input readOnly={!!p.sourcePartId} key={key+':'+value} className={'w-full min-w-0 h-9 rounded-md border bg-white px-1 text-center text-base font-medium tabular-nums '+(voiceCell===key?'border-red-500 ring-2 ring-red-300':'border-slate-300')} inputMode="numeric" dir="ltr" defaultValue={value} aria-label={(name==='quantity'?'تعداد':name==='w'?'طول':'عرض')+' قطعه '+rowId} onFocus={()=>selectRow(rowId)} onClick={()=>{if(voiceMode)startVoice({id:rowId,field:name});}} onBlur={e=>{const v=latin(e.target.value.trim()),n=Number(v);if(!v||!Number.isInteger(n)||n<1||n>(name==='quantity'?200:100000)){e.target.value=String(value);return;}if(n===value)return;if(name==='quantity')editQuantity(rowId,n);else editDimensions(rowId,name==='w'?n:p.w,name==='h'?n:p.h);}} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}/>;
 };
 const deleteButton=(key:string,label:string,action:()=>void)=> <button type="button" data-delete-key={key} aria-label={armedDelete===key?'تأیید '+label:label} title={armedDelete===key?'برای حذف دوباره کلیک کنید':label} className={'inline-flex h-10 w-10 items-center justify-center rounded transition '+(armedDelete===key?'bg-red-600 text-white':'text-red-600 hover:bg-red-100')} onClick={e=>{e.stopPropagation();confirmDelete(key,action);}}><Trash2 size={armedDelete===key?30:20}/></button>;
 const changeGroove=(field:'grooveOffset'|'grooveWidth',v:string)=>{const n=Number(latin(v));if(Number.isFinite(n)&&n>0&&n<=1000)commit({...l,[field]:n});};
 return <section className="absolute inset-0 z-[80] bg-slate-50 flex flex-col text-slate-800" data-testid="cut-master" dir="rtl">
 <header className="flex flex-wrap items-center gap-1 px-2 py-1 bg-white border-b border-slate-200 shrink-0"><button className={btn} onClick={onClose}><ArrowLeft size={18}/> بازگشت</button><span className="inline-flex items-center gap-2 font-bold text-sm shrink-0 px-2"><Scissors size={19} className="text-indigo-600"/> Cut Master</span><button className={btn} onClick={onRefreshParts} disabled={arranging}><Calculator size={17}/> محاسبه مجدد قطعات</button><button className={btn} onClick={undoOne} disabled={!undo.length} title="بازگشت"><Undo2 size={18}/></button><button className={btn} onClick={redoOne} disabled={!redo.length} title="تکرار"><Redo2 size={18}/></button><button className={btn+' ms-auto'} disabled={!!ghost||!validLayout(l)} onClick={exportPdf}><Download size={18}/> PDF</button><div ref={calcBox} className="relative shrink-0">
 <button type="button" className={rail(calcOpen)} aria-label="ماشین حساب صوتی" title="ماشین حساب صوتی" onClick={()=>{if(calcOpen){stopVoice();setCalcOpen(false);}else{setCalcOpen(true);setCalcResult(null);startVoice({field:'calculator'});}}}><Calculator size={19}/></button>
 {calcOpen&&<div dir="rtl" className="absolute left-0 top-full mt-1 z-[100] min-w-[190px] rounded-lg border border-slate-300 bg-white p-3 text-center shadow-xl" role="dialog" aria-label="ماشین حساب صوتی">
  <button type="button" title="محاسبه صوتی دوباره" className="mx-auto mb-1 inline-flex items-center justify-center rounded p-1 text-indigo-700" onClick={()=>startVoice({field:'calculator'})}><Mic size={19} className={listening?'animate-pulse text-red-600':''}/></button>
  {calcResult?<><div dir="ltr" className="text-sm text-slate-600">{calcResult.expression}</div><div dir="ltr" className="text-xl font-black">{calcResult.result}</div></>:<div className="text-sm text-slate-500">{voiceMessage||'محاسبه را بگویید'}</div>}
 </div>}
 </div></header>
 <style>{'@keyframes cut-sheet-next{from{opacity:.25;transform:translateX(30px)}to{opacity:1;transform:translateX(0)}}@keyframes cut-sheet-prev{from{opacity:.25;transform:translateX(-30px)}to{opacity:1;transform:translateX(0)}}'}</style>
 <div ref={workspace} className="flex min-h-0 flex-1 flex-col overflow-hidden">
 <div className="flex min-h-0 shrink-0 flex-col overflow-hidden" style={{height:topPct+'%'}}>
 <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-1 bg-white border-b border-slate-200 px-3 py-1.5">
   {onOptimize&&<button className={btn} disabled={arranging} onClick={()=>setArrangeMessage(onOptimize(l))}>بهینه‌سازی ابعاد تولید</button>}
   <div className="flex items-center gap-1"><select aria-label="نوع ورق" value={material.id} onChange={e=>onMaterial(e.target.value)} className="h-8 max-w-44 rounded border bg-white px-2 text-base font-bold">{materials.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select><button className={rail()} title="جنس جدید" onClick={onAddMaterial}><Plus size={18}/></button><button className={rail()} title="تغییر نام جنس" onClick={onRenameMaterial}><Pencil size={16}/></button></div>
   <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
     <button type="button" role="switch" aria-label="راه چوب ورق" aria-checked={!!stockGrain(l)} className="flex items-center gap-2 px-2 h-8 shrink-0" disabled={l.pieces.some(p=>p.sourcePartId&&p.grain)} onClick={()=>{const next={...l,hasGrain:!stockGrain(l)};const pieces:CutPiece[]=[];for(const p of l.pieces)pieces.push(settle(alignGrain(p,stockGrain(next)),pieces,l.kerf));commit({...next,pieces});}}><span>راه چوب</span><span dir="ltr" className={'relative w-9 h-5 rounded-full transition-colors '+(stockGrain(l)?'bg-indigo-600':'bg-slate-300')}><span className={'absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform '+(stockGrain(l)?'translate-x-[18px]':'translate-x-0.5')}/></span></button><span>ابعاد ورق (mm)</span>
     {(['width','height'] as const).map(f=><input aria-label={f==='width'?'طول ورق':'عرض ورق'} key={f+':'+l[f]} className="w-[82px] h-8 rounded-md border border-slate-300 text-center tabular-nums" inputMode="numeric" dir="ltr" defaultValue={l[f]} onBlur={e=>changeSheet(f,num(e.target.value))} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}/>)}
     <label className="flex items-center gap-1">فاصله تیغ <input aria-label="فاصله تیغ" key={l.kerf} className="w-16 h-8 rounded-md border border-slate-300 text-center tabular-nums" inputMode="numeric" dir="ltr" defaultValue={l.kerf} onBlur={e=>changeSheet('kerf',num(e.target.value,0))} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}/> mm</label>
   </div>
 </div>
 <div className="flex flex-1 min-h-0" dir="rtl"><aside className="flex items-start gap-1 shrink-0 bg-white p-1 border-l border-slate-200 overflow-y-auto">
<div className="flex flex-col gap-1 rounded-lg border border-slate-200 p-0.5" aria-label="انتخاب و نما">
 <button className={rail()} disabled={!picked.length} title="زوم روی انتخاب" onClick={()=>fit(picked.filter(p=>sheetOf(p)===currentPage),false)}><ZoomIn size={19}/></button>
 <button className={rail(tool==='select')} title="انتخاب" onClick={()=>setTool('select')}><MousePointer2 size={19}/></button>
 <button className={rail(snapping)} aria-pressed={snapping} title="اسنپ هوشمند" onClick={()=>setSnapping(v=>!v)}><Magnet size={19}/></button>
 <button className={rail()} title="نمایش کل ورق فعلی" onClick={()=>fit()}><Maximize2 size={19}/></button>
 {(['add','single','subtract'] as const).map(m=><button type="button" key={m} aria-label={m==='add'?'افزودن به انتخاب':m==='single'?'انتخاب تکی':'کاستن از انتخاب'} title={m==='add'?'افزودن به انتخاب':m==='single'?'انتخاب تکی':'کاستن از انتخاب'} className={rail(mode===m)+' text-xl font-black'} onClick={()=>{setMode(m);setTool('select');}}>{m==='add'?'+':m==='single'?'●':'−'}</button>)}
</div><div className="flex flex-col gap-1 rounded-lg border border-slate-200 p-0.5" aria-label="ویرایش قطعه">
 <button className={rail(tool==='move')} title="جابه‌جایی و تغییر اندازه" onClick={()=>setTool('move')}><Move size={19}/></button>
 <button data-delete-key="rail" className={rail()+' '+(armedDelete==='rail'?'!bg-red-600 !text-white':'text-red-600')} disabled={!picked.length} onClick={()=>confirmDelete('rail',remove)} title={armedDelete==='rail'?'دوباره برای حذف':'حذف'}><Trash2 size={armedDelete==='rail'?26:18}/></button>
 <button className={rail(tool==='copy')} title="کپی جهت‌دار" aria-pressed={tool==='copy'} onClick={()=>setTool(v=>v==='copy'?'select':'copy')}><Copy size={19}/></button>
 <button className={rail()} disabled={!selected||picked.some(p=>!!p.grain)} onClick={rotate} title="چرخش ۹۰ درجه (Tab)"><RotateCw size={19}/></button>
</div>
</aside><div className="relative flex-1 min-w-0 bg-slate-100" dir="ltr">
 <svg ref={svg} className="w-full h-full touch-none select-none" viewBox={vb.x+' '+vb.y+' '+vb.w+' '+vb.h} onPointerDown={e=>start(e)} onPointerMove={move} onPointerUp={e=>end(e)} onPointerCancel={e=>end(e,true)} onWheel={e=>setZoom(z=>Math.max(.05,Math.min(12,z*Math.exp(-e.deltaY*.0015))))}>
 <defs><linearGradient id="cut-stock-grain" x1="0%" y1="0%" x2={stockGrain(l)==='horizontal'?'100%':'0%'} y2={stockGrain(l)==='vertical'?'100%':'0%'}><stop offset="0%" stopColor="#fff"/><stop offset="100%" stopColor="#e9e2d6"/></linearGradient><pattern id="cutgrid" width="100" height="100" patternUnits="userSpaceOnUse"><path d="M100 0H0V100" stroke="#dbe3ed" strokeWidth="1.4" fill="none"/></pattern></defs>
 <rect x={vb.x} y={vb.y} width={vb.w} height={vb.h} fill="url(#cutgrid)"/>
 <rect width={l.width} height={l.height} fill={stockGrain(l)?'url(#cut-stock-grain)':'#fff'} stroke={pageBad?'#dc2626':'#64748b'} strokeWidth={scale()*1.7} strokeDasharray={scale()*8+' '+scale()*5}/>
 <g fontSize={fs} fill="#475569" pointerEvents="none"><text x={l.width/2} y={-fs} textAnchor="middle">{l.width} mm</text><text x={-fs} y={l.height/2} textAnchor="end">{l.height} mm</text></g>
 <g key={currentPage} style={{animation:pageMotion?`cut-sheet-${pageMotion>0?'next':'prev'} .2s ease-out`:undefined}}>{visible.map(p=>{const invalid=outside(p,l)||!legal(p,display,l.kerf)||!grooveFits(p,offset,blade),active=ids.includes(p.id);return <g key={p.id} onPointerDown={e=>start(e,p)} style={{cursor:'move'}}><rect x={p.x} y={p.y} width={p.w} height={p.h} fill={invalid?'#fecaca':active?'#c7d2fe':'#e5ebf2'} stroke={invalid?'#dc2626':active?'#4338ca':'#8595aa'} strokeWidth={scale()*(active?3:1)}/>{p.profileMm?.length&&<polygon points={p.profileMm.map(([x,y])=>(p.x+x)+","+(p.y+y)).join(" ")} fill="none" stroke="#4f46e5" strokeWidth={scale()*2.5} pointerEvents="none"/>}<Marks piece={p} x={p.x} y={p.y} w={p.w} h={p.h} offset={offset} blade={blade} stroke={scale()*2.5}/><GrainArrow piece={p} x={p.x} y={p.y} w={p.w} h={p.h} stroke={scale()*1.7}/><text x={p.x+p.w/2} y={p.y+p.h/2} textAnchor="middle" dominantBaseline="middle" fontSize={Math.min(fs,p.w/8,p.h*.68)} pointerEvents="none" fill="#243247">{p.w} × {p.h}</text>{p.w>fs*5&&p.h>fs*2&&<text x={p.x+p.w/2} y={p.y+p.h/2-fs*1.2} textAnchor="middle" fontSize={fs*.85} fontWeight="700" pointerEvents="none" fill="#475569">#{cutRowId(p)}</text>}</g>;})}</g>
 {gaps.right&&dimension(gaps.right.x+gaps.right.w,gaps.right.y+gaps.right.h/2,l.width,gaps.right.y+gaps.right.h/2,l.width-gaps.right.x-gaps.right.w)}
 {gaps.top&&dimension(gaps.top.x+gaps.top.w/2,gaps.top.y,gaps.top.x+gaps.top.w/2,0,gaps.top.y,true)}
 {gaps.left&&Math.abs(gaps.left.x)>.01&&dimension(gaps.left.x,gaps.left.y+gaps.left.h/2,0,gaps.left.y+gaps.left.h/2,gaps.left.x)}
 {gaps.bottom&&Math.abs(l.height-gaps.bottom.y-gaps.bottom.h)>.01&&dimension(gaps.bottom.x+gaps.bottom.w/2,gaps.bottom.y+gaps.bottom.h,gaps.bottom.x+gaps.bottom.w/2,l.height,l.height-gaps.bottom.y-gaps.bottom.h,true)}
 {shownFocused&&picked.length===1&&tool!=='copy'&&mode==='single'&&!ghost&&!shownFocused.sourcePartId&&([['left',shownFocused.x,shownFocused.y+shownFocused.h/2],['right',shownFocused.x+shownFocused.w,shownFocused.y+shownFocused.h/2],['top',shownFocused.x+shownFocused.w/2,shownFocused.y],['bottom',shownFocused.x+shownFocused.w/2,shownFocused.y+shownFocused.h],['corner',shownFocused.x+shownFocused.w,shownFocused.y+shownFocused.h]] as [Edge,number,number][]).map(([edge,x,y])=><g key={edge} onPointerDown={e=>start(e,shownFocused,edge)} style={{cursor:edge==='left'||edge==='right'?'ew-resize':edge==='corner'?'nwse-resize':'ns-resize'}}><rect x={x-scale()*12} y={y-scale()*12} width={scale()*24} height={scale()*24} fill="transparent"/><rect x={x-scale()*4} y={y-scale()*4} width={scale()*8} height={scale()*8} fill="white" stroke="#4f46e5" strokeWidth={scale()*1.5}/></g>)}
 {tool==='copy'&&shownFocused&&picked.length===1&&!ghost&&([['left',shownFocused.x,shownFocused.y+shownFocused.h/2],['right',shownFocused.x+shownFocused.w,shownFocused.y+shownFocused.h/2],['up',shownFocused.x+shownFocused.w/2,shownFocused.y],['down',shownFocused.x+shownFocused.w/2,shownFocused.y+shownFocused.h]] as [Dir,number,number][]).map(([dir,x,y])=><g key={dir} role="button" aria-label={'Copy '+dir} style={{cursor:'pointer'}} onPointerDown={e=>{e.stopPropagation();duplicate(dir);}}><circle cx={x} cy={y} r={radius} fill="#4f46e5" stroke="white" strokeWidth={scale()*1.5}/><path d={'M'+(x-radius*.45)+' '+(y-radius*.35)+'h'+radius*.65+'v'+radius*.65+'h-'+radius*.65+'z M'+(x-radius*.15)+' '+(y-radius*.65)+'h'+radius*.65+'v'+radius*.65} stroke="white" strokeWidth={scale()*1.7} fill="none" pointerEvents="none"/></g>)}
 </svg><div dir="rtl" className={'absolute top-2 left-2 rounded-lg border border-slate-200 bg-white/95 px-3 py-2 text-xs shadow-sm '+(pageBad?'text-red-700':'text-slate-600')}>{pageBad?'قطعه خارج از ورق، دارای تداخل یا شیار نامعتبر است':visible.length+' قطعه'} · {Math.round(pageUtilization*100)}٪ {picked.length>1?' · '+picked.length+' انتخاب شده':''}</div>
 <div className="absolute bottom-1 left-1/2 -translate-x-1/2 flex items-center gap-1 rounded-lg border bg-white/95 px-2 py-1 shadow-sm touch-pan-y" dir="ltr" onTouchStart={e=>{pageSwipe.current=e.touches[0]?.clientX??null;}} onTouchEnd={e=>{const x=pageSwipe.current;pageSwipe.current=null;if(x===null)return;const dx=(e.changedTouches[0]?.clientX??x)-x;if(Math.abs(dx)>45)goPage(currentPage+(dx<0?1:-1));}}>
  <button className={rail()} disabled={currentPage===0} aria-label="ورق قبلی" onClick={()=>goPage(currentPage-1)}><ChevronLeft size={18}/></button>
  <span className="text-sm font-bold whitespace-nowrap" dir="rtl">ورق {currentPage+1} از {count}</span>
  <div className="flex max-w-[140px] overflow-x-auto gap-1">{Array.from({length:count},(_,n)=><button key={n} className={'w-3 h-3 rounded-full shrink-0 '+(n===currentPage?'bg-indigo-600':'bg-slate-300')} aria-label={'ورق '+(n+1)} aria-current={n===currentPage?'page':undefined} onClick={()=>goPage(n)}/>)}</div>
  <button className={rail()} disabled={currentPage===count-1} aria-label="ورق بعدی" onClick={()=>goPage(currentPage+1)}><ChevronRight size={18}/></button>
  <button className={rail()} title="افزودن ورق خالی" onClick={()=>{commit({...l,sheetCount:count+1});setPage(count);}}><Plus size={16}/></button>
 </div>
 </div></div></div>
 <div role="separator" aria-label="تغییر اندازه بخش ورق و جدول" aria-orientation="horizontal" aria-valuemin={32} aria-valuemax={76} aria-valuenow={Math.round(topPct)} tabIndex={0}
   className="h-4 shrink-0 cursor-row-resize touch-none bg-slate-200 hover:bg-indigo-200 border-y border-slate-300 flex items-center justify-center"
   onPointerDown={e=>{const height=workspace.current?.clientHeight;if(!height||e.button!==0)return;e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);split.current={id:e.pointerId,y:e.clientY,pct:topPct,height};}}
   onPointerMove={e=>{const d=split.current;if(d?.id===e.pointerId)setTopPct(Math.max(32,Math.min(76,d.pct+(e.clientY-d.y)*100/d.height)));}}
   onPointerUp={()=>{split.current=null;}} onPointerCancel={()=>{split.current=null;}} onLostPointerCapture={()=>{split.current=null;}}
   onDoubleClick={()=>setTopPct(55)} onKeyDown={e=>{if(e.key==='ArrowUp'||e.key==='ArrowDown'||e.key==='Home'){e.preventDefault();setTopPct(v=>e.key==='Home'?55:Math.max(32,Math.min(76,v+(e.key==='ArrowUp'?-4:4))));}}}><GripHorizontal size={18} className="text-slate-600"/></div>
 <div className="flex flex-1 min-h-0 min-w-0 gap-3 bg-white p-2 overflow-hidden" dir="ltr">
   <div className="flex min-w-0 flex-[3] flex-col gap-1" dir="rtl">
     <div className="flex items-center gap-2 shrink-0">
       <strong className="text-base flex-1">جدول قطعات (mm)</strong><label className="flex items-center gap-1 text-sm whitespace-nowrap"><input type="checkbox" checked={smart} onChange={e=>setSmart(e.target.checked)}/> ردیف هوشمند</label><span className="text-sm text-slate-500">{l.pieces.length} قطعه</span>
       <button type="button" title={voiceMode?'خاموش کردن ورود صوتی':'فعال کردن ورود صوتی عددی'} aria-label="میکروفون" aria-pressed={voiceMode} className={rail(voiceMode)+' !text-base'} onClick={()=>{stopVoice();setVoiceMode(v=>!v);setVoiceMessage('');}}>{voiceMode?<Mic size={18} className={listening?'animate-pulse text-red-200':''}/>:<MicOff size={18}/>}</button>
     </div>
     <div className="flex flex-wrap items-center gap-1 text-sm"><span>{count} ورق · بهره‌وری {Math.round(utilization*100)}٪</span><label>حاشیه <input aria-label="حاشیه ورق" className="w-12 rounded border text-center h-8" inputMode="numeric" key={l.trim??0} defaultValue={l.trim??0} onBlur={e=>commit({...l,trim:num(e.target.value,0)})}/> mm</label><button className={btn} onClick={runArrange} disabled={arranging||!l.pieces.length}><LayoutGrid size={16}/> چیدمان خودکار</button></div>
     {arrangeMessage&&<div role="status" className="text-sm text-slate-700">{arrangeMessage}</div>}
     {l.packingCertificate&&l.smartLayoutStamp===cutLayoutStamp(l)?<div className="text-xs text-emerald-700">موتور PackingSolver · درخت برش ثبت شد</div>:l.pieces.length>0&&<div role="status" className="text-xs font-bold text-amber-700">چیدمان هوشمند این متریال هنوز انجام نشده؛ تعداد ورق موقت است.</div>}
     {voiceMessage&&!calcOpen&&<div role="status" className="text-sm text-red-700 shrink-0 truncate" title={voiceMessage}>{voiceMessage}</div>}
     <div className="flex-1 min-h-0 overflow-auto rounded-lg border border-slate-200">
       <div className="sticky top-0 z-10 bg-white">
         <div className="grid grid-cols-3 gap-1 p-1 border-b border-slate-200">{CUT_OPERATIONS.map(op=><div key={op} className="text-center rounded border text-sm" style={{color:opColors[op],borderColor:opColors[op]}}><div>{opLabels[op]} (متر)</div><div className="font-black text-base tabular-nums" dir="ltr">{(operationTotals(display)[op]/1000).toFixed(3)}</div></div>)}</div>
         <div className="grid grid-cols-[2.3rem_0.65fr_1fr_1fr_2rem_2.5rem] items-center gap-1 p-1 text-sm text-center font-bold bg-slate-100"><span>#</span><span>تعداد</span><span>طول</span><span>عرض</span><span>کپی</span><span>حذف</span></div>
       </div>
       {rows.map(row=><div ref={el=>{if(el)rowRefs.current.set(row.id,el);else rowRefs.current.delete(row.id);}} key={row.id} title={row.parts.map(p=>p.label).filter(Boolean).join("\n")} role="row" aria-selected={row.parts.some(p=>ids.includes(p.id))} onClick={()=>selectRow(row.id)} className={'relative mx-1 my-1 grid grid-cols-[2.3rem_0.65fr_1fr_1fr_2rem_2.5rem] items-center gap-1 px-2 py-2 rounded-sm cursor-pointer '+(row.parts.some(p=>ids.includes(p.id))?'bg-indigo-100':'bg-white hover:bg-slate-50')}>
         <span className="flex items-center justify-center gap-0.5 text-sm font-bold">{row.id}{row.piece.grain&&<Lock size={13} className="text-amber-700" aria-label="چرخش قفل است"/>}</span>
         {field(row.piece,'quantity',row.quantity)}{field(row.piece,'w',row.quantity)}{field(row.piece,'h',row.quantity)}
         <button className={rail()} title="کپی ردیف مستقل" aria-label={'کپی ردیف '+row.id} onClick={e=>{e.stopPropagation();copyRow(row.id);}}><Copy size={16}/></button>
         {deleteButton('row:'+row.id,'حذف ردیف '+row.id,()=>{commit({...l,pieces:l.pieces.filter(p=>cutRowId(p)!==row.id)});setIds(v=>v.filter(id=>!row.parts.some(p=>p.id===id)));})}
         <RowMarks piece={row.piece}/>
       </div>)}
       <div className="mx-1 my-1 grid grid-cols-[2.3rem_0.65fr_1fr_1fr_2rem_2.5rem] items-center gap-1 p-2 border border-dashed border-indigo-300 bg-indigo-50 rounded">
         <Plus size={19} className="mx-auto text-indigo-600"/>
         {(['quantity','w','h'] as const).map(field=><input key={field} aria-label={field==='quantity'?'تعداد قطعه جدید':field==='w'?'طول قطعه جدید':'عرض قطعه جدید'} placeholder="—" className={'w-full min-w-0 h-9 rounded-md border bg-white px-1 text-center text-base '+(voiceCell==='blank:'+field?'border-red-500 ring-2 ring-red-300':'border-indigo-300')} inputMode="numeric" dir="ltr" value={blank[field]} onChange={e=>{const next={...blankRef.current,[field]:e.target.value};blankRef.current=next;setBlank(next);}} onFocus={()=>setIds([])} onClick={()=>{if(voiceMode)startVoice({id:'blank',field});}} onBlur={e=>commitBlank(field,e.target.value)} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}/>)}
         <span/><span/>
       </div>
     </div>
   </div>
   <div className="flex flex-[2] min-w-[120px] min-h-0 flex-col gap-1" dir="rtl">
     <div className="grid grid-cols-4 gap-1 shrink-0 min-w-0" role="group" aria-label="ابزار لبه‌های قطعه">
       {CUT_OPERATIONS.map(op=><button key={op} type="button" disabled={!selected} title={opLabels[op]} aria-label={opLabels[op]} className={rail(operation===op)+' !w-auto min-w-0 px-1 text-sm'} style={{background:operation===op?opColors[op]:undefined,color:operation===op?'white':opColors[op],borderColor:opColors[op]}} aria-pressed={operation===op} onClick={()=>setOperation(v=>v===op?'resize':op)}><Pencil size={15} className="shrink-0"/> <span className="truncate hidden sm:inline">{opLabels[op]}</span></button>)}
       <button type="button" disabled={!selected} className={rail(operation==='grain')+' !w-auto min-w-0 px-1 text-sm'} title="قلم راه چوب" aria-label="راه چوب" aria-pressed={operation==='grain'} onClick={()=>setOperation(v=>v==='grain'?'resize':'grain')}><ArrowLeftRight size={15} className="shrink-0"/><span className="truncate hidden sm:inline">راه چوب</span></button>
     </div>
      {operation==='groove'&&<div className="flex flex-wrap items-center gap-1 shrink-0 text-sm text-violet-800"><label>فاصله <input key={'o'+offset} inputMode="decimal" defaultValue={offset} onBlur={e=>changeGroove('grooveOffset',e.target.value)} className="w-14 h-8 rounded border text-center" dir="ltr"/></label><label>عرض <input key={'b'+blade} inputMode="decimal" defaultValue={blade} onBlur={e=>changeGroove('grooveWidth',e.target.value)} className="w-14 h-8 rounded border text-center" dir="ltr"/></label><span>mm</span></div>}
     <div className="flex-1 min-h-0"><PiecePreview piece={focused?canonicalCutPiece(focused):undefined} operation={operation} offset={offset} blade={blade} onGrain={cycleGrain} onOperation={edge=>{if(selected&&operation!=='resize'&&operation!=='grain')replace([orientCutPiece(toggleCutOperation(canonicalCutPiece(selected),operation,edge),selected.rowRotation??0)]);}} onResize={(w,h)=>{if(selected)editDimensions(cutRowId(selected),w,h);}}/></div>
   </div>
 </div>
 </div>{arranging&&<div className="absolute inset-0 z-[200] bg-slate-900/30 flex items-center justify-center p-4"><div role="dialog" aria-modal="true" className="rounded-xl bg-white p-5 shadow-xl max-w-sm text-center"><div className="mx-auto mb-3 h-8 w-8 rounded-full border-4 border-indigo-100 border-t-indigo-600 animate-spin"/><div role="status" className="text-base font-semibold">{arrangeMessage}</div><button className={btn+' mt-3'} onClick={()=>arrangeAbort.current?.abort()}>لغو</button></div></div>}</section>;
}
