import {rulerDelta} from '../cad/ruler';
import {findPieceWithRegion,findRegionByDividerId,resolveUnit,updateDividerPosition,updatePiece,updateUnitStructure} from './engine';
import {modulePlacements,modulePositionPatch,updateModule} from './moduleLayout';
import {moveProfileEdge,editableProfiles} from './panelProfiles';
import type {GeometryBox3D,RulerMeasurement,UnitAssembly,UnitRulerPoint,ViewFace} from './types';
type P={x:number;y:number};type Axis='x'|'y'|'z';type Target=NonNullable<UnitRulerPoint['target']>;
export function projectGeometry(g:GeometryBox3D,face:ViewFace,W:number,D:number){
 switch(face){
 case 'back':return{x:W-(g.cx+g.sx/2),y:g.cy-g.sy/2,w:g.sx,h:g.sy};
 case 'top':return{x:g.cx-g.sx/2,y:D-(g.cz+g.sz/2),w:g.sx,h:g.sz};
 case 'right':return{x:D-(g.cz+g.sz/2),y:g.cy-g.sy/2,w:g.sz,h:g.sy};
 case 'left':return{x:g.cz-g.sz/2,y:g.cy-g.sy/2,w:g.sz,h:g.sy};
 default:return{x:g.cx-g.sx/2,y:g.cy-g.sy/2,w:g.sx,h:g.sy};
 }
}
function projection(face:ViewFace,h:boolean):{axis:Axis;sign:number}{
 return h?(face==='back'?{axis:'x',sign:-1}:face==='right'?{axis:'z',sign:-1}:face==='left'?{axis:'z',sign:1}:{axis:'x',sign:1}):face==='top'?{axis:'z',sign:-1}:{axis:'y',sign:1};
}
export function pickUnitRuler(u:UnitAssembly,face:ViewFace,a:P,b:P):RulerMeasurement{
 const h=Math.abs(a.x-b.x)>=Math.abs(a.y-b.y),along=h?'x':'y',across=h?'y':'x',pr=projection(face,h),s=u.structure;
 const geometry=resolveUnit(u).geometries;
 const groups=new Map<string,{target:Target;points:ReturnType<typeof projectGeometry>[]}>();
 const put=(kind:Target['kind'],id:string,g:GeometryBox3D)=>{const key=kind+':'+id,prev=groups.get(key)??{target:{kind,id,edge:'min',axis:pr.axis},points:[]};prev.points.push(projectGeometry(g,face,s.widthMm,s.depthMm));groups.set(key,prev);};
 for(const g of geometry){
  if(g.moduleId){put('module',g.moduleId,g);continue;}
  if(face==='section'&&(g.role==='door'||g.role==='drawer_front'))continue;
  if(g.role==='drawer_box')continue;
  if(findPieceWithRegion(u.rootRegion,g.logicalId))put('piece',g.logicalId,g);
  else if(findRegionByDividerId(u.rootRegion,g.logicalId))put('divider',g.logicalId,g);
  else if(s.extraPanels.some(p=>p.id===g.logicalId))put('extra',g.logicalId,g);
 }
 // Bounding box is the unit datum; independent plates can be chosen on their actual edges.
 const dummy={cx:s.widthMm/2,cy:s.heightMm/2,cz:s.depthMm/2,sx:s.widthMm,sy:s.heightMm,sz:s.depthMm} as GeometryBox3D;put('unit',u.id,dummy);
 const snap=(p:P):UnitRulerPoint=>{
  let best:{cost:number;coord:number;target:Target}|undefined;
  if(face==='front'||face==='section'||face==='back')for(const profile of s.profiles??[])for(let i=0;i<profile.nodes.length;i++){
   if(profile.disabledEdges?.includes(profile.edgeIds[i]))continue;
   const A=profile.nodes[i],B=profile.nodes[(i+1)%profile.nodes.length],aa={x:face==='back'?s.widthMm-A.x:A.x,y:A.y},bb={x:face==='back'?s.widthMm-B.x:B.x,y:B.y};
   const span=bb[across]-aa[across];if(Math.abs(span)<.1)continue;
   const t=(p[across]-aa[across])/span;if(t<0||t>1)continue;
   const coord=aa[along]+(bb[along]-aa[along])*t,cost=Math.abs(coord-p[along]);
   if(cost<30&&(!best||cost<best.cost))best={cost,coord,target:{kind:'profile',id:profile.id+'|'+i,edge:'max',axis:pr.axis}};
  }
  for(const {target,points} of groups.values()){
   const lo=Math.min(...points.map(r=>r[along])),hi=Math.max(...points.map(r=>r[along]+(h?r.w:r.h)));
   const o0=Math.min(...points.map(r=>r[across])),o1=Math.max(...points.map(r=>r[across]+(h?r.h:r.w)));
   if(p[across]<o0-30||p[across]>o1+30)continue;
   for(const [coord,edge] of [[lo,'min'],[hi,'max']] as const){
    const distance=Math.abs(p[along]-coord),cost=distance+(target.kind==='unit'?1:0);
    if(distance<=Math.max(25,Math.min(80,(hi-lo)*.12))&&(!best||cost<best.cost))best={cost,coord,target:{...target,edge:pr.sign===1?edge:edge==='min'?'max':'min'}};
   }
  }
  return best?{...p,[along]:best.coord,target:best.target}:p;
 };
 const A=snap(a),B=snap(b);B[across]=A[across];
 return {a:A,b:B,axis:h?'horizontal':'vertical',face,moving:1};
}
export function applyUnitRuler(u:UnitAssembly,r:RulerMeasurement,value:number):UnitAssembly|null{
 if(!Number.isFinite(value)||value<=0)return null;
 const [a,b]=r.moving===0?[r.b,r.a]:[r.a,r.b],t=b.target;
 if(!t||!a.target)return null;
 const h=r.axis==='horizontal',k=h?'x':'y',delta=rulerDelta(a[k],b[k],value)*projection(r.face??'front',h).sign;
 if(Math.abs(delta)<.05)return u;
 const same=a.target.kind===t.kind&&a.target.id===t.id;
 const field=t.axis==='x'?'widthMm':t.axis==='y'?'heightMm':'depthMm',min=t.edge==='min';
 if(t.kind==='profile'){const [id,i]=t.id.split('|');if(t.axis==='z')return null;const n=moveProfileEdge(u,id,Number(i),t.axis==='x'?delta:0,t.axis==='y'?delta:0);return n===u?null:n;}
 if(t.kind==='unit'){
  if(!same||a.target.edge===t.edge)return null;
  const n=updateUnitStructure(u,{[field]:value});if(Math.abs(n.structure[field]-value)>.1)return null;
  if(min){if(t.axis==='x')n.worldXmm+=u.structure.widthMm-value;if(t.axis==='y')n.worldYmm=(n.worldYmm??0)+u.structure.heightMm-value;if(t.axis==='z')return null;}
  return n;
 }
 if(t.kind==='module'){
  if(t.axis==='z')return null;
  const m=u.modules?.find(m=>m.id===t.id);if(!m)return null;
  if(!same)return modulePositionPatch(u,t.id,t.axis==='x'?delta:0,t.axis==='y'?delta:0);
  const old=modulePlacements(u).find(p=>p.id===t.id)!;
  const next=updateUnitStructure(m.assembly,{[field]:value});if(Math.abs(next.structure[field]-value)>.1)return null;
  let n=updateModule(u,t.id,{assembly:next});const p=modulePlacements(n).find(p=>p.id===t.id)!;
  return modulePositionPatch(n,t.id,old.x-p.x+(t.axis==='x'&&min?delta:0),old.y-p.y+(t.axis==='y'&&min?delta:0));
 }
 if(t.kind==='extra'){
  const n=structuredClone(u),p=n.structure.extraPanels.find(p=>p.id===t.id);
  if(!p||p.angleDeg)return null;
  const center=t.axis==='x'?'xMm':t.axis==='y'?'yMm':'zMm';
  if(same){p[field]=value;p[center]+=delta/2;}else{p[center]+=delta;delete p.attachment;}
  n.updatedAt=Date.now();return n;
 }
 if(t.kind==='divider'){
  const host=findRegionByDividerId(u.rootRegion,t.id);if(!host?.split)return null;
  const sp=host.split,axis=sp.axis==='vertical'?'x':'y';if(t.axis!==axis)return null;
  const rb=resolveUnit(u).regions.find(r=>r.id===host.id)!;
  const g=resolveUnit(u).geometries.find(g=>g.logicalId===t.id);if(!g)return null;
  const pos=axis==='x'?g.cx-rb.x0:g.cy-rb.y0;
  if(same){const n=structuredClone(u),d=findRegionByDividerId(n.rootRegion,t.id)!.split!;d.dividerThicknessMm=value;return updateDividerPosition(n,t.id,pos+delta/2);}
  return updateDividerPosition(u,t.id,pos+delta);
 }
 const entry=findPieceWithRegion(u.rootRegion,t.id);if(!entry)return null;
 const p=entry.piece,rb=resolveUnit(u).regions.find(r=>r.id===entry.region.id)!;
 const gs=resolveUnit(u).geometries.filter(g=>g.logicalId===t.id&&(p.type!=='drawer_bank'||g.role==='drawer_front'));
 if(!gs.length)return null;
 const lo=(axis:Axis)=>Math.min(...gs.map(g=>axis==='x'?g.cx-g.sx/2:axis==='y'?g.cy-g.sy/2:g.cz-g.sz/2));
 const hi=(axis:Axis)=>Math.max(...gs.map(g=>axis==='x'?g.cx+g.sx/2:axis==='y'?g.cy+g.sy/2:g.cz+g.sz/2));
 if(p.type.startsWith('door_')||p.type==='drawer_bank'){
  if(t.axis==='z')return null;
  const gap=3,rect={x:lo('x')-rb.x0-gap,y:lo('y')-rb.y0-gap,width:hi('x')-lo('x')+2*gap,height:hi('y')-lo('y')+2*gap};
  if(same){if(t.axis==='x'){if(p.type.startsWith('door_')&&value<(p.type==='door_double'?203:100))return null;rect.width=value+6;if(min)rect.x+=delta;}else{if(p.type.startsWith('door_')&&value<100)return null;rect.height=value+6;if(min)rect.y+=delta;}}
  else if(t.axis==='x')rect.x+=delta;else rect.y+=delta;
  return updatePiece(u,p.id,{frontBounds:rect,heightMode:'locked'});
 }
 if(p.type==='shelf'||p.type==='thick_shelf'){
  if(t.axis==='x')return updatePiece(u,p.id,{customWidthMm:same?value:hi('x')-lo('x'),offsetXmm:lo('x')-rb.x0+(!same||min?delta:0)});
  if(t.axis==='z')return updatePiece(u,p.id,{customDepthMm:same?value:hi('z')-lo('z'),depthMode:'locked',frontSetbackMm:rb.z1-hi('z')-(!same||!min?delta:0)});
  if(same&&p.construction!=='single')return null;
  return updatePiece(u,p.id,{offsetYmm:lo('y')-rb.y0+(!same||min?delta:0),offsetMode:'locked',...(same?{thicknessMm:value}:{})});
 }
 if(!same&&t.axis==='y'&&(p.type==='hanging_rod'||p.type==='led_strip'))return updatePiece(u,p.id,{offsetYmm:p.offsetYmm+delta,offsetMode:'locked'});
 return null;
}
