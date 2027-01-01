export const CUT_EDGES=['top','right','bottom','left'] as const;
export type CutEdge=typeof CUT_EDGES[number];
export const CUT_OPERATIONS=['band','miter','groove'] as const;
export type CutOperation=typeof CUT_OPERATIONS[number];
export type EdgeOperations=Partial<Record<CutOperation,Partial<Record<CutEdge,boolean>>>>;
export type CutGroove = {edge:CutEdge;offsetMm:number;widthMm:number;depthMm:number;lengthMm:number;face?:'near'|'far'};
export type CutPiece = {id:number; sourcePartId?:string; label?:string; x:number; y:number; w:number; h:number; rowId?:number; rowRotation?:number; sheet?:number; grain?:'horizontal'|'vertical'; operations?:EdgeOperations; grooves?:CutGroove[]; materialSig?:string; thicknessMm?:number; miterAngle?:number;profileMm?:[number,number][]};
export type CutLayout = {width:number; height:number; kerf:number; pieces:CutPiece[]; grooveOffset?:number; grooveWidth?:number; sheetCount?:number; sheetGrain?:'horizontal'|'vertical'; hasGrain?:boolean; trim?:number; packingCertificate?:string; smartLayoutStamp?:string; sourceFingerprint?:string};
export const GROOVE_OFFSET_MM=16;
export const GROOVE_WIDTH_MM=3;
export function edgeLength(p:CutPiece,edge:CutEdge){return edge==='top'||edge==='bottom'?p.w:p.h;}
export function operationLength(p:CutPiece,op:CutOperation){return op==="groove"&&p.grooves?.length?p.grooves.reduce((sum,g)=>sum+g.lengthMm,0):CUT_EDGES.reduce((sum,edge)=>sum+(p.operations?.[op]?.[edge]?edgeLength(p,edge):0),0);}
export function operationTotals(pieces:CutPiece[]):Record<CutOperation,number>{
 return {band:pieces.reduce((n,p)=>n+operationLength(p,'band'),0),miter:pieces.reduce((n,p)=>n+operationLength(p,'miter'),0),groove:pieces.reduce((n,p)=>n+operationLength(p,'groove'),0)};
}
export function normalizeCutOperations(p:CutPiece):CutPiece{
 const operations:EdgeOperations={band:{...p.operations?.band},miter:{...p.operations?.miter},groove:{...p.operations?.groove}};
 for(const edge of CUT_EDGES)if(operations.band?.[edge]&&operations.miter?.[edge])operations.miter[edge]=false;
 return {...p,operations};
}
export function toggleCutOperation(p:CutPiece,op:CutOperation,edge:CutEdge):CutPiece{
 const enabled=!p.operations?.[op]?.[edge];
 const operations:EdgeOperations={...p.operations,[op]:{...p.operations?.[op],[edge]:enabled}};
 if(enabled&&op!=='groove'){
   const opposite=op==='band'?'miter':'band';
   operations[opposite]={...operations[opposite],[edge]:false};
 }
 return {...p,operations};
}
export const cutRowId=(p:CutPiece)=>p.rowId??p.id;
export function cutRows(pieces:CutPiece[]){
 const map=new Map<number,CutPiece[]>();
 for(const p of pieces){const id=cutRowId(p),group=map.get(id)||[];group.push(p);map.set(id,group);}
 return [...map.entries()].map(([id,parts])=>({id,parts,piece:canonicalCutPiece(parts[0]),quantity:parts.length}));
}
export function rotateCutPiece(p:CutPiece):CutPiece{
 const operations:EdgeOperations={};
 for(const op of CUT_OPERATIONS){const edges:Partial<Record<CutEdge,boolean>>={};CUT_EDGES.forEach((edge,i)=>{if(p.operations?.[op]?.[edge])edges[CUT_EDGES[(i+1)%4]]=true;});operations[op]=edges;}
 return {...p,profileMm:p.profileMm?.map(([x,y])=>[p.h-y,x]),grooves:p.grooves?.map(g=>({...g,edge:CUT_EDGES[(CUT_EDGES.indexOf(g.edge)+1)%4]})),w:p.h,h:p.w,grain:p.grain==='horizontal'?'vertical':p.grain==='vertical'?'horizontal':undefined,operations,rowRotation:((p.rowRotation??0)+1)%4};
}
export function canonicalCutPiece(p:CutPiece):CutPiece{
 let result=p;const rotation=((p.rowRotation??0)%4+4)%4;
 for(let i=0;i<(4-rotation)%4;i++)result=rotateCutPiece(result);
 return {...result,rowRotation:0};
}
export function orientCutPiece(p:CutPiece,rotation:number):CutPiece{
 let result=canonicalCutPiece(p);
 for(let i=0;i<((rotation%4+4)%4);i++)result=rotateCutPiece(result);
 return result;
}
export function grooveFits(p:CutPiece,offset:number,width:number){
 return CUT_EDGES.every(edge=>{const g=p.grooves?.find(g=>g.edge===edge);return !p.operations?.groove?.[edge]||(g?.offsetMm??offset)+(g?.widthMm??width)<=(edge==='top'||edge==='bottom'?p.h:p.w);});
}
export const stockGrain=(l:CutLayout):'horizontal'|'vertical'|undefined=>((l.hasGrain??!!l.sheetGrain)||l.pieces.some(p=>p.sourcePartId&&p.grain))?(l.width>=l.height?'horizontal':'vertical'):undefined;
export const sheetOf=(p:CutPiece)=>p.sheet??0;
export const sheetCount=(l:CutLayout)=>Math.max(1,l.sheetCount??1,...l.pieces.map(p=>sheetOf(p)+1));
const EPS=1e-6;
export function outside(p:CutPiece,l:CutLayout) {return p.x < -EPS || p.y < -EPS || p.x+p.w > l.width+EPS || p.y+p.h > l.height+EPS;}
export function conflicts(a:CutPiece,b:CutPiece,k:number) {
  return sheetOf(a)===sheetOf(b) && a.id!==b.id && a.x < b.x+b.w+k-EPS && a.x+a.w+k > b.x+EPS && a.y < b.y+b.h+k-EPS && a.y+a.h+k > b.y+EPS;
}
export function legal(p:CutPiece,others:CutPiece[],k:number){return !others.some(q=>conflicts(p,q,k));}
// The nearest feasible point is on a forbidden rectangle edge or its intersection.
// The sheet boundary is deliberately NOT a constraint: overflow remains editable.
export function settle(p:CutPiece,others:CutPiece[],k:number,dir?:'left'|'right'|'up'|'down'):CutPiece {
  const rest=others.filter(q=>q.id!==p.id&&sheetOf(q)===sheetOf(p));
  const valid=(q:CutPiece)=>legal(q,rest,k);
  if(valid(p))return p;
  const xs=[p.x],ys=[p.y];
  for(const q of rest){xs.push(q.x-p.w-k,q.x+q.w+k);ys.push(q.y-p.h-k,q.y+q.h+k);}
  if(dir){
    const horizontal=dir==='left'||dir==='right';
    const positive=dir==='right'||dir==='down';
    const base=horizontal?p.x:p.y;
    const values=(horizontal?xs:ys).filter(v=>positive?v>=base-EPS:v<=base+EPS).sort((a,b)=>positive?a-b:b-a);
    for(const v of values){const q={...p,...(horizontal?{x:v}:{y:v})};if(valid(q))return q;}
  }
  let best={...p,x:Math.max(...rest.map(q=>q.x+q.w+k),p.x)},score=Infinity;
  for(const x of xs)for(const y of ys){const d=(x-p.x)**2+(y-p.y)**2;if(d>=score)continue;const q={...p,x,y};if(valid(q)){best=q;score=d;}}
  return best;
}
export function snap(p:CutPiece,l:CutLayout,tol:number):CutPiece {
  const xs=[0,l.width-p.w],ys=[0,l.height-p.h];
  for(const q of l.pieces){if(q.id===p.id||sheetOf(q)!==sheetOf(p))continue;xs.push(q.x,q.x+q.w-p.w,q.x-p.w-l.kerf,q.x+q.w+l.kerf);ys.push(q.y,q.y+q.h-p.h,q.y-p.h-l.kerf,q.y+q.h+l.kerf);}
  const nearest=(v:number,options:number[])=>options.reduce((best,n)=>Math.abs(n-v)<Math.abs(best-v)?n:best,Infinity);
  const x=nearest(p.x,xs),y=nearest(p.y,ys);
  return {...p,x:Math.abs(x-p.x)<=tol?x:p.x,y:Math.abs(y-p.y)<=tol?y:p.y};
}
export function validLayout(l:CutLayout){return l.pieces.length>0 && l.pieces.every(p=>!outside(p,l)&&legal(p,l.pieces,l.kerf)&&grooveFits(p,l.grooveOffset??GROOVE_OFFSET_MM,l.grooveWidth??GROOVE_WIDTH_MM)&&(!p.grain||!stockGrain(l)||p.grain===stockGrain(l)));}
export function cutPdf(l:CutLayout):Blob {
  if(!validLayout(l))throw Error('Invalid cut layout');
  const W=842,H=595,s=Math.min(770/l.width,470/l.height),ox=(W-l.width*s)/2,oy=H-75-l.height*s;
  const n=(v:number)=>v.toFixed(3);
  const label=(x:number,y:number,size:number,t:string)=>'BT /F1 '+size+' Tf '+n(x)+' '+n(y)+' Td ('+t+') Tj ET\n';
  const totals=operationTotals(l.pieces),streams:string[]=[];
  for(let sheet=0;sheet<sheetCount(l);sheet++){
    let stream='0.12 0.16 0.22 RG 0.7 w\n'+label(36,H-30,18,'Kitchyar | Cut Master | Sheet '+(sheet+1)+' / '+sheetCount(l))+label(36,H-48,11,l.width+' x '+l.height+' mm | Kerf: '+l.kerf+' mm');
    stream+='[4 3] 0 d '+n(ox)+' '+n(oy)+' '+n(l.width*s)+' '+n(l.height*s)+' re S [] 0 d\n';
    for(const p of l.pieces.filter(p=>sheetOf(p)===sheet)){
      const x=ox+p.x*s,y=oy+(l.height-p.y-p.h)*s,w=p.w*s,h=p.h*s;
      stream+='0.92 0.94 0.97 rg '+n(x)+' '+n(y)+' '+n(w)+' '+n(h)+' re B\n0 0 0 rg\n';
      if(p.profileMm?.length){stream+='0.25 0.35 0.8 RG 1 w\n'+p.profileMm.map(([px,py],i)=>n(x+px*s)+' '+n(y+h-py*s)+(i?' l\n':' m\n')).join('')+'h S\n0.12 0.16 0.22 RG 0.7 w\n';}
      const t=cutRowId(p)+': '+p.w+' x '+p.h,fs=Math.min(10,w/(t.length*.6),h*.5);
      if(fs>=2)stream+=label(x+2,y+h/2-fs/3,fs,t);
      if(p.grain)stream+=label(x+2,y+h*.75,Math.min(9,h*.2),p.grain==='horizontal'?'GRAIN H':'GRAIN V');
    }
    stream+=label(36,25,10,'Total band: '+(totals.band/1000).toFixed(3)+' m | Miter: '+(totals.miter/1000).toFixed(3)+' m | Groove: '+(totals.groove/1000).toFixed(3)+' m');
    streams.push(stream);
  }
  const sides=(p:CutPiece,op:CutOperation)=>CUT_EDGES.filter(e=>p.operations?.[op]?.[e]).map(e=>{const g=op==='groove'?p.grooves?.find(g=>g.edge===e):undefined;return e[0].toUpperCase()+(g?' '+g.offsetMm+'/'+g.widthMm+'/'+g.depthMm:op==='miter'?' '+(p.miterAngle??45):'');}).join(' ')||'-';
  for(let i=0;i<l.pieces.length;i+=24){
   let page='0 0 0 rg\n'+label(36,H-30,18,'Cut Master | Parts (mm)')+label(36,H-48,10,'Groove: offset '+(l.grooveOffset??GROOVE_OFFSET_MM)+' mm | blade '+(l.grooveWidth??GROOVE_WIDTH_MM)+' mm | Grooves: edge N/F (near/far), offset/width/depth/length')+label(36,H-68,10,'Row     Sheet     Width      Height      X       Y       Band       Miter       Groove       Grain');
   l.pieces.slice(i,i+24).forEach((p,j)=>{const y=H-90-j*18;[cutRowId(p),sheetOf(p)+1,p.w,p.h,p.x,p.y,sides(p,'band'),sides(p,'miter'),p.grooves?.length?'':sides(p,'groove'),p.grain==='horizontal'?'H':p.grain==='vertical'?'V':'-'].forEach((v,k)=>{page+=label([36,86,143,212,282,340,399,488,575,677][k],y,k===8?7:10,String(v));});if(p.grooves?.length){const gs=p.grooves.map(g=>g.edge[0].toUpperCase()+(g.face==='near'?'N':g.face==='far'?'F':'')+' '+g.offsetMm+'/'+g.widthMm+'/'+g.depthMm+'/'+g.lengthMm);for(let k=0;k<gs.length;k+=2){page+=label(575,y-Math.floor(k/2)*7,5.5,gs.slice(k,k+2).join('  '));}}});streams.push(page);
  }
  const profiles=l.pieces.filter(p=>p.profileMm?.length);
  for(let i=0;i<profiles.length;i+=12){
    let page='0 0 0 rg\n'+label(36,H-30,18,'CNC contour coordinates - mm, top-left origin');
    for(const [j,p] of profiles.slice(i,i+12).entries()){
      page+=label(36,H-68-j*40,11,'Row '+cutRowId(p)+' / Sheet '+(sheetOf(p)+1)+' / Blank '+p.w+' x '+p.h);
      page+=label(36,H-84-j*40,9,p.profileMm!.map(([x,y])=>'['+x+','+y+']').join('  '));
    }
    streams.push(page);
  }
  const objects:string[]=['<< /Type /Catalog /Pages 2 0 R >>','', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  const kids:string[]=[];
  for(const st of streams){const id=objects.length+1;kids.push(id+' 0 R');objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /Font << /F1 3 0 R >> >> /Contents '+(id+1)+' 0 R >>','<< /Length '+st.length+' >>\nstream\n'+st+'endstream');}
  objects[1]='<< /Type /Pages /Kids ['+kids.join(' ')+'] /Count '+kids.length+' >>';
  let pdf='%PDF-1.4\n',offsets=[0];objects.forEach((o,i)=>{offsets.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+o+'\nendobj\n';});const xref=pdf.length;pdf+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
  return new Blob([pdf],{type:'application/pdf'});
}

/** Translate the selected set rigidly. Only selected parts may move; sheet overflow is allowed. */
export function settleGroup(group:CutPiece[],others:CutPiece[],k:number):CutPiece[] {
  if(!group.length)return [];
  const ids=new Set(group.map(p=>p.id)),rest=others.filter(p=>!ids.has(p.id)&&sheetOf(p)===sheetOf(group[0]));
  const translate=(x:number,y:number)=>group.map(p=>({...p,x:p.x+x,y:p.y+y}));
  const free=(g:CutPiece[])=>g.every(p=>legal(p,rest,k));
  if(free(group))return group;
  const xs=new Set([0]),ys=new Set([0]);
  for(const p of group)for(const q of rest){xs.add(q.x-p.x-p.w-k);xs.add(q.x+q.w+k-p.x);ys.add(q.y-p.y-p.h-k);ys.add(q.y+q.h+k-p.y);}
  const right=Math.max(...rest.map(q=>q.x+q.w+k))-Math.min(...group.map(p=>p.x));
  let best=translate(right,0),score=right*right;
  const xsort=[...xs].sort((a,b)=>Math.abs(a)-Math.abs(b)),ysort=[...ys].sort((a,b)=>Math.abs(a)-Math.abs(b));
  for(const x of xsort){if(x*x>=score)break;for(const y of ysort){const d=x*x+y*y;if(d>=score)break;const g=translate(x,y);if(free(g)){best=g;score=d;}}}
  return best;
}
export function snapGroup(group:CutPiece[],l:CutLayout,tol:number):CutPiece[]{
  if(!group.length)return [];
  const ids=new Set(group.map(p=>p.id)),rest=l.pieces.filter(p=>!ids.has(p.id)&&sheetOf(p)===sheetOf(group[0]));
  let dx=Infinity,dy=Infinity;
  for(const p of group){const q=snap(p,{...l,pieces:rest},tol);const x=q.x-p.x,y=q.y-p.y;if(Math.abs(x)>EPS&&Math.abs(x)<Math.abs(dx))dx=x;if(Math.abs(y)>EPS&&Math.abs(y)<Math.abs(dy))dy=y;}
  return group.map(p=>({...p,x:p.x+(Number.isFinite(dx)?dx:0),y:p.y+(Number.isFinite(dy)?dy:0)}));
}
export function sheetClearances(l:CutLayout){
  const right=l.pieces.reduce<CutPiece|undefined>((a,p)=>!a||p.x+p.w>a.x+a.w?p:a,undefined);
  const left=l.pieces.reduce<CutPiece|undefined>((a,p)=>!a||p.x<a.x?p:a,undefined);
  const top=l.pieces.reduce<CutPiece|undefined>((a,p)=>!a||p.y<a.y?p:a,undefined);
  const bottom=l.pieces.reduce<CutPiece|undefined>((a,p)=>!a||p.y+p.h>a.y+a.h?p:a,undefined);
  return {right,left,top,bottom};
}

/** Order only; similar parts remain distinct with their original dimensions and finishes. */
export function smartCutRows(pieces:CutPiece[]){
 const pending=cutRows(pieces).sort((a,b)=>b.piece.w*b.piece.h-a.piece.w*a.piece.h||a.id-b.id);
 const out:typeof pending=[];
 const close=(a:CutPiece,b:CutPiece)=>{
   const [aw,ah]=[a.w,a.h].sort((x,y)=>x-y),[bw,bh]=[b.w,b.h].sort((x,y)=>x-y);
   return (Math.abs(aw-bw)<=10&&Math.abs(ah-bh)<=10)||Math.abs(aw*ah-bw*bh)<=.05*Math.max(aw*ah,bw*bh);
 };
 while(pending.length){const first=pending.shift()!;out.push(first);for(let i=0;i<pending.length;){if(close(first.piece,pending[i].piece))out.push(pending.splice(i,1)[0]);else i++;}}
 return out;
}
export function alignGrain(p:CutPiece,grain:'horizontal'|'vertical'|undefined){
 if(!p.grain||!grain||p.grain===grain)return p;
 return rotateCutPiece(p);
}
type FreeRect={x:number;y:number;w:number;h:number};
type PackSheet={free:FreeRect[];parts:CutPiece[];cutWaste:number};
/** Search global permutations of physical parts, independently of their table rows.
 *  Guillotine splits preserve straight-cut feasibility; the objectives are lexicographic:
 *  fewer sheets, less kerf/offcut loss, and larger contiguous reusable remnants.
 */
export function arrangeCutLayout(l:CutLayout):CutLayout{
 const trim=Math.max(0,l.trim??0),kerf=Math.max(0,l.kerf),W=l.width-2*trim,H=l.height-2*trim;
 if(W<=0||H<=0)throw Error('حاشیه ورق بیش از حد است');
 if(!l.pieces.length)return {...l,sheetCount:1};
 const grain=stockGrain(l),area=W*H;
 const candidates=l.pieces.map(p=>{
   const oriented=alignGrain(p,grain),choices=p.grain?[oriented]:[oriented,rotateCutPiece(oriented)];
   const fits=choices.filter(q=>q.w<=W+EPS&&q.h<=H+EPS);
   if(!fits.length)throw Error('قطعه ردیف '+cutRowId(p)+' با ابعاد یا جهت راه چوب در ورق جا نمی‌شود.');
   return {p,choices:fits};
 });
 type Item=typeof candidates[number];
 const byArea=(a:Item,b:Item)=>b.p.w*b.p.h-a.p.w*a.p.h;
 const sorters=[byArea,(a:Item,b:Item)=>Math.max(b.p.w,b.p.h)-Math.max(a.p.w,a.p.h),(a:Item,b:Item)=>Math.min(b.p.w,b.p.h)-Math.min(a.p.w,a.p.h),(a:Item,b:Item)=>b.p.w+b.p.h-a.p.w-a.p.h,(a:Item,b:Item)=>b.p.w-a.p.w,(a:Item,b:Item)=>b.p.h-a.p.h];
 let seed=146959810;
 const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const lowerBound=Math.ceil(candidates.reduce((n,c)=>n+c.p.w*c.p.h,0)/area-EPS);
 let best:PackSheet[]|null=null,bestOrder:Item[]|null=null,bestWaste=Infinity,bestFragment=Infinity;
 const pack=(order:Item[],rule:number,split:number):PackSheet[]|null=>{
   const sheets:PackSheet[]=[];
   for(const item of order){
     let winner:{sheet:number;rect:number;part:CutPiece;score:number}|null=null;
     for(let i=0;i<sheets.length;i++)for(let j=0;j<sheets[i].free.length;j++){
       const f=sheets[i].free[j];
       for(const q of item.choices){
         if(q.w>f.w+EPS||q.h>f.h+EPS)continue;
         const dw=f.w-q.w,dh=f.h-q.h,waste=f.w*f.h-q.w*q.h;
         const score=rule===0?waste/area+Math.min(dw/W,dh/H)*.01:rule===1?Math.min(dw/W,dh/H)+waste/area*.05:rule===2?Math.max(dw/W,dh/H)+waste/area*.05:waste/area+Math.max(dw/W,dh/H)*.15;
         // Compare every usable free rectangle on every existing sheet.
         if(!winner||score<winner.score)winner={sheet:i,rect:j,part:q,score};
       }
     }
     if(!winner){
       if(best&&sheets.length>=best.length)return null;
       const part=item.choices.reduce((a,b)=>Math.min(W-b.w,H-b.h)<Math.min(W-a.w,H-a.h)?b:a);
       winner={sheet:sheets.length,rect:0,part,score:0};
       sheets.push({free:[{x:trim,y:trim,w:W,h:H}],parts:[],cutWaste:0});
     }
     const sh=sheets[winner.sheet],f=sh.free.splice(winner.rect,1)[0],q={...winner.part,x:f.x,y:f.y,sheet:winner.sheet};
     sh.parts.push(q);
     const rw=Math.max(0,f.w-q.w-kerf),rh=Math.max(0,f.h-q.h-kerf);
     const v=[{x:f.x+q.w+kerf,y:f.y,w:rw,h:f.h},{x:f.x,y:f.y+q.h+kerf,w:q.w,h:rh}];
     const h=[{x:f.x,y:f.y+q.h+kerf,w:f.w,h:rh},{x:f.x+q.w+kerf,y:f.y,w:rw,h:q.h}];
     const sum=(r:FreeRect[])=>r.reduce((n,f)=>n+f.w*f.h,0);
     const largest=(r:FreeRect[])=>Math.max(...r.map(f=>f.w*f.h));
     const vertical=split===0?sum(v)>=sum(h):split===1?largest(v)>=largest(h):split===2?rw*f.h>=rh*f.w:rw*f.h<rh*f.w;
     const rest=(vertical?v:h).filter(r=>r.w>EPS&&r.h>EPS);
     sh.cutWaste+=Math.max(0,f.w*f.h-q.w*q.h-sum(rest));sh.free.push(...rest);
   }
   return sheets;
 };
 const consider=(order:Item[],rule:number,split:number)=>{
   const sheets=pack(order,rule,split);if(!sheets)return;
   const rem=sheets.flatMap(sh=>sh.free),waste=sheets.reduce((n,sh)=>n+sh.cutWaste,0)+rem.filter(r=>Math.min(r.w,r.h)<50).reduce((n,r)=>n+r.w*r.h,0);
   // Prefer consolidated reusable offcuts instead of many scattered slivers.
   const fragment=rem.length-rem.reduce((n,r)=>n+(r.w*r.h/area)**2,0);
   if(!best||sheets.length<best.length||(sheets.length===best.length&&(waste<bestWaste-EPS||(Math.abs(waste-bestWaste)<=EPS&&fragment<bestFragment)))){
     best=sheets;bestOrder=[...order];bestWaste=waste;bestFragment=fragment;
   }
 };
 for(const sorter of sorters){const order=[...candidates].sort(sorter);for(let rule=0;rule<3;rule++)for(let split=0;split<4;split++)consider(order,rule,split);}
 // Bounded local/global search: interleave differently sized parts across sheets rather than
 // filling row by row. Try deterministic random permutations and perturb the best order.
 const trials=candidates.length<=100?180:candidates.length<=300?90:30;
 for(let t=0;t<trials;t++){
   const base=bestOrder??[...candidates].sort(byArea);
   const order=[...base];
   if(t%5===0){
     const ranked=order.map(item=>({item,rank:item.p.w*item.p.h*(.35+rand()*1.3)})).sort((a,b)=>b.rank-a.rank);
     order.splice(0,order.length,...ranked.map(r=>r.item));
   }else{
     const swaps=1+Math.floor(rand()*Math.max(1,Math.min(12,order.length/3)));
     for(let k=0;k<swaps;k++){const a=Math.floor(rand()*order.length),b=Math.floor(rand()*order.length);[order[a],order[b]]=[order[b],order[a]];}
   }
   consider(order,t%4,Math.floor(t/4)%4);
   if(best&&(best as PackSheet[]).length===lowerBound&&t>=Math.floor(trials*.6))break;
 }
 const result=best as PackSheet[]|null;
 if(!result)throw Error('چیدمان معتبر پیدا نشد.');
 const map=new Map(result.flatMap(sh=>sh.parts).map(p=>[p.id,p]));
 return {...l,sheetCount:result.length,pieces:l.pieces.map(p=>map.get(p.id)!)};
}
