import React,{useMemo,useState} from 'react';
import {createPortal} from 'react-dom';
import {ArrowRight,FileText,Highlighter,Printer,RefreshCw,Scissors,Type,Trash2,ZoomIn,ZoomOut,Tag,Box,Plus} from 'lucide-react';
import type {ProjectState,Wall} from '../cad/types';
import type {SavedProjectRecord} from '../cad/projectStorage';
import {checkCutGroups,type CutGroupReport} from '../cad/projectCutReport';
import {loadPrices,makeQuote,quoteFingerprint,readQuote,storeQuote,type Quote,type ExtraLine} from '../cad/projectPricing';
import {getWallVectors} from '../cad/cornerLogic';
import {sheetOf} from '../cad/cutMaster';
import {money,numericValue,PriceList} from './PriceList';
import {canonicalCutPiece} from '../cad/cutMaster';
import {buildUnitCarcasses} from '../cad/unitManufacturing';
import {getCornerBlockedZonesForWall} from '../cad/cornerLogic';
import './documents.css';

type Mark={id:string;page:string;x:number;y:number;width:number;height:number;type:'text'|'highlight';text?:string};
type DocSettings={marks:Mark[];excluded:string[];extras:ExtraLine[];printExcluded?:string[]};
type Page={id:string;title:string;content:React.ReactNode};
const chunks=<T,>(arr:T[],size:number):T[][]=>Array.from({length:Math.ceil(arr.length/size)},(_,i)=>arr.slice(i*size,(i+1)*size));
const fmt=(n:number)=>n.toLocaleString('fa-IR',{maximumFractionDigits:2});
const key=(id:string)=>'kitchyar-docs-v1:'+id;
function loadSettings(id:string):DocSettings{try{const s=JSON.parse(localStorage.getItem(key(id))??'null');if(s&&Array.isArray(s.marks)&&Array.isArray(s.excluded)&&Array.isArray(s.extras))return s;}catch{}return {marks:[],excluded:[],extras:[]};}
const statusName={current:'چیدمان هوشمند تأیید شده',manual:'چیدمان دستی',missing:'محاسبه نشده',stale:'قطعات قدیمی',invalid:'چیدمان نامعتبر'};
const table=(headers:string[],rows:React.ReactNode[][])=><table className="kd-table"><thead><tr>{headers.map((h,i)=><th key={i}>{h}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={i}>{r.map((c,j)=><td key={j}>{c}</td>)}</tr>)}</tbody></table>;
function Plan({project}:{project:ProjectState}){
 const pts=project.walls.flatMap(w=>[[w.x1Cm,w.y1Cm],[w.x2Cm,w.y2Cm],...w.boxes.flatMap(b=>{const v=getWallVectors(w);return [[w.x1Cm+v.tx*b.offsetX+v.nx*b.depth,w.y1Cm+v.ty*b.offsetX+v.ny*b.depth],[w.x1Cm+v.tx*(b.offsetX+b.width)+v.nx*b.depth,w.y1Cm+v.ty*(b.offsetX+b.width)+v.ny*b.depth]];})]);
 const minX=Math.min(0,...pts.map(p=>p[0]))-45,minY=Math.min(0,...pts.map(p=>p[1]))-45,maxX=Math.max(100,...pts.map(p=>p[0]))+45,maxY=Math.max(100,...pts.map(p=>p[1]))+45;
 const f=Math.max(9,Math.min(24,Math.max(maxX-minX,maxY-minY)/42));
 return <svg className="kd-plan" viewBox={[minX,minY,maxX-minX,maxY-minY].join(' ')} aria-label="پلان اندازه‌گذاری آشپزخانه">
 {project.walls.map((w,i)=>{const v=getWallVectors(w),p=(x:number,z:number)=>[w.x1Cm+v.tx*x+v.nx*z,w.y1Cm+v.ty*x+v.ny*z],coords=(x:number,z:number,wi:number,d:number)=>[p(x,z),p(x+wi,z),p(x+wi,z+d),p(x,z+d)].map(a=>a.join(',')).join(' ');const mid=p(w.length/2,-16);
 return <g key={w.id}>
 {!w.cabinetAxis&&<line x1={w.x1Cm} y1={w.y1Cm} x2={w.x2Cm} y2={w.y2Cm} stroke="#374151" strokeWidth="4"/>}
 <text x={mid[0]} y={mid[1]} fontSize={f} fill="#334155" textAnchor="middle">{'W'+(i+1)} · {fmt(w.length)} cm</text>
 {w.openings?.map(o=><polygon key={o.id} points={coords(o.offsetX,-4,o.width,8)} fill="#fff" stroke="#60a5fa" strokeWidth="2"/>)}
 {w.boxes.map((b,j)=>{const c=p(b.offsetX+b.width/2,b.depth/2);return <g key={b.id}><polygon points={coords(b.offsetX,0,b.width,b.depth)} fill={b.type==='wall'||b.type==='wall-deep'?'none':'#dee7ed'} stroke="#52657a" strokeWidth="1.2" strokeDasharray={b.type==='wall'||b.type==='wall-deep'?'5 3':undefined}/><text x={c[0]} y={c[1]} fontSize={f*.83} fill="#24384a" textAnchor="middle">{i+1}.{j+1}</text></g>;})}
 {w.appliances.map(a=>{const c=p(a.offsetX+a.width/2,32);return <g key={a.id}><polygon points={coords(a.offsetX,5,a.width,55)} fill="#a7c1cf" fillOpacity=".8" stroke="#3f6277"/><text x={c[0]} y={c[1]} textAnchor="middle" fontSize={f*.66}>{a.kind}</text></g>;})}
 </g>;})}
 {project.columns?.map(c=><rect key={c.id} x={c.xCm-c.widthCm/2} y={c.yCm-c.depthCm/2} width={c.widthCm} height={c.depthCm} fill="#cbd5e1" stroke="#64748b"/>)}
 </svg>;
}

