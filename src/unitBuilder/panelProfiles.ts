import type {GeometryBox3D,PanelProfile,ProfilePoint,UnitAssembly,PartRole} from './types';
type P=ProfilePoint;
const add=(a:P,b:P):P=>({x:a.x+b.x,y:a.y+b.y}), sub=(a:P,b:P):P=>({x:a.x-b.x,y:a.y-b.y});
const scale=(a:P,k:number):P=>({x:a.x*k,y:a.y*k}),len=(a:P)=>Math.hypot(a.x,a.y),norm=(a:P)=>scale(a,1/Math.max(.00001,len(a)));
const cross=(a:P,b:P)=>a.x*b.y-a.y*b.x, dot=(a:P,b:P)=>a.x*b.x+a.y*b.y;
const left=(a:P):P=>({x:-a.y,y:a.x});
const area=(p:P[])=>p.reduce((sum,a,i)=>sum+cross(a,p[(i+1)%p.length]),0)/2;
const intersect=(a:P,b:P,c:P,d:P)=>cross(sub(b,a),sub(c,a))*cross(sub(b,a),sub(d,a))<0&&cross(sub(d,c),sub(a,c))*cross(sub(d,c),sub(b,c))<0;
function valid(p:P[]){return p.length>=3&&p.every((a,i)=>Number.isFinite(a.x)&&Number.isFinite(a.y)&&len(sub(a,p[(i+1)%p.length]))>1)&&area(p)>1&&!p.some((a,i)=>p.some((c,j)=>i<j&&j!==i+1&&!(i===0&&j===p.length-1)&&intersect(a,p[(i+1)%p.length],c,p[(j+1)%p.length])));}
export function rootProfile(u:UnitAssembly):PanelProfile{
 const s=u.structure,base=s.hasPlinth?s.plinthHeightMm:0,left=s.hasWaterfallLeft?50:0,right=s.widthMm-(s.hasWaterfallRight?50:0);
 return {id:'carcass',carcass:true,nodes:[{x:left,y:base},{x:right,y:base},{x:right,y:s.heightMm-s.slopeTopRightDeltaMm},{x:left,y:s.heightMm-s.slopeTopLeftDeltaMm}],depthMm:s.depthMm,zMm:s.depthMm/2,thicknessMm:s.panelThicknessMm,materialId:s.carcassMaterialId,
 edgeIds:['panel_bottom','panel_right_side','panel_top','panel_left_side'],disabledEdges:[...(!s.hasTopPanel?['panel_top']:[]),...(!s.hasBottomPanel?['panel_bottom']:[]),...(s.removedPanels??[])]};
}
export function editableProfiles(u:UnitAssembly):PanelProfile[]{return [...(u.structure.carcassEnabled!==false&&!(u.structure.profiles??[]).some(p=>p.carcass)?[rootProfile(u)]:[]),...(u.structure.profiles??[])];}
export function makeBoxProfile(u:UnitAssembly,id:string,x0:number,y0:number,x1:number,y1:number):PanelProfile{
 const s=u.structure,x=Math.min(x0,x1),y=Math.min(y0,y1),X=Math.max(x0,x1),Y=Math.max(y0,y1);
 return {id,nodes:[{x,y},{x:X,y},{x:X,y:Y},{x,y:Y}],depthMm:s.depthMm,zMm:s.depthMm/2,thicknessMm:s.panelThicknessMm,materialId:s.frontMaterialId,edgeIds:[id+'_b',id+'_r',id+'_t',id+'_l']};
}
function replace(u:UnitAssembly,p:PanelProfile){const n=structuredClone(u);n.structure.profiles=[...(n.structure.profiles??[]).filter(a=>a.id!==p.id),p];n.updatedAt=Date.now();return n;}
export function moveProfileNode(u:UnitAssembly,id:string,i:number,x:number,y:number){const p=editableProfiles(u).find(a=>a.id===id);if(!p)return u;const nodes=p.nodes.map((a,j)=>j===i?{x,y}:a);return valid(nodes)&&area(nodes)>p.thicknessMm*p.thicknessMm*2?replace(u,{...p,nodes}):u;}
export function moveProfileEdge(u:UnitAssembly,id:string,i:number,dx:number,dy:number){const p=editableProfiles(u).find(a=>a.id===id);if(!p)return u;const nodes=p.nodes.map((a,j)=>j===i||j===(i+1)%p.nodes.length?add(a,{x:dx,y:dy}):a);return valid(nodes)?replace(u,{...p,nodes}):u;}
export function editProfileCorner(u:UnitAssembly,id:string,i:number,kind:'fillet'|'chamfer',sizeMm:number,outward=false){const p=editableProfiles(u).find(a=>a.id===id);if(!p||!Number.isFinite(sizeMm)||sizeMm<0)return u;const corners={...p.corners};if(!sizeMm)delete corners[i];else corners[i]={kind,sizeMm,outward};return replace(u,{...p,corners});}
export function eraseProfileEdge(u:UnitAssembly,id:string):UnitAssembly{
 const p=editableProfiles(u).find(p=>p.edgeIds.includes(id)||Object.keys(p.corners??{}).some(i=>p.id+'_corner_'+i===id));if(!p)return u;
 return replace(u,{...p,disabledEdges:[...new Set([...(p.disabledEdges??[]),id])]});
}
interface Segment {id:string;points:P[];curved?:boolean;corner?:boolean}
/** The vertex graph is the model. Edge boards meet at exact offset-line intersections.
 * A fillet is a constant-thickness circular strip, not a solid filler. */
