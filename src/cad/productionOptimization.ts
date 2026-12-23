import { collectCutMasterParts } from './cutMasterIds';
import { arrangeCutLayout, sheetCount, validLayout, type CutLayout, type CutPiece } from './cutMaster';
import type { ProjectState } from './types';

/** Explore conservative, explicit stock options. Never rewrite a finished
 * layout by changing CutPiece dimensions in isolation. Every candidate is
 * regenerated from the project, and only a strict sheet-count win is offered. */
export function findProductionAdjustment(project:ProjectState,layout:CutLayout,materialId:string){
  if(!materialId.startsWith('cad-')||layout.pieces.some(p=>!p.sourcePartId))return null;
  const source=collectCutMasterParts(project);
  const group=(p:typeof source[number])=>'cad-'+p.materialSig+'-'+p.thicknessMm;
  const make=(p:ProjectState)=>{
    const parts=collectCutMasterParts(p).filter(v=>group(v)===materialId);
    const pieces:CutPiece[]=parts.map((v,i)=>({id:i+1,sourcePartId:v.id,x:0,y:0,w:v.widthMm,h:v.heightMm,grain:v.grain==='none'?undefined:v.grain,operations:v.operations,grooves:v.grooves,profileMm:v.profileMm,materialSig:v.materialSig,thicknessMm:v.thicknessMm}));
    const packed=arrangeCutLayout({...layout,pieces,packingCertificate:undefined});return validLayout(packed)?packed:null;
  };
  const baseline=source.filter(p=>group(p)===materialId);
  if(!baseline.length||baseline.length!==layout.pieces.length||baseline.length>150)return null;
  const eligible=new Set(baseline.filter(p=>p.category==='UNIT_BRACE'||p.category==='PLINTH').map(p=>p.boxId));
  if(!eligible.size)return null;
  let original:CutLayout|null;
  try{original=make(project);}catch{original=null;}
  const currentMatches=baseline.every(p=>layout.pieces.some(q=>q.sourcePartId===p.id&&((q.w===p.widthMm&&q.h===p.heightMm)||(q.w===p.heightMm&&q.h===p.widthMm))));
  const before=Math.min(original?sheetCount(original):Infinity,currentMatches&&validLayout(layout)?sheetCount(layout):Infinity);
  let best:{next:ProjectState;layout:CutLayout;before:number;after:number;description:string}|null=null;
  const plans:{brace?:number;limit?:number;description:string}[]=[];
  if(baseline.some(p=>p.category==='UNIT_BRACE'))for(const brace of [7,9,10])plans.push({brace,description:'عرض قید '+brace+' سانتی‌متر'});
  if(baseline.some(p=>p.category==='PLINTH')){
    const max=Math.min(360,(Math.max(layout.width,layout.height)-2*(layout.trim??0))/10);
    for(const limit of [...new Set([max,Math.min(max,240),Math.min(max,200),Math.min(max,180)])])plans.push({limit,description:'حد طول پاخور '+Math.floor(limit)+' سانتی‌متر'});
  }
  for(const plan of plans){
    const next=structuredClone(project);
    for(const w of next.walls)for(const box of w.boxes)if(eligible.has(box.id)&&!box.cornerAssembly){
      if(plan.brace!==undefined&&box.type==='base')box.braceBreadthCm=plan.brace;
      if(plan.limit!==undefined)box.plinthStockLimitCm=plan.limit;
    }
    // Do not optimize one material at the expense of another group.
    const other=(parts:typeof source)=>JSON.stringify(parts.filter(p=>group(p)!==materialId).map(p=>[p.id,p.widthMm,p.heightMm,p.thicknessMm]));
    if(other(source)!==other(collectCutMasterParts(next)))continue;
    try{const packed=make(next);if(!packed)continue;const after=sheetCount(packed);
      if(after<(best?.after??before))best={next,layout:packed,before,after,description:plan.description};
    }catch{/* Illegal stock candidate; retain original design. */}
  }
  return best;
}
