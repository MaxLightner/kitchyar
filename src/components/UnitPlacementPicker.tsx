import type {BoxKind,DecorShape} from '../cad/types';
export type PlacementCategory='cabinet'|'closet'|'corner'|'special';
export type ClosetPreset='simple'|'pantry'|'drawers';
export type DetailPlacement='L'|'45'|'blind'|'tall'|'decor'|'peninsula';
export function UnitPlacementPicker({category,onCategory,base,upper,stepped,onStepped,onToggle,closet,onCloset,detail,onDetail,island,onIsland,shape,onShape,hint,onCustom}:{category:PlacementCategory;onCategory:(c:PlacementCategory)=>void;base:boolean;upper:boolean;stepped:boolean;onStepped:()=>void;onToggle:(k:'base'|'wall')=>void;closet:ClosetPreset;onCloset:(k:ClosetPreset)=>void;detail:DetailPlacement|null;onDetail:(k:DetailPlacement)=>void;island:boolean;onIsland:()=>void;shape:DecorShape;onShape:(k:DecorShape)=>void;hint:string};onCustom?:()=>void){
 const btn=(label:string,onClick:()=>void,active:boolean,id?:string)=><button type="button" key={label} data-testid={id} aria-pressed={active} onClick={onClick} className={'rounded-lg border px-3 py-2 text-sm font-bold '+(active?'bg-indigo-600 text-white border-indigo-600':'bg-white')}>{label}</button>;
 return <div data-testid="unit-kind-picker" dir="rtl" className="absolute bottom-full mb-16 inset-x-2 z-50 flex justify-center pointer-events-none"><div className="pointer-events-auto rounded-xl border shadow-xl bg-white p-2 space-y-2 max-w-[96vw]">
 <div className="flex flex-wrap justify-center gap-1">{(['cabinet','closet','corner','special'] as const).map((c,i)=>btn(['کابینت','کمد','کنج','یونیت ویژه'][i],()=>onCategory(c),category===c,'unit-category-'+c))}</div>
 <div className="flex flex-wrap justify-center gap-1">
 {category==='cabinet'&&<>{btn('زمینی',()=>onToggle('base'),base,'unit-kind-base')}{btn('هوایی',()=>onToggle('wall'),upper,'unit-kind-wall')}{btn('هوایی پله‌ای',onStepped,stepped,'unit-kind-stepped')}</>}
 {category==='closet'&&(['simple','pantry','drawers'] as const).map((c,i)=>btn(['ساده','سوپری قدی','کشودار'][i],()=>onCloset(c),closet===c,'closet-'+c))}
 {category==='corner'&&(['L','45','blind','tall'] as const).map((c,i)=>btn(['L','۴۵°','کور','قدی'][i],()=>onDetail(c),detail===c,'corner-'+c))}
 {category==='special'&&<>{btn('جزیره',onIsland,island,'unit-kind-island')}{btn('اپن',()=>onDetail('peninsula'),detail==='peninsula')}{btn('دکور',()=>onDetail('decor'),detail==='decor')}{onCustom&&btn('یونیت سفارشی',onCustom,false,'unit-kind-custom')}</>}
 </div>
 {category==='special'&&detail==='decor'&&<div className="flex flex-wrap justify-center gap-1">{(['square','chamfer','round'] as const).map((c,i)=>btn(['صاف','پخ','ربع‌دایره'][i],()=>onShape(c),shape===c))}</div>}
 <p className="text-xs text-center text-slate-600">{hint}</p></div></div>;
}