function segments(p:PanelProfile):Segment[]{
 const n=p.nodes.length;
 const corners=p.nodes.map((v,i)=>{
  const prev=p.nodes[(i+n-1)%n],next=p.nodes[(i+1)%n],a=norm(sub(prev,v)),b=norm(sub(next,v)),cfg=p.corners?.[i];
  if(!cfg||p.disabledEdges?.includes(p.id+'_corner_'+i)||p.disabledEdges?.includes(p.edgeIds[(i+n-1)%n])||p.disabledEdges?.includes(p.edgeIds[i]))return {in:v,out:v};
  const theta=Math.acos(Math.max(-1,Math.min(1,dot(a,b)))),half=theta/2;
  if(half<.02||Math.PI/2-half<.02)return {in:v,out:v};
  const d=Math.min(len(sub(prev,v))*.49,len(sub(next,v))*.49,cfg.kind==='fillet'?cfg.sizeMm/Math.tan(half):cfg.sizeMm);
  if(d<.5)return {in:v,out:v};
  const A=add(v,scale(a,d)),B=add(v,scale(b,d));
  if(cfg.kind==='chamfer')return {in:A,out:B,points:[A,B],curved:false};
  const center=add(v,scale(norm(add(a,b)),d/Math.cos(half)));
  if(cfg.outward){
   // An outward tangent transition cannot be a circular fillet at a convex
   // corner without extending the adjacent faces. Use a tangent cubic bend,
   // with a design-size control rather than pretending it has a constant radius.
   const c1=add(A,scale(a,-2*d)),c2=add(B,scale(b,-2*d)),count=32;
   return {in:A,out:B,points:Array.from({length:count+1},(_,j)=>{const t=j/count,q=1-t;return add(add(scale(A,q*q*q),scale(c1,3*q*q*t)),add(scale(c2,3*q*t*t),scale(B,t*t*t)));}),curved:true};
  }
  const C=center;
  const start=Math.atan2(A.y-C.y,A.x-C.x),end=Math.atan2(B.y-C.y,B.x-C.x);
  let sweep=end-start;while(sweep>Math.PI)sweep-=2*Math.PI;while(sweep< -Math.PI)sweep+=2*Math.PI;
  const r=len(sub(A,C)),count=Math.max(8,Math.ceil(Math.abs(sweep)*16));
  return {in:A,out:B,points:Array.from({length:count+1},(_,j)=>j===0?A:j===count?B:add(C,{x:r*Math.cos(start+sweep*j/count),y:r*Math.sin(start+sweep*j/count)})),curved:true};
 });
 return p.nodes.flatMap((_,i)=>{const j=(i+1)%n,c=corners[j];return [{id:p.edgeIds[i],points:[corners[i].out,c.in]},...(c.points?[{id:p.id+'_corner_'+j,points:c.points,corner:true,curved:c.curved}]:[])];});
}
function offsetPoint(prev:P,v:P,next:P,tPrev:number,tNext=tPrev):P{
 const a=norm(sub(v,prev)),b=norm(sub(next,v)),A=add(v,scale(left(a),tPrev)),B=add(v,scale(left(b),tNext)),det=cross(a,b);
 if(Math.abs(det)<.0001)return scale(add(A,B),.5);
 const k=cross(sub(B,A),b)/det;
 return add(A,scale(a,Math.max(-8*Math.max(tPrev,tNext),Math.min(8*Math.max(tPrev,tNext),k))));
}
const thickness=(u:UnitAssembly,p:PanelProfile,id:string)=>p.carcass&&id==='panel_top'?(u.structure.topPanelThicknessMm??(u.category==='island'?50:p.thicknessMm)):p.thicknessMm;
function outlineData(u:UnitAssembly,p:PanelProfile){
 const ss=segments(p),all=ss.flatMap(s=>s.points.slice(0,-1)),ts=ss.flatMap(s=>s.points.slice(0,-1).map(()=>thickness(u,p,s.id)));
 const inner=all.map((v,i)=>offsetPoint(all[(i+all.length-1)%all.length],v,all[(i+1)%all.length],ts[(i+all.length-1)%all.length],ts[i]));
 return {ss,all,inner};
}
export function innerProfileOutline(u:UnitAssembly,p:PanelProfile):P[]{return outlineData(u,p).inner;}
export function profileLineLimits(poly:P[],axis:'x'|'y',coord:number):[number,number]|null{
 const other=axis==='x'?'y':'x';const values:number[]=[];
 for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length];if(coord<Math.min(a[axis],b[axis])-.001||coord>Math.max(a[axis],b[axis])+.001)continue;
 if(Math.abs(b[axis]-a[axis])<.001){values.push(a[other],b[other]);continue;}
 const t=(coord-a[axis])/(b[axis]-a[axis]);if(t>=-.001&&t<=1.001)values.push(a[other]+(b[other]-a[other])*t);}
 return values.length>=2?[Math.min(...values),Math.max(...values)]:null;
}
export function profileParts(u:UnitAssembly,p:PanelProfile):{geometry:GeometryBox3D;length:number;thickness:number;curved:boolean}[]{
 const {ss,all,inner}=outlineData(u,p);
 let index=0;
 return ss.flatMap(s=>{
  const start=index;index+=s.points.length-1;
  if(p.disabledEdges?.includes(s.id))return [];
  const t=thickness(u,p,s.id);
  const inside=s.points.map((_,j)=>inner[(start+j)%all.length]);
  const poly=[...s.points,...inside.reverse()],xs=poly.map(v=>v.x),ys=poly.map(v=>v.y),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
  const role:PartRole=s.id==='panel_bottom'?'bottom':s.id==='panel_top'?'top':s.id==='panel_left_side'?'left_side':s.id==='panel_right_side'?'right_side':'extra_panel';
  const label=s.corner?(s.curved?'قوس اتصال (خم کاری)':'پخ اتصال'):role==='bottom'?'کف':role==='top'?'سقف':role==='left_side'?'بدنه چپ':role==='right_side'?'بدنه راست':'صفحه متصل';
  return [{geometry:{meshId:s.id,logicalId:s.id,role,labelFa:label,breadcrumb:[u.nameFa,label],cx:(x0+x1)/2,cy:(y0+y1)/2,cz:p.zMm,sx:x1-x0,sy:y1-y0,sz:p.depthMm,materialId:p.carcass?u.structure.carcassMaterialId:p.materialId,grainAxis:'x',profileXY:poly.map(v=>[v.x,v.y])},length:s.points.slice(1).reduce((r,v,i)=>r+len(sub(v,s.points[i])),0),thickness:t,curved:!!s.curved}];
 });
}
export function profileOutline(p:PanelProfile):P[]{return segments(p).flatMap(s=>s.points.slice(0,-1));}
