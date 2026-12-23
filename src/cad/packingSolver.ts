import {type CutLayout,type CutPiece,alignGrain,stockGrain,rotateCutPiece,legal,outside,grooveFits,GROOVE_OFFSET_MM,GROOVE_WIDTH_MM} from './cutMaster';

// PackingSolver (Florian Fontan, MIT) is compiled upstream to WebAssembly.
// This file is only a data adapter; no replacement optimization algorithm.
type ItemType={width:number;height:number;copies:number;oriented:boolean};
type CertificateNode={plate:number;copies:number;id:number;x:number;y:number;w:number;h:number;type:number;cut:number;parent:number|null};
const certificates=new Map<string,string>();
let cachedWorker:Worker|undefined,workerReady=false,workerBusy=false;
const forgetWorker=()=>{cachedWorker?.terminate();cachedWorker=undefined;workerReady=false;workerBusy=false;};
export function packingInstance(l:CutLayout){
 const trim=Math.max(0,l.trim??0),grain=stockGrain(l);
 const items:ItemType[]=[],groups:CutPiece[][]=[],indices=new Map<string,number>();
 for(const piece of l.pieces){
   const p=alignGrain(piece,grain),oriented=!!p.grain;
   if(!Number.isInteger(p.w)||!Number.isInteger(p.h)||p.w<=0||p.h<=0)throw Error('ابعاد قطعه باید عدد صحیح مثبت باشد.');
   const key=[p.w,p.h,oriented].join(':');
   let i=indices.get(key);
   if(i===undefined){i=items.length;indices.set(key,i);items.push({width:p.w,height:p.h,copies:0,oriented});groups.push([]);}
   items[i].copies++;groups[i].push(p);
 }
 if(l.width<=trim*2||l.height<=trim*2)throw Error('حاشیه ورق بیش از حد است.');
 // Reserve the same physical edge trim as Cut Master. Coordinates are
 // restored in the certificate adapter, so the solver sees the usable sheet.
 const instance={objective:'bin-packing-with-leftovers',number_of_stages:3,cut_type:'non-exact',first_stage_orientation:'any',cut_thickness:Math.max(0,l.kerf),
 bin_types:[{width:l.width-2*trim,height:l.height-2*trim,copies:l.pieces.length}],item_types:items};
 return {instance,groups,trim};
}
export function parsePackingCertificate(csv:string):CertificateNode[]{
 const rows=csv.trim().split(/\r?\n/).filter(Boolean);
 const header=rows.shift()?.replace(/^\uFEFF/,'').split(',').map(x=>x.trim().toUpperCase())??[];
 const names=['PLATE_ID','COPIES','NODE_ID','X','Y','WIDTH','HEIGHT','TYPE','CUT','PARENT'];
 if(!names.every(n=>header.includes(n)))throw Error('قالب خروجی PackingSolver ناشناخته است.');
 return rows.map(line=>{
   const fields=line.split(',').map(x=>x.trim()),v=(key:string)=>fields[header.indexOf(key)],n=(key:string)=>Number(v(key));
   const node={plate:n('PLATE_ID'),copies:n('COPIES'),id:n('NODE_ID'),x:n('X'),y:n('Y'),w:n('WIDTH'),h:n('HEIGHT'),type:n('TYPE'),cut:n('CUT'),parent:v('PARENT')===''?null:n('PARENT')};
   if(![node.plate,node.copies,node.id,node.x,node.y,node.w,node.h,node.type,node.cut].every(Number.isFinite))throw Error('خروجی عددی موتور نامعتبر است.');
   return node;
 });
}
export function packingResult(l:CutLayout,csv:string):CutLayout{
 const {groups,trim}=packingInstance(l),nodes=parsePackingCertificate(csv);
 const plates=nodes.filter(n=>n.cut===0&&n.parent===null);
 if(!plates.length)throw Error('موتور هیچ ورق کاملی برنگرداند.');
 const queues=groups.map(g=>[...g]),parts:CutPiece[]=[];
 let sheet=0;
 for(const plate of plates){
   const children=nodes.filter(n=>n.plate===plate.plate&&n.cut>0&&n.type>=0);
   if(!Number.isInteger(plate.copies)||plate.copies<1||plate.copies>l.pieces.length)throw Error('تعداد ورق خروجی نامعتبر است.');
   for(let c=0;c<plate.copies;c++,sheet++){
     for(const node of children){
       const p=queues[node.type]?.shift();if(!p)throw Error('تعداد قطعات خروجی با سفارش یکسان نیست.');
       const q=p.w===node.w&&p.h===node.h?p:!p.grain&&p.w===node.h&&p.h===node.w?rotateCutPiece(p):null;
       if(!q)throw Error('ابعاد یا جهت قطعه در خروجی موتور تغییر کرده است.');
       // Solver Y is bottom-up; Cut Master Y is top-down.
       parts.push({...q,sheet,x:node.x+trim,y:l.height-trim-node.y-node.h});
     }
   }
 }
 if(queues.some(q=>q.length)||parts.length!==l.pieces.length)throw Error('موتور هنوز چیدمان کامل همه قطعات را پیدا نکرده است.');
 const map=new Map(parts.map(p=>[p.id,p]));
 const next={...l,sheetCount:sheet,pieces:l.pieces.map(p=>map.get(p.id)!),packingCertificate:csv};
 if(next.pieces.some(p=>outside(p,next)||p.x<trim||p.y<trim||p.x+p.w>l.width-trim||p.y+p.h>l.height-trim||!legal(p,next.pieces,l.kerf)||!grooveFits(p,l.grooveOffset??GROOVE_OFFSET_MM,l.grooveWidth??GROOVE_WIDTH_MM)))throw Error('چیدمان خروجی موتور از اعتبارسنجی ابعاد، تیغه یا شیار عبور نکرد.');
 return next;
}
export async function solveWithPackingSolver(l:CutLayout,signal:AbortSignal,onStatus:(s:string)=>void):Promise<CutLayout>{
 if(!l.pieces.length)return l;
 if(signal.aborted)throw new Error('Optimization cancelled');
 const {instance}=packingInstance(l);
 const cacheKey=JSON.stringify([instance,l.sheetGrain,l.pieces.map(p=>[p.w,p.h,p.grain,p.materialSig,p.thicknessMm,p.operations,p.grooves])]);
 const cached=certificates.get(cacheKey);
 if(cached){try{return packingResult(l,cached);}catch{certificates.delete(cacheKey);}}
 if(!globalThis.crossOriginIsolated){
   if(!window.isSecureContext||!('serviceWorker' in navigator)||sessionStorage.getItem('kitchyar-cut-isolation-attempt'))throw Error('مرورگر محیط ایزوله مورد نیاز موتور برش را فراهم نکرده است. مرورگر دیگری را امتحان کنید.');
   onStatus('آماده‌سازی یک‌باره محیط موتور برش…');
   const url=new URL(import.meta.env.BASE_URL+'packing-isolation-sw.js',location.origin);
   const existing=await navigator.serviceWorker.getRegistration(url.href);
   if(existing&&![existing.active,existing.waiting,existing.installing].some(w=>w?.scriptURL===url.href))throw Error('سرویس‌ورکر دیگری فعال است؛ محیط موتور برش آماده نیست.');
   await navigator.serviceWorker.register(url.href,{scope:import.meta.env.BASE_URL});
   if(navigator.serviceWorker.controller?.scriptURL!==url.href)await new Promise<void>((resolve,reject)=>{
     const cleanup=()=>{clearTimeout(timer);navigator.serviceWorker.removeEventListener('controllerchange',change);signal.removeEventListener('abort',abort);};
     const change=()=>{if(navigator.serviceWorker.controller?.scriptURL===url.href){cleanup();resolve();}};
     const abort=()=>{cleanup();reject(Error('چیدمان لغو شد.'));};
     const timer=setTimeout(()=>{cleanup();reject(Error('آماده‌سازی موتور برش ناموفق بود.'));},8000);
     navigator.serviceWorker.addEventListener('controllerchange',change);signal.addEventListener('abort',abort,{once:true});if(signal.aborted)abort();else change();
   });
   if(signal.aborted)throw Error('چیدمان لغو شد.');
   sessionStorage.setItem('kitchyar-cut-isolation-attempt','1');
   sessionStorage.setItem('kitchyar-resume-cut','1');
   location.reload();
   throw Error('پس از باز شدن مجدد Cut Master، چیدمان خودکار را بزنید.');
 }
 if(workerBusy)throw new Error('An optimization is already running');
 const worker=cachedWorker??(cachedWorker=new Worker(new URL(import.meta.env.BASE_URL+'packing/packingsolver_worker.js',location.origin)));
 workerBusy=true;
 return new Promise((resolve,reject)=>{
   let finished=false;
   let best:CutLayout|null=null;
   const end=(error?:Error,result?:CutLayout)=>{if(finished)return;finished=true;clearTimeout(timer);signal.removeEventListener('abort',abort);worker.onmessage=null;worker.onerror=null;workerBusy=false;
     if(error){forgetWorker();reject(error);}else{
       if(result?.packingCertificate){certificates.set(cacheKey,result.packingCertificate);if(certificates.size>24)certificates.delete(certificates.keys().next().value!);}
       resolve(result!);
     }};
   const abort=()=>end(new Error('چیدمان لغو شد.'));
   const timer=setTimeout(()=>end(new Error('زمان بارگذاری یا محاسبه PackingSolver پایان یافت.')),90000);
   signal.addEventListener('abort',abort,{once:true});if(signal.aborted){abort();return;}
   worker.onerror=e=>end(new Error('موتور PackingSolver اجرا نشد: '+(e.message||'خطای بارگذاری')));
   const start=()=>worker.postMessage({type:'solve',problemType:'rectangleguillotine',instance,parameters:{optimization_mode:'anytime',time_limit:12,verbosity_level:0}});
   worker.onmessage=e=>{
     const m=e.data;
     if(m.type==='ready'){
       onStatus('PackingSolver در حال محاسبه الگوی برش…');
       workerReady=true;start();
     }else if(m.type==='solution'){
       try{const next=packingResult(l,m.certificate);if(!best||next.sheetCount!<=best.sheetCount!){best=next;onStatus('PackingSolver · '+next.sheetCount+' ورق، در حال بهینه‌سازی…');}}catch{/* incomplete interim solution */}
     }else if(m.type==='done'){
       try{end(undefined,packingResult(l,m.certificate));}catch(err){if(best)end(undefined,best);else end(err instanceof Error?err:new Error(String(err)));}
     }else if(m.type==='error'){end(new Error(String(m.error)));}
   };
   if(workerReady){start();return;}
   onStatus('در حال بارگذاری موتور اصلی PackingSolver…');
 });
}
