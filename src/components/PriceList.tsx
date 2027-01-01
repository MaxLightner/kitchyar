
import React,{useEffect,useMemo,useState,useRef} from 'react';
import {ArrowRight,Search,Save,Tag,Download,Upload,RotateCcw,ExternalLink} from 'lucide-react';
import {priceCatalog,loadPrices,savePrices,quantities,effectiveRate,defaultPrices,priceBackup,parsePriceBackup,type PriceItem,type Prices} from '../cad/projectPricing';
import {MARKET_DATE,MARKET_BUILD_PERCENT,MARKET_INSTALL_PERCENT} from '../cad/marketPricing';
import type {ProjectState} from '../cad/types';
import {getAssets} from '../cad/fixtureDetails';
import {checkCutGroups} from '../cad/projectCutReport';

export const money=(n:number|null|undefined)=>n==null?'-':n.toLocaleString('fa-IR',{maximumFractionDigits:3});
export const numericValue=(v:string)=>v.trim()===''?null:Number(v.replace(/[۰-۹]/g,n=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(n))).replace(/[٠-٩]/g,n=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(n))).replace(/[٬,]/g,'').replace('٫','.'));
const marketDate=new Intl.DateTimeFormat('fa-IR',{year:'numeric',month:'long',day:'numeric',timeZone:'Asia/Tehran'}).format(new Date(MARKET_DATE+'T00:00:00Z'));
export function PriceList({projects,projectIds,onClose}:{projects:ProjectState[];projectIds?:string[];onClose:()=>void}){
 const [draft,setDraft]=useState(loadPrices),[query,setQuery]=useState(''),[category,setCategory]=useState('همه'),[filter,setFilter]=useState<'all'|'missing'|'manual'|'market'>('all'),[dirty,setDirty]=useState(false),[status,setStatus]=useState(''),[fixtures,setFixtures]=useState<PriceItem[]>([]);
 const fileInput=useRef<HTMLInputElement>(null);
 useEffect(()=>{let alive=true;getAssets().then(items=>{if(alive)setFixtures(items.map(a=>({id:'fixture:'+a.id,name:a.nameFa,category:'دکور و اکسسوری',unit:'عدد',optional:true})));}).catch(()=>{if(alive)setStatus('کاتالوگ دکور و چراغ‌ها بارگذاری نشد.');});return()=>{alive=false;};},[]);
 const catalog=useMemo(()=>priceCatalog(projects,[...fixtures,...projects.flatMap((p,i)=>projectIds?.[i]?quantities(p,checkCutGroups(p,projectIds[i])).lines:[])]),[projects,projectIds,fixtures]);
 const categories=['همه',...new Set(catalog.map(i=>i.category))];
 const normalized=(s:string)=>s.toLowerCase().replace(/ي/g,'ی').replace(/ك/g,'ک');
 const allRows=useMemo(()=>catalog.map(i=>({item:i,rate:effectiveRate(draft,i)})),[catalog,draft]);
 const rows=allRows.filter(({item:i,rate:r})=>(category==='همه'||i.category===category)&&(filter==='all'||filter==='missing'&&r.price==null||filter==='manual'&&r.origin==='manual'||filter==='market'&&r.origin==='market')&&normalized(i.name+' '+i.id).includes(normalized(query)));
 const alter=(fn:(p:Prices)=>Prices)=>{setDraft(fn);setDirty(true);setStatus('');};
 const setRate=(id:string,v:string)=>{const price=numericValue(v);if(price!==null&&(!Number.isFinite(price)||price<0))return;alter(p=>({...p,rates:{...p.rates,[id]:{price,updatedAt:Date.now()}}}));};
 const resetRate=(id:string)=>alter(p=>{const rates={...p.rates};delete rates[id];return {...p,rates,useMarketDefaults:true};});
 const percent=(key:'buildPercent'|'installPercent',v:string)=>{const n=numericValue(v);if(n!==null&&(!Number.isFinite(n)||n<0))return;alter(p=>({...p,[key]:n}));};
 const save=()=>{try{savePrices(draft);setDirty(false);setStatus('لیست قیمت ذخیره شد؛ محاسبه مجدد پروژه برای اعمال آن لازم است.');}catch{setStatus('ذخیره نشد؛ از فایل پشتیبان استفاده کنید و دوباره تلاش کنید.');}};
 const close=()=>{if(!dirty||window.confirm('تغییرات ذخیره نشده‌اند. خارج می‌شوید؟'))onClose();};
 const backup=()=>{try{const data=priceBackup(draft,catalog),blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='kitchyar-price-list-'+MARKET_DATE+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);setStatus('فایل پشتیبان شامل قیمت‌های دستی و نسخه قابل بررسی نرخ‌های پایه است.');}catch{setStatus('ساخت فایل پشتیبان ناموفق بود.');}};
 const restore=async(file?:File)=>{if(!file)return;try{if(file.size>10*1024*1024)throw Error('فایل بیش از اندازه بزرگ است.');const parsed=parsePriceBackup(await file.text());if(!window.confirm('قیمت‌ها و درصدهای دستی فعلی با فایل انتخابی جایگزین شوند؟ برای اعمال نهایی، ذخیره را بزنید.'))return;alter(()=>parsed);setStatus('فایل بارگذاری شد؛ برای نگهداری تغییرات ذخیره را بزنید.');}catch(e){setStatus(e instanceof Error?e.message:'فایل معتبر نیست.');}finally{if(fileInput.current)fileInput.current.value='';}};
 const resetAll=()=>{if(window.confirm('تمام نرخ‌های دستی و درصدها به پیش‌فرض بازار بازگردند؟'))alter(()=>defaultPrices());};
 return <section dir="rtl" data-testid="price-list" className="fixed inset-0 z-[90] flex flex-col bg-slate-100 text-slate-900">
   <header className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-white p-4">
     <button className="h-10 px-3 rounded-lg border flex items-center gap-2 font-bold" onClick={close}><ArrowRight size={18}/> بازگشت</button>
     <Tag className="text-indigo-600" size={24}/><h1 className="font-black text-lg">لیست قیمت</h1>
     <span className="text-sm text-slate-500">{catalog.length.toLocaleString('fa-IR')} قلم</span>
     <button data-testid="save-prices" className="ms-auto h-10 rounded-lg px-4 bg-indigo-600 text-white flex items-center gap-2 font-bold" onClick={save}><Save size={18}/> ذخیره قیمت‌ها</button>
   </header>
   <div className="flex-1 min-h-0 overflow-auto p-3 sm:p-6">
     <div className="max-w-6xl mx-auto space-y-4">
       <div className="bg-white border border-slate-200 rounded-xl p-4">
         <div className="flex flex-wrap justify-between items-center gap-2"><div><div className="font-bold text-sm">قیمت پایه بازار ایران — گردآوری {marketDate}</div><div className="text-xs text-slate-500 mt-1">نرخ پایه از منابع ایرانی یا کالای هم‌رده برآورد شده است؛ قیمت قطعی خرید نیست. قیمت دستی شما با نسخه جدید نرخ بازار جایگزین نمی‌شود.</div></div></div>
         <div className="mt-3 flex flex-wrap gap-2 text-sm">
           <button data-testid="backup-prices" className="flex items-center gap-1 border rounded-lg px-3 py-2" onClick={backup}><Download size={16}/> پشتیبان JSON</button>
           <button data-testid="restore-prices" className="flex items-center gap-1 border rounded-lg px-3 py-2" onClick={()=>fileInput.current?.click()}><Upload size={16}/> بازیابی قیمت‌ها</button>
           <input data-testid="price-backup-file" ref={fileInput} type="file" accept=".json,application/json" hidden onChange={e=>void restore(e.target.files?.[0])}/>
           <button className="flex items-center gap-1 border rounded-lg px-3 py-2 text-slate-600" onClick={resetAll}><RotateCcw size={16}/> بازگردانی همه به قیمت پایه</button>
         </div>
         <p className="text-xs text-slate-500 mt-2">قیمت‌های دستی در حافظه این مرورگر، مشترک بین پروژه‌ها ذخیره می‌شوند. برای انتقال به دستگاه دیگر فایل پشتیبان بگیرید.</p>
       </div>
       <div className="bg-white border border-slate-200 rounded-xl p-4 grid sm:grid-cols-2 gap-4">
         <label className="flex flex-col gap-2 font-bold text-sm">درصد دستمزد ساخت<input data-testid="build-percent" className="border rounded-lg p-2 font-normal" dir="ltr" inputMode="decimal" value={draft.buildPercent??''} onChange={e=>percent('buildPercent',e.target.value)} placeholder="تعیین نشده"/></label>
         <label className="flex flex-col gap-2 font-bold text-sm">درصد دستمزد نصب<input data-testid="install-percent" className="border rounded-lg p-2 font-normal" dir="ltr" inputMode="decimal" value={draft.installPercent??''} onChange={e=>percent('installPercent',e.target.value)} placeholder="تعیین نشده"/></label>
         <p className="text-xs text-slate-500 sm:col-span-2">پیش‌فرض پیشنهادی قابل‌ویرایش: ساخت {MARKET_BUILD_PERCENT}٪ و نصب {MARKET_INSTALL_PERCENT}٪ از مجموع مصالح و یراق ساخت، نه تجهیزات و خدمات دیگر. این درصدها تعرفه رسمی نیستند.</p>
       </div>
       <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
         <div className="p-3 flex flex-wrap gap-2 items-center border-b">
           <label className="relative flex-1 min-w-[180px]"><Search size={17} className="absolute right-3 top-3 text-slate-400"/><input data-testid="price-search" className="w-full rounded-lg border py-2 pr-9 pl-2" value={query} onChange={e=>setQuery(e.target.value)} placeholder="جستجوی کالا یا شناسه"/></label>
           <select className="border rounded-lg p-2" value={category} onChange={e=>setCategory(e.target.value)} aria-label="دسته‌بندی">{categories.map(c=><option key={c}>{c}</option>)}</select>
           <select className="border rounded-lg p-2" value={filter} onChange={e=>setFilter(e.target.value as typeof filter)} aria-label="وضعیت قیمت"><option value="all">همه قیمت‌ها</option><option value="manual">قیمت دستی</option><option value="market">قیمت پایه</option><option value="missing">بدون قیمت</option></select>
           <span className="text-xs text-slate-500">{allRows.filter(r=>r.rate.price!==null).length.toLocaleString('fa-IR')} دارای نرخ</span>
         </div>
         <div className="overflow-x-auto"><table className="w-full min-w-[780px] text-sm text-right">
           <thead className="bg-slate-50 text-slate-600"><tr><th className="p-3">کالا / خدمت</th><th>واحد</th><th className="w-40">قیمت واحد (تومان)</th><th>نوع نرخ</th><th className="p-3">مرجع قیمت پایه</th></tr></thead>
           <tbody>{rows.map(({item:i,rate:r})=><tr key={i.id} className="border-t border-slate-100 hover:bg-slate-50">
             <td className="p-3 font-semibold">{i.name}<div dir="ltr" className="text-[10px] text-right font-normal text-slate-400">{i.id}</div></td><td>{i.unit}</td>
             <td><input aria-label={'قیمت '+i.name} data-price-id={i.id} className={'w-36 rounded-md border p-2 text-left tabular-nums '+(r.price==null?'border-amber-300':'border-slate-300')} dir="ltr" inputMode="decimal" placeholder="-" value={r.price??''} onChange={e=>setRate(i.id,e.target.value)}/></td>
             <td className="text-xs whitespace-nowrap"><span className={r.origin==='manual'?'font-bold text-indigo-700':r.price==null?'text-amber-700':'text-slate-600'}>{r.origin==='manual'?'دستی':r.origin==='market'?(r.market?.kind==='market'?'نمونه بازار':'برآورد بازار'):'بدون قیمت'}</span>{r.origin==='manual'&&<button data-reset-price={i.id} title="بازگشت این قلم به قیمت پایه" className="ms-1 p-1 border rounded" onClick={()=>resetRate(i.id)}><RotateCcw size={13}/></button>}{r.origin==='manual'&&r.updatedAt>0&&<div className="text-slate-400">{new Date(r.updatedAt).toLocaleDateString('fa-IR')}</div>}</td>
             <td className="p-3 text-xs text-slate-500 max-w-[280px]">{r.market?<><a href={r.market.source.url} target="_blank" rel="noopener noreferrer" title={r.market.source.observation} className="inline-flex items-center gap-1 text-indigo-600 hover:underline">{r.market.source.name}<ExternalLink size={12}/></a><div title={r.market.basis} className="mt-0.5">{r.market.basis}</div>{r.origin==='manual'&&<div>قیمت پایه: {money(r.market.price)}</div>}</>:'استعلام لازم'}</td>
           </tr>)}</tbody>
         </table>{!rows.length&&<p className="p-8 text-center text-slate-500">قلمی با این شرایط یافت نشد.</p>}</div>
       </div>
     </div>
   </div>
   {status&&<div role="status" className="shrink-0 p-3 text-center text-sm font-bold bg-white border-t">{status}</div>}
 </section>;
}

