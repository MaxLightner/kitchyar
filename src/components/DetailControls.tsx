import {applyCornerDetail,applyDecorDetail,selectedBox,selectedCorner,type DetailResult} from '../cad/detailUnits';
import {createPeninsula,createTallSideDecor,editIsland,editIslandEdge,islandPrimary,edgeOf} from '../cad/islandLayout';
import type {IslandEdge,IslandEdgeKind} from '../cad/types';
import {useEffect,useState} from 'react';
import {decorateKitchen,transformDecor,copyDecor,replaceDecor} from '../cad/decorObjects';
import {decorVariants} from '../cad/decorCatalog';
import type {ProjectState} from '../cad/types';
export type DetailTab='corner'|'decor'|'island'|'accessories';
export function DetailControls({project,tab,onTab,onClose,onApply,onDrawIsland,selectedEdge,onEdge}:{project:ProjectState;tab:DetailTab;onTab:(t:DetailTab)=>void;onClose:()=>void;onApply:(fn:(p:ProjectState)=>DetailResult)=>void;onDrawIsland:()=>void;selectedEdge?:IslandEdge;onEdge?:(edge:IslandEdge)=>void}){
 const {wall,box}=selectedBox(project),d=box?.decor,primary=wall?.island&&!wall.island.sideDecor?islandPrimary(project,wall):undefined,o=primary?.island,corner=selectedCorner(project);
 const [localEdge,setLocalEdge]=useState<IslandEdge>('back');const edge=selectedEdge??localEdge;const setEdge=onEdge??setLocalEdge;const [extension,setExtension]=useState(30);useEffect(()=>{if(primary)setExtension(edgeOf(primary,edge).extensionCm??(edge==='left'||edge==='right'?65:30));},[primary?.id,edge,primary&&edgeOf(primary,edge).extensionCm]);
 const btn=(label:string,fn:()=>void,disabled=false,active=false)=><button type="button" disabled={disabled} onClick={fn} className={'rounded-lg border px-2.5 py-2 text-sm font-bold disabled:opacity-35 '+(active?'bg-indigo-600 text-white':'bg-white text-slate-800')}>{label}</button>;
 const apply=(fn:(p:ProjectState)=>DetailResult)=>()=>onApply(fn);
 return <div dir="rtl" className="absolute bottom-full mb-16 inset-x-2 z-50 flex justify-center pointer-events-none">
  <div className="pointer-events-auto max-w-[min(94vw,660px)] max-h-[min(55vh,420px)] overflow-y-auto rounded-xl border bg-white shadow-xl p-2">
    <div className="flex flex-wrap gap-2 mb-2 items-center">
      {([['corner','کنج'],['decor','دکور ساختنی'],['island','جزیره / اپن'],['accessories','دکور هوشمند']] as const).map(([t,label])=><button key={t} type="button" className={'rounded-lg px-3 py-2 text-sm font-bold '+(t===tab?'bg-indigo-600 text-white':'bg-slate-100')} onClick={()=>onTab(t)}>{label}</button>)}
      <button type="button" aria-label="بستن جزئیات" onClick={onClose} className="mr-auto px-3 py-2 font-bold">×</button>
    </div>
    <div className="flex flex-wrap gap-2 items-center">
    {tab==='corner'&&<>
      {!corner&&<span className="text-sm text-slate-600">روی کابینت نزدیک کنج داخلی بزنید.</span>}
      {btn('کنج کور',apply(p=>applyCornerDetail(p,'blind')), !corner)}
      {btn('L',apply(p=>applyCornerDetail(p,'L')), !corner)}
      {btn('۴۵°',apply(p=>applyCornerDetail(p,'45')), !corner)}
      {box&&(box.type==='base'||box.type==='tall')&&<>
      {btn('L قدی',apply(p=>applyCornerDetail(p,'L',true)),!corner)}
      {btn('۴۵° قدی',apply(p=>applyCornerDetail(p,'45',true)),!corner)}
      </>}
    </>}
    {tab==='decor'&&<>
      {!box&&<span className="text-sm text-slate-600">یونیت یا درِ موردنظر را انتخاب کنید.</span>}
      {box?.type==='tall'&&!d&&<>{btn('دکور پهلوی چپ',apply(p=>createTallSideDecor(p,'left')))}{btn('دکور پهلوی راست',apply(p=>createTallSideDecor(p,'right')))}</>}
      {btn('صاف',apply(p=>applyDecorDetail(p,'square')),!box,d?.shape==='square')}
      {btn('پخ',apply(p=>applyDecorDetail(p,'chamfer')),!box,d?.shape==='chamfer')}
      {btn('ربع‌دایره',apply(p=>applyDecorDetail(p,'round')),!box,d?.shape==='round')}
      {d&&<>{btn('طبقه −',apply(p=>applyDecorDetail(p,d.shape,{shelves:Math.max(0,d.shelves-1)})),d.shelves===0)}
        <span className="px-1 text-sm font-bold">{d.shelves}</span>{btn('طبقه +',apply(p=>applyDecorDetail(p,d.shape,{shelves:Math.min(8,d.shelves+1)})),d.shelves===8)}
        {btn('ویترین شیشه‌ای',apply(p=>applyDecorDetail(p,'square',{glass:!d.glass})),d.shape!=='square',d.glass)}
        {btn('نور',apply(p=>applyDecorDetail(p,d.shape,{light:!d.light})),false,d.light)}</>}
    </>}
    {tab==='island'&&<>
      {btn('رسم جزیره',onDrawIsland)}
      {!o&&<>{btn('ادامه اپن از چپ',apply(p=>createPeninsula(p,'left')),!box||!['base','tall'].includes(box.type))}{btn('ادامه اپن از راست',apply(p=>createPeninsula(p,'right')),!box||!['base','tall'].includes(box.type))}</>}
      {o&&primary&&<>
        <div className="w-full rounded-lg border p-3 flex flex-wrap gap-3 items-center">
          <div className="grid grid-cols-[auto_1fr_auto] grid-rows-3 gap-1 items-center shrink-0 w-44 text-xs font-bold" dir="ltr">
            <div/><button className={'rounded p-2 border '+(edge==='back'?'bg-indigo-600 text-white':'bg-slate-50')} onClick={()=>setEdge('back')}>پشت</button><div/>
            <button className={'rounded p-2 border '+(edge==='left'?'bg-indigo-600 text-white':'bg-slate-50')} onClick={()=>setEdge('left')}>چپ</button><span className="rounded bg-amber-100 border border-amber-500 text-center py-3">پلان</span><button className={'rounded p-2 border '+(edge==='right'?'bg-indigo-600 text-white':'bg-slate-50')} onClick={()=>setEdge('right')}>راست</button>
            <div/><button className={'rounded p-2 border '+(edge==='front'?'bg-indigo-600 text-white':'bg-slate-50')} onClick={()=>setEdge('front')}>جلو</button><div/>
          </div>
          <div className="flex flex-1 min-w-[180px] flex-wrap gap-2">{([['doors','درب'],['panel','نمای MDF'],['waterfall','آبشاری'],['decor','قفسه دکور'],['breakfast','صفحه صبحانه'],['open','بدون نما']] as [IslandEdgeKind,string][]).map(([kind,label])=><span key={kind}>{btn(label,apply(p=>editIslandEdge(p,edge,kind,extension)),false,edgeOf(primary,edge).kind===kind)}</span>)}
            <label className="flex w-full items-center gap-2 text-sm">پیش‌آمدگی (cm)<input aria-label="عمق صفحه صبحانه" type="number" min={20} max={100} value={extension} onChange={e=>setExtension(Math.max(20,Math.min(100,Number(e.target.value))))} className="w-20 rounded border p-1"/>{btn('اعمال',apply(p=>editIslandEdge(p,edge,'breakfast',extension)))}</label>
          </div>
        </div>
        {btn('پشت‌به‌پشت',apply(p=>editIsland(p,'double')),!!o.attached||project.walls.filter(w=>w.island?.groupId===o.groupId).length>1)}
        {btn('تک‌ردیفه',apply(p=>editIsland(p,'single')),project.walls.filter(w=>w.island?.groupId===o.groupId).length<2)}
        {btn('پیشخوان ۳۰',apply(p=>editIsland(p,'overhang')),false,!!o.overhangCm)}
        {btn('آبشاری چپ',apply(p=>editIsland(p,'waterfallLeft')),false,o.waterfallLeft)}
        {btn('آبشاری راست',apply(p=>editIsland(p,'waterfallRight')),false,o.waterfallRight)}
        {btn('پشت و بغل',apply(p=>editIsland(p,'finish')),false,o.finished)}
        {btn('ادامه از انتها',apply(p=>createPeninsula(p,'right')),!box||box.type!=='base')}
        {!o.attached&&([['left','←'],['right','→'],['up','↑'],['down','↓']] as const).map(([a,l])=><span key={a}>{btn(l,apply(p=>editIsland(p,a)))}</span>)}
      </>}
    </>}
    {tab==='accessories'&&<>{btn('چیدمان خودکار',()=>{if(!project.decorObjects?.length||window.confirm('چیدمان جدید جایگزین دکورهای فعلی می‌شود. ادامه می‌دهید؟'))onApply(p=>decorateKitchen(p));})}{btn('پاک‌کردن تزئینات',apply(p=>decorateKitchen(p,true)),!project.decorObjects?.length)}{project.decorObjects?.filter(o=>o.id===project.selectedDecorId).map((o,i)=><div key={o.id} className='flex flex-wrap items-center gap-1 rounded border p-1 text-xs'><span className='font-bold'>دکور انتخاب‌شده</span><button className='border rounded px-2 py-1' onClick={apply(p=>copyDecor(p,o.id))}>کپی</button><select aria-label='تعویض مدل دکور' className='border rounded px-2 py-1' value={o.assetId??''} onChange={e=>onApply(p=>replaceDecor(p,o.id,e.target.value))}>{decorVariants(o.kind,o.surface).map(m=><option key={m.id} value={m.id}>{m.id}</option>)}</select>{(['left','right','front','back','rotate','mirror'] as const).map((a,j)=><button key={a} type='button' aria-label={['چپ','راست','جلو','عقب','چرخش','آینه'][j]} className='border rounded px-2 py-1' onClick={apply(p=>transformDecor(p,o.id,a))}>{['←','→','↓','↑','↻','⇋'][j]}</button>)}</div>)}</>}
    </div>
  </div>
 </div>;
}
