import {applyCornerDetail,applyDecorDetail,selectedBox,selectedCorner,type DetailResult} from '../cad/detailUnits';
import {createPeninsula,editIsland} from '../cad/islandLayout';
import {decorateKitchen} from '../cad/decorObjects';
import type {ProjectState} from '../cad/types';
export type DetailTab='corner'|'decor'|'island'|'accessories';
export function DetailControls({project,tab,onTab,onClose,onApply,onDrawIsland}:{project:ProjectState;tab:DetailTab;onTab:(t:DetailTab)=>void;onClose:()=>void;onApply:(fn:(p:ProjectState)=>DetailResult)=>void;onDrawIsland:()=>void}){
 const {wall,box}=selectedBox(project),d=box?.decor,o=wall?.island,corner=selectedCorner(project);
 const btn=(label:string,fn:()=>void,disabled=false,active=false)=><button type="button" disabled={disabled} onClick={fn} className={'rounded-lg border px-2.5 py-2 text-sm font-bold disabled:opacity-35 '+(active?'bg-indigo-600 text-white':'bg-white text-slate-800')}>{label}</button>;
 const apply=(fn:(p:ProjectState)=>DetailResult)=>()=>onApply(fn);
 return <div dir="rtl" className="absolute bottom-full mb-16 inset-x-2 z-50 flex justify-center pointer-events-none">
  <div className="pointer-events-auto max-w-[min(94vw,660px)] rounded-xl border bg-white shadow-xl p-2">
    <div className="flex flex-wrap gap-1 mb-2 items-center">
      {([['corner','کنج'],['decor','دکور ساختنی'],['island','جزیره / اپن'],['accessories','دکور هوشمند']] as const).map(([t,label])=><button key={t} type="button" className={'rounded-lg px-3 py-2 text-sm font-bold '+(t===tab?'bg-indigo-600 text-white':'bg-slate-100')} onClick={()=>onTab(t)}>{label}</button>)}
      <button type="button" aria-label="بستن جزئیات" onClick={onClose} className="mr-auto px-3 py-2 font-bold">×</button>
    </div>
    <div className="flex flex-wrap gap-1 items-center">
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
      {!o&&<>{btn('ادامه اپن از چپ',apply(p=>createPeninsula(p,'left')),box?.type!=='base'||!!wall?.cabinetAxis)}{btn('ادامه اپن از راست',apply(p=>createPeninsula(p,'right')),box?.type!=='base'||!!wall?.cabinetAxis)}</>}
      {o&&<>
        {btn('پشت‌به‌پشت',apply(p=>editIsland(p,'double')),!!o.attached||project.walls.filter(w=>w.island?.groupId===o.groupId).length>1)}
        {btn('تک‌ردیفه',apply(p=>editIsland(p,'single')),project.walls.filter(w=>w.island?.groupId===o.groupId).length<2)}
        {btn('پیشخوان ۳۰',apply(p=>editIsland(p,'overhang')),false,!!o.overhangCm)}
        {btn('آبشاری چپ',apply(p=>editIsland(p,'waterfallLeft')),false,o.waterfallLeft)}
        {btn('آبشاری راست',apply(p=>editIsland(p,'waterfallRight')),false,o.waterfallRight)}
        {btn('پشت و بغل',apply(p=>editIsland(p,'finish')),false,o.finished)}
        {!o.attached&&([['left','←'],['right','→'],['up','↑'],['down','↓']] as const).map(([a,l])=><span key={a}>{btn(l,apply(p=>editIsland(p,a)))}</span>)}
      </>}
    </>}
    {tab==='accessories'&&<>{btn('چیدمان خودکار',apply(p=>decorateKitchen(p)))}{btn('پاک‌کردن تزئینات',apply(p=>decorateKitchen(p,true)),!project.decorObjects?.length)}</>}
    </div>
  </div>
 </div>;
}
