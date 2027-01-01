import {collectCutMasterParts,type CutMasterPart} from './cutMasterIds';
import {canonicalCutPiece,validLayout,operationLength,sheetOf,CUT_EDGES,CUT_OPERATIONS,type CutLayout,type CutPiece} from './cutMaster';
import type {ProjectState} from './types';
import {parsePackingCertificate} from './packingSolver';

/** Same source identity used by Cut Master and the quote. Never infer freshness from a date. */
export const cutGroupId=(p:CutMasterPart)=>'cad-'+p.materialSig+'-'+p.thicknessMm;
export const cutStorageBase=(projectId:string)=>'kitchyar-cut-v1:'+projectId;
export const cutFingerprint=(parts:CutMasterPart[])=>JSON.stringify(parts.map(p=>[p.id,p.materialSig,p.widthMm,p.heightMm,p.thicknessMm,p.grain,p.operations,p.grooves,p.miterAngle,p.profileMm]));
/** Stamp the precise optimized layout; moving pieces or changing stock invalidates it. */
export function cutLayoutStamp(l:CutLayout):string{
 const src=JSON.stringify([l.width,l.height,l.kerf,l.trim,l.grooveOffset,l.grooveWidth,l.sheetGrain,l.hasGrain,l.pieces.map(p=>[p.id,p.sourcePartId,p.x,p.y,p.w,p.h,p.sheet,p.grain,CUT_OPERATIONS.map(o=>CUT_EDGES.map(e=>!!p.operations?.[o]?.[e])),p.grooves,p.miterAngle,p.profileMm])]);let hash=2166136261;for(let i=0;i<src.length;i++)hash=Math.imul(hash^src.charCodeAt(i),16777619);return (hash>>>0).toString(16);
}
function optimized(l:CutLayout){
 if(!l.packingCertificate||l.smartLayoutStamp!==cutLayoutStamp(l))return false;
 try{const nodes=parsePackingCertificate(l.packingCertificate),roots=nodes.filter(n=>n.cut===0&&n.parent===null);return roots.length>0&&roots.reduce((sum,r)=>sum+r.copies,0)===new Set(l.pieces.map(sheetOf)).size&&roots.reduce((sum,r)=>sum+r.copies*nodes.filter(n=>n.plate===r.plate&&n.cut>0&&n.type>=0).length,0)===l.pieces.length;}catch{return false;}
}
export function groupCutParts(parts:CutMasterPart[]){
 const groups=new Map<string,CutMasterPart[]>();
 for(const part of parts){const id=cutGroupId(part);const row=groups.get(id)??[];row.push(part);groups.set(id,row);}
 return groups;
}
export type CutCheck='current'|'manual'|'stale'|'invalid'|'missing';
export type CutGroupReport={id:string;parts:CutMasterPart[];layout?:CutLayout;status:CutCheck;sheets:number|null;netArea:number;stockArea:number|null;bandMetres:number;reason?:string};
type ReadStore={getItem:(key:string)=>string|null};
export function checkCutGroups(project:ProjectState,projectId:string,storage:ReadStore=localStorage):CutGroupReport[]{
 const parts=collectCutMasterParts(project),base=cutStorageBase(projectId);
 let synced=false;try{synced=storage.getItem(base+':project-parts-v4')===cutFingerprint(parts);}catch{}
 return [...groupCutParts(parts)].map(([id,group])=>{
   let layout:CutLayout|undefined;try{const v=JSON.parse(storage.getItem(base+':'+id)??'null');if(v&&Array.isArray(v.pieces)&&Number.isFinite(v.width)&&Number.isFinite(v.height)&&Number.isFinite(v.kerf)&&v.width>0&&v.height>0&&v.kerf>=0&&v.pieces.every((p:CutPiece)=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.w)&&Number.isFinite(p.h)&&p.w>0&&p.h>0))layout=v;}catch{}
   const netArea=group.reduce((sum,p)=>sum+p.widthMm*p.heightMm/1e6,0);
   const sourcePieces:CutPiece[]=group.map((p,i)=>({id:i+1,x:0,y:0,w:p.widthMm,h:p.heightMm,operations:p.operations,grooves:p.grooves}));
   let status:CutCheck='current',reason:string|undefined;
   if(!layout){status='missing';reason='قطعات هنوز وارد کات مستر نشده‌اند.';}
   else if(layout.sourceFingerprint!==undefined?layout.sourceFingerprint!==cutFingerprint(group):!synced){status='stale';reason='طرح تغییر کرده است؛ قطعات کات مستر را دوباره محاسبه کنید.';}
   else{
     const keys=new Map(group.map(p=>[p.id,p]));
     const seen=new Set<string>();
     const exact=layout.pieces.length===group.length&&layout.pieces.every(p=>{
       const source=p.sourcePartId&&keys.get(p.sourcePartId);if(!source||seen.has(source.id))return false;seen.add(source.id);
       const c=canonicalCutPiece(p);
       return c.w===source.widthMm&&c.h===source.heightMm&&p.materialSig===source.materialSig&&p.thicknessMm===source.thicknessMm&&c.grain===(source.grain==='none'?undefined:source.grain);
     });
     if(!exact){status='stale';reason='لیست قطعات کات مستر با یونیت‌های پروژه یکسان نیست.';}
     else if(!layout.pieces.every(p=>Number.isInteger(sheetOf(p))&&sheetOf(p)>=0&&p.x>=(layout!.trim??0)&&p.y>=(layout!.trim??0)&&p.x+p.w<=layout!.width-(layout!.trim??0)+.001&&p.y+p.h<=layout!.height-(layout!.trim??0)+.001)||!validLayout(layout)){
       status='invalid';reason='چیدمان دارای تداخل، قطعه خارج ورق یا عملیات نامعتبر است.';
     }else if(!optimized(layout)){status='manual';reason='چیدمان هوشمند این گروه هنوز انجام نشده یا بعد از آن تغییر کرده است.';}
   }
   const usable=status==='current'||status==='manual';
   const use=usable?layout!.pieces:sourcePieces;
   const sheets=usable?new Set(layout!.pieces.map(sheetOf)).size:null;
   return {id,parts:group,layout,status,reason,sheets,netArea,stockArea:sheets!==null?sheets*layout!.width*layout!.height/1e6:null,bandMetres:use.reduce((n,p)=>n+operationLength(p,'band')/1000,0)};
 });
}

