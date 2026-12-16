export const CUT_EDGES=['top','right','bottom','left'] as const;
export type CutEdge=typeof CUT_EDGES[number];
export const CUT_OPERATIONS=['band','miter','groove'] as const;
export type CutOperation=typeof CUT_OPERATIONS[number];
export type EdgeOperations=Partial<Record<CutOperation,Partial<Record<CutEdge,boolean>>>>;
export type CutPiece = {id:number; x:number; y:number; w:number; h:number; rowId?:number; rowRotation?:number; operations?:EdgeOperations};
export type CutLayout = {width:number; height:number; kerf:number; pieces:CutPiece[]; grooveOffset?:number; grooveWidth?:number};
export const GROOVE_OFFSET_MM=16;
export const GROOVE_WIDTH_MM=3;
export function edgeLength(p:CutPiece,edge:CutEdge){return edge==='top'||edge==='bottom'?p.w:p.h;}
export function operationLength(p:CutPiece,op:CutOperation){return CUT_EDGES.reduce((sum,edge)=>sum+(p.operations?.[op]?.[edge]?edgeLength(p,edge):0),0);}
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
 return {...p,w:p.h,h:p.w,operations,rowRotation:((p.rowRotation??0)+1)%4};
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
 return CUT_EDGES.every(edge=>!p.operations?.groove?.[edge]||offset+width<=(edge==='top'||edge==='bottom'?p.h:p.w));
}
const EPS=1e-6;
export function outside(p:CutPiece,l:CutLayout) {return p.x < -EPS || p.y < -EPS || p.x+p.w > l.width+EPS || p.y+p.h > l.height+EPS;}
export function conflicts(a:CutPiece,b:CutPiece,k:number) {
  return a.id!==b.id && a.x < b.x+b.w+k-EPS && a.x+a.w+k > b.x+EPS && a.y < b.y+b.h+k-EPS && a.y+a.h+k > b.y+EPS;
}
export function legal(p:CutPiece,others:CutPiece[],k:number){return !others.some(q=>conflicts(p,q,k));}
// The nearest feasible point is on a forbidden rectangle edge or its intersection.
// The sheet boundary is deliberately NOT a constraint: overflow remains editable.
export function settle(p:CutPiece,others:CutPiece[],k:number,dir?:'left'|'right'|'up'|'down'):CutPiece {
  const rest=others.filter(q=>q.id!==p.id);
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
  for(const q of l.pieces){if(q.id===p.id)continue;xs.push(q.x,q.x+q.w-p.w,q.x-p.w-l.kerf,q.x+q.w+l.kerf);ys.push(q.y,q.y+q.h-p.h,q.y-p.h-l.kerf,q.y+q.h+l.kerf);}
  const nearest=(v:number,options:number[])=>options.reduce((best,n)=>Math.abs(n-v)<Math.abs(best-v)?n:best,Infinity);
  const x=nearest(p.x,xs),y=nearest(p.y,ys);
  return {...p,x:Math.abs(x-p.x)<=tol?x:p.x,y:Math.abs(y-p.y)<=tol?y:p.y};
}
export function validLayout(l:CutLayout){return l.pieces.length>0 && l.pieces.every(p=>!outside(p,l)&&legal(p,l.pieces,l.kerf)&&grooveFits(p,l.grooveOffset??GROOVE_OFFSET_MM,l.grooveWidth??GROOVE_WIDTH_MM));}
export function cutPdf(l:CutLayout):Blob {
  if(!validLayout(l))throw Error('Invalid cut layout');
  const W=842,H=595,s=Math.min(770/l.width,470/l.height),ox=(W-l.width*s)/2,oy=H-75-l.height*s;
  const n=(v:number)=>v.toFixed(3);
  const label=(x:number,y:number,size:number,t:string)=>'BT /F1 '+size+' Tf '+n(x)+' '+n(y)+' Td ('+t+') Tj ET\n';
  let stream='0.12 0.16 0.22 RG 0.7 w\n'+label(36,H-30,18,'Kitchyar | Cut Master')+label(36,H-48,11,l.width+' x '+l.height+' mm  |  Kerf: '+l.kerf+' mm');
  stream+='[4 3] 0 d '+n(ox)+' '+n(oy)+' '+n(l.width*s)+' '+n(l.height*s)+' re S [] 0 d\n';
  for(const p of l.pieces){const x=ox+p.x*s,y=oy+(l.height-p.y-p.h)*s,w=p.w*s,h=p.h*s;stream+='0.92 0.94 0.97 rg '+n(x)+' '+n(y)+' '+n(w)+' '+n(h)+' re B\n0 0 0 rg\n';const t=p.id+': '+p.w+' x '+p.h;const fs=Math.min(10,w/(t.length*0.6),h*0.5);if(fs>=2)stream+=label(x+2,y+h/2-fs/3,fs,t);}
  const totals=operationTotals(l.pieces);
  stream+=label(36,25,10,'Edge band: '+(totals.band/1000).toFixed(3)+' m | Miter: '+(totals.miter/1000).toFixed(3)+' m | Groove: '+(totals.groove/1000).toFixed(3)+' m');
  // Add paginated part table so even very small parts have readable dimensions.
  const streams=[stream];
  const sides=(p:CutPiece,op:CutOperation)=>CUT_EDGES.filter(e=>p.operations?.[op]?.[e]).map(e=>e[0].toUpperCase()).join('/')||'-';
  for(let i=0;i<l.pieces.length;i+=24){let page='0 0 0 rg\n'+label(36,H-30,18,'Cut Master | Parts (mm)')+label(36,H-48,10,'Groove: offset '+(l.grooveOffset??GROOVE_OFFSET_MM)+' mm | blade '+(l.grooveWidth??GROOVE_WIDTH_MM)+' mm | T/R/B/L: top/right/bottom/left')+label(36,H-68,10,'ID            Width          Height          X            Y          Band             Miter            Groove');l.pieces.slice(i,i+24).forEach((p,j)=>{const y=H-90-j*18;[p.id,p.w,p.h,p.x,p.y,sides(p,'band'),sides(p,'miter'),sides(p,'groove')].forEach((v,k)=>{page+=label([36,100,177,255,320,390,500,610][k],y,10,String(v));});});streams.push(page);}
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
  const ids=new Set(group.map(p=>p.id)),rest=others.filter(p=>!ids.has(p.id));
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
  const ids=new Set(group.map(p=>p.id)),rest=l.pieces.filter(p=>!ids.has(p.id));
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