/** Orthographic axonometric overview, deliberately schematic (not a photorealistic render). */
function Axonometric({project}:{project:ProjectState}){
 const projectPoint=(x:number,z:number,h:number):[number,number]=>[(x-z)*.866,(x+z)*.5-h];
 const faces:{key:string;pts:[number,number][];depth:number;fill:string}[]=[];
 const pts:[number,number][]=[];
 for(const w of project.walls){
   const v=getWallVectors(w);
   for(const b of w.boxes){
     if(b.cornerAssemblyOwnerId)continue;
     const world=(x:number,z:number,h:number)=>{const X=w.x1Cm+v.tx*(b.offsetX+x)+v.nx*z,Z=w.y1Cm+v.ty*(b.offsetX+x)+v.ny*z;return {p:projectPoint(X,Z,b.elevY+h),d:X+Z};};
     const corners=[world(0,0,0),world(b.width,0,0),world(b.width,b.depth,0),world(0,b.depth,0),world(0,0,b.height),world(b.width,0,b.height),world(b.width,b.depth,b.height),world(0,b.depth,b.height)];
     pts.push(...corners.map(c=>c.p));
     [[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7],[4,5,6,7]].forEach((indices,i)=>{
       const corners2=indices.map(j=>corners[j]);
       faces.push({key:b.id+':'+i,pts:corners2.map(c=>c.p),depth:corners2.reduce((n,c)=>n+c.d,0)/4+(i===4?.01:0),fill:b.type==='fridge'?'#a8bac6':['#dbe5ec','#b9c7d5','#d4e0e9','#aabed0','#eef2f6'][i]});
     });
   }
 }
 if(!pts.length)return <p className="kd-footnote">هنوز کابینتی برای نمایش وجود ندارد.</p>;
 const x=Math.min(...pts.map(p=>p[0]))-35,y=Math.min(...pts.map(p=>p[1]))-35,x2=Math.max(...pts.map(p=>p[0]))+35,y2=Math.max(...pts.map(p=>p[1]))+35;
 return <svg className="kd-axonometric" viewBox={[x,y,x2-x,y2-y].join(' ')} aria-label="نمای حجمی شماتیک آشپزخانه">{faces.sort((a,b)=>a.depth-b.depth).map(f=><polygon key={f.key} points={f.pts.map(p=>p.join(',')).join(' ')} fill={f.fill} stroke="#607487" strokeWidth="1"/>)}</svg>;
}

