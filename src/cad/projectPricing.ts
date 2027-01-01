import type {ProjectState} from './types';
import {defaultMarketRate,MARKET_VERSION,MARKET_BUILD_PERCENT,MARKET_INSTALL_PERCENT,type MarketRate} from './marketPricing';
import {collectCutMasterParts} from './cutMasterIds';
import {checkCutGroups,cutFingerprint,type CutGroupReport} from './projectCutReport';
import {operationLength,type CutPiece} from './cutMaster';
import {CABINET_FINISHES,COUNTERTOP_FINISHES,BACKSPLASH_FINISHES,FRIDGE_MODELS,SINK_MODELS,HOOD_MODELS,APPLIANCE_CONFIGS,GAS_WIDTH_OPTIONS,WASHING_CAPACITY_ORDER} from './constants';
import {assetHandles} from './assetLibrary';
import {DECOR_MODELS} from './decorCatalog';
import {computeWallBacksplashSpans} from './doorRules';
import {islandSlab} from './islandLayout';
import {cornerCountertopPolygons} from './cornerAssembly';
import {resolveUnit} from '../components/workshop/cad/engine';

export type PriceItem={id:string;name:string;category:string;unit:string;optional?:boolean};
export type Rate={price:number|null;updatedAt:number};
export type Prices={useMarketDefaults?:boolean;rates:Record<string,Rate>;buildPercent:number|null;installPercent:number|null;currency:'تومان'};
export type QuantityLine=PriceItem&{quantity:number|null;note?:string};
export type InvoiceLine=QuantityLine&{unitPrice:number|null;total:number|null;excluded:boolean;rateOrigin?:'manual'|'market'|'missing';marketRate?:MarketRate};
export type Quote={marketVersion?:string;createdAt:number;fingerprint:string;lines:InvoiceLine[];subtotal:number;build:number|null;install:number|null;total:number|null;missing:number;incomplete:boolean;warnings:string[];currency:string;buildPercent:number|null;installPercent:number|null};
export type ExtraLine={id:string;name:string;quantity:number;unit:string;price:number|null};
export type Storage=Pick<StorageInterface,'getItem'|'setItem'>;
type StorageInterface=globalThis.Storage;
const PRICE_KEY='kitchyar-price-list-v1';
export const emptyPrices=():Prices=>({rates:{},buildPercent:null,installPercent:null,currency:'تومان'});
const nonnegative=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
/** The deployed price book is immutable; local storage holds only user overrides. */
export const defaultPrices=():Prices=>({...emptyPrices(),useMarketDefaults:true,buildPercent:MARKET_BUILD_PERCENT,installPercent:MARKET_INSTALL_PERCENT});
export type EffectiveRate={price:number|null;updatedAt:number;origin:'manual'|'market'|'missing';market?:MarketRate};
export function effectiveRate(prices:Prices,item:{id:string}):EffectiveRate{
 const market=defaultMarketRate(item),manual=Object.prototype.hasOwnProperty.call(prices.rates,item.id)?prices.rates[item.id]:undefined;
 if(manual)return {price:manual.price,updatedAt:manual.updatedAt,origin:'manual',market};
 if(prices.useMarketDefaults&&market)return {price:market.price,updatedAt:Date.parse(market.date+'T00:00:00Z'),origin:'market',market};
 return {price:null,updatedAt:0,origin:'missing',market};
}
/** Legacy v1 entries were manual prices; absent/null legacy percentages were not configured. */
export function decodePrices(value:unknown,strict=false):Prices|null{
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 const v=value as Partial<Prices>;
 if(!v.rates||typeof v.rates!=='object'||Array.isArray(v.rates))return null;
 if(strict&&v.useMarketDefaults!==undefined&&typeof v.useMarketDefaults!=='boolean')return null;
 const modern=typeof v.useMarketDefaults==='boolean',rates:Prices['rates']=Object.create(null);
 for(const [id,raw] of Object.entries(v.rates)){
    if(typeof id!=='string'||!id||id==='__proto__'||id==='constructor'||id==='prototype'||!raw||typeof raw!=='object'||!(raw.price===null||nonnegative(raw.price))){if(strict)return null;continue;}
    rates[id]={price:raw.price,updatedAt:nonnegative(raw.updatedAt)?raw.updatedAt:0};
 }
 const pct=(n:unknown,initial:number)=>nonnegative(n)?n:modern&&n===null?null:initial;
 if(strict&&[v.buildPercent,v.installPercent].some(n=>n!==null&&!nonnegative(n)))return null;
 return {...defaultPrices(),useMarketDefaults:modern?v.useMarketDefaults:true,rates,buildPercent:pct(v.buildPercent,MARKET_BUILD_PERCENT),installPercent:pct(v.installPercent,MARKET_INSTALL_PERCENT)};
}
export function loadPrices(storage:Pick<Storage,'getItem'>=localStorage):Prices{
 try{return decodePrices(JSON.parse(storage.getItem(PRICE_KEY)??'null'))??defaultPrices();}catch{return defaultPrices();}
}
export function savePrices(p:Prices,storage:Storage=localStorage){storage.setItem(PRICE_KEY,JSON.stringify({...p,useMarketDefaults:p.useMarketDefaults===true}));}
export function priceBackup(p:Prices,catalog:PriceItem[]=[]){
 return {format:'kitchyar-price-backup-v2',exportedAt:new Date().toISOString(),marketVersion:MARKET_VERSION,prices:{...p,useMarketDefaults:p.useMarketDefaults===true},snapshot:catalog.map(i=>({id:i.id,name:i.name,unit:i.unit,...effectiveRate(p,i)}))};
}
export function parsePriceBackup(text:string):Prices{
 const raw=JSON.parse(text);if(raw?.format!=='kitchyar-price-backup-v2')throw Error('فایل پشتیبان لیست قیمت معتبر نیست.');
 const result=decodePrices(raw.prices,true);if(!result)throw Error('مقادیر فایل قیمت معتبر نیست.');return result;
}
const item=(id:string,name:string,category:string,unit:string,optional=false):PriceItem=>({id,name,category,unit,optional});
const hardware=(id:string,name:string,unit='عدد')=>item('hardware:'+id,name,'یراق و اتصالات',unit);
const service=(id:string,name:string,unit:string)=>item('service:'+id,name,'خدمات تولید و اجرا',unit);
const supply=(id:string,name:string)=>item('appliance:'+id,name,'تجهیزات', 'عدد',true);
const band=(t:number)=>item('band:'+t,'نوار PVC مناسب قطعه '+t+' میلی‌متر','نوار لبه','متر');
const finishName=(sig:string)=>{const match=Object.entries(CABINET_FINISHES).sort((a,b)=>b[0].length-a[0].length).find(([id])=>sig.startsWith('mdf_'+id+'_'));return match?.[1].label??sig.replace('mdf-carcass-neutral','MDF بدنه ساده').replace('back-hdf','فیبر پشت').replace('drawer-bottom','کف کشو').replace('mdf-plinth-dark','پاخور');};
export function sheetItem(sig:string,t:number,width=3630,height=1810){const w=Math.max(width,height),h=Math.min(width,height),size=w===3630&&h===1810?'':'@'+w+'x'+h;return item('cad-'+sig+'-'+t+size,finishName(sig)+' / '+t+' mm · '+w+' × '+h+' mm','ورق و صفحات خام','ورق');}
const staticItems:PriceItem[]=[
 sheetItem('mdf-carcass-neutral',16),sheetItem('mdf-carcass-neutral',32),sheetItem('back-hdf-3mm_white',3),sheetItem('drawer-bottom-3mm',3),sheetItem('mdf-plinth-dark',16),
 ...[3,5,16,18,25,32,36].map(band),
 hardware('hinge_soft','لولا آرام‌بند'),hardware('drawer_rail','ریل کشو','جفت'),hardware('handle_bar','دستگیره کشو'),hardware('plinth_leg','پایه قابل تنظیم'),hardware('shelf_pin','پین طبقه'),
 hardware('lift','جک / مکانیزم بالابر','ست'),hardware('pantry','مکانیزم سوپرمارکت','ست'),hardware('push','مکانیزم فشاری'),hardware('corner','مکانیزم کنج','ست'),hardware('oval_rod','لوله رخت‌آویز','متر'),hardware('rod_flange','فلنج رخت‌آویز'),hardware('led_profile','پروفیل LED','متر'),hardware('led','نوار LED','متر'),hardware('spot','چراغ هالوژن'),hardware('transformer','ترانس'),hardware('screw','پیچ'),hardware('dowel','دوبل'),hardware('connector','بست اتصال'),hardware('basket','سبد ریلی','ست'),hardware('dish_rack','آبچکان','ست'),
 item('glass:clear','شیشه شفاف','شیشه و آینه','مترمربع'),item('glass:frosted','شیشه مات','شیشه و آینه','مترمربع'),item('glass:mirror','آینه','شیشه و آینه','مترمربع'),
 service('cut','برش‌کاری (به ازای قطعه)','قطعه'),service('band','اجرت نوارکاری','متر'),service('groove','شیارزنی','متر'),service('miter','برش فارسی','متر'),service('design','هزینه طراحی','پروژه'),service('transport','حمل','پروژه'),service('drill','سوراخ‌کاری','عدد'),service('paint','رنگ‌کاری','مترمربع'),service('countertop-cut','برش محل سینک / گاز','عدد'),
 ...Object.entries(CABINET_FINISHES).flatMap(([id])=>[16,32].map(t=>sheetItem('mdf_'+id+'_smooth',t))),
 ...Object.entries(COUNTERTOP_FINISHES).map(([id,m])=>item('countertop:'+id,m.label,'صفحه کابینت','مترمربع')),
 ...Object.entries(BACKSPLASH_FINISHES).filter(([id])=>id!=='transparent').map(([id,m])=>item('backsplash:'+id,m.label,'بین کابینتی','مترمربع')),
 ...Object.entries(assetHandles).map(([id,m])=>hardware('handle:'+id,m.name)),
 ...['simple','long-bar','knob','hidden','f-profile','handleless','arch','tab'].map(id=>hardware('handle:'+id,'دستگیره '+id)),
 ...Object.entries(FRIDGE_MODELS).map(([id,m])=>supply('fridge:'+id,m.label)),
 ...Object.entries(SINK_MODELS).map(([id,m])=>supply('sink:'+id,m.label)),
 ...Object.entries(HOOD_MODELS).map(([id,m])=>supply('hood:'+id,m.label)),
 ...GAS_WIDTH_OPTIONS.map(w=>supply('gas:'+w,'گاز '+w+' سانتی‌متر')),
 ...WASHING_CAPACITY_ORDER.map(w=>supply('washing:'+w,'لباسشویی '+w+' کیلو')),
 ...Object.entries(APPLIANCE_CONFIGS).map(([id,m])=>supply(id,m.label)),
 ...DECOR_MODELS.map(m=>item('decor:'+m.id,m.id,'دکور و اکسسوری','عدد',true)),
 item('furniture:dining','میز و صندلی غذاخوری','دکور و اکسسوری','ست',true),item('furniture:tv','تلویزیون','دکور و اکسسوری','عدد',true),
];
const round=(n:number)=>Math.round(n*1000)/1000;
const area=(polygon:number[][])=>Math.abs(polygon.reduce((s,[x,y],i)=>{const [X,Y]=polygon[(i+1)%polygon.length];return s+x*Y-y*X;},0))/2/1e4;
export function quantities(project:ProjectState,groups:CutGroupReport[]):{lines:QuantityLine[];warnings:string[]}{
 const map=new Map<string,QuantityLine>(),warnings:string[]=[];
 function add(i:PriceItem,q:number|null,note?:string){
   if(q!==null&&(!Number.isFinite(q)||q<=0))return;
   const prev=map.get(i.id);map.set(i.id,{...i,quantity:prev?(prev.quantity===null||q===null?null:round(prev.quantity+q)):q===null?null:round(q),note:note??prev?.note});
 }
 for(const g of groups){
   const p=g.parts[0];add(sheetItem(p.materialSig,p.thicknessMm,g.layout?.width,g.layout?.height),g.sheets,g.reason);
   add(band(p.thicknessMm),g.bandMetres);add(service('band','اجرت نوارکاری','متر'),g.bandMetres);
   add(service('cut','برش‌کاری (به ازای قطعه)','قطعه'),g.parts.length,'مبنای محاسبه: تعداد قطعات برش‌خورده');
   const pieces:CutPiece[]=g.status==='current'||g.status==='manual'?g.layout!.pieces:g.parts.map((p,i)=>({id:i,x:0,y:0,w:p.widthMm,h:p.heightMm,operations:p.operations,grooves:p.grooves}));
   add(service('groove','شیارزنی','متر'),pieces.reduce((n,p)=>n+operationLength(p,'groove')/1000,0));
   add(service('miter','برش فارسی','متر'),pieces.reduce((n,p)=>n+operationLength(p,'miter')/1000,0));
   if(g.reason)warnings.push(finishName(p.materialSig)+' / '+p.thicknessMm+'mm: '+g.reason);
 }
 const parts=groups.flatMap(g=>g.parts);
 const ct=project.countertopFinish??'dark-quartz',bs=project.backsplashFinish??'calacatta-marble';
 const ctItem=item('countertop:'+ct,COUNTERTOP_FINISHES[ct]?.label??ct,'صفحه کابینت','مترمربع');
 for(const w of project.walls){
   const slab=islandSlab(w,project.walls),mainSlab=w.island?.secondary&&project.walls.some(other=>other.island?.groupId===w.island?.groupId&&islandSlab(other,project.walls));
   if(slab){
     let a=(slab.width*(slab.depth+slab.back)-(slab.attachInset??0)*slab.back)/1e4;
     if(w.island?.waterfallLeft&&!w.island.attached)a+=(slab.depth+slab.back)*slab.top/1e4;
     if(w.island?.waterfallRight)a+=(slab.depth+slab.back)*slab.top/1e4;add(ctItem,a,'مساحت ناخالص صفحه، بدون کسر جای تجهیزات');
   }
   if(!w.cabinetAxis&&bs!=='transparent')add(item('backsplash:'+bs,BACKSPLASH_FINISHES[bs]?.label??bs,'بین کابینتی','مترمربع'),computeWallBacksplashSpans(w,project.walls,project.cornerOwners).reduce((n,s)=>n+(s.endCm-s.startCm)*(s.topY-s.botY)/1e4,0));
   for(const a of w.appliances){
     const model=a.kind==='sink'?a.sinkModel:a.kind==='gas'?a.cooktopModel:a.kind==='washing'?a.washingCapacityKg:undefined;
     const id=a.kind==='gas'?a.kind+':'+a.width:model?a.kind+':'+model:a.kind;
     add(supply(id,APPLIANCE_CONFIGS[a.kind].label+(model?' / '+model:'')),1);
     if(a.kind==='gas')add(supply('hood:'+(a.hoodModel??'chimney'),HOOD_MODELS[a.hoodModel??'chimney']?.label??'هود'),1);
     if(a.kind==='sink'||a.kind==='gas')add(service('countertop-cut','برش محل سینک / گاز','عدد'),1);
   }
   for(const b of w.boxes){
     if(b.type==='fridge')add(supply('fridge:'+(b.fridgeModel??'default'),FRIDGE_MODELS[b.fridgeModel!]?.label??'یخچال'),1);
     if(b.cornerAssemblyOwnerId)continue;
     if(!slab&&!mainSlab&&b.countertopCm>0&&b.type==='base'){
       const a=b.cornerAssembly?cornerCountertopPolygons(b).reduce((n,s)=>n+area(s.polygon),0):b.width*(b.depth+2+(w.island?.overhangCm??0))/1e4;
       add(ctItem,a,'مساحت ناخالص صفحه؛ برای خرید سنگ کنترل شود');
     }
     if(b.workshopAssembly){for(const h of resolveUnit(b.workshopAssembly).hardware)add(hardware(h.id,h.nameFa,h.unitFa),h.qty);continue;}
     // Ordinary units are estimated from physical facade blanks, not from logical door count.
     const faces=parts.filter(p=>p.boxId===b.id&&(p.category==='DOOR'||p.category==='DRAWER_FRONT'));
     for(const p of faces){
       const door=b.doors.find(d=>d.id===p.sourceItemId);
       if(p.category==='DRAWER_FRONT'){add(hardware('drawer_rail','ریل کشو','جفت'),1);continue;}
       if(door?.kind==='lift'||door?.hardwareKind==='lift-bifold')add(hardware('lift','جک / مکانیزم بالابر','ست'),1);
       else if(door?.hardwareKind==='pantry-pullout')add(hardware('pantry','مکانیزم سوپرمارکت','ست'),1);
       else {add(hardware('hinge_soft','لولا آرام‌بند'),p.heightMm>1500?4:p.heightMm>900?3:2,'برآورد بر اساس ارتفاع لنگه؛ کنترل مدل یراق');if(door?.hardwareKind==='push-to-open')add(hardware('push','مکانیزم فشاری'),1);}
       if(door?.doorStyle?.startsWith('glass'))add(item(door.doorStyle==='glass-frosted'?'glass:frosted':'glass:clear',door.doorStyle==='glass-frosted'?'شیشه مات':'شیشه در','شیشه و آینه','مترمربع'),p.heightMm*p.widthMm/1e6,'اندازه ناخالص نما؛ ابعاد شیشه داخل فریم کنترل شود');
     }
     for(const h of b.handles??[])if(h.style!=='handleless')add(hardware('handle:'+h.style,'دستگیره '+(assetHandles[h.style as keyof typeof assetHandles]?.name??h.style)),1);
     if(b.type==='base'&&b.plinth>0)add(hardware('plinth_leg','پایه قابل تنظیم'),Math.max(4,Math.ceil(b.width/60)*2),'برآورد؛ کنترل تعداد پایه پیش از سفارش');
     add(hardware('shelf_pin','پین طبقه'),(b.shelves??[]).filter(s=>s.orient!=='vertical').length*4);
     for(const rod of b.wardrobeRods??[]){add(hardware('oval_rod','لوله رخت‌آویز','متر'),(rod.endCm-rod.startCm)/100);add(hardware('rod_flange','فلنج رخت‌آویز'),2);}
     if(b.lighting?.mode==='linear'||b.underCabinetLight){add(hardware('led','نوار LED','متر'),b.width/100);add(hardware('led_profile','پروفیل LED','متر'),b.width/100);}
     else if(b.lighting?.mode==='halogen')add(hardware('spot','چراغ هالوژن'),Math.max(1,Math.ceil(b.width/60)));
   }
 }
 for(const o of (project.decorObjects??[]).filter(o=>project.walls.some(w=>w.boxes.some(b=>b.id===o.boxId))))add(item('decor:'+(o.assetId??o.kind),o.assetId??o.kind,'دکور و اکسسوری','عدد',true),1);
 for(const o of project.diningSets??[])add(item('furniture:'+(o.kind??'dining'),o.kind==='tv'?'تلویزیون':'مبلمان / میز غذاخوری','دکور و اکسسوری','ست',true),1);
 for(const f of project.fixtures??[])add(item('fixture:'+f.asset,f.asset,'دکور و اکسسوری','عدد',true),1);
 add(service('design','هزینه طراحی','پروژه'),1);add(service('transport','حمل','پروژه'),1);
 return {lines:[...map.values()],warnings};
}
export function priceCatalog(projects:ProjectState[],additional:PriceItem[]=[]):PriceItem[]{
 const map=new Map(staticItems.map(i=>[i.id,i]));
 for(const p of projects){const parts=collectCutMasterParts(p);const groups=[...new Set(parts.map(p=>'cad-'+p.materialSig+'-'+p.thicknessMm))].map(id=>({id,parts:parts.filter(p=>'cad-'+p.materialSig+'-'+p.thicknessMm===id),status:'missing' as const,sheets:null,netArea:0,stockArea:null,bandMetres:0}));for(const i of quantities(p,groups).lines)map.set(i.id,i);}
 for(const i of additional)map.set(i.id,i);
 return [...map.values()].sort((a,b)=>a.category.localeCompare(b.category,'fa')||a.name.localeCompare(b.name,'fa'));
}
/** Recalculate on explicit user action. The stored revision retains the rates used. */
export function makeQuote(project:ProjectState,groups:CutGroupReport[],prices:Prices,excluded:string[]=[],extras:ExtraLine[]=[]):Quote{
 const q=quantities(project,groups);
 const lines:InvoiceLine[]=q.lines.map(l=>{
   const off=!!l.optional&&excluded.includes(l.id),r=effectiveRate(prices,l),price=r.price;
   return {...l,excluded:off,unitPrice:price,rateOrigin:r.origin,marketRate:r.origin==='market'?r.market:undefined,total:off?0:price===null||l.quantity===null?null:Math.round(l.quantity*price)};
 });
 for(const e of extras){const valid=nonnegative(e.price)&&nonnegative(e.quantity);lines.push({...e,category:'اقلام تکمیلی',unitPrice:e.price,total:valid?Math.round(e.quantity*e.price!):null,excluded:false});}
 const subtotal=lines.reduce((s,l)=>s+(l.total??0),0);
 // Percentage applies only to supplies needed to build cabinetry, not appliance/décor/design/transport or separately billed machining.
 const base=lines.filter(l=>!l.excluded&&!l.optional&&l.category!=='خدمات تولید و اجرا'&&l.category!=='اقلام تکمیلی');
 const baseMissing=base.some(l=>l.total===null),baseTotal=base.reduce((s,l)=>s+(l.total??0),0);
 const build=baseMissing||prices.buildPercent===null?null:Math.round(baseTotal*prices.buildPercent/100);
 const install=baseMissing||prices.installPercent===null?null:Math.round(baseTotal*prices.installPercent/100);
 const missing=lines.filter(l=>!l.excluded&&l.total===null).length+Number(build===null)+Number(install===null);
 const incomplete=groups.some(g=>g.status==='stale'||g.status==='missing'||g.status==='invalid')||missing>0;
 return {createdAt:Date.now(),fingerprint:quoteFingerprint(project,groups),lines,subtotal,build,install,total:incomplete?null:subtotal+build!+install!,missing,incomplete,warnings:[...q.warnings,...(lines.some(l=>!l.excluded&&l.rateOrigin==='market')?['بخشی از قیمت‌ها برآورد بازار است؛ برای پیش‌فاکتور قطعی استعلام کنید.']:[])],marketVersion:prices.useMarketDefaults?MARKET_VERSION:undefined,currency:prices.currency,buildPercent:prices.buildPercent,installPercent:prices.installPercent};
}
export function quoteFingerprint(p:ProjectState,groups:CutGroupReport[]){
 return JSON.stringify([cutFingerprint(groups.flatMap(g=>g.parts)),groups.map(g=>[g.id,g.status,g.sheets,g.bandMetres,g.layout?.width,g.layout?.height,g.layout?.pieces.map(p=>[p.sourcePartId,p.sheet,p.operations,p.grooves])]),p.walls.map(w=>[w.id,w.length,w.height,w.boxes,w.appliances,w.openings,w.island]),p.countertopFinish,p.backsplashFinish,p.decorObjects,p.fixtures,p.diningSets]);
}
export const readQuote=(id:string):Quote|null=>{try{return JSON.parse(localStorage.getItem('kitchyar-quote-v1:'+id)??'null');}catch{return null;}};
export const storeQuote=(id:string,q:Quote)=>localStorage.setItem('kitchyar-quote-v1:'+id,JSON.stringify(q));

