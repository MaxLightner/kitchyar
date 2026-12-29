import {useState,useEffect} from 'react';
import {ceilingOutline} from '../cad/ceiling';
import {uid} from '../cad/doorRules';
import {template} from '../cad/fixtureScene';
import {getAssets,library,group,hosts,shape,invalid,rect,footprint,type Asset,type Fixture,type P} from '../cad/fixtureDetails';
import type {ProjectState} from '../cad/types';

const points=(poly:P[])=>poly.map(o=>o.x+','+o.y).join(' ');
const button='rounded-lg border px-3 py-2 text-sm font-bold';
const active=' bg-indigo-700 text-white';
export function FixturePicker({project:p,save,close}:{project:ProjectState;save:(items:Fixture[])=>void;close:()=>void}){
 const [assets,setAssets]=useState<Asset[]>([]),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [tab,setTab]=useState('چراغ'),[items]=useState(p.fixtures??[]);
 const [draft,setDraft]=useState<Fixture>();
 const boxes=hosts(p);
 const [boxId,setBoxId]=useState(boxes.find(o=>o.b.id===p.activeBoxId)?.b.id??boxes[0]?.b.id);
 useEffect(()=>{getAssets().then(setAssets).catch(()=>setError('فهرست مدل‌ها بارگذاری نشد'))},[]);
 const face=tab==='نما',box=boxes.find(o=>o.b.id===boxId)?.b;
 const outline=face?(box?rect(box.width/2,box.height/2,box.width,box.height):[]):ceilingOutline(p);
 const xs=outline.map(o=>o.x),ys=outline.map(o=>o.y);
 const x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y;
 const a=assets.find(m=>m.id===draft?.asset);
 const warn=draft&&invalid(p,draft,assets,items);
 const edit=items.some(i=>i.id===draft?.id);
 function choose(m:Asset){
   let center={x:x+w/2,y:y+h/2};
   if(group(m)==='هود'){
     const island=boxes.find(o=>o.w.island&&!o.w.island.sideDecor);
     if(island){const poly=footprint(island.w,island.b);center={x:(poly[0].x+poly[2].x)/2,y:(poly[0].y+poly[2].y)/2}}
   }
   setError('');setDraft({id:uid('fixture'),asset:m.id,boxId:face?boxId:undefined,turn:0,...center});
 }
 async function apply(){
   if(!a||!draft||warn)return;
   setBusy(true);
   try{
     await template(a);
     save([...items.filter(i=>i.id!==draft.id),draft]);
   }catch{setError('مدل دریافت نشد. دوباره تلاش کنید.')}finally{setBusy(false)}
 }
 const list=assets.filter(m=>group(m)===tab);
 return <div dir="rtl" className="fixed inset-0 z-[270] flex items-center justify-center bg-slate-950/45 p-3">
  <section role="dialog" aria-label="نور و جزئیات" className="flex max-h-[96dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white text-slate-800 shadow-xl">
   <header className="flex items-center gap-3 border-b p-3"><strong>نور و جزئیات</strong>
    {['چراغ','نما','هود'].map(v=><button key={v} className={button+(tab===v?active:'')} onClick={()=>{setTab(v);setDraft(undefined);setError('')}}>{v}</button>)}
    <button disabled={busy} className={button+' mr-auto'} onClick={close}>بستن</button>
   </header>
   <div className="grid min-h-0 grid-cols-2 gap-4 overflow-auto p-4">
    <div className="max-h-[68dvh] overflow-y-auto">
     <div className="grid grid-cols-2 gap-2 lg:grid-cols-3">{list.map(m=><button key={m.id} data-model={m.id} onClick={()=>choose(m)}
       className={'rounded-xl border p-2 text-xs font-bold '+(a===m?'border-indigo-600 bg-indigo-50':'bg-slate-50')}>
       <img className="mx-auto h-20 w-full object-contain" loading="lazy" src={library+m.thumbnail} alt=""/>{m.nameFa}
     </button>)}</div>
    </div>
    <div className="space-y-3 text-sm">
     {face&&<select aria-label="کابینت میزبان" className="w-full rounded border p-2" value={boxId} onChange={e=>{setBoxId(e.target.value);setDraft(undefined)}}>
      {boxes.map(({w,b},i)=><option key={b.id} value={b.id}>{w.name} · باکس {i+1} · {b.width} × {b.height} cm</option>)}
     </select>}
     {outline.length<3?<p>{face?'ابتدا یک کابینت بسازید':'ابتدا محدوده آشپزخانه را رسم کنید'}</p>:<>
      <p>{face?'روی نمای کابینت بزنید. ارتفاع از پایین باکس است.':'محل نصب را در پلان سقف لمس کنید.'}</p>
      <svg style={{direction:"ltr"}} className="h-[29dvh] w-full cursor-crosshair touch-none rounded-xl bg-slate-50" viewBox={[x-5,y-5,w+10,h+10].join(' ')}
       onPointerDown={e=>{
         if(!draft)return;
         const matrix=e.currentTarget.getScreenCTM();if(!matrix)return;
         const q=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
         setDraft({...draft,x:Math.round(q.x),y:Math.round(face?h-q.y:q.y)});
       }}>
       <g transform={face?'translate(0 '+h+') scale(1 -1)':undefined} strokeWidth={Math.max(w,h)/300}>
        <polygon points={points(outline)} fill="white" stroke="#475569"/>
        {!face&&boxes.map(({w,b})=><polygon key={b.id} points={points(footprint(w,b))} fill={w.island?'#ead5aa':'#dbe4ec'} stroke="#94a3b8"/>)}
        {face&&box?.doors.map(d=><rect key={d.id} x={d.startCm} y={box.plinth} width={d.widthCm} height={box.height-box.plinth-box.countertopCm} stroke="#94a3b8" fill="#f6f3ef"/>)}
        {items.filter(i=>i.id!==draft?.id&&i.boxId===(face?boxId:undefined)).map(i=>{
          const m=assets.find(s=>s.id===i.asset);return m&&<polygon key={i.id} points={points(shape(i,m))} fill="#64748b"/>
        })}
        {draft&&a&&<polygon points={points(shape(draft,a))} fill={warn?'#dc2626':'#4f46e5'} stroke={warn?'#dc2626':'#4f46e5'}/>}
       </g>
      </svg>
     </>}
     {a&&draft&&outline.length>=3&&<>
      <p className="font-bold">{a.nameFa} · <bdi dir="ltr">{Object.values(a.boundsCm).join(' × ')} cm</bdi></p>
      <div className="flex flex-wrap items-center gap-2">
       {(['x','y'] as const).map(k=><label key={k}>{k.toUpperCase()} <input className="w-20 rounded border p-2" type="number" step=".5" value={draft[k]} onChange={e=>setDraft({...draft,[k]:Number(e.target.value)})}/></label>)}
       {!face&&<button className={button} onClick={()=>setDraft({...draft,turn:(draft.turn+1)%4})}>چرخش ۹۰°</button>}
      </div>
      <div className="flex items-center gap-2"><button className={button} onClick={()=>setDraft({...draft,color:undefined})}>{face?'متریال بدنه':'رنگ اصلی'}</button>
       {['#c89b56','#293441','#f8f4ea','#7d4330'].map(c=><button key={c} aria-label={'رنگ '+c} className={'h-8 w-8 rounded-full border '+(draft.color===c?'ring-2':'')} style={{background:c}} onClick={()=>setDraft({...draft,color:c})}/>)}
       <input type="color" aria-label="رنگ دلخواه" value={draft.color??'#ffffff'} onChange={e=>setDraft({...draft,color:e.target.value})}/>
      </div>
      {tab==='هود'&&<p>فقط نمایشی؛ ارتفاع نصب واقعی طبق دستور سازنده تعیین می‌شود.</p>}
      {warn&&<p className="text-red-700">{warn}</p>}
     </>}
     {error&&<p role="alert">{error}</p>}
    </div>
   </div>
   <footer className="flex items-center gap-2 border-t p-3">
    <select aria-label="مدل‌های نصب‌شده" className="max-w-[44%] rounded border p-2" value={edit?draft?.id:''} onChange={e=>{
      const i=items.find(f=>f.id===e.target.value),m=assets.find(a=>a.id===i?.asset);
      if(m&&i){setTab(group(m));if(i.boxId)setBoxId(i.boxId);setDraft(i)}else setDraft(undefined)
    }}><option value="">مدل‌های نصب‌شده ({items.length})</option>{items.map((i,n)=><option key={i.id} value={i.id}>{n+1} · {assets.find(m=>m.id===i.asset)?.nameFa}</option>)}</select>
    {edit&&<button className={button} disabled={busy} onClick={()=>save(items.filter(i=>i.id!==draft?.id))}>حذف مدل</button>}
    <button className={button+active+' mr-auto disabled:opacity-40'} disabled={!draft||!!warn||busy||outline.length<3} onClick={apply}>{busy?'در حال بارگذاری':edit?'ثبت تغییرات':'درج مدل'}</button>
   </footer>
  </section>
 </div>
}