function Elevation({wall,index}:{wall:Wall;index:number}){
 const max=Math.max(wall.length,...wall.boxes.map(b=>b.offsetX+b.width)),height=Math.max(wall.height,...wall.boxes.map(b=>b.elevY+b.height)),font=Math.max(8,max/55);
 return <svg className="kd-elevation" viewBox={[-15,-height-25,max+30,height+45].join(' ')} aria-label={'نمای ضلع '+(index+1)}>
 <rect x="0" y={-wall.height} width={wall.length} height={wall.height} fill="#f1f5f9" stroke="#64748b"/>
 {wall.openings?.map(o=><rect key={o.id} x={o.offsetX} y={-o.elevY-o.height} width={o.width} height={o.height} fill="white" stroke="#90a9bc"/>)}
 {wall.boxes.map((b,j)=><g key={b.id}><rect x={b.offsetX} y={-b.elevY-b.height} width={b.width} height={b.height} fill="#e2e8f0" stroke="#52657a"/>{b.doors.map(d=><g key={d.id}><rect x={b.offsetX+d.startCm} y={-b.elevY-b.height+b.countertopCm} width={d.widthCm} height={Math.max(0,b.height-b.plinth-b.countertopCm)} fill={d.kind==='open'?'#f8fafc':'#d6dfe7'} stroke="#64748b"/>{d.drawerRatios?.map((r,k)=><line key={k} x1={b.offsetX+d.startCm} x2={b.offsetX+d.startCm+d.widthCm} y1={-b.elevY-b.height+b.countertopCm+r*(b.height-b.plinth-b.countertopCm)} y2={-b.elevY-b.height+b.countertopCm+r*(b.height-b.plinth-b.countertopCm)} stroke="#64748b"/>)}</g>)}<text fontSize={font} x={b.offsetX+b.width/2} y={-b.elevY-b.height-4} textAnchor="middle">{index+1}.{j+1} · {fmt(b.width)}</text></g>)}
 {wall.appliances.map(a=><g key={a.id}><rect x={a.offsetX} y={-(a.elevY??0)-(a.kind==='gas'||a.kind==='sink'?5:80)} width={a.width} height={a.kind==='gas'||a.kind==='sink'?5:80} fill="#aac3d2" stroke="#466b83"/><text fontSize={font*.75} x={a.offsetX+a.width/2} y={-(a.elevY??0)-14} textAnchor="middle">{a.kind}</text></g>)}
 <line x1="0" y1="0" x2={max} y2="0" stroke="#334155" strokeWidth="2"/><text x={max/2} y="15" fontSize={font} textAnchor="middle">{fmt(wall.length)} cm</text>
 </svg>;
}
function SheetDiagram({group,sheet}:{group:CutGroupReport;sheet:number}){
 const l=group.layout!;return <svg className="kd-sheet-diagram" viewBox={[-50,-50,l.width+100,l.height+100].join(' ')} aria-label={'نقشه برش ورق '+(sheet+1)}>
 <rect width={l.width} height={l.height} fill="#f7f0e4" stroke="#6c5940" strokeWidth="8"/>
 {l.pieces.filter(p=>sheetOf(p)===sheet).map(p=><g key={p.id}><rect x={p.x} y={p.y} width={p.w} height={p.h} fill="#c7d8df" stroke="#425c6b" strokeWidth="4"/>{p.w>75&&p.h>75&&<text x={p.x+p.w/2} y={p.y+p.h/2} fontSize={Math.min(42,p.w/6,p.h/3)} textAnchor="middle" dominantBaseline="central">{p.id}</text>}</g>)}
 </svg>;
}
function pagesFor(project:ProjectState,record:SavedProjectRecord|undefined,groups:CutGroupReport[],quote:Quote,stale:boolean):Page[]{
 const walls=project.walls,boxes=walls.flatMap((w,i)=>w.boxes.map((b,j)=>({w,b,n:(i+1)+'.'+(j+1)})));
 const units=boxes.flatMap<{id:string;n:string;kind:string;width:number;height:number;depth:number;offset:number;elev:number}>(({w,b,n})=>b.workshopAssembly?[{id:b.workshopAssembly.id,n:n+'.1',kind:b.type,width:b.width,height:b.height,depth:b.depth,offset:b.offsetX,elev:b.elevY}]:b.cornerAssemblyOwnerId?[]:buildUnitCarcasses(b,w,getCornerBlockedZonesForWall(w,walls,project.cornerOwners),walls).map(({unit},i)=>({id:unit.id,n:n+'.'+(i+1),kind:unit.kind,width:unit.widthCm,height:unit.heightCm,depth:unit.depthCm,offset:b.offsetX+unit.startCm,elev:b.elevY+b.plinth})));
 const pages:Page[]=[{id:'overview',title:'مشخصات و پلان پروژه',content:<>
 <div className="kd-meta"><div>نام پروژه <b>{record?.name??'آشپزخانه'}</b></div><div>مشتری <b>{record?.customer??'—'}</b></div><div>شماره تماس <b dir="ltr">{record?.customerPhone??'—'}</b></div><div>نسخه <b>R{record?.revision??1}</b></div><div className="kd-full">آدرس <b>{record?.address??'—'}</b></div></div>
 <h3>پلان جانمایی (سانتی‌متر)</h3><Plan project={project}/><p className="kd-footnote">شماره‌های W مربوط به اضلاع و شماره‌های دو بخشی مربوط به یونیت‌ها هستند. خطوط چین نشان‌دهنده کابینت هوایی‌اند.</p>
 <div className="kd-summary"><div>باکس / یونیت <b>{boxes.length} / {units.length}</b></div><div>قطعات برش <b>{groups.reduce((s,g)=>s+g.parts.length,0)}</b></div><div>ورق محاسبه‌شده <b>{groups.every(g=>g.sheets!==null)?groups.reduce((n,g)=>n+(g.sheets??0),0):'نامشخص'}</b></div></div>
 </>}];
 if(boxes.length)pages.push({id:'axonometric',title:'نمای حجمی طرح',content:<><Axonometric project={project}/><p className="kd-footnote">نمای شماتیک احجام بر اساس مختصات و ابعاد کابینت‌ها؛ جزئیات درها، قطعات کنج، دکور و متریال ممکن است ساده‌سازی شده باشند. برای مدل واقعی و متریال‌ها از خروجی GLB استفاده کنید.</p></>});
 walls.forEach((w,i)=>{pages.push({id:'elevation:'+w.id,title:'نمای اجرایی ضلع '+(i+1),content:<><Elevation wall={w} index={i}/><p className="kd-footnote">عرض ضلع: {fmt(w.length)} cm · ارتفاع: {fmt(w.height)} cm. نمای شماتیک؛ برای برش از جدول قطعات استفاده شود.</p>{table(['شماره','نام','عرض','ارتفاع','عمق'],w.boxes.slice(0,14).map((b,j)=>[i+1+'.'+(j+1),b.name,fmt(b.width),fmt(b.height),fmt(b.depth)]))}</>});});
 chunks(boxes,19).forEach((rows,i)=>pages.push({id:'units:'+i,title:'لیست ابعاد یونیت‌ها (cm)',content:table(['شماره','نام','نوع','عرض','ارتفاع','عمق','ارتفاع از کف'],rows.map(({b,n})=>[n,b.name,b.type,fmt(b.width),fmt(b.height),fmt(b.depth),fmt(b.elevY)]))}));
 chunks(units,18).forEach((rows,i)=>pages.push({id:'physical-units:'+i,title:'یونیت‌های تولیدی مستقل (cm)',content:<>{table(['شماره','نوع','عرض','ارتفاع بدنه','عمق','شروع روی ضلع','ارتفاع از کف'],rows.map(u=>[u.n,u.kind,fmt(u.width),fmt(u.height),fmt(u.depth),fmt(u.offset),fmt(u.elev)]))}<p className="kd-footnote">سه بخش شماره: ضلع، باکس و یونیت. شناسه قطعه به یونیت تولیدی مربوط است.</p></>}));
 chunks(groups,10).forEach((gs,i)=>pages.push({id:'materials:'+i,title:'متره ورق و نوارکاری',content:<>{table(['جنس / ضخامت','قطعات','ورق','مساحت خالص m²','پرت و باقی‌مانده m²','نوار m','وضعیت'],gs.map(g=>[g.parts[0].materialSig+' / '+g.parts[0].thicknessMm+'mm',g.parts.length,g.sheets??'—',fmt(g.netArea),g.stockArea===null?'—':fmt(g.stockArea-g.netArea),fmt(g.bandMetres),statusName[g.status]]))}<p className="kd-footnote">پرت و باقی‌مانده = مساحت ورق خریداری‌شده منهای مساحت ناخالص قطعات. مقدار قابل استفاده باید در نقشه برش کنترل شود.</p></>}));
 for(const g of groups){
   const sheetIndices=g.layout&&g.sheets!==null?[...new Set(g.layout.pieces.map(sheetOf))]:[];
   if(g.layout)sheetIndices.forEach((sheet,i)=>pages.push({id:'sheet:'+g.id+':'+sheet,title:'نقشه برش — ورق '+(i+1)+' / '+sheetIndices.length,content:<><p dir="ltr">{g.parts[0].materialSig} · {g.parts[0].thicknessMm} mm · {g.layout!.width} × {g.layout!.height} mm</p><SheetDiagram group={g} sheet={sheet}/><p className="kd-footnote">{statusName[g.status]} · شماره روی ورق مطابق شماره قطعه در لیست برش است.</p></>}));
   chunks(g.parts,17).forEach((rows,i)=>pages.push({id:'parts:'+g.id+':'+i,title:'لیست برش — '+g.parts[0].thicknessMm+' mm',content:<><p dir="ltr">{g.parts[0].materialSig}</p>{table(['#','قطعه','طول mm','عرض mm','نوار لبه','جهت رگه'],rows.map((p,j)=>{const cut=g.layout?.pieces.find(x=>x.sourcePartId===p.id),unit=units.find(u=>u.id===p.unitId);return [g.sheets!==null?cut?.id??i*17+j+1:i*17+j+1,(unit?unit.n+' · ':'')+p.label,p.widthMm,p.heightMm,Object.entries((g.sheets!==null&&cut?canonicalCutPiece(cut).operations:p.operations)?.band??{}).filter(([,on])=>on).map(([e])=>({top:'بالا',bottom:'پایین',left:'چپ',right:'راست'}[e])).join('، ')||'—',p.grain==='none'?'آزاد':p.grain==='vertical'?'عمودی':'افقی'];}))}</>}));
 }
 const openings=walls.flatMap((w,i)=>(w.openings??[]).map(o=>['W'+(i+1),o.kind,fmt(o.offsetX),fmt(o.width),fmt(o.height),fmt(o.elevY)]));
 chunks(openings,18).forEach((rows,i)=>pages.push({id:'openings:'+i,title:'بازشوها و اندازه‌گذاری (cm)',content:table(['دیوار','نوع','فاصله از ابتدا','عرض','ارتفاع','ارتفاع از کف'],rows)}));
 pages.push({id:'installation',title:'نیازمندی‌های ساخت و نصب',content:<><h3>کنترل پیش از ساخت</h3><ul className="kd-checklist"><li>☐ کنترل ابعاد نهایی محل، تراز کف، زاویه‌ها و ارتفاع سقف</li><li>☐ کنترل موقعیت و ارتفاع بازشوها، ستون و موانع</li><li>☐ تأیید طرح و جنس و رنگ صفحه، بدنه و نما توسط مشتری</li><li>☐ بررسی تعداد ورق‌ها، صحت قطعات و چیدمان هوشمند همه گروه‌ها</li><li>☐ تأیید ضخامت نوار، لبه‌ها، شیار و برش‌های خاص</li><li>☐ کنترل مدل و ابعاد واقعی تجهیزات و فضاهای سرویس‌کاری</li></ul><h3>آماده‌سازی محل نصب</h3><ul className="kd-checklist"><li>☐ موقعیت آب، فاضلاب، برق، گاز و خروجی هود با توجه به تجهیزات واقعی</li><li>☐ کنترل محل تأسیسات و تطبیق با نقشه اجرایی و دستور سازنده تجهیزات</li><li>☐ مسیر حمل، نصب، نقاط اتصال و دسترسی دستگاه‌ها</li><li>☐ تأیید نهایی یراق، نوع نصب و قیمت اقلامی که برآورد دستی دارند</li></ul><p className="kd-footnote">این فهرست کنترل است، نه اعلام تکمیل تأسیسات یا تأیید ایمنی محل. وضعیت واقعی باید توسط سازنده و نصاب بررسی شود.</p></>});
 const equip=walls.flatMap((w,i)=>w.appliances.map(a=>[i+1,a.kind,a.sinkModel??a.cooktopModel??a.washingCapacityKg??'—',fmt(a.width),fmt(a.offsetX)]));
 chunks(equip,19).forEach((r,i)=>pages.push({id:'equipment:'+i,title:'لیست تجهیزات و جانمایی',content:<>{table(['ضلع','تجهیز','مدل','عرض cm','فاصله از ابتدای ضلع cm'],r)}<p className="kd-footnote">محل و فاصله اتصالات برق، آب، فاضلاب و گاز مطابق اندازه‌گیری محل و دفترچه نصب تجهیزات کنترل شود.</p></>}));
 const active=quote.lines.filter(l=>!l.excluded);
 chunks(active,17).forEach((rows,i,all)=>pages.push({id:'invoice:'+i,title:'پیش‌فاکتور پروژه',content:<>
 <p className={'kd-state '+(stale||quote.incomplete||quote.warnings.length?'warn':'ok')}>{stale?'نیازمند محاسبه مجدد':quote.incomplete?'ناقص — مبلغ نهایی قابل تأیید نیست':quote.warnings.length?'برآورد موقت؛ چیدمان هوشمند کامل نشده':'محاسبه‌شده'} · {new Date(quote.createdAt).toLocaleDateString('fa-IR')}</p>
 {table(['شرح','مقدار','واحد','قیمت واحد','قیمت کل'],rows.map(l=>[<span title={l.note}>{l.name}{l.note&&' *'}{l.rateOrigin==='market'&&<small className="kd-footnote" style={{display:'block',margin:0}}>برآورد بازار</small>}</span>,l.quantity===null?'نامشخص':fmt(l.quantity),l.unit,money(l.unitPrice),money(l.total)]))}
 {rows.some(l=>l.rateOrigin==='market')&&<p className="kd-footnote">قیمت‌های دارای نشان برآورد بازار از نرخ‌های پایه گردآوری‌شده در {new Date((rows.find(l=>l.marketRate)?.marketRate?.date??'2027-01-01')+'T00:00:00Z').toLocaleDateString('fa-IR')} هستند؛ استعلام خرید لازم است.</p>}
 {rows.some(l=>l.note)&&<p className="kd-footnote">* مقدار برخی اقلام برآوردی است؛ قبل از سفارش و ساخت با اندازه‌گیری و یراق واقعی کنترل شود. هزینه برش بر اساس تعداد قطعات و نوار بر اساس متر طول محاسبه می‌شود.</p>}
 {i===all.length-1&&<div className="kd-totals"><div>جمع اقلام دارای قیمت <b>{money(quote.subtotal)}</b></div><div>دستمزد ساخت ({quote.buildPercent??'—'}٪) <b>{money(quote.build)}</b></div><div>دستمزد نصب ({quote.installPercent??'—'}٪) <b>{money(quote.install)}</b></div><div className="kd-total">مبلغ نهایی ({quote.currency}) <b>{stale?'نیازمند محاسبه':money(quote.total)}</b></div></div>}
 <p className="kd-footnote">برش‌کاری بر اساس تعداد قطعات است. یراق‌های غیرکارگاهی برآورد هستند؛ قبل از خرید تأیید شوند.</p></>}));
 return pages;
}
export function Documents({project,projectId,record,onClose,onCut,projects,projectIds}:{project:ProjectState;projectId:string;record?:SavedProjectRecord;onClose:()=>void;onCut:()=>void;projects:ProjectState[];projectIds:string[]}){
 const [settings,setSettings]=useState(()=>loadSettings(projectId)),[quote,setQuote]=useState(()=>readQuote(projectId)),[tick,setTick]=useState(0),[zoom,setZoom]=useState(()=>Math.max(.45,Math.min(1,(window.innerWidth-(window.innerWidth>760?220:24))/794))),[tool,setTool]=useState<'text'|'highlight'|null>(null),[selected,setSelected]=useState<string|null>(null),[status,setStatus]=useState(''),[priceOpen,setPriceOpen]=useState(false),[exporting,setExporting]=useState(false),[withRoom,setWithRoom]=useState(true),[optionsOpen,setOptionsOpen]=useState(false);
 const groups=useMemo(()=>checkCutGroups(project,projectId),[project,projectId,tick]);
 const live=useMemo(()=>makeQuote(project,groups,loadPrices(),settings.excluded,settings.extras),[project,groups,settings.excluded,settings.extras,tick]);
 const current=quote??live;
 const stale=!!quote&&(quote.fingerprint!==quoteFingerprint(project,groups)||JSON.stringify(quote.lines.map(l=>[l.id,l.quantity,l.unitPrice,l.excluded,l.rateOrigin]))!==JSON.stringify(live.lines.map(l=>[l.id,l.quantity,l.unitPrice,l.excluded,l.rateOrigin]))||quote.buildPercent!==live.buildPercent||quote.installPercent!==live.installPercent||quote.marketVersion!==live.marketVersion);
 const pages=useMemo(()=>pagesFor(project,record,groups,current,stale),[project,record,groups,current,stale]);
 const update=(next:DocSettings)=>{setSettings(next);try{localStorage.setItem(key(projectId),JSON.stringify(next));}catch{setStatus('ذخیره یادداشت‌ها ناموفق بود.');}};
 const recalc=()=>{try{const cut=checkCutGroups(project,projectId),q=makeQuote(project,cut,loadPrices(),settings.excluded,settings.extras);storeQuote(projectId,q);setQuote(q);setTick(n=>n+1);setStatus(q.incomplete?'محاسبات به‌روز شدند؛ موارد ناقص را بررسی کنید.':'محاسبات به‌روز و در این نسخه ذخیره شدند.');}catch(e){setStatus('محاسبه ناموفق: '+(e instanceof Error?e.message:String(e)));}};
 const addMark=(e:React.MouseEvent<HTMLElement>,page:string)=>{if(!tool||(e.target as HTMLElement).closest('.kd-mark'))return;const r=e.currentTarget.getBoundingClientRect();const mark:Mark={id:crypto.randomUUID(),page,x:Math.max(1,Math.min(72,(e.clientX-r.left)/r.width*100)),y:Math.max(1,Math.min(91,(e.clientY-r.top)/r.height*100)),width:tool==='text'?25:22,height:tool==='text'?8:2.4,type:tool,text:''};update({...settings,marks:[...settings.marks,mark]});setSelected(mark.id);setTool(null);};
 const changeMark=(id:string,change:Partial<Mark>)=>update({...settings,marks:settings.marks.map(m=>m.id===id?{...m,...change}:m)});
 const removeMark=()=>{if(selected){update({...settings,marks:settings.marks.filter(m=>m.id!==selected)});setSelected(null);}};
 const doExport=async()=>{setExporting(true);setStatus('آماده‌سازی مدل و تکسچرها…');try{const {exportKitchenGlb}=await import('../cad/exportKitchenGlb');await exportKitchenGlb(project,record?.name??'kitchyar',withRoom);setStatus('خروجی GLB آماده شد.');}catch(e){setStatus('خروجی GLB ناموفق: '+(e instanceof Error?e.message:String(e)));}finally{setExporting(false);}};
 const printExcluded=settings.printExcluded??[];
 const togglePrint=(id:string)=>update({...settings,printExcluded:printExcluded.includes(id)?printExcluded.filter(x=>x!==id):[...printExcluded,id]});
 const print=()=>{if(pages.every(p=>printExcluded.includes(p.id))){setStatus('حداقل یک صفحه را برای چاپ انتخاب کنید.');return;}if((stale||!quote||current.incomplete||current.warnings.length)&&!window.confirm('گزارش هنوز نهایی نیست و با هشدار چاپ می‌شود. ادامه می‌دهید؟'))return;window.print();};
 const toggle=(id:string)=>update({...settings,excluded:settings.excluded.includes(id)?settings.excluded.filter(x=>x!==id):[...settings.excluded,id]});
 const extra=(id:string,p:Partial<ExtraLine>)=>update({...settings,extras:settings.extras.map(x=>x.id===id?{...x,...p}:x)});
 return createPortal(<section dir="rtl" className="kd-documents" data-testid="documents">
 <header className="kd-toolbar"><button onClick={onClose}><ArrowRight size={17}/> بازگشت</button><div className="kd-title"><FileText size={19}/> مستندات</div><button data-testid="recalculate-quote" className="kd-primary" onClick={recalc}><RefreshCw size={17}/> محاسبه مجدد</button><button onClick={onCut}><Scissors size={17}/> کات مستر</button><button onClick={()=>setPriceOpen(true)}><Tag size={17}/> قیمت‌ها</button><button className={tool==='text'?'kd-active':''} onClick={()=>setTool(tool==='text'?null:'text')}><Type size={17}/> متن</button><button className={tool==='highlight'?'kd-active':''} onClick={()=>setTool(tool==='highlight'?null:'highlight')}><Highlighter size={17}/> هایلایت</button><button disabled={!selected} onClick={removeMark} aria-label="حذف یادداشت"><Trash2 size={17}/></button><button onClick={()=>setZoom(v=>Math.max(.5,v-.1))} aria-label="کوچک‌نمایی"><ZoomOut size={17}/></button><span>{Math.round(zoom*100)}٪</span><button onClick={()=>setZoom(v=>Math.min(1.5,v+.1))} aria-label="بزرگ‌نمایی"><ZoomIn size={17}/></button><button onClick={()=>setOptionsOpen(v=>!v)}>اقلام فاکتور</button><button onClick={print}><Printer size={17}/> چاپ / PDF</button><label className="kd-room"><input type="checkbox" checked={withRoom} onChange={e=>setWithRoom(e.target.checked)}/> محیط</label><button data-testid="export-glb" disabled={exporting} onClick={doExport}><Box size={17}/> {exporting?'در حال خروجی…':'GLB'}</button></header>
 {(status||tool||stale||!quote||groups.some(g=>g.status!=='current'))&&<div className="kd-alert" role="status">{status&&<div>{status}</div>}{tool&&<div>روی موقعیت دلخواه در صفحه کلیک کنید.</div>}{!quote&&<div>برای تثبیت قیمت‌ها در این نسخه، «محاسبه مجدد» را بزنید.</div>}{stale&&<div>طرح، قیمت‌ها یا لیست اقلام تغییر کرده است. محاسبه مجدد لازم است.</div>}{groups.filter(g=>g.status!=='current').map(g=><div key={g.id}>{g.parts[0].materialSig} ({g.parts[0].thicknessMm} mm): {g.reason}</div>)}</div>}
 <div className="kd-layout">
 <aside className="kd-nav"><strong>صفحات A4</strong>{pages.map((p,i)=><div key={p.id} className="kd-nav-row"><input type="checkbox" checked={!printExcluded.includes(p.id)} onChange={()=>togglePrint(p.id)} aria-label={'چاپ '+p.title}/><button onClick={()=>document.getElementById('kd-'+p.id)?.scrollIntoView({block:'start',behavior:'smooth'})}><span>{i+1}</span>{p.title}</button></div>)}</aside>
 <main className={'kd-reader '+(tool?'kd-mark-mode':'')}><div className="kd-paper-stack" style={{zoom}}>
 {pages.map((p,i)=><article id={'kd-'+p.id} className={'kd-page'+(printExcluded.includes(p.id)?' kd-no-print':'')} key={p.id} onClick={e=>addMark(e,p.id)}>
 <div className="kd-page-head"><b>KitchyAR</b><span>{record?.name??'پروژه آشپزخانه'} · R{record?.revision??1}</span></div><h2>{p.title}</h2>{p.content}
 <footer className="kd-page-foot"><span>مستندات پروژه · {stale?'نیازمند محاسبه مجدد':current.incomplete||current.warnings.length?'پیش‌نویس':'R'+(record?.revision??1)}</span><span>{i+1} / {pages.length}</span></footer>
 {settings.marks.filter(m=>m.page===p.id).map(m=><div key={m.id} className={'kd-mark kd-'+m.type+(selected===m.id?' kd-selected':'')} style={{top:m.y+'%',left:m.x+'%',width:m.width+'%',height:m.height+'%'}} onClick={e=>{e.stopPropagation();setSelected(m.id);}}>
 {m.type==='text'&&<textarea aria-label="متن یادداشت" placeholder="یادداشت" value={m.text??''} onFocus={()=>setSelected(m.id)} onChange={e=>changeMark(m.id,{text:e.target.value})}/>}
 {selected===m.id&&<span className="kd-mark-handle" title="جابه‌جایی یادداشت" onPointerDown={e=>{e.stopPropagation();e.currentTarget.setPointerCapture(e.pointerId);const startX=e.clientX,startY=e.clientY,rect=e.currentTarget.closest('.kd-page')!.getBoundingClientRect(),start={x:m.x,y:m.y};const el=e.currentTarget;el.onpointermove=ev=>changeMark(m.id,{x:Math.max(0,Math.min(100-m.width,start.x+(ev.clientX-startX)/rect.width*100)),y:Math.max(0,Math.min(100-m.height,start.y+(ev.clientY-startY)/rect.height*100))});el.onpointerup=()=>{el.onpointermove=null;el.onpointerup=null;};}}>↔</span>}
 </div>)}
 </article>)}
 </div></main>
 {optionsOpen&&<aside className="kd-options"><h3>اقلام پیش‌فاکتور</h3><p>تجهیزات خریداری‌شده توسط مشتری را از قیمت حذف کنید.</p>{live.lines.filter(l=>l.optional).map(l=><label key={l.id}><input type="checkbox" checked={!settings.excluded.includes(l.id)} onChange={()=>toggle(l.id)}/>{l.name} · {l.quantity??'—'}</label>)}<h3>اقلام و خدمات تکمیلی</h3><button onClick={()=>update({...settings,extras:[...settings.extras,{id:'custom:'+crypto.randomUUID(),name:'خدمت تکمیلی',quantity:1,unit:'عدد',price:null}]})}><Plus size={16}/> افزودن قلم</button>{settings.extras.map(e=><div className="kd-extra" key={e.id}><input aria-label="شرح قلم" value={e.name} onChange={v=>extra(e.id,{name:v.target.value})}/><div><input aria-label="تعداد" type="number" min="0" value={e.quantity} onChange={v=>extra(e.id,{quantity:Math.max(0,+v.target.value)})}/><input aria-label="واحد" value={e.unit} onChange={v=>extra(e.id,{unit:v.target.value})}/></div><input placeholder="قیمت واحد" aria-label="قیمت واحد قلم" inputMode="decimal" value={e.price??''} onChange={v=>{const n=numericValue(v.target.value);if(n===null||Number.isFinite(n)&&n>=0)extra(e.id,{price:n});}}/><button onClick={()=>update({...settings,extras:settings.extras.filter(x=>x.id!==e.id)})}>حذف</button></div>)}<button className="kd-primary" onClick={recalc}>محاسبه مجدد</button></aside>}
 </div>{priceOpen&&<PriceList projects={projects.some(p=>p===project)?projects:[project,...projects]} projectIds={projects.some(p=>p===project)?projectIds:[projectId,...projectIds]} onClose={()=>{setPriceOpen(false);setTick(n=>n+1);}}/>}</section>,document.body);
}

